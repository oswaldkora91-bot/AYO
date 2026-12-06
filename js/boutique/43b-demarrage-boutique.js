// AYO — DÉMARRAGE DE LA BOUTIQUE CLIENT (boutique.html)
// ---------- Démarrage de la boutique client ----------
function bootShop() {
    const slug = decodeURIComponent(location.hash.replace(/^#/, "").replace(/^boutique-/, "")) || new URLSearchParams(location.search).get("shop") || "";
    let wsId = findWorkspaceIdBySlug(slug);
    const notFound = () => setTimeout(() => showToast("Boutique introuvable : voici la boutique de démonstration.", "info"), 400);
    if (slug && cloudOn()) {
        cloudLoadShop(slug).then(ok => {
            if (ok) { renderAll(); switchView(document.getElementById("view-customer") && !document.getElementById("view-customer").classList.contains("hidden") ? "customer" : "client"); }
            else if (!wsId) notFound();
        });
    } else if (slug && !wsId) notFound();
    switchWorkspace(wsId || "demo");
    appState.isAdminAuthenticated = false;
    saveAppState();
    renderAll();
    const view = ssGet("ayo_shop_view"); ssSet("ayo_shop_view", null);
    switchView(view === "customer" ? "customer" : "client");
    document.getElementById("preview-bar").classList.toggle("hidden", ssGet("ayo_preview") !== "1");
    const camp = ssGet("ayo_campaign"); ssSet("ayo_campaign", null);
    if (camp) setTimeout(() => triggerSocialDeepLink(camp), 300);
}

window.addEventListener("DOMContentLoaded", () => {
    syncStickyOffsets();
    initOtpBoxes();
    initAdminSessionGuard();
    initWheelGestures();
    bootShop();
    initReveal();
    initStaggers();
    initCarouselAutoplay();
    initMotion3();
});
