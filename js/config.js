// Toujours en HTTPS (sauf en local)
if (location.protocol === "http:" && !/^(localhost|127\.|192\.168\.|10\.)/.test(location.hostname)) location.replace("https://" + location.host + location.pathname + location.search + location.hash);
// ============================================================
// AYO — Réglages Supabase
// Collez ici l'URL et la clé PUBLIQUE de votre projet Supabase
// (Supabase > Project Settings > API : « Project URL » et « Publishable key » / « anon public »).
// Ne mettez JAMAIS la clé « service_role » ou « secret » : ce fichier est envoyé à tous les visiteurs.
// ============================================================
const SB_URL = "https://oufykmvoiurrpbyeqdbz.supabase.co";
const SB_KEY = "sb_publishable_DxS97NMYL1WwPKYqlquSLg_J2l6_MZ3";
