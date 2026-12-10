// AYO · Prévient le propriétaire par e-mail à chaque nouvelle demande d'accès administrateur.
// Appelée par la page admin juste après une demande. Elle vérifie que l'appelant a bien une demande
// « en attente » qui n'a pas encore été signalée : un seul e-mail par demande, impossible d'en abuser.
// Secrets à régler dans Supabase › Edge Functions › Secrets :
//   RESEND_API_KEY  (obligatoire) clé de l'API Resend
//   NOTIFY_TO       (facultatif)  adresse(s) à prévenir, séparées par des virgules ; par défaut le propriétaire
//   RESEND_FROM     (facultatif)  expéditeur, par défaut « AYO <onboarding@resend.dev> »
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
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

Deno.serve(async (req) => {
  CORS = corsFor(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false }, 405);
  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: me } = await db.auth.getUser(token);
    if (!me?.user) return json({ ok: false, error: "non connecté" }, 401);

    const { data: r } = await db.from("admin_requests").select("email, name, reason, created_at, status, notified_at").eq("user_id", me.user.id).maybeSingle();
    if (!r || r.status !== "en attente" || r.notified_at) return json({ ok: true, sent: false });

    const key = Deno.env.get("RESEND_API_KEY");
    if (!key) { console.warn("RESEND_API_KEY manquante : e-mail non envoyé"); return json({ ok: true, sent: false }); }

    let to = (Deno.env.get("NOTIFY_TO") || "").split(",").map(s => s.trim()).filter(Boolean);
    if (!to.length) {
      const { data: owner } = await db.from("platform_admins").select("user_id").eq("is_owner", true).limit(1).maybeSingle();
      if (owner) { const { data: u } = await db.auth.admin.getUserById(owner.user_id); if (u?.user?.email) to = [u.user.email]; }
    }
    if (!to.length) return json({ ok: true, sent: false });

    const site = "https://oswaldkora91-bot.github.io/AYO/admin.html";
    const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#231712;line-height:1.5">
      <h2 style="font-family:Georgia,serif;margin:0 0 12px">Nouvelle demande d'accès administrateur</h2>
      <p style="margin:0 0 4px"><b>${esc(r.name || "Sans nom")}</b> — ${esc(r.email)}</p>
      <p style="margin:0 0 16px;color:#7a6658">${esc(r.reason || "Aucune raison donnée.")}</p>
      <p style="margin:0 0 16px">Ouvrez la page admin, onglet « Administrateurs », pour accepter ou refuser cette demande.</p>
      <p><a href="${site}" style="background:#231712;color:#fbf7f0;padding:10px 16px;border-radius:8px;text-decoration:none">Ouvrir la page admin</a></p>
      <p style="font-size:12px;color:#7a6658;margin-top:20px">N'acceptez que les personnes de l'équipe AYO : un administrateur voit toutes les entreprises et peut supprimer leurs comptes.</p></div>`;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: Deno.env.get("RESEND_FROM") || "AYO <onboarding@resend.dev>", to, subject: `AYO : demande d'accès administrateur de ${r.name || r.email}`, html }),
    });
    if (!res.ok) { console.error("Resend", res.status, (await res.text()).slice(0, 400)); return json({ ok: true, sent: false }); }
    await db.from("admin_requests").update({ notified_at: new Date().toISOString() }).eq("user_id", me.user.id);
    return json({ ok: true, sent: true });
  } catch (e) {
    console.error(e);
    return json({ ok: false }, 500);
  }
});
