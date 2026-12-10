// AYO — QUALITÉ DU SITE
// Consentement (bandeau cookies), mesure d'audience sans cookie, anti-spam des formulaires,
// validations, lien public de la boutique, appel à l'action collant sur téléphone.
// Chargé par index.html et boutique.html, après les autres scripts.

/* ---------- Lien public de la boutique : forme courte adresse-du-site/nom-boutique ---------- */
// Sur un nom de domaine à soi (ex. ayo.io), le lien devient ayo.io/nom-boutique.
// La page 404 reçoit ces adresses courtes et ouvre la boutique ; l'ancien lien boutique.html?shop= marche toujours.
siteUrl = function () {
    const slug = encodeURIComponent((typeof CLOUD !== "undefined" && CLOUD.slug) || siteSlug());
    if (/^https?:$/.test(location.protocol) && !/(^|\.)claude(usercontent)?\.(ai|com)$/.test(location.hostname)) {
        const dir = location.pathname.replace(/[^/]*$/, "");
        return `${location.origin}${dir}${slug}`;
    }
    return `boutique.html?shop=${slug}`;
};

/* ---------- Consentement ---------- */
const AYO_CONSENT_KEY = "ayo_consent_v1";
function ayoConsent() {
    try { return JSON.parse(localStorage.getItem(AYO_CONSENT_KEY) || "null"); } catch (e) { return null; }
}
function ayoSetConsent(audience) {
    try { localStorage.setItem(AYO_CONSENT_KEY, JSON.stringify({ audience: !!audience, date: new Date().toISOString() })); } catch (e) {}
    document.getElementById("ayo-consent")?.remove();
    if (audience) ayoTrackView();
}
function ayoOpenConsent() {
    document.getElementById("ayo-consent")?.remove();
    const c = ayoConsent();
    const box = document.createElement("section");
    box.id = "ayo-consent";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-labelledby", "ayo-consent-title");
    box.innerHTML = `
        <h2 id="ayo-consent-title">Vos données sur ce site</h2>
        <p>Le site garde dans votre navigateur ce qu'il faut pour fonctionner : votre panier, votre connexion et vos réglages. Avec votre accord, nous comptons aussi les pages vues, sans cookie publicitaire et sans enregistrer votre adresse IP.</p>
        ${c ? `<p class="ayo-consent-now">Votre choix actuel : mesure d'audience ${c.audience ? "acceptée" : "refusée"}.</p>` : ""}
        <div class="ayo-consent-btns">
            <button type="button" class="-yes" onclick="ayoSetConsent(true)">Accepter la mesure d'audience</button>
            <button type="button" class="-no" onclick="ayoSetConsent(false)">Refuser</button>
        </div>
        <a href="confidentialite.html">Lire la politique de confidentialité</a>`;
    document.body.appendChild(box);
}

/* ---------- Mesure d'audience (Supabase, sans cookie, seulement après accord) ---------- */
let ayoTracked = "";
function ayoTrackView() {
    if (!ayoConsent()?.audience) return;
    if (!/^https?:$/.test(location.protocol) || typeof SB_URL === "undefined" || typeof SB_KEY === "undefined") return;
    if (/^(localhost|127\.)/.test(location.hostname)) return;
    const isShop = typeof APP_MODE !== "undefined" && APP_MODE === "shop";
    const page = isShop ? "boutique" : (typeof appState !== "undefined" && appState.isAdminAuthenticated ? "espace" : "accueil");
    const shop = isShop ? (new URLSearchParams(location.search).get("shop") || location.hash.replace(/^#/, "").split(/[?&]/)[0] || "") : "";
    const key = page + "|" + shop;
    if (ayoTracked === key) return;
    ayoTracked = key;
    let ref = "";
    try { const r = document.referrer ? new URL(document.referrer).hostname : ""; ref = r && r !== location.hostname ? r : ""; } catch (e) {}
    const w = window.innerWidth;
    fetch(`${SB_URL}/rest/v1/rpc/track_view`, {
        method: "POST", keepalive: true,
        headers: { "Content-Type": "application/json", apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` },
        body: JSON.stringify({ p_page: page, p_path: location.pathname, p_shop: shop.slice(0, 80), p_ref: ref, p_device: w < 768 ? "mobile" : w < 1100 ? "tablette" : "ordinateur", p_lang: (navigator.language || "").slice(0, 10) })
    }).catch(() => {});
}

/* ---------- Anti-spam des formulaires publics ---------- */
const AYO_LOADED_AT = Date.now();
const AYO_PUBLIC_FORMS = "#auth-login, #auth-signup1, #auth-signup2, #cart-step-2-panel, form[onsubmit*='submitAgendaBooking'], form[onsubmit*='addClientReview'], form[onsubmit*='submitContactTicket']";
function ayoAddHoneypots() {
    document.querySelectorAll(AYO_PUBLIC_FORMS).forEach(f => {
        if (f.querySelector(".ayo-hp")) return;
        const wrap = document.createElement("div");
        wrap.className = "ayo-hp";
        wrap.setAttribute("aria-hidden", "true");
        wrap.innerHTML = `<label>Ne remplissez pas ce champ<input type="text" name="ayo_site_web" tabindex="-1" autocomplete="off"></label>`;
        f.appendChild(wrap);
    });
}
document.addEventListener("submit", e => {
    const f = e.target;
    if (!(f instanceof HTMLFormElement) || !f.matches(AYO_PUBLIC_FORMS)) return;
    const stop = msg => { e.preventDefault(); e.stopImmediatePropagation(); if (msg && typeof showToast === "function") showToast(msg, "info"); };
    if (f.querySelector(".ayo-hp input")?.value) return stop("");
    if (Date.now() - AYO_LOADED_AT < 2500) return stop("Un instant, puis renvoyez le formulaire.");
    // au plus 5 envois du même formulaire par 10 minutes
    const id = f.id || f.getAttribute("onsubmit") || "form";
    let log = [];
    try { log = JSON.parse(sessionStorage.getItem("ayo_sends") || "{}")[id] || []; } catch (err) {}
    const now = Date.now(); log = log.filter(t => now - t < 600000);
    if (log.length >= 5 && !/auth-/.test(f.id)) return stop("Vous avez déjà envoyé ce formulaire plusieurs fois. Réessayez dans quelques minutes.");
    log.push(now);
    try { const all = JSON.parse(sessionStorage.getItem("ayo_sends") || "{}"); all[id] = log; sessionStorage.setItem("ayo_sends", JSON.stringify(all)); } catch (err) {}
}, true);

/* ---------- Validation des champs ---------- */
function ayoSetAttrs(sel, attrs) {
    document.querySelectorAll(sel).forEach(el => Object.entries(attrs).forEach(([k, v]) => { if (!el.hasAttribute(k)) el.setAttribute(k, v); }));
}
const AYO_PHONE = "[\\+0-9 \\(\\)\\.\\-]{8,20}";
function ayoEnhanceForms() {
    ayoSetAttrs("#su-name, #agenda-name, #contact-name, #checkout-client-name, #rev-author", { minlength: "2", maxlength: "80", autocomplete: "name" });
    ayoSetAttrs("#su-phone, #agenda-phone, #checkout-client-phone", { pattern: AYO_PHONE, title: "Un numéro de téléphone, par exemple +229 01 97 00 00 00", inputmode: "tel", autocomplete: "tel", maxlength: "20" });
    ayoSetAttrs("#acc-phone", { pattern: AYO_PHONE, title: "Un numéro de téléphone, par exemple +229 01 97 00 00 00", inputmode: "tel", maxlength: "20" });
    ayoSetAttrs("#su-email, #auth-email", { maxlength: "120", autocomplete: "email" });
    ayoSetAttrs("#su-pass", { minlength: "8", autocomplete: "new-password", maxlength: "72" });
    ayoSetAttrs("#su-pass2", { minlength: "8", autocomplete: "new-password", maxlength: "72", placeholder: "Retapez le mot de passe" });
    ayoSetAttrs("#contact-email", { maxlength: "120", pattern: "([^\\s@]+@[^\\s@]+\\.[^\\s@]+|[\\+0-9 \\(\\)\\.\\-]{8,20})", title: "Une adresse e-mail ou un numéro WhatsApp" });
    ayoSetAttrs("#contact-msg", { minlength: "10", maxlength: "2000" });
    ayoSetAttrs("#rev-comment", { minlength: "5", maxlength: "500" });
    ayoSetAttrs("#rev-item", { maxlength: "80" });
    ayoSetAttrs("#su-biz-city", { maxlength: "60", autocomplete: "address-level2" });
    // un nom lisible pour les champs qui n'ont qu'un exemple dans la case
    document.querySelectorAll("input[placeholder]:not([aria-label]), textarea[placeholder]:not([aria-label])").forEach(el => {
        if (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) return;
        if (el.closest("label")) return;
        el.setAttribute("aria-label", el.placeholder.replace(/\s*\*$/, "").replace(/^Ex\s*:\s*/i, ""));
    });
    // date de retrait : pas dans le passé
    const d = document.getElementById("checkout-date");
    if (d) {
        const t = new Date(); t.setMinutes(t.getMinutes() - t.getTimezoneOffset());
        const today = t.toISOString().slice(0, 10);
        d.min = today;
        if (!d.value || d.value < today) { const n = new Date(t.getTime() + 864e5).toISOString().slice(0, 10); d.value = n; }
    }
    // case à cocher des conditions à l'inscription
    const su = document.getElementById("auth-signup1");
    if (su && !su.querySelector("#su-terms")) {
        const p = document.createElement("label");
        p.className = "ayo-terms";
        p.innerHTML = `<input type="checkbox" id="su-terms" required> <span>J'accepte les <a href="conditions.html" target="_blank" rel="noopener">conditions générales</a> et la <a href="confidentialite.html" target="_blank" rel="noopener">politique de confidentialité</a>.</span>`;
        const btn = su.querySelector("button[type=submit]");
        btn ? btn.parentNode.insertBefore(p, btn) : su.appendChild(p);
    }
}
// messages d'erreur en français, quelle que soit la langue du navigateur
document.addEventListener("invalid", e => {
    const el = e.target;
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement)) return;
    const v = el.validity; let m = "";
    if (v.valueMissing) m = el.type === "checkbox" ? "Cochez cette case pour continuer." : "Ce champ est obligatoire.";
    else if (v.typeMismatch && el.type === "email") m = "Saisissez une adresse e-mail valide, par exemple nom@exemple.bj.";
    else if (v.patternMismatch) m = el.title || "Le format n'est pas valide.";
    else if (v.tooShort) m = `Au moins ${el.minLength} caractères.`;
    else if (v.rangeUnderflow) m = el.type === "date" ? "Choisissez une date à partir d'aujourd'hui." : `La valeur minimale est ${el.min}.`;
    else if (v.rangeOverflow) m = `La valeur maximale est ${el.max}.`;
    if (m) { el.setCustomValidity(m); el.addEventListener("input", () => el.setCustomValidity(""), { once: true }); el.addEventListener("change", () => el.setCustomValidity(""), { once: true }); }
}, true);

/* ---------- Téléphones de la fiche entreprise (formulaire sans validation du navigateur) ---------- */
if (typeof saveCompany === "function") {
    const _saveCompany_q = saveCompany;
    saveCompany = function (e) {
        for (const id of ["co-phone", "co-wa"]) {
            const el = document.getElementById(id);
            const v = el ? el.value.trim() : "";
            if (v && !new RegExp("^" + AYO_PHONE + "$", "v").test(v)) {
                e && e.preventDefault && e.preventDefault();
                showToast(id === "co-wa" ? "Le numéro WhatsApp n'est pas valide." : "Le numéro de téléphone n'est pas valide.", "info");
                el.focus(); return;
            }
        }
        return _saveCompany_q.apply(this, arguments);
    };
}

/* ---------- Le bloc « Paiement en ligne » se met à jour quand on ouvre l'onglet ---------- */
if (typeof switchBoTab === "function") {
    const _switchBoTab_q = switchBoTab;
    switchBoTab = function (tab) {
        const r = _switchBoTab_q.apply(this, arguments);
        if (tab === "payments" && typeof renderPayOnline === "function") { try { Promise.resolve(renderPayOnline()).then(ayoRenderRealGateways); } catch (e) {} }
        return r;
    };
}

/* ---------- Compte réel : n'afficher que les moyens de paiement vraiment branchés ---------- */
function ayoRenderRealGateways() {
    const box = document.getElementById("bo-pay-gateways");
    if (!box || !String(appState.activeWorkspace || "").startsWith("acc:")) return;
    const online = typeof CLOUD !== "undefined" && CLOUD.payStatus && CLOUD.payStatus.active;
    const row = (name, on, note) => `<div class="flex items-start justify-between gap-3 text-xs"><span><strong class="block text-darkChoc">${name}</strong><span class="text-cocoaSoft">${note}</span></span><span class="shrink-0 font-extrabold ${on ? "text-sage" : "text-caramel"}">${on ? "Actif" : "Pas encore activé"}</span></div>`;
    box.innerHTML = `<div class="p-3 rounded-2xl bg-vanilla border border-beech/30 space-y-3">
        ${row("Mobile Money ou carte (FedaPay)", online, online ? "MTN MoMo, Moov Money et cartes, sur votre compte FedaPay." : "Ajoutez votre clé FedaPay ci-dessus pour l'activer.")}
        ${row("Paiement à la livraison ou au retrait", true, "Toujours proposé à vos clients.")}
        <p class="text-[11px] text-cocoaSoft">Bientôt : KKiaPay, Stripe et PayPal. Ils ne sont pas encore proposés à vos clients.</p>
    </div>`;
    const demoNote = [...box.parentElement.querySelectorAll("p")].find(p => /servent à la démonstration/.test(p.textContent));
    if (demoNote) demoNote.classList.add("hidden");
    try { renderBoPageHeader("payments"); } catch (e) {}
}
if (typeof renderPayments === "function") {
    const _renderPayments_q = renderPayments;
    renderPayments = function () { const r = _renderPayments_q.apply(this, arguments); ayoRenderRealGateways(); return r; };
}

/* ---------- Appel à l'action collant sur téléphone (accueil, visiteur non connecté) ---------- */
function ayoStickyCta() {
    if (typeof APP_MODE !== "undefined" && APP_MODE === "shop") return; // jamais dans la boutique d'un commerçant
    const home = document.getElementById("view-pro");
    if (!home || !document.body.contains(home) || document.getElementById("ayo-sticky-cta")) return;
    const bar = document.createElement("div");
    bar.id = "ayo-sticky-cta";
    bar.innerHTML = `<button type="button" onclick="startSignup()">Créer ma boutique gratuitement</button>`;
    document.body.appendChild(bar);
    const hero = home.querySelector(".v2-actions");
    const end = home.querySelector(".v2-end");
    let heroVisible = true, endVisible = false;
    const update = () => {
        const show = !home.classList.contains("hidden") && !(typeof appState !== "undefined" && appState.isAdminAuthenticated) && !heroVisible && !endVisible && !document.getElementById("ayo-consent");
        bar.classList.toggle("is-on", show);
    };
    if ("IntersectionObserver" in window) {
        const io = new IntersectionObserver(es => { es.forEach(x => { if (x.target === hero) heroVisible = x.isIntersecting; else endVisible = x.isIntersecting; }); update(); });
        if (hero) io.observe(hero); if (end) io.observe(end);
    }
    new MutationObserver(update).observe(home, { attributes: true, attributeFilter: ["class"] });
    new MutationObserver(update).observe(document.body, { childList: true });
}

/* ---------- Démarrage ---------- */
function ayoQualityInit() {
    try { ayoAddHoneypots(); ayoEnhanceForms(); ayoStickyCta(); } catch (e) {}
    if (!ayoConsent()) setTimeout(ayoOpenConsent, 900); else ayoTrackView();
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ayoQualityInit); else ayoQualityInit();
// compter aussi l'arrivée dans l'espace entreprise après connexion
if (typeof switchView === "function") {
    const _switchView_q = switchView;
    switchView = function () { const r = _switchView_q.apply(this, arguments); try { setTimeout(ayoTrackView, 300); } catch (e) {} return r; };
}
