// AYO — DÉMARRAGE DE LA BOUTIQUE CLIENT (boutique.html)
// ---------- Démarrage de la boutique client ----------
// Plus de boutique de démonstration : sans boutique valide, on affiche « Boutique introuvable ».
function shopCover(mode) {
    let c = document.getElementById("shop-cover");
    if (!c) {
        c = document.createElement("div"); c.id = "shop-cover"; c.setAttribute("role", "status");
        c.style.cssText = "position:fixed;inset:0;z-index:2147482000;display:flex;align-items:center;justify-content:center;padding:1.5rem;background:#F5F5F1;color:#1E2230;text-align:center;font-family:inherit";
        document.body.appendChild(c);
    }
    if (mode === "hide") { c.remove(); return; }
    c.innerHTML = mode === "loading"
        ? `<p style="font-weight:700;font-size:.95rem">Chargement de la boutique…</p>`
        : `<div style="max-width:26rem"><h1 style="font-size:1.6rem;font-weight:800;margin:0 0 .6rem">Boutique introuvable</h1>
           <p style="margin:0 0 1.2rem;line-height:1.5;color:#4a4f5c">Le lien que vous avez suivi ne correspond à aucune boutique. Vérifiez l'adresse auprès du commerçant.</p>
           <a href="index.html" style="display:inline-block;background:#1E2230;color:#fff;font-weight:800;padding:.75rem 1.2rem;border-radius:.8rem;text-decoration:none">Découvrir AYO</a></div>`;
    document.title = mode === "loading" ? "Chargement… — AYO" : "Boutique introuvable — AYO";
}
// Remplace boutique.html?shop=nom par /nom dans la barre d'adresse (sans recharger la page)
function showShortUrl(slug) {
    try {
        if (!/^https?:$/.test(location.protocol) || !slug) return;
        const p = new URLSearchParams(location.search); p.delete("shop");
        const q = p.toString();
        history.replaceState(history.state, "", location.pathname.replace(/[^/]*$/, "") + encodeURIComponent(slug) + (q ? "?" + q : "") + location.hash);
    } catch (e) {}
}
function bootShop() {
    // nom de la boutique : #nom, ?shop=nom, ou adresse courte /nom (réécrite vers boutique.html par l'hébergeur)
    const last = decodeURIComponent(location.pathname.split("/").filter(Boolean).pop() || "").toLowerCase();
    const fromPath = /^[a-z0-9][a-z0-9-]{1,79}$/.test(last) && !/^boutique(\.html)?$/.test(last) && last !== "ayo" ? last : "";
    const slug = decodeURIComponent(location.hash.replace(/^#/, "").replace(/^boutique-/, "")) || new URLSearchParams(location.search).get("shop") || fromPath || "";
    let wsId = findWorkspaceIdBySlug(slug);
    if (wsId === "demo") wsId = null;
    if (wsId) showShortUrl(slug); // boutique gardée sur cet appareil (aperçu du commerçant)
    else if (slug && cloudOn()) {
        shopCover("loading");
        cloudLoadShop(slug).then(ok => {
            if (ok) { shopCover("hide"); showShortUrl(CLOUD.shopSlug || slug); renderAll(); switchView(document.getElementById("view-customer") && !document.getElementById("view-customer").classList.contains("hidden") ? "customer" : "client"); }
            else shopCover("notfound");
        }).catch(() => shopCover("notfound"));
    } else shopCover("notfound");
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
