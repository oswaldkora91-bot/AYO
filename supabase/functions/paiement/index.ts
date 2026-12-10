// AYO · Paiement en ligne FedaPay (Mobile Money et carte)
// L'argent va directement sur le compte FedaPay du commerçant : AYO ne le touche jamais.
// La clé secrète du commerçant reste dans la base (table payment_accounts) et n'est lue qu'ici.
//
// Actions (POST, JSON) :
//   { action: "start", slug, ref, return_url, email? } -> { url }        (public : client de la boutique)
//   { action: "check", slug, ref }                       -> { pay_status } (public)
//   { action: "test" }                                    -> { ok, env }   (commerçant connecté)
import { createClient } from "npm:@supabase/supabase-js@2";

// Seuls les sites AYO peuvent appeler cette fonction depuis un navigateur
const ALLOWED = ["https://oswaldkora91-bot.github.io", "https://ayo-benin.vercel.app", "http://localhost:8000", "http://127.0.0.1:8000"];
const corsFor = (req: Request) => {
  const o = req.headers.get("Origin") || "";
  return {
    "Access-Control-Allow-Origin": ALLOWED.includes(o) ? o : ALLOWED[0],
    "Vary": "Origin",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "X-Content-Type-Options": "nosniff",
  };
};
let CORS: Record<string, string> = corsFor(new Request("http://x"));
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const fail = (message: string, status = 400) => json({ error: message }, status);

const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

// ---------- Journal des activités suspectes et limite par adresse IP ----------
async function ipHash(req: Request) {
  const ip = (req.headers.get("cf-connecting-ip") || (req.headers.get("x-forwarded-for") || "").split(",")[0] || "inconnue").trim();
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("ayo-sel-2026|" + ip));
  return Array.from(new Uint8Array(d)).slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function secLog(req: Request, kind: string, wsId: string | null, detail: Record<string, unknown> = {}) {
  try { await db.from("security_events").insert({ kind, workspace_id: wsId, ip_hash: await ipHash(req), detail: { ...detail, source: "paiement" } }); } catch (_) { /* le journal ne bloque jamais */ }
}
async function ipRateOk(req: Request, kind: string, max: number, minutes = 10) {
  const h = await ipHash(req);
  const since = new Date(Date.now() - minutes * 60000).toISOString();
  const { count } = await db.from("ip_hits").select("ip_hash", { count: "exact", head: true }).eq("ip_hash", h).eq("kind", kind).gt("at", since);
  if ((count || 0) >= max) return false;
  await db.from("ip_hits").insert({ ip_hash: h, kind });
  return true;
}
const REF_OK = /^[A-Za-z0-9_-]{3,40}$/;

const apiBase = (env: string) => env === "live" ? "https://api.fedapay.com/v1" : "https://sandbox-api.fedapay.com/v1";

async function feda(env: string, key: string, path: string, init: RequestInit = {}) {
  const res = await fetch(apiBase(env) + path, {
    ...init,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", Accept: "application/json", ...(init.headers || {}) },
  });
  let body: any = null;
  try { body = await res.json(); } catch { body = null; }
  return { ok: res.ok, status: res.status, body };
}
// FedaPay renvoie selon les versions { "v1/transaction": {...} } ou l'objet directement
const unwrap = (b: any) => (b && (b["v1/transaction"] || b.transaction || b)) || {};

const STATUS: Record<string, string> = {
  approved: "payé", transferred: "payé", approved_partially_refunded: "payé",
  declined: "refusé", canceled: "annulé", cancelled: "annulé", refunded: "annulé", expired: "annulé",
  pending: "en attente",
};

// ---------- Prix recalculé par le serveur ----------
// Le montant envoyé par le navigateur n'est jamais cru sur parole : on recalcule le total
// à partir de la carte publiée par la boutique (prix, tailles, promo active, frais de livraison).
const BUILTIN_PRICES: Record<string, number[]> = {"1":[3500,12000,17500,22000],"2":[3000,10500,15000,19500],"3":[3800,13500,19000,24500],"4":[1800,6500,9500,12000],"5":[6000,11500,16500,21500],"6":[3200,11000,16000,20500]};
const DELIVERY_FEES = [0, 1000, 1200, 1500, 2000, 3500];
const FREE_SHIPPING = 35000;
const r100 = (v: number) => Math.round(v / 100) * 100;
const sizesFromPrice = (p: number) => [r100(p), r100(p * 3.4), r100(p * 4.9), r100(p * 6.3)];

async function expectedTotal(wsId: string, payload: any): Promise<{ total?: number; min?: number; exact?: boolean; error?: string }> {
  const { data: w } = await db.from("workspaces").select("public_state").eq("id", wsId).maybeSingle();
  const pub = (w && w.public_state) || {};
  const catalog = (pub.catalog && typeof pub.catalog === "object") ? pub.catalog : {};
  const prices: Record<string, number[]> = {};
  if (pub.builtinCatalog !== false) for (const [id, arr] of Object.entries(BUILTIN_PRICES)) prices[id] = arr.slice();
  for (const c of (Array.isArray(pub.customProducts) ? pub.customProducts : [])) {
    const price = Number(c && c.price) || 0;
    if (c && c.id != null && price > 0) prices[String(c.id)] = sizesFromPrice(price);
  }
  for (const [id, o] of Object.entries(catalog as Record<string, any>)) {
    if (prices[id] && o && Array.isArray(o.prices)) prices[id] = prices[id].map((p, i) => Number(o.prices[i]) > 0 ? Number(o.prices[i]) : p);
  }
  const lines = Array.isArray(payload && payload.lines) ? payload.lines : [];
  if (!lines.length || lines.length > 60) return { error: "le détail de la commande est illisible : rechargez la boutique et recommencez" };
  let sub = 0, exact = true;
  for (const l of lines) {
    const id = String(l && l.pastryId);
    const list = prices[id];
    if (!list) return { error: "un produit de la commande n'est plus en vente : rechargez la boutique" };
    if (catalog[id] && catalog[id].available === false) return { error: "un produit de la commande est en rupture : rechargez la boutique" };
    const q = Math.floor(Number(l.qty));
    if (!(q >= 1 && q <= 100)) return { error: "quantité invalide dans la commande" };
    const si = Number.isInteger(l.size) && l.size >= 0 && l.size < list.length ? l.size : null;
    if (si === null) exact = false;
    const unit = si !== null ? list[si] : Math.min(...list.filter((x) => x > 0));
    sub += unit * q;
  }
  const camps = (Array.isArray(pub.campaigns) ? pub.campaigns : []).filter((c: any) => c && c.active && c.promo);
  const clamp = (v: any) => Math.min(50, Math.max(0, Number(v) || 0));
  let pct = 0;
  const code = String((payload && payload.promoCode) || "").trim().toUpperCase();
  if (code) {
    const camp = camps.find((c: any) => String(c.promo).toUpperCase() === code);
    if (camp) pct = clamp(camp.pct);
  }
  // plus forte remise possible : sert de plancher pour les commandes de l'ancienne version du site
  const maxPct = camps.reduce((m: number, c: any) => Math.max(m, clamp(c.pct)), 0);
  const discount = Math.round(sub * pct / 100);
  let ship = Math.round(Number(payload && payload.shipping) || 0);
  if (!DELIVERY_FEES.includes(ship) || sub >= FREE_SHIPPING) ship = 0;
  return { total: Math.max(0, sub - discount + ship), min: Math.max(0, sub - Math.round(sub * maxPct / 100)), exact };
}

async function shopAndKey(slug: string) {
  const { data: ws } = await db.from("workspaces").select("id, name, slug").eq("slug", String(slug || "").toLowerCase()).maybeSingle();
  if (!ws) return null;
  const { data: acc } = await db.from("payment_accounts").select("env, secret_key").eq("workspace_id", ws.id).maybeSingle();
  return { ws, acc };
}

Deno.serve(async (req) => {
  CORS = corsFor(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return fail("méthode non autorisée", 405);
  let p: any;
  try { p = await req.json(); } catch { return fail("requête invalide"); }

  try {
    // ---------- Démarrer un paiement ----------
    if (p.action === "start") {
      if (!(await ipRateOk(req, "pay_start", 10))) { await secLog(req, "limite_paiements", null, { slug: String(p.slug || "").slice(0, 80) }); return fail("trop de paiements lancés depuis cette connexion, réessayez dans quelques minutes", 429); }
      if (!REF_OK.test(String(p.ref || ""))) return fail("référence invalide");
      const s = await shopAndKey(p.slug);
      if (!s) return fail("boutique introuvable", 404);
      if (!s.acc) return fail("cette boutique n'accepte pas encore le paiement en ligne", 409);
      const ref = String(p.ref || "");
      const { data: order } = await db.from("orders").select("id, payload, pay_status, pay_ref").eq("workspace_id", s.ws.id).eq("ref", ref).maybeSingle();
      if (!order) return fail("commande introuvable", 404);
      if (order.pay_status === "payé") return fail("cette commande est déjà payée", 409);
      const asked = Math.round(Number(order.payload?.amountFcfa) || 0);
      const exp = await expectedTotal(s.ws.id, order.payload);
      if (exp.error) return fail(exp.error, 409);
      // Prix exact connu : on facture le total du serveur, et on refuse un montant trafiqué.
      // Ancienne version du site (taille non envoyée) : on refuse tout montant sous le minimum possible.
      if (exp.exact ? Math.abs(asked - exp.total!) > 1 : asked + 1 < exp.min!) {
        console.warn("Montant refusé", s.ws.slug, ref, "demandé", asked, "attendu", exp.total);
        await db.from("orders").update({ pay_status: "refusé" }).eq("id", order.id);
        await secLog(req, "prix_modifie", s.ws.id, { ref, demande: asked, attendu: exp.total });
        return fail("le montant de la commande ne correspond pas aux prix de la boutique : rechargez la page et recommencez", 409);
      }
      const amount = exp.exact ? exp.total! : asked;
      if (amount < 100) return fail("montant trop faible pour un paiement en ligne");

      // retour seulement vers un site AYO : pas de redirection vers un site piégé après le paiement
      let back = String(p.return_url || "");
      try { if (!ALLOWED.includes(new URL(back).origin)) back = ""; } catch { back = ""; }
      const client = String(order.payload?.client || "");
      const name = client.split("(")[0].trim() || "Client";
      const phone = (client.match(/\(([^)]+)\)/)?.[1] || "").replace(/\D/g, "");
      const [firstname, ...rest] = name.split(/\s+/);
      const customer: Record<string, unknown> = { firstname: firstname || "Client", lastname: rest.join(" ") || "-" };
      const email = String(p.email || "").trim();
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) customer.email = email;
      // numéro local béninois : 8 ou 10 chiffres, sans indicatif
      const local = phone.startsWith("229") ? phone.slice(3) : phone;
      if (local.length >= 8 && local.length <= 10) customer.phone_number = { number: local, country: "bj" };

      const tx = await feda(s.acc.env, s.acc.secret_key, "/transactions", {
        method: "POST",
        body: JSON.stringify({
          description: `${s.ws.name || "Boutique"} — commande ${ref}`.slice(0, 250),
          amount,
          currency: { iso: "XOF" },
          ...(back ? { callback_url: back } : {}),
          customer,
          custom_metadata: { ayo_ref: ref, ayo_shop: s.ws.slug },
        }),
      });
      const t = unwrap(tx.body);
      if (!tx.ok || !t.id) {
        console.error("FedaPay create", tx.status, JSON.stringify(tx.body).slice(0, 500));
        return fail(tx.status === 401 ? "la clé FedaPay de la boutique est refusée" : "FedaPay n'a pas pu créer le paiement", 502);
      }
      const tok = await feda(s.acc.env, s.acc.secret_key, `/transactions/${t.id}/token`, { method: "POST" });
      const url = tok.body?.url || tok.body?.["v1/token"]?.url;
      if (!tok.ok || !url) {
        console.error("FedaPay token", tok.status, JSON.stringify(tok.body).slice(0, 500));
        return fail("FedaPay n'a pas pu ouvrir la page de paiement", 502);
      }
      await db.from("orders").update({ pay_provider: "fedapay", pay_status: "en attente", pay_ref: String(t.id), pay_amount: amount }).eq("id", order.id);
      return json({ url, env: s.acc.env });
    }

    // ---------- Vérifier un paiement (au retour du client ou depuis le back-office) ----------
    if (p.action === "check") {
      if (!(await ipRateOk(req, "pay_check", 60))) return fail("trop de vérifications, réessayez dans quelques minutes", 429);
      if (!REF_OK.test(String(p.ref || ""))) return fail("référence invalide");
      const s = await shopAndKey(p.slug);
      if (!s) return fail("boutique introuvable", 404);
      const { data: order } = await db.from("orders").select("id, pay_status, pay_ref, pay_amount").eq("workspace_id", s.ws.id).eq("ref", String(p.ref || "")).maybeSingle();
      if (!order) return fail("commande introuvable", 404);
      if (!order.pay_ref || !s.acc) return json({ pay_status: order.pay_status || null });
      if (order.pay_status === "payé") return json({ pay_status: "payé" });
      const tx = await feda(s.acc.env, s.acc.secret_key, `/transactions/${order.pay_ref}`);
      const t = unwrap(tx.body);
      if (!tx.ok || !t.status) return json({ pay_status: order.pay_status });
      let st = STATUS[String(t.status)] || "en attente";
      // un paiement approuvé doit couvrir le montant de la commande
      if (st === "payé" && Number(t.amount) + 0.5 < Number(order.pay_amount || 0)) { st = "en attente"; await secLog(req, "paiement_incomplet", s.ws.id, { ref: String(p.ref), paye: t.amount, attendu: order.pay_amount }); }
      if (st !== order.pay_status) {
        await db.from("orders").update({ pay_status: st, ...(st === "payé" ? { paid_at: new Date().toISOString() } : {}) }).eq("id", order.id);
      }
      return json({ pay_status: st, env: s.acc.env });
    }

    // ---------- Tester la clé (commerçant connecté) ----------
    if (p.action === "test") {
      const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      const { data: u } = await db.auth.getUser(token);
      if (!u?.user) { await secLog(req, "jeton_invalide", null, { action: "test" }); return fail("connectez-vous à votre espace", 401); }
      const { data: ws } = await db.from("workspaces").select("id").eq("owner", u.user.id).maybeSingle();
      if (!ws) return fail("espace introuvable", 404);
      const { data: acc } = await db.from("payment_accounts").select("env, secret_key").eq("workspace_id", ws.id).maybeSingle();
      if (!acc) return fail("aucune clé FedaPay enregistrée", 404);
      const r = await feda(acc.env, acc.secret_key, "/transactions?per_page=1");
      if (!r.ok) return json({ ok: false, env: acc.env, error: r.status === 401 || r.status === 403 ? "FedaPay refuse cette clé : vérifiez-la dans votre tableau de bord FedaPay." : "FedaPay ne répond pas, réessayez." });
      await db.from("payment_accounts").update({ verified_at: new Date().toISOString() }).eq("workspace_id", ws.id);
      return json({ ok: true, env: acc.env });
    }

    return fail("action inconnue");
  } catch (e) {
    console.error(e);
    return fail("erreur du serveur de paiement", 500);
  }
});
