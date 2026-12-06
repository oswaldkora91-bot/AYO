"""AYO v2 : même application, page d'accueil réécrite et habillage plus humain.
Lit le site construit (/home/claude/site/index.html) et écrit /home/claude/site/v2/."""
import os, re, shutil

import sys
# Usage : python3 make_v2.py [source.html sortie.html]
# Sans argument : site/index.html -> site/v2/index.html (+ boutique.html)
SRC = sys.argv[1] if len(sys.argv) > 2 else "/home/claude/site/index.html"
DEST = sys.argv[2] if len(sys.argv) > 2 else None
OUT = os.path.dirname(DEST) if DEST else "/home/claude/site/v2"
os.makedirs(OUT, exist_ok=True)
s = open(SRC, encoding="utf-8").read()

# ---------- 1. Nouvelle page d'accueil (mêmes identifiants utiles au code : pro-login-slot, pro-logged-box) ----------
SERVICES = [
    ("orders", "clipboard-list", "Commandes", "Chaque commande arrive avec son statut : reçue, en préparation, prête."),
    ("payments", "smartphone", "Paiement Mobile Money et carte", "MTN MoMo, Moov Money et cartes, versés sur votre compte FedaPay."),
    ("gallery", "store", "Votre boutique en ligne", "Une adresse à votre nom, à coller dans WhatsApp, Instagram ou TikTok."),
    ("account", "package", "Carte, stock et achats", "Vos plats et produits, leurs prix, ce qui reste en stock."),
    ("tickets", "calendar-check", "Réservations et devis", "Les demandes pour un anniversaire, un mariage, un repas de groupe."),
    ("notifs", "message-circle", "Messages aux clients", "Le client est prévenu quand sa commande avance."),
    ("campaigns", "share-2", "Partage sur les réseaux", "Une image et un texte prêts à publier, avec votre code promo."),
    ("feedback", "star", "Avis clients", "Les avis de vos clients, que vous publiez sur votre page."),
    ("costs", "calculator", "Coûts et marges", "Ce que vous coûte un plat, ce qu'il vous rapporte."),
]
svc_html = "".join(
    f'''<button type="button" onclick="openProService('{k}')" class="pro-service v2-svc"><i data-lucide="{ic}" aria-hidden="true"></i><span><strong>{t}</strong><span>{d}</span></span></button>'''
    for k, ic, t, d in SERVICES)

HOME = f'''<section id="view-pro" class="hidden v2-home">
  <div class="v2-wrap v2-hero">
    <div class="v2-hero-text">
      <h1>Vos clients commandent en ligne.<br>Vous recevez l'argent sur votre Mobile Money.</h1>
      <p class="v2-lead">AYO met votre restaurant, votre pâtisserie ou votre boutique en ligne en quelques minutes. Vous ajoutez vos produits, vous partagez votre lien, et chaque commande arrive chez vous, déjà payée ou à régler à la livraison.</p>
      <div class="v2-actions">
        <button type="button" onclick="startSignup()" class="v2-btn v2-btn-main">Créer ma boutique gratuitement</button>
        <button type="button" onclick="switchView('client')" class="v2-btn v2-btn-ghost">Voir une boutique d'exemple</button>
      </div>
      <p class="v2-small">Inscription gratuite. Vous voulez juste regarder ? <button type="button" onclick="demoLogin()" class="v2-link">Ouvrez le compte de démonstration</button>.</p>
      <figure class="v2-note" aria-label="Exemple de commandes du jour">
        <figcaption>Samedi, commandes du jour <span>(exemple)</span></figcaption>
        <ul>
          <li><span>10 h 12</span><span>Awa, 2 riz au poisson et 1 bissap</span><b>4 500 F</b><em>payé MoMo</em></li>
          <li><span>10 h 40</span><span>Koffi, gâteau d'anniversaire pour 16 h</span><b>18 000 F</b><em>payé carte</em></li>
          <li><span>11 h 05</span><span>Mireille, 3 glaces vanille</span><b>3 000 F</b><em class="v2-due">à la livraison</em></li>
          <li class="v2-new"><span>11 h 31</span><span>Serge, poulet braisé et alloco</span><b>3 500 F</b><em>payé Moov</em></li>
        </ul>
        <p class="v2-ping" aria-hidden="true"><span></span>Nouvelle commande</p>
      </figure>
    </div>
    <div class="v2-hero-side">
      <div id="pro-login-slot">
        <div class="v2-card">
          <h3>Votre boutique, en deux minutes</h3>
          <p class="v2-muted">Inscription gratuite. Votre boutique est en ligne dès la fin de l'inscription.</p>
          <button type="button" onclick="openAuthScreen('signup')" class="v2-btn v2-btn-main" style="width:100%">Créer mon compte</button>
          <button type="button" onclick="openAuthScreen('login')" class="v2-btn v2-btn-ghost" style="width:100%">Se connecter</button>
        </div>
      </div>
      <div id="pro-logged-box" class="hidden v2-card">
        <p class="v2-ok">Vous êtes connecté</p>
        <h3 id="pro-logged-name">Session entreprise ouverte</h3>
        <p class="v2-muted">Reprenez là où vous en étiez.</p>
        <button type="button" onclick="goToProService('gallery')" class="v2-btn v2-btn-main" style="width:100%">Ouvrir mon espace</button>
        <button type="button" onclick="logoutAdmin()" class="v2-btn v2-btn-ghost" style="width:100%">Se déconnecter</button>
      </div>
    </div>
  </div>

  <div class="v2-band">
    <div class="v2-wrap">
      <h2>De l'inscription à la première commande</h2>
      <ol class="v2-steps v2-reveal">
        <li><b>1</b><h3>Inscrivez votre commerce</h3><p>Le nom, la ville, le type de commerce et votre numéro WhatsApp. Deux minutes.</p></li>
        <li><b>2</b><h3>Ajoutez vos produits</h3><p>Le nom, le prix et une photo prise au téléphone. Vous les changez quand vous voulez.</p></li>
        <li><b>3</b><h3>Partagez votre lien</h3><p>Dans votre statut WhatsApp, votre bio Instagram ou sous vos vidéos TikTok. Les commandes arrivent dans votre espace.</p></li>
      </ol>
    </div>
  </div>

  <div class="v2-wrap v2-services">
    <div class="v2-services-head">
      <h2>Ce que vous trouvez dans votre espace</h2>
      <p class="v2-muted">Touchez une ligne : elle s'ouvre après votre connexion.</p>
    </div>
    <div id="pro-services-grid" class="v2-svc-list v2-reveal">{svc_html}</div>
  </div>

  <div class="v2-wrap v2-trust v2-reveal">
    <div><h3>Votre argent va chez vous</h3><p>Les paiements arrivent sur votre propre compte FedaPay. AYO ne touche jamais l'argent de vos ventes.</p></div>
    <div><h3>Vos clients d'ici et d'ailleurs</h3><p>Prix en francs CFA, en euros ou en dollars, pour la famille qui commande depuis l'étranger.</p></div>
    <div><h3>Votre compte protégé</h3><p>Mot de passe chiffré, et un code par e-mail à chaque connexion si vous le voulez.</p></div>
  </div>

  <div class="v2-wrap v2-end v2-reveal">
    <h2>Ouvrez votre boutique aujourd'hui.</h2>
    <button type="button" onclick="startSignup()" class="v2-btn v2-btn-main">Créer ma boutique gratuitement</button>
  </div>
</section>'''

i = s.index('<section id="view-pro"')
j = s.index("</section>", s.index('id="pro-services-grid"')) + len("</section>")
s = s[:i] + HOME + s[j:]

# ---------- 2. Habillage : couleurs, polices, effets retirés ----------
SCRIPT = '<script>\n(function () {\n  var els = document.querySelectorAll(".v2-reveal");\n  if (!("IntersectionObserver" in window)) { els.forEach(function (e) { e.classList.add("v2-in"); }); return; }\n  var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("v2-in"); io.unobserve(e.target); } }); }, { threshold: 0.2 });\n  els.forEach(function (e) { io.observe(e); });\n})();\n</script>'
FONTS = '<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700;12..96,800&family=Figtree:wght@400;500;600;700&display=swap" rel="stylesheet">'
CSS = r'''<style id="ayo-v2">
:root { --c-vanilla: 245 245 241; --c-vanillaDark: 233 234 227; --c-darkChoc: 30 34 48; --c-cocoaSoft: 74 80 96; --c-caramel: 178 58 38; --c-brass: 232 177 36; --c-beech: 160 166 178; --c-sage: 31 107 58; --c-sageLight: 226 238 229; }
html:not([data-sstyle]) body, body { font-family: 'Figtree', system-ui, sans-serif; background-color: #F5F5F1; color: #1E2230; }
#view-pro h1, #view-pro h2, #view-pro h3, #view-admin h1, #view-admin h2, #view-admin h3, #auth-card h2, #auth-card h3, header .font-serif { font-family: 'Bricolage Grotesque', 'Figtree', sans-serif !important; font-style: normal !important; letter-spacing: -0.02em; }
.ayo-blob, .demo-orbit { display: none !important; }
.shine-text { background: none !important; -webkit-text-fill-color: currentColor !important; color: inherit !important; animation: none !important; }
.cta-glow { box-shadow: none !important; animation: none !important; }
button.rounded-full, a.rounded-full { border-radius: 8px !important; }
/* Accueil v2 */
.v2-home { background: #F5F5F1; color: #1E2230; padding-bottom: 0; }
.v2-wrap { max-width: 1180px; margin: 0 auto; padding-left: 24px; padding-right: 24px; }
.v2-hero { display: flex; flex-wrap: wrap; gap: 48px; padding-top: 56px; padding-bottom: 72px; align-items: flex-start; }
.v2-hero-text { flex: 1 1 520px; min-width: 0; }
.v2-hero-side { flex: 1 1 360px; min-width: 0; max-width: 440px; }
.v2-home h1 { font-family: 'Bricolage Grotesque', sans-serif; font-weight: 800; font-size: clamp(34px, 5vw, 56px); line-height: 1.04; letter-spacing: -0.03em; margin: 0; }
.v2-home h2 { font-family: 'Bricolage Grotesque', sans-serif; font-weight: 800; font-size: clamp(26px, 3.4vw, 38px); line-height: 1.1; letter-spacing: -0.02em; margin: 0; }
.v2-home h3 { font-family: 'Bricolage Grotesque', sans-serif; font-weight: 700; font-size: 19px; margin: 0 0 6px; }
.v2-lead { font-size: 19px; line-height: 1.6; color: #3B4252; max-width: 600px; margin: 24px 0 0; }
.v2-actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 30px; }
.v2-btn { font: inherit; font-weight: 700; font-size: 16px; border-radius: 8px; padding: 14px 22px; cursor: pointer; border: 1.5px solid #1E2230; min-height: 48px; }
.v2-btn-main { background: #B23A26; border-color: #B23A26; color: #fff; }
.v2-btn-main:hover { background: #962F1E; border-color: #962F1E; }
.v2-btn-ghost { background: transparent; color: #1E2230; }
.v2-btn-ghost:hover { background: #E9EAE3; }
.v2-small { margin: 16px 0 0; font-size: 15px; color: #4A5060; }
.v2-link { font: inherit; background: none; border: 0; padding: 0; color: #1E2230; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; font-weight: 600; }
.v2-muted { color: #4A5060; font-size: 15px; margin: 0; }
.v2-note { margin: 44px 0 0; background: #fff; border: 1px solid #D9DBD3; border-radius: 4px; padding: 22px 24px 18px 52px; position: relative; max-width: 620px; transform: rotate(-0.6deg); box-shadow: 0 1px 0 #D9DBD3, 0 14px 30px rgba(30,34,48,.08);
  background-image: repeating-linear-gradient(#fff 0 35px, #E3E8F0 35px 36px); }
.v2-note::before { content: ""; position: absolute; left: 34px; top: 0; bottom: 0; width: 2px; background: #EBB2A8; }
.v2-note figcaption { font-weight: 700; font-size: 16px; line-height: 36px; }
.v2-note figcaption span { font-weight: 400; color: #6B7183; }
.v2-note ul { list-style: none; margin: 0; padding: 0; font-size: 15.5px; }
.v2-note li { display: grid; grid-template-columns: 64px 1fr auto auto; gap: 12px; align-items: center; line-height: 36px; }
.v2-note li span:first-child { color: #6B7183; font-variant-numeric: tabular-nums; }
.v2-note li b { font-variant-numeric: tabular-nums; }
.v2-note li em { font-style: normal; font-size: 13px; font-weight: 700; color: #1F6B3A; }
.v2-note li em.v2-due { color: #8A4B00; }
@media (max-width: 640px) { .v2-note { padding-left: 20px; transform: none; } .v2-note::before { display: none; } .v2-note li { grid-template-columns: 1fr auto; line-height: 1.4; padding: 8px 0; border-bottom: 1px solid #E3E8F0; } .v2-note li span:first-child { grid-column: 1 / -1; font-size: 13px; } .v2-note { background-image: none; } }
.v2-card { background: #fff; border: 1px solid #D9DBD3; border-radius: 10px; padding: 24px; display: flex; flex-direction: column; gap: 12px; }
.v2-ok { margin: 0; font-weight: 700; color: #1F6B3A; font-size: 14px; }
.v2-band { background: #1E2230; color: #F5F5F1; padding: 72px 0; }
.v2-band h2 { color: #F5F5F1; }
.v2-steps { list-style: none; margin: 36px 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 32px; }
.v2-steps li { border-top: 2px solid #F5F5F1; padding-top: 18px; }
.v2-steps b { display: block; font-family: 'Bricolage Grotesque', sans-serif; font-size: 32px; color: #E8B124; margin-bottom: 6px; }
.v2-steps h3 { color: #F5F5F1; }
.v2-steps p { margin: 0; color: #C8CDD8; font-size: 16px; line-height: 1.6; }
.v2-services { padding-top: 80px; padding-bottom: 40px; }
.v2-services-head { display: flex; flex-wrap: wrap; gap: 12px; justify-content: space-between; align-items: flex-end; margin-bottom: 24px; }
.v2-svc-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); border-top: 1px solid #C9CCC2; }
.v2-svc { font: inherit; text-align: left; background: none; border: 0; border-bottom: 1px solid #C9CCC2; padding: 18px 12px 18px 0; display: flex; gap: 14px; align-items: flex-start; cursor: pointer; color: #1E2230; }
.v2-svc:hover { background: #ECEDE6; }
.v2-svc svg { width: 22px; height: 22px; flex: none; margin-top: 2px; color: #B23A26; }
.v2-svc strong { display: block; font-size: 17px; }
.v2-svc span span { display: block; font-size: 15px; color: #4A5060; margin-top: 3px; line-height: 1.5; }
.v2-trust { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 32px; padding-top: 48px; padding-bottom: 72px; }
.v2-trust p { margin: 0; color: #4A5060; font-size: 15.5px; line-height: 1.6; }
.v2-end { border-top: 1px solid #C9CCC2; padding-top: 56px; padding-bottom: 80px; display: flex; flex-wrap: wrap; gap: 20px; align-items: center; justify-content: space-between; }
/* Animation d'accueil : les commandes du jour s'écrivent une à une, puis le paiement se tamponne (une seule fois, ~3 s) */
@media (prefers-reduced-motion: no-preference) {
  .v2-hero-text h1, .v2-lead, .v2-actions, .v2-small { animation: v2Up .6s cubic-bezier(.2,.7,.2,1) both; }
  .v2-lead { animation-delay: .08s; } .v2-actions { animation-delay: .16s; } .v2-small { animation-delay: .22s; }
  .v2-note { animation: v2Note .7s .35s cubic-bezier(.2,.7,.2,1) both; }
  .v2-note li > span:nth-child(2) { clip-path: inset(0 100% 0 0); animation: v2Write .7s steps(28, end) forwards; }
  .v2-note li b { opacity: 0; animation: v2Fade .3s forwards; }
  .v2-note li em { opacity: 0; transform: scale(1.8) rotate(-8deg); animation: v2Stamp .35s cubic-bezier(.3,1.6,.5,1) forwards; }
  .v2-note li:nth-child(1) > span:nth-child(2) { animation-delay: .9s; }  .v2-note li:nth-child(1) b { animation-delay: 1.55s; } .v2-note li:nth-child(1) em { animation-delay: 1.75s; }
  .v2-note li:nth-child(2) > span:nth-child(2) { animation-delay: 1.85s; } .v2-note li:nth-child(2) b { animation-delay: 2.5s; }  .v2-note li:nth-child(2) em { animation-delay: 2.7s; }
  .v2-note li:nth-child(3) > span:nth-child(2) { animation-delay: 2.8s; }  .v2-note li:nth-child(3) b { animation-delay: 3.45s; } .v2-note li:nth-child(3) em { animation-delay: 3.65s; }
}
@keyframes v2Up { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
@keyframes v2Note { from { opacity: 0; transform: translateY(18px) rotate(-2deg); } to { opacity: 1; transform: rotate(-0.6deg); } }
@keyframes v2Write { to { clip-path: inset(0 0 0 0); } }
@keyframes v2Fade { to { opacity: 1; } }
@keyframes v2Stamp { to { opacity: 1; transform: none; } }
@media (max-width: 640px) { @keyframes v2Note { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: none; } } }
/* Autres animations : nouvelle commande en direct, apparitions au défilement, survols */
.v2-note { position: relative; }
.v2-ping { position: absolute; right: 18px; top: -16px; margin: 0; display: none; align-items: center; gap: 8px; background: #1E2230; color: #fff; font-size: 13px; font-weight: 700; padding: 7px 12px; border-radius: 99px; }
.v2-ping span { width: 8px; height: 8px; border-radius: 50%; background: #E8B124; }
.v2-btn { transition: transform .15s ease, background-color .15s ease; }
.v2-btn:hover { transform: translateY(-2px); }
.v2-btn:active { transform: translateY(0); }
.v2-svc svg { transition: transform .25s ease; }
.v2-svc:hover svg { transform: translateX(3px) rotate(-6deg); }
@media (prefers-reduced-motion: no-preference) {
  .v2-ping { display: inline-flex; opacity: 0; animation: v2Ping 1.6s 4.1s cubic-bezier(.2,.8,.2,1) forwards; }
  .v2-ping span { animation: v2Dot 1s 4.1s ease-in-out 3; }
  .v2-note li.v2-new { opacity: 0; animation: v2Fade .3s 4.5s forwards; }
  .v2-note li.v2-new > span:nth-child(2) { animation-delay: 4.6s; }
  .v2-note li.v2-new b { animation-delay: 5.25s; }
  .v2-note li.v2-new em { animation-delay: 5.45s; }
  .v2-reveal:not(.v2-in) > * { opacity: 0; transform: translateY(16px); }
  .v2-reveal.v2-in > * { animation: v2Up .55s cubic-bezier(.2,.7,.2,1) both; }
  .v2-reveal.v2-in > *:nth-child(2) { animation-delay: .08s; } .v2-reveal.v2-in > *:nth-child(3) { animation-delay: .16s; }
  .v2-reveal.v2-in > *:nth-child(4) { animation-delay: .24s; } .v2-reveal.v2-in > *:nth-child(5) { animation-delay: .32s; } .v2-reveal.v2-in > *:nth-child(6) { animation-delay: .4s; }
  .v2-reveal.v2-in > *:nth-child(n+7) { animation-delay: .48s; }
  .v2-steps li { border-top-color: transparent; position: relative; }
  .v2-steps li::before { content: ""; position: absolute; left: 0; top: -2px; height: 2px; width: 100%; background: #F5F5F1; transform: scaleX(0); transform-origin: left; }
  .v2-steps.v2-in li::before { animation: v2Line .7s cubic-bezier(.6,0,.2,1) forwards; }
  .v2-steps.v2-in li:nth-child(2)::before { animation-delay: .2s; } .v2-steps.v2-in li:nth-child(3)::before { animation-delay: .4s; }
}
@keyframes v2Ping { 0% { opacity: 0; transform: translateY(8px) scale(.9); } 15% { opacity: 1; transform: none; } 80% { opacity: 1; } 100% { opacity: 0; transform: translateY(-6px); } }
@keyframes v2Dot { 50% { transform: scale(1.8); opacity: .5; } }
@keyframes v2Line { to { transform: scaleX(1); } }
/* Barre du haut, version v2 */
html:not([data-app="shop"]) header.ayo-head { background: #1E2230 !important; border-bottom: 1px solid rgba(255,255,255,.08) !important; box-shadow: none !important; font-family: "Figtree", system-ui, sans-serif; }
html:not([data-app="shop"]) .ayo-head .hdr-row > div:first-child > span:first-child { background: none !important; padding: 0 !important; font-family: "Bricolage Grotesque", sans-serif; font-size: 20px !important; font-weight: 700; letter-spacing: -.02em; color: #fff; }
html:not([data-app="shop"]) .ayo-head .hdr-row > div:first-child > span:first-child > span:first-child { display: none; }
html:not([data-app="shop"]) .ayo-head .hdr-row > div:first-child > span:nth-child(2) { color: rgba(255,255,255,.55); font-size: 13px; padding-left: 10px; border-left: 1px solid rgba(255,255,255,.18); }
html:not([data-app="shop"]) .ayo-head nav { background: transparent !important; border: 0 !important; padding: 0 !important; gap: 2px !important; }
html:not([data-app="shop"]) .ayo-head nav button { border-radius: 6px !important; font-size: 13px; color: rgba(255,255,255,.72) !important; background: transparent !important; box-shadow: none !important; }
html:not([data-app="shop"]) .ayo-head nav button:hover { color: #fff !important; background: rgba(255,255,255,.06) !important; }
html:not([data-app="shop"]) .ayo-head nav button.bg-brass { color: #fff !important; background: rgba(255,255,255,.1) !important; box-shadow: inset 0 -2px 0 #E8B124 !important; }
html:not([data-app="shop"]) .ayo-head nav button svg { display: none; }
html:not([data-app="shop"]) .ayo-head #topbar-orders-badge { background: #E8B124 !important; color: #1E2230 !important; }
html:not([data-app="shop"]) .ayo-head .hdr-menu > button { border-radius: 6px !important; border: 1px solid rgba(255,255,255,.2) !important; background: transparent !important; font-size: 13px; }
html:not([data-app="shop"]) .ayo-head .hdr-menu > div { border-radius: 6px !important; border-color: rgba(255,255,255,.15) !important; background: transparent !important; }
html:not([data-app="shop"]) .ayo-head .curr-btn { border-radius: 4px !important; }
html:not([data-app="shop"]) .ayo-head .curr-btn.bg-brass { background: #fff !important; color: #1E2230 !important; }
html:not([data-app="shop"]) .ayo-head .hdr-auth { background: #B23A26 !important; border-radius: 6px !important; box-shadow: none !important; font-size: 13px; }
html:not([data-app="shop"]) .ayo-head .hdr-auth:hover { background: #9A3020 !important; }
html:not([data-app="shop"]) .ayo-head .hdr-burger { border-radius: 6px; border-color: rgba(255,255,255,.2); }
html:not([data-app="shop"]) .ayo-head .hdr-burger span { background: #fff; }
@media (max-width: 767px) { html:not([data-app="shop"]) .ayo-head .hdr-menu { background: #1E2230; border-color: rgba(255,255,255,.12); border-radius: 10px; } }

/* Écran de connexion, version v2 */
.aas-backdrop { background: rgba(30,34,48,.55) !important; backdrop-filter: none !important; }
.aas-card { background: #F5F5F1 !important; border-radius: 14px !important; max-width: 60rem !important; box-shadow: 0 30px 60px -30px rgba(30,34,48,.6) !important; font-family: "Figtree", system-ui, sans-serif; }
.aas-left { background: #1E2230 !important; color: #fff !important; border-bottom-left-radius: 14px !important; }
.aas-fade, .aas-stripes, .aas-sun, .aas-blob { display: none !important; }
.aas-left-content { height: 100%; }
.aas-mark { font-family: "Bricolage Grotesque", sans-serif !important; background: none !important; color: #fff !important; padding: 0 !important; font-size: 22px !important; letter-spacing: -.02em; }
.aas-head { font-family: "Bricolage Grotesque", sans-serif !important; font-weight: 700 !important; letter-spacing: -.025em !important; line-height: 1.08 !important; }
.aas-points li::before { background: #E8B124 !important; border-radius: 2px !important; }
.v2-aas-ticket { margin-top: auto; background: #fff; color: #1E2230; border-radius: 8px; padding: 14px 16px; display: grid; grid-template-columns: 1fr auto; gap: 2px 12px; font-size: 14px; box-shadow: 0 12px 24px -14px rgba(0,0,0,.6); transform: rotate(-1.2deg); max-width: 22rem; }
.v2-aas-ticket small { grid-column: 1 / -1; font-size: 12px; color: #6B6F7B; }
.v2-aas-ticket b { font-weight: 700; }
.v2-aas-ticket em { grid-column: 1 / -1; font-style: normal; font-size: 12px; font-weight: 700; color: #1F6B3A; }
.aas-close { border-radius: 6px !important; color: #1E2230 !important; }
#ayo-auth-screen input, #ayo-auth-screen select, #ayo-auth-screen textarea { border-radius: 8px !important; }
#ayo-auth-screen input:focus { outline: 2px solid #1E2230; outline-offset: 1px; box-shadow: none !important; }
#ayo-auth-screen #auth-mode-tabs, #ayo-auth-screen #auth-type-row { border-radius: 8px !important; }
#ayo-auth-screen #auth-mode-tabs button, #ayo-auth-screen #auth-type-row button { border-radius: 6px !important; }
#ayo-auth-screen #auth-mode-tabs .bg-darkChoc { color: #fff !important; }
#ayo-auth-screen form button[type="submit"] { background: #B23A26 !important; color: #fff !important; border-radius: 8px !important; font-size: 14px !important; padding-top: .8rem !important; padding-bottom: .8rem !important; }
#ayo-auth-screen form button[type="submit"]:hover { background: #9A3020 !important; }
#ayo-auth-screen form button:not([type="submit"]) { border-radius: 8px !important; }
@media (max-width: 767px) {
  .aas-card { border-radius: 0 !important; }
  .aas-left { min-height: 0 !important; border-radius: 0 !important; }
  .aas-left-content { padding: 1.2rem 1.2rem 1.4rem !important; }
  .v2-aas-ticket { display: none; }
  .aas-close { color: #fff !important; background: rgba(255,255,255,.12) !important; }
}
/* Bouton « Installer l'application » lisible dans le menu bleu nuit */
html:not([data-app="shop"]) .ayo-head .hdr-menu > button.ayo-install-menu { background: #E8B124 !important; color: #1E2230 !important; border: 0 !important; font-weight: 800; margin: 0; }
html:not([data-app="shop"]) .ayo-head .hdr-menu > button.ayo-install-menu:hover { background: #F0C24A !important; }
html:not([data-app="shop"]) .ayo-install-float { background: #1E2230; }
html:not([data-app="shop"]) .ayo-install-float .ayo-install { color: #fff; }
html:not([data-app="shop"]) .ayo-install-float .ayo-install-x { color: #E8B124; }
@media (min-width: 768px) {
  html:not([data-app="shop"]) .ayo-head button { white-space: nowrap; }
  html:not([data-app="shop"]) .ayo-head nav { flex-wrap: nowrap !important; }
}
@media (min-width: 768px) and (max-width: 1099px) {
  html:not([data-app="shop"]) .ayo-head .hdr-right { position: static; }
  html:not([data-app="shop"]) .ayo-head .hdr-auth { order: 1; }
  html:not([data-app="shop"]) .ayo-head .hdr-burger { order: 2; display: inline-flex; flex-direction: column; justify-content: center; gap: 4px; width: 40px; height: 40px; padding: 0 11px; border: 1px solid rgba(255,255,255,.2); background: transparent; }
  html:not([data-app="shop"]) .ayo-head .hdr-burger span { display: block; height: 2px; border-radius: 2px; transition: transform .3s, opacity .2s; }
  header.ayo-head.menu-open .hdr-burger span:nth-child(1) { transform: translateY(6px) rotate(45deg); }
  header.ayo-head.menu-open .hdr-burger span:nth-child(2) { opacity: 0; }
  header.ayo-head.menu-open .hdr-burger span:nth-child(3) { transform: translateY(-6px) rotate(-45deg); }
  html:not([data-app="shop"]) .ayo-head .hdr-menu { position: absolute; right: 16px; top: calc(100% + 8px); width: 22rem; flex-direction: column; align-items: stretch !important; gap: .6rem !important; padding: .9rem; border-radius: 10px; background: #1E2230; border: 1px solid rgba(255,255,255,.12); box-shadow: 0 30px 60px -20px rgba(0,0,0,.6); opacity: 0; transform: translateY(-8px); pointer-events: none; transition: opacity .2s, transform .3s; z-index: 60; }
  header.ayo-head.menu-open .hdr-menu { opacity: 1; transform: none; pointer-events: auto; }
  html:not([data-app="shop"]) .ayo-head .hdr-menu > * { width: 100%; justify-content: center; }
  html:not([data-app="shop"]) .ayo-head .hdr-menu nav { display: grid !important; grid-auto-flow: column; grid-auto-columns: 1fr; }
  html:not([data-app="shop"]) .ayo-head .hdr-menu nav button { justify-content: center; padding: .55rem .4rem !important; }
  html:not([data-app="shop"]) .ayo-head .hdr-menu > button { padding-top: .65rem !important; padding-bottom: .65rem !important; }
}
@media (min-width: 1100px) and (max-width: 1365px) {
  html:not([data-app="shop"]) .ayo-head .ayo-install-menu { font-size: 0 !important; }
  html:not([data-app="shop"]) .ayo-head .ayo-install-menu::after { content: "Installer"; font-size: 12px; }
  html:not([data-app="shop"]) .ayo-head .hdr-auth #topbar-auth-badge { max-width: 11rem; overflow: hidden; text-overflow: ellipsis; display: inline-block; vertical-align: bottom; }
  html:not([data-app="shop"]) .ayo-head .hdr-row { padding-left: .75rem !important; padding-right: .75rem !important; gap: .4rem !important; }
  html:not([data-app="shop"]) .ayo-head .hdr-right, html:not([data-app="shop"]) .ayo-head .hdr-menu { gap: .35rem !important; }
  html:not([data-app="shop"]) .ayo-head nav button { padding: .3rem .5rem !important; gap: .25rem !important; }
  html:not([data-app="shop"]) .ayo-head nav button > i, html:not([data-app="shop"]) .ayo-head .hdr-menu > button > i, html:not([data-app="shop"]) .ayo-head .hdr-auth > i, html:not([data-app="shop"]) .ayo-head .hdr-auth > svg, html:not([data-app="shop"]) .ayo-head .hdr-menu > button:not(.ayo-install-menu) > svg { display: none !important; }
  html:not([data-app="shop"]) .ayo-head .hdr-menu > button:not(.ayo-install-menu) { padding: .3rem .6rem !important; }
  html:not([data-app="shop"]) .ayo-head .hdr-auth { padding: .35rem .6rem !important; }
  html:not([data-app="shop"]) .ayo-head .hdr-auth #topbar-auth-badge { max-width: 8.5rem; }
}
@media (min-width: 768px) {
  html:not([data-app="shop"]) .ayo-head .hdr-menu > button.ayo-install-menu { padding: .38rem .75rem !important; font-size: 12px; margin: 0 !important; }
  html:not([data-app="shop"]) .ayo-head .hdr-menu { flex-wrap: nowrap !important; }
  html:not([data-app="shop"]) .ayo-head .hdr-row > div:first-child > span:nth-child(2), html:not([data-app="shop"]) .ayo-head .hdr-auth { white-space: nowrap; }
}
@media (min-width: 768px) and (max-width: 1365px) {
  html:not([data-app="shop"]) .ayo-head .hdr-row > div:first-child > span:nth-child(2) { display: none; }
  html:not([data-app="shop"]) .ayo-head .ayo-install-menu svg { display: none; }
}
.v2-card.hidden, .v2-home .hidden { display: none !important; }
/* Back-office v2 : mêmes écrans, habillage plus calme */
#view-admin { --dl-primary: #B23A26; --dl-dark: #1E2230; --dl-cream: #F5F5F1; background: #F5F5F1; }
#view-admin .bo-wave, #view-admin .bo-corner { display: none !important; }
#view-admin .bo-stamp { aspect-ratio: auto; min-height: 120px; border-radius: 10px; background: #fff !important; color: #1E2230 !important; border: 1px solid #D9DBD3; border-top: 4px solid var(--c); box-shadow: none !important; transform: none !important; align-items: flex-start; text-align: left; padding: 18px; }
#view-admin .bo-stamp b, #view-admin .bo-svc h4, #view-admin .bo-group-num, #view-admin .bo-page-stamp b, #view-admin .bo-svc-stamp b, #view-admin .font-serif, #view-admin .bo-h2 { font-family: 'Bricolage Grotesque', sans-serif !important; font-style: normal !important; }
#view-admin .bo-stamp span { max-width: none; }
#view-admin .bo-group-num, #view-admin .bo-svc-stamp, #view-admin .bo-page-stamp { border-radius: 10px; transform: none !important; }
#view-admin .bo-svc-disc { width: 96px; border-radius: 18px; }
#view-admin .bo-svc:hover .bo-svc-disc, #view-admin .bo-svc:hover .bo-svc-disc svg { transform: none; }
#view-admin .bo-svc-stamp { border-radius: 8px; min-width: 0; aspect-ratio: auto; padding: 4px 8px; right: calc(50% - 70px); }
#view-admin .bo-svc h4 { font-size: 20px; }
#view-admin .bo-page-stamp { border-radius: 12px; aspect-ratio: auto; padding: 14px; }
.v2-home :focus-visible { outline: 3px solid #E8B124; outline-offset: 2px; }
</style>'''
idx = s.rindex("</body>"); s = s[:idx] + SCRIPT + "\n" + "".join(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "v2parts", f), encoding="utf-8").read() for f in ("logo.html", "bo-home.html")) + "\n" + s[idx:]
s = s.replace("""                        <li>Factures et publications sur les réseaux</li>
                    </ul>""", """                        <li>Factures et publications sur les réseaux</li>
                    </ul>
                    <p class="v2-aas-ticket" aria-hidden="true"><small>Nouvelle commande, 11 h 31</small><span>Serge, poulet braisé et alloco</span><b>3 500 F</b><em>payé Moov</em></p>""", 1)
s = s.replace("</head>", FONTS + "\n" + CSS + "\n</head>", 1)
assert s.count('class="v2-aas-ticket"') == 1 and 'id="ayo-v2"' in s

open(DEST or os.path.join(OUT, "index.html"), "w", encoding="utf-8").write(s)
if not DEST:
    shutil.copy("/home/claude/site/boutique.html", os.path.join(OUT, "boutique.html"))
print("ok", len(s))
