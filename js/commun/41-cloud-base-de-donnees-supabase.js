// AYO — CLOUD : base de données Supabase
// ==================== CLOUD : base de données Supabase ====================
// Comptes entreprise, données de chaque entreprise, vitrine publique et commandes en ligne.
// Sans connexion (ou si Supabase est injoignable), le site continue de fonctionner sur l'appareil.
const PUBLIC_KEYS = ["tenant", "activeFormat", "builtinCatalog", "catalog", "customProducts", "campaigns", "reviews", "brandIdentity", "gateways", "podiumPastryId", "company"];
const CLOUD = { sb: null, user: null, wsId: null, slug: null, ready: false, saveTimer: 0, pollTimer: 0, shopSlug: null };

function cloudInit() {
    try {
        if (window.supabase && window.supabase.createClient) {
            CLOUD.sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, storageKey: "ayo-auth", autoRefreshToken: true } });
        }
    } catch (e) { CLOUD.sb = null; }
}
cloudInit();
const cloudOn = () => !!CLOUD.sb;
const isDemoEmail = email => (typeof DEMO_ACCOUNTS !== "undefined") && DEMO_ACCOUNTS.some(a => a.email === email);

function publicState() {
    const out = {};
    PUBLIC_KEYS.forEach(k => { out[k] = appState[k]; });
    return JSON.parse(JSON.stringify(out));
}
function accFromUser(user) {
    const m = user.user_metadata || {};
    return { type: "business", name: m.name || user.email, email: user.email, phone: m.phone || "", twoFA: !!m.twoFA, cloud: true, createdAt: user.created_at, business: m.business || {} };
}
function rememberCloudAccount(acc) {
    appState.accounts = (appState.accounts || []).filter(a => !(a.email === acc.email && a.type === "business"));
    appState.accounts.unshift(acc);
}

// ---- Connexion : d'abord Supabase, sinon les comptes enregistrés sur l'appareil ----
const _localSubmitLogin = submitLogin;
submitLogin = async function (e) {
    const email = document.getElementById("auth-email").value.trim().toLowerCase();
    const pass = document.getElementById("auth-password").value;
    if (!cloudOn() || authAccountType !== "business" || isDemoEmail(email)) return _localSubmitLogin(e);
    e.preventDefault();
    setAuthError("login", "");
    const btn = e.target.querySelector('button[type="submit"]');
    if (btn) btn.disabled = true;
    const { data, error } = await CLOUD.sb.auth.signInWithPassword({ email, password: pass });
    if (btn) btn.disabled = false;
    if (!error && data.user) {
        const acc = accFromUser(data.user);
        if (acc.twoFA) { await startEmailCode(acc, data.user); return; }
        CLOUD.user = data.user;
        rememberCloudAccount(acc);
        completeLogin(acc);
        return;
    }
    if (error && /fetch|network|load failed/i.test(error.message || "")) { setAuthError("login", "Connexion impossible au serveur AYO. Vérifiez internet ; si vous êtes dans l'aperçu Claude, ouvrez plutôt le site en ligne ou le fichier index.html."); return; }
    if (error && /confirm/i.test(error.message)) { setAuthError("login", "Confirmez d'abord votre adresse e-mail : ouvrez le lien reçu, puis reconnectez-vous."); return; }
    // Une vraie connexion pour tout le monde : quand la base répond, plus de repli sur des comptes
    // gardés dans le navigateur (seul le compte de démonstration reste local).
    if (error && /rate|too many|limit/i.test(error.message || "")) { setAuthError("login", "Trop d'essais de connexion. Patientez quelques minutes, ou utilisez « Mot de passe oublié ? »."); return; }
    setAuthError("login", "E-mail ou mot de passe incorrect. Vous pouvez utiliser « Mot de passe oublié ? ».");
};

// ---- Code de connexion par e-mail (double authentification des comptes en ligne) ----
// Le mot de passe est vérifié d'abord ; on ferme aussitôt cette session et on n'en ouvre une
// qu'avec le code à 6 chiffres envoyé par Supabase à l'adresse du compte.
let emailCodeFor = null;
async function startEmailCode(acc, user) {
    await CLOUD.sb.auth.signOut().catch(() => {});
    emailCodeFor = { acc, email: user.email };
    loginCandidate = acc;
    document.getElementById("auth-login").classList.add("hidden");
    document.getElementById("auth-mode-tabs").classList.add("hidden");
    document.getElementById("auth-step2").classList.remove("hidden");
    document.getElementById("auth-title").textContent = "Vérification";
    await sendEmailCode();
}
async function sendEmailCode() {
    if (!emailCodeFor) return;
    document.getElementById("sms-sim").classList.add("hidden");
    const [u, d] = emailCodeFor.email.split("@");
    document.getElementById("auth-otp-dest").textContent = `Code à 6 chiffres envoyé par e-mail à ${u.slice(0, 2)}•••@${d}.`;
    document.querySelectorAll(".otp-box").forEach(b => { b.value = ""; });
    setAuthError(2, "");
    const { error } = await CLOUD.sb.auth.signInWithOtp({ email: emailCodeFor.email, options: { shouldCreateUser: false } });
    if (error) { setAuthError(2, /rate|seconds|security/i.test(error.message) ? "Patientez une minute avant de redemander un code." : "Envoi du code impossible pour le moment. Réessayez."); }
    current2faOtp = "email";
    authGuard.otpExpires = Date.now() + 10 * 60 * 1000;
    authGuard.otpTriesLeft = OTP_MAX_TRIES;
    authGuard.resendAt = Date.now() + 60 * 1000;
    clearInterval(authGuard.timer);
    authGuard.timer = setInterval(tickOtpTimer, 500);
    tickOtpTimer();
    setTimeout(() => document.querySelector(".otp-box")?.focus(), 50);
}
const _resendOtp_mail = resendOtp;
resendOtp = function () {
    if (!emailCodeFor) return _resendOtp_mail();
    if (Date.now() < authGuard.resendAt) return;
    sendEmailCode().then(() => showToast("Nouveau code envoyé par e-mail.", "success"));
};
const _submitAuthStep2_mail = submitAuthStep2;
submitAuthStep2 = async function (e) {
    if (!emailCodeFor) return _submitAuthStep2_mail(e);
    e.preventDefault();
    const code = Array.from(document.querySelectorAll(".otp-box")).map(b => b.value).join("");
    if (code.length !== 6) return;
    if (!current2faOtp) { setAuthError(2, "Code expiré : cliquez sur « Renvoyer le code »."); return; }
    const { data, error } = await CLOUD.sb.auth.verifyOtp({ email: emailCodeFor.email, token: code, type: "email" });
    if (error || !data || !data.user) {
        authGuard.otpTriesLeft -= 1;
        document.querySelectorAll(".otp-box").forEach(b => { b.value = ""; });
        document.querySelector(".otp-box")?.focus();
        if (authGuard.otpTriesLeft <= 0) { emailCodeFor = null; showAuthMode("login"); setAuthError("login", "Trop de codes erronés : reconnectez-vous."); return; }
        setAuthError(2, `Code incorrect ou expiré. Essais restants : ${authGuard.otpTriesLeft}. Vous pouvez aussi demander un nouveau code.`);
        tickOtpTimer();
        return;
    }
    clearInterval(authGuard.timer);
    const acc = accFromUser(data.user);
    emailCodeFor = null;
    CLOUD.user = data.user;
    rememberCloudAccount(acc);
    completeLogin(acc);
};
const _showAuthMode_mail = showAuthMode;
showAuthMode = function (mode) { if (mode !== 2) emailCodeFor = null; return _showAuthMode_mail.apply(this, arguments); };
// Activer / couper le code depuis « Mon compte »
const _saveProfile_mail = saveProfile;
saveProfile = function (e) {
    const r = _saveProfile_mail.apply(this, arguments);
    const acc = currentAccount && currentAccount();
    if (cloudOn() && CLOUD.user && acc && acc.cloud) CLOUD.sb.auth.updateUser({ data: { twoFA: !!acc.twoFA } }).then(({ error }) => { if (error) showToast("Option du code de connexion non enregistrée en ligne. Réessayez.", "info"); });
    return r;
};

// ---- Création de compte ----
const _localSignup2 = submitSignupStep2;
submitSignupStep2 = async function (e) {
    if (!cloudOn() || !pendingSignup) return _localSignup2(e);
    e.preventDefault();
    const bizName = document.getElementById("su-biz-name").value.trim();
    const city = document.getElementById("su-biz-city").value.trim();
    if (!bizName || !city) { setAuthError("su2", "Indiquez le nom et la ville de l'entreprise."); return; }
    const business = { name: bizName, city, specialty: document.getElementById("su-biz-spec").value, format: parseInt(document.querySelector('input[name="su-format"]:checked')?.value || "1", 10) };
    const p = pendingSignup;
    const btn = e.target.querySelector('button[type="submit"]');
    if (btn) btn.disabled = true;
    const { data, error } = await CLOUD.sb.auth.signUp({
        email: p.email, password: p.pass,
        options: { data: { app: "ayo", name: p.name, phone: p.phone, business, twoFA: !!p.twoFA }, emailRedirectTo: location.origin + location.pathname }
    });
    if (btn) btn.disabled = false;
    if (error) {
        setAuthError("su2", /registered|exists/i.test(error.message) ? "Un compte existe déjà avec cet e-mail. Connectez-vous." : `Création impossible : ${error.message}`);
        return;
    }
    if (data.session && data.user) {
        CLOUD.user = data.user;
        await _localSignup2(e); // crée l'espace et ouvre la session
        const acc = (appState.accounts || []).find(a => a.email === p.email);
        if (acc) { delete acc.salt; delete acc.hash; acc.cloud = true; }
        return;
    }
    // Confirmation par e-mail demandée par Supabase
    pendingSignup = null;
    showAuthMode("login");
    document.getElementById("auth-email").value = p.email;
    setAuthError("login", "Compte créé. Ouvrez l'e-mail de confirmation que nous venons d'envoyer, puis connectez-vous ici.");
};

// ---- Après l'ouverture de session : récupérer l'espace depuis la base ----
const _completeLogin = completeLogin;
completeLogin = function (acc, isNew = false, ...rest) {
    const r = _completeLogin(acc, isNew, ...rest);
    if (cloudOn() && acc && acc.type === "business" && !acc.demo && !isDemoEmail(acc.email)) cloudAfterLogin(acc, isNew);
    return r;
};
async function cloudAfterLogin(acc, isNew) {
    if (!CLOUD.user) {
        const { data } = await CLOUD.sb.auth.getUser();
        CLOUD.user = data && data.user && data.user.email === acc.email ? data.user : null;
    }
    if (!CLOUD.user) return; // compte uniquement sur l'appareil
    CLOUD.ready = false; CLOUD.adminRev = 0;
    const { data: row, error } = await CLOUD.sb.from("workspaces").select("id, slug, state, admin_rev, updated_at").eq("owner", CLOUD.user.id).maybeSingle();
    if (error) { showToast("Base de données injoignable : vos changements restent sur cet appareil.", "info"); return; }
    if (row) {
        CLOUD.wsId = row.id; CLOUD.slug = row.slug;
        CLOUD.adminRev = Number(row.admin_rev) || 0;
        if (row.state && Object.keys(row.state).length && !isNew) {
            WS_KEYS.forEach(k => { if (k in row.state) appState[k] = row.state[k]; });
            try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...appState, isAdminAuthenticated: false })); } catch (e) {}
            renderAll(); renderBackOfficeAll();
            if (typeof currentBoTab !== "undefined" && currentBoTab) switchBoTab(currentBoTab);
        }
        CLOUD.syncedAt = row.updated_at || null;
        CLOUD.base = syncSnapshot(pickWorkspace(appState));
    }
    CLOUD.ready = true;
    await cloudPush();
    await cloudSyncOrders(true);
    clearInterval(CLOUD.pollTimer);
    CLOUD.pollTimer = setInterval(() => { if (appState.isAdminAuthenticated && !document.hidden) { cloudAdminCheck(); cloudSyncOrders(false); } }, 30000);
}

// ---- Sauvegarde : chaque changement part aussi dans la base (regroupé toutes les 1,5 s) ----
const _saveAppState = saveAppState;
saveAppState = function () {
    _saveAppState();
    if (cloudOn() && CLOUD.user && CLOUD.ready && appState.isAdminAuthenticated && String(appState.activeWorkspace || "").startsWith("acc:")) {
        clearTimeout(CLOUD.saveTimer);
        CLOUD.saveTimer = setTimeout(cloudPush, 1500);
    }
};
// ---- Modifications faites par l'équipe AYO (page administrateur) à la demande de l'entreprise ----
const ADMIN_FIELD_PATH = { name: ["tenant", "name"], city: ["tenant", "city"], specialty: ["tenant", "specialty"], ifu: ["billing", "ifu"], rccm: ["billing", "rccm"], address: ["billing", "address"], phone: ["company", "phone"], whatsapp: ["company", "whatsapp"], email: ["company", "email"] };
async function cloudAdminCheck() {
    if (!CLOUD.user || !CLOUD.wsId) return false;
    const { data, error } = await CLOUD.sb.from("workspaces").select("admin_rev, admin_patch").eq("id", CLOUD.wsId).maybeSingle();
    if (error || !data) return false;
    const rev = Number(data.admin_rev) || 0;
    if (rev <= (CLOUD.adminRev || 0)) return false;
    const patch = data.admin_patch || {}, since = CLOUD.adminRev || 0;
    Object.keys(patch).forEach(k => {
        const path = ADMIN_FIELD_PATH[k], e = patch[k]; if (!path || !e || typeof e !== "object" || !(Number(e.rev) > since)) return;
        if (!appState[path[0]] || typeof appState[path[0]] !== "object") appState[path[0]] = {};
        appState[path[0]][path[1]] = String(e.v ?? "");
    });
    CLOUD.adminRev = rev;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...appState, isAdminAuthenticated: false })); } catch (e) {}
    try { renderAll(); renderBackOfficeAll(); if (typeof currentBoTab !== "undefined" && currentBoTab) switchBoTab(currentBoTab); } catch (e) {}
    showToast("L'équipe AYO a mis à jour vos informations à votre demande.", "success");
    return true;
}
// ---- Plusieurs appareils : chaque sauvegarde vérifie qu'un autre appareil n'a pas écrit entre-temps ----
// CLOUD.base garde l'état (par rubrique) de la dernière synchronisation ; une rubrique modifiée ici
// depuis ce moment l'emporte, les autres rubriques prennent la version la plus récente en ligne.
function syncSnapshot(state) { const o = {}; Object.keys(state || {}).forEach(k => { o[k] = JSON.stringify(state[k] ?? null); }); return o; }
async function syncMerge(base, user, ws) {
    if (!CLOUD.wsId || !CLOUD.syncedAt || !CLOUD.base) return base;
    const { data: remote, error } = await CLOUD.sb.from("workspaces").select("state, updated_at").eq("id", CLOUD.wsId).maybeSingle();
    if (error || !remote || !remote.state || remote.updated_at === CLOUD.syncedAt) return base;
    const local = base.state, merged = { ...remote.state };
    const dirty = Object.keys(local).filter(k => JSON.stringify(local[k] ?? null) !== CLOUD.base[k]);
    dirty.forEach(k => { merged[k] = local[k]; });
    const stillHere = CLOUD.user === user && appState.isAdminAuthenticated && appState.activeWorkspace === ws;
    if (stillHere) {
        WS_KEYS.forEach(k => { if (!dirty.includes(k) && k in remote.state) appState[k] = JSON.parse(JSON.stringify(remote.state[k])); });
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...appState, isAdminAuthenticated: false })); } catch (e) {}
        try { renderAll(); renderBackOfficeAll(); if (typeof currentBoTab !== "undefined" && currentBoTab) switchBoTab(currentBoTab); } catch (e) {}
        showToast("Des changements faits sur un autre appareil ont été récupérés.", "info");
    }
    const pub = {}; PUBLIC_KEYS.forEach(k => { pub[k] = k in merged ? merged[k] : base.public_state[k]; });
    return { ...base, state: merged, public_state: pub, name: (merged.tenant && merged.tenant.name) || base.name };
}

async function cloudPush() {
    if (!CLOUD.user || !CLOUD.ready) return;
    // On ne sauvegarde que l'espace de l'entreprise connectée, jamais la démonstration
    if (!appState.isAdminAuthenticated || !String(appState.activeWorkspace || "").startsWith("acc:")) return;
    const user = CLOUD.user;
    // Photo de l'espace prise tout de suite : pendant l'attente réseau, une déconnexion
    // remet la démonstration à l'écran et ne doit pas être envoyée à la place des vraies données
    const snap = () => ({ base: { owner: user.id, name: appState.tenant?.name || "", state: pickWorkspace(appState), public_state: publicState() }, slug: CLOUD.slug || siteSlug() });
    let { base, slug } = snap();
    const ws = appState.activeWorkspace;
    await cloudAdminCheck();
    if (CLOUD.user === user && appState.isAdminAuthenticated && appState.activeWorkspace === ws) ({ base, slug } = snap());
    base = await syncMerge(base, user, ws);
    const baseSlug = slug;
    for (let attempt = 0; attempt < 3; attempt++) {
        const { data, error } = await CLOUD.sb.from("workspaces").upsert({ ...base, slug }, { onConflict: "owner" }).select("id, slug, updated_at").single();
        if (!error && data) {
            CLOUD.wsId = data.id; CLOUD.slug = data.slug;
            if (CLOUD.user === user) { CLOUD.syncedAt = data.updated_at || null; CLOUD.base = syncSnapshot(base.state); }
            return true;
        }
        if (error.code === "23505" && /slug/.test(error.message + error.details)) { slug = `${baseSlug}-${user.id.slice(0, 4 + attempt)}`; continue; }
        console.warn("Sauvegarde en ligne impossible", error);
        return false;
    }
    return false;
}

// ---- Commandes reçues en ligne ----
async function cloudSyncOrders(silent) {
    if (!CLOUD.user || !CLOUD.wsId) return;
    const { data, error } = await CLOUD.sb.from("orders").select("ref, payload, status, created_at, pay_status, pay_amount").eq("workspace_id", CLOUD.wsId).order("created_at", { ascending: false }).limit(300);
    if (error || !data) return;
    const known = new Set(appState.orders.map(o => o.ref));
    let added = 0, changed = false;
    data.slice().reverse().forEach(r => {
        const local = appState.orders.find(o => o.ref === r.ref);
        if (!known.has(r.ref)) {
            appState.orders.unshift({ ...r.payload, ref: r.ref, status: r.status, online: true, payStatus: r.pay_status || null });
            added++;
        } else if (local && local.online) {
            if (local.status !== r.status) { local.status = r.status; changed = true; }
            if ((local.payStatus || null) !== (r.pay_status || null)) { local.payStatus = r.pay_status || null; changed = true; if (r.pay_status === "payé" && !silent) showToast(`Paiement reçu pour ${r.ref} (${formatFcfaOnly(Number(r.pay_amount) || local.amountFcfa)}).`, "success"); }
        }
    });
    // paiements en attente : on redemande l'état à FedaPay (3 au plus à chaque passage)
    data.filter(r => r.pay_status === "en attente" && Date.now() - new Date(r.created_at).getTime() < 3 * 864e5).slice(0, 3)
        .forEach(r => payCall({ action: "check", slug: CLOUD.slug, ref: r.ref }).then(x => { if (x.pay_status && x.pay_status !== "en attente") setTimeout(() => cloudSyncOrders(false), 500); }).catch(() => {}));
    if (added || changed) {
        saveAppState();
        renderBackOfficeAll();
        if (added && !silent) showToast(`${added} nouvelle${added > 1 ? "s" : ""} commande${added > 1 ? "s" : ""} en ligne.`, "success");
    }
}
const _updateBoOrderStatus = updateBoOrderStatus;
updateBoOrderStatus = function (idx, status) {
    const o = appState.orders[idx];
    _updateBoOrderStatus(idx, status);
    if (cloudOn() && CLOUD.user && CLOUD.wsId && o) CLOUD.sb.from("orders").update({ status }).eq("workspace_id", CLOUD.wsId).eq("ref", o.ref).then(() => {});
};

// ---- Déconnexion ----
const _logoutAdmin = logoutAdmin;
logoutAdmin = function () {
    clearInterval(CLOUD.pollTimer); clearTimeout(CLOUD.saveTimer);
    if (CLOUD.user && CLOUD.ready) cloudPush();
    if (cloudOn()) CLOUD.sb.auth.signOut().catch(() => {});
    CLOUD.user = null; CLOUD.wsId = null; CLOUD.slug = null; CLOUD.ready = false; CLOUD.syncedAt = null; CLOUD.base = null;
    return _logoutAdmin();
};

// ---- Le lien de la boutique suit l'adresse enregistrée en ligne ----
const _siteSlug = siteSlug;
siteSlug = function () { return CLOUD.slug && appState.isAdminAuthenticated ? CLOUD.slug : _siteSlug(); };

// ---- Vitrine publique : charger la boutique depuis la base ----
async function cloudLoadShop(slug) {
    if (!cloudOn() || !slug) return false;
    const { data, error } = await CLOUD.sb.rpc("get_shop", { p_slug: slug });
    if (error || !data || !data.public) return false;
    const id = `shop:${data.slug}`;
    const ws = { ...blankWorkspace({ business: {} }), ...data.public, orders: [], stocks: [], invoices: [], notifications: [], cart: [] };
    if (appState.activeWorkspace === id) { Object.assign(appState, JSON.parse(JSON.stringify(ws))); }
    else { appState.workspaces = appState.workspaces || {}; appState.workspaces[id] = ws; switchWorkspace(id); }
    CLOUD.shopSlug = data.slug;
    return true;
}

// ---- Commande passée en boutique : envoyée à l'entreprise ----
const _submitCheckoutPayment = submitCheckoutPayment;
submitCheckoutPayment = function (e) {
    const before = appState.orders[0]?.ref;
    // la taille choisie et le code promo permettent au serveur de recalculer le prix exact
    const lines = appState.cart.map(i => ({ pastryId: i.pastryId, qty: i.qty, size: parseInt(String(i.key || "").split("-")[1], 10) || 0, ingredientIdx: i.ingredientIdx }));
    const promoCode = appState.promoApplied ? String(appState.promoCode || "") : "";
    const r = _submitCheckoutPayment(e);
    const o = appState.orders[0];
    if (o && o.ref !== before && cloudOn() && CLOUD.shopSlug) {
        const payload = { ref: o.ref, client: o.client, details: o.details, payment: o.payment, amountFcfa: o.amountFcfa, items: o.items, discount: o.discount, shipping: o.shipping, source: o.source, lines, promoCode, createdAt: new Date().toISOString() };
        const online = String(o.payment || "").startsWith(PAY_ONLINE);
        payReceipt(o, online ? "start" : "cash");
        CLOUD.sb.rpc("place_order", { p_slug: CLOUD.shopSlug, p_order: payload }).then(({ error }) => {
            if (error) {
                // refus du serveur (prix modifié, champ invalide, trop d'envois) : on affiche sa raison
                const why = error.code && /^[a-z_]+$/.test(error.code) && error.message ? error.message.charAt(0).toUpperCase() + error.message.slice(1) + "." : "";
                showToast(why || "Commande enregistrée, mais l'envoi à la boutique a échoué. Réessayez ou contactez la boutique.", "info");
                if (online) payReceipt(o, "error", why ? `La commande n'a pas été acceptée : ${why}` : "La commande n'a pas pu être envoyée : le paiement n'a pas été lancé.");
                return;
            }
            if (online) payStart(o);
        });
    }
    return r;
};
