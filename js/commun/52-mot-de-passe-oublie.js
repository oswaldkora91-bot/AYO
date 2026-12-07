// AYO — MOT DE PASSE OUBLIÉ (comptes entreprise en ligne)
// 1. « Mot de passe oublié ? » sous le formulaire de connexion : Supabase envoie un lien par e-mail.
//    Le lien ne sert qu'une fois et expire (1 heure par défaut, réglable dans Supabase › Authentication).
// 2. Au retour par ce lien, on demande le nouveau mot de passe avant toute autre chose.
// Le message affiché est le même que le compte existe ou non : impossible de deviner les e-mails inscrits.
(function () {
    const h = location.hash || "";
    const RECOVERY_IN_URL = /type=recovery/.test(h);
    const LINK_ERROR = /error_code=otp_expired|error=access_denied/.test(h);
    let cooldownUntil = 0;

    const css = `
    .ayo-pw{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:1rem;background:rgba(20,16,14,.55)}
    .ayo-pw[hidden]{display:none}
    .ayo-pw-card{width:100%;max-width:26rem;background:#fff;color:#231712;border-radius:1.1rem;padding:1.4rem;box-shadow:0 20px 60px rgba(0,0,0,.25);font-size:.85rem;line-height:1.5}
    .ayo-pw-card h2{font-size:1.15rem;font-weight:800;margin:0 0 .35rem}
    .ayo-pw-card p{margin:0 0 .8rem;color:#5b4a40}
    .ayo-pw-card label{display:block;font-weight:700;font-size:.75rem;margin:.6rem 0 .25rem}
    .ayo-pw-card input{width:100%;box-sizing:border-box;padding:.65rem .8rem;border:1px solid #cdbfb2;border-radius:.7rem;font-size:.85rem}
    .ayo-pw-card .row{display:flex;gap:.5rem;justify-content:flex-end;margin-top:1rem;flex-wrap:wrap}
    .ayo-pw-card button{min-height:42px;padding:.55rem 1rem;border-radius:.7rem;font-weight:800;font-size:.8rem;cursor:pointer;border:1px solid #cdbfb2;background:#fff;color:#231712}
    .ayo-pw-card button.main{background:#231712;color:#fff;border-color:#231712}
    .ayo-pw-card button:disabled{opacity:.6;cursor:wait}
    .ayo-pw-msg{font-weight:700;font-size:.78rem;margin-top:.6rem}
    .ayo-pw-msg.ok{color:#1f6b3a}.ayo-pw-msg.bad{color:#b42318}
    .ayo-forgot{background:none;border:0;padding:.2rem 0;font-size:.72rem;font-weight:800;color:#9a5b2e;text-decoration:underline;cursor:pointer;min-height:32px}`;
    const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

    function dialog(id, html) {
        let d = document.getElementById(id);
        if (!d) { d = document.createElement("div"); d.id = id; d.className = "ayo-pw"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); document.body.appendChild(d); }
        d.innerHTML = `<div class="ayo-pw-card">${html}</div>`;
        d.hidden = false;
        setTimeout(() => d.querySelector("input")?.focus(), 30);
        return d;
    }
    const msg = (d, text, ok) => { const m = d.querySelector(".ayo-pw-msg"); m.textContent = text; m.className = "ayo-pw-msg " + (ok ? "ok" : "bad"); };
    const back = () => location.origin + location.pathname;

    // ---- 1. Demander le lien ----
    function openForgot(prefill) {
        const d = dialog("ayo-pw-forgot", `
          <h2 id="ayo-pw-t1">Mot de passe oublié</h2>
          <p>Indiquez l'e-mail de votre compte entreprise. Nous vous envoyons un lien pour choisir un nouveau mot de passe.</p>
          <form novalidate>
            <label for="ayo-pw-email">E-mail du compte</label>
            <input id="ayo-pw-email" type="email" autocomplete="username" required maxlength="160" placeholder="vous@entreprise.bj">
            <div class="ayo-pw-msg" role="status"></div>
            <div class="row"><button type="button" data-close>Annuler</button><button type="submit" class="main">Envoyer le lien</button></div>
          </form>`);
        d.setAttribute("aria-labelledby", "ayo-pw-t1");
        const input = d.querySelector("#ayo-pw-email"); input.value = prefill || "";
        d.querySelector("[data-close]").onclick = () => { d.hidden = true; };
        d.querySelector("form").onsubmit = async (e) => {
            e.preventDefault();
            const email = input.value.trim().toLowerCase();
            if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) { msg(d, "Entrez une adresse e-mail valide.", false); return; }
            if (Date.now() < cooldownUntil) { msg(d, `Patientez ${Math.ceil((cooldownUntil - Date.now()) / 1000)} s avant de demander un nouveau lien.`, false); return; }
            if (typeof cloudOn !== "function" || !cloudOn()) { msg(d, "Connexion au serveur AYO impossible. Vérifiez internet puis réessayez.", false); return; }
            const btn = d.querySelector("button.main"); btn.disabled = true;
            let error = null;
            try { ({ error } = await CLOUD.sb.auth.resetPasswordForEmail(email, { redirectTo: back() })); } catch (err) { error = err; }
            btn.disabled = false;
            cooldownUntil = Date.now() + 60000;
            if (error && /rate|too many|limit|seconds/i.test(error.message || "")) { msg(d, "Trop de demandes pour le moment. Réessayez dans quelques minutes.", false); return; }
            if (error && /fetch|network|load failed/i.test(error.message || "")) { msg(d, "Connexion au serveur AYO impossible. Vérifiez internet puis réessayez.", false); return; }
            // même réponse que le compte existe ou non
            msg(d, "Si un compte existe pour cette adresse, un e-mail vient de partir. Le lien est valable 1 heure et ne sert qu'une fois. Pensez à regarder les courriers indésirables.", true);
        };
    }
    window.ayoOpenForgot = openForgot;

    // ---- 2. Choisir le nouveau mot de passe ----
    let recoveryShown = false;
    function openNewPassword() {
        if (recoveryShown) return; recoveryShown = true;
        if (typeof closeAuthScreen === "function") try { closeAuthScreen(); } catch (e) {}
        const d = dialog("ayo-pw-new", `
          <h2 id="ayo-pw-t2">Choisissez un nouveau mot de passe</h2>
          <p>Au moins 8 caractères, avec des lettres et des chiffres.</p>
          <form novalidate>
            <input type="email" autocomplete="username" hidden aria-hidden="true" tabindex="-1">
            <label for="ayo-pw-p1">Nouveau mot de passe</label>
            <input id="ayo-pw-p1" type="password" autocomplete="new-password" required minlength="8" maxlength="72">
            <label for="ayo-pw-p2">Confirmez le mot de passe</label>
            <input id="ayo-pw-p2" type="password" autocomplete="new-password" required minlength="8" maxlength="72">
            <div class="ayo-pw-msg" role="status"></div>
            <div class="row"><button type="button" data-cancel>Annuler</button><button type="submit" class="main">Enregistrer le mot de passe</button></div>
          </form>`);
        d.setAttribute("aria-labelledby", "ayo-pw-t2");
        d.querySelector("[data-cancel]").onclick = async () => {
            try { await CLOUD.sb.auth.signOut(); } catch (e) {}
            d.hidden = true; recoveryShown = false;
            if (typeof showToast === "function") showToast("Mot de passe inchangé. Vous pouvez demander un nouveau lien quand vous voulez.", "info");
        };
        d.querySelector("form").onsubmit = async (e) => {
            e.preventDefault();
            const p1 = d.querySelector("#ayo-pw-p1").value, p2 = d.querySelector("#ayo-pw-p2").value;
            if (p1.length < 8 || !/[A-Za-z]/.test(p1) || !/\d/.test(p1)) { msg(d, "Le mot de passe doit faire au moins 8 caractères, avec des lettres et des chiffres.", false); return; }
            if (p1 !== p2) { msg(d, "Les deux mots de passe ne sont pas identiques.", false); return; }
            const btn = d.querySelector("button.main"); btn.disabled = true;
            let error = null;
            try { ({ error } = await CLOUD.sb.auth.updateUser({ password: p1 })); } catch (err) { error = err; }
            btn.disabled = false;
            if (error) {
                const m = String(error.message || "");
                msg(d, /session|expired|jwt|token/i.test(m) ? "Ce lien a expiré. Demandez-en un nouveau depuis « Mot de passe oublié ? »."
                    : /weak|pwned|leaked|known/i.test(m) ? "Ce mot de passe est trop connu (il circule après des fuites de données). Choisissez-en un autre."
                    : /different|same/i.test(m) ? "Choisissez un mot de passe différent de l'ancien."
                    : "Le mot de passe n'a pas pu être changé. Réessayez.", false);
                return;
            }
            // les autres appareils encore connectés sont déconnectés
            try { await CLOUD.sb.auth.signOut({ scope: "others" }); } catch (err) {}
            msg(d, "Mot de passe changé. Vous pouvez maintenant vous connecter avec le nouveau.", true);
            setTimeout(async () => {
                d.hidden = true; recoveryShown = false;
                try { await CLOUD.sb.auth.signOut(); } catch (err) {}
                if (typeof openAuthScreen === "function") openAuthScreen("login");
            }, 1600);
        };
    }

    function linkExpired() {
        const d = dialog("ayo-pw-expired", `
          <h2>Lien expiré ou déjà utilisé</h2>
          <p>Pour votre sécurité, un lien de réinitialisation ne sert qu'une fois et expire au bout d'une heure. Demandez-en un nouveau.</p>
          <div class="ayo-pw-msg"></div>
          <div class="row"><button type="button" data-close>Fermer</button><button type="button" class="main" data-new>Demander un nouveau lien</button></div>`);
        d.querySelector("[data-close]").onclick = () => { d.hidden = true; };
        d.querySelector("[data-new]").onclick = () => { d.hidden = true; openForgot(""); };
        try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
    }

    function addLink() {
        const form = document.getElementById("auth-login");
        if (!form || form.querySelector(".ayo-forgot")) return;
        const b = document.createElement("button");
        b.type = "button"; b.className = "ayo-forgot"; b.textContent = "Mot de passe oublié ?";
        b.onclick = () => openForgot(document.getElementById("auth-email")?.value.trim() || "");
        const err = document.getElementById("auth-error-login");
        form.insertBefore(b, err || form.querySelector('button[type="submit"]'));
    }

    function start() {
        addLink();
        if (LINK_ERROR) linkExpired();
        if (typeof CLOUD !== "undefined" && CLOUD.sb) {
            CLOUD.sb.auth.onAuthStateChange((event) => { if (event === "PASSWORD_RECOVERY") openNewPassword(); });
            if (RECOVERY_IN_URL) CLOUD.sb.auth.getSession().then(({ data }) => { if (data && data.session) openNewPassword(); });
        }
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
