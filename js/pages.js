// AYO — pages simples : choix de la mesure d'audience et comptage (même règle que le reste du site)
(function () {
  var KEY = "ayo_consent_v1";
  function get() { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; } }
  function track() {
    var c = get(); if (!c || !c.audience) return;
    if (!/^https?:$/.test(location.protocol) || typeof SB_URL === "undefined") return;
    var page = document.body.getAttribute("data-page") || "404";
    var ref = ""; try { var r = document.referrer ? new URL(document.referrer).hostname : ""; ref = r && r !== location.hostname ? r : ""; } catch (e) {}
    var w = window.innerWidth;
    fetch(SB_URL + "/rest/v1/rpc/track_view", { method: "POST", keepalive: true,
      headers: { "Content-Type": "application/json", apikey: SB_KEY, Authorization: "Bearer " + SB_KEY },
      body: JSON.stringify({ p_page: page, p_path: location.pathname, p_ref: ref, p_device: w < 768 ? "mobile" : w < 1100 ? "tablette" : "ordinateur", p_lang: (navigator.language || "").slice(0, 10) })
    }).catch(function () {});
  }
  window.ayoSetConsent = function (yes) {
    try { localStorage.setItem(KEY, JSON.stringify({ audience: !!yes, date: new Date().toISOString() })); } catch (e) {}
    var b = document.getElementById("ayo-consent"); if (b) b.remove();
    if (yes) track();
  };
  window.ayoOpenConsent = function () {
    var old = document.getElementById("ayo-consent"); if (old) old.remove();
    var c = get();
    var box = document.createElement("section");
    box.id = "ayo-consent"; box.setAttribute("role", "dialog"); box.setAttribute("aria-labelledby", "ayo-consent-title");
    box.innerHTML = '<h2 id="ayo-consent-title">Vos données sur ce site</h2><p>Le site garde dans votre navigateur ce qu\'il faut pour fonctionner. Avec votre accord, nous comptons aussi les pages vues, sans cookie publicitaire et sans enregistrer votre adresse IP.' +
      (c ? ' Votre choix actuel : mesure d\'audience ' + (c.audience ? "acceptée" : "refusée") + '.' : '') +
      '</p><div class="row"><button type="button" class="-yes" onclick="ayoSetConsent(true)">Accepter la mesure d\'audience</button><button type="button" class="-no" onclick="ayoSetConsent(false)">Refuser</button></div>';
    document.body.appendChild(box);
  };
  if (!get()) setTimeout(window.ayoOpenConsent, 700); else track();
})();
