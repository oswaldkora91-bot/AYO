// AYO — DÉMARRAGE DE L'ESPACE ENTREPRISE (index.html)
// ---------- Démarrage de l'espace entreprise ----------
// La session reste ouverte dans cet onglet (aller-retour vers la boutique), jamais après fermeture de l'onglet.
function saveBizSession() {
    if (!appState.isAdminAuthenticated) { ssSet("ayo_session", null); return; }
    ssSet("ayo_session", JSON.stringify({ email: appState.currentAccountEmail, last: Date.now(), tab: currentBoTab || "home" }));
}
function bootBusiness() {
    if (/^#boutique/.test(location.hash)) {
        const slug = location.hash.replace(/^#boutique-?/, "");
        location.replace(`boutique.html${slug ? "#" + slug : ""}`);
        return true;
    }
    let sess = null;
    try { sess = JSON.parse(ssGet("ayo_session") || "null"); } catch (e) { sess = null; }
    if (sess && Date.now() - sess.last < SESSION_IDLE_MS) {
        const acc = allAccounts().find(a => a.email === sess.email && a.type === "business");
        if (acc) { pendingProService = sess.tab || "home"; completeLogin(acc, false, true); return false; }
    }
    ssSet("ayo_session", null);
    return false;
}

window.addEventListener("DOMContentLoaded", () => {
    syncStickyOffsets();
    initOtpBoxes();
    initAdminSessionGuard();
    initWheelGestures();
    switchWorkspace("demo");
    renderAll();
    if (bootBusiness()) return;
    if (!appState.isAdminAuthenticated) switchView("pro"); // le lien du SaaS ouvre la page de bienvenue
    initReveal();
    initStaggers();
    initCarouselAutoplay();
    initMotion3();
});
