// AYO · Création d'un compte administrateur depuis la page admin.
// Seul un administrateur déjà connecté peut l'appeler : la fonction vérifie son jeton,
// puis crée le compte (e-mail confirmé) avec un mot de passe provisoire et lui donne le rôle.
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

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

Deno.serve(async (req) => {
  CORS = corsFor(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return fail("méthode non autorisée", 405);
  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: me } = await db.auth.getUser(token);
    if (!me?.user) return fail("connectez-vous à la page administrateur", 401);
    const { data: isAdmin } = await db.from("platform_admins").select("user_id").eq("user_id", me.user.id).maybeSingle();
    if (!isAdmin) return fail("accès réservé aux administrateurs AYO", 403);

    let p: any; try { p = await req.json(); } catch { return fail("requête invalide"); }
    if (p.action !== "create") return fail("action inconnue");
    const email = String(p.email || "").trim().toLowerCase();
    const password = String(p.password || "");
    const name = String(p.name || "").trim().slice(0, 80);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("e-mail invalide");
    if (password.length < 10 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) return fail("le mot de passe provisoire doit faire au moins 10 caractères, avec des lettres et des chiffres");

    const { data: created, error } = await db.auth.admin.createUser({
      email, password, email_confirm: true,
      user_metadata: { app: "ayo", name, role: "admin" },
    });
    if (error || !created?.user) {
      const msg = String(error?.message || "");
      if (/already|registered|exists/i.test(msg)) return fail("un compte existe déjà avec cet e-mail : utilisez « Donner le rôle à un compte existant »", 409);
      if (/password/i.test(msg)) return fail("mot de passe refusé : choisissez-en un plus long ou plus varié");
      console.error("createUser", msg);
      return fail("création du compte impossible pour le moment", 500);
    }
    const uid = created.user.id;
    const { error: e2 } = await db.from("platform_admins").insert({ user_id: uid, added_by: me.user.id });
    if (e2) { console.error("platform_admins", e2.message); return fail("compte créé, mais le rôle n'a pas pu être donné : réessayez avec « compte existant »", 500); }
    await db.from("admin_actions").insert({
      admin_id: me.user.id, admin_email: me.user.email || "", user_id: uid, company: email,
      action: "administrateur", reason: "compte administrateur créé", details: { email, operation: "création" },
    });
    return json({ ok: true, email });
  } catch (e) {
    console.error(e);
    return fail("erreur du serveur", 500);
  }
});
