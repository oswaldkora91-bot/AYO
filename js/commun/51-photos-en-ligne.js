// AYO — PHOTOS EN LIGNE (Supabase Storage)
// Les photos des produits et le logo ne sont plus rangés dans les données de l'entreprise :
// ils partent dans le stockage de fichiers (dossier photos/<compte>/) et seule leur adresse est gardée.
// Hors connexion ou sans compte en ligne, la photo reste dans le navigateur comme avant.

const AYO_PHOTO_URL = /^https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/photos\//;

function ayoCanUpload() {
    return typeof cloudOn === "function" && cloudOn() && CLOUD.user && CLOUD.sb && CLOUD.sb.storage
        && appState.isAdminAuthenticated && String(appState.activeWorkspace || "").startsWith("acc:");
}
function ayoDataUrlToBlob(dataUrl) {
    const [head, b64] = dataUrl.split(",");
    const mime = (head.match(/data:([^;]+)/) || [])[1] || "image/jpeg";
    const bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mime });
}
async function ayoUploadDataUrl(dataUrl, kind) {
    if (!ayoCanUpload() || !/^data:image\/(jpeg|png|webp);base64,/.test(String(dataUrl || ""))) return dataUrl;
    try {
        const blob = ayoDataUrlToBlob(dataUrl);
        const ext = blob.type === "image/png" ? "png" : blob.type === "image/webp" ? "webp" : "jpg";
        const path = `${CLOUD.user.id}/${kind}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
        const bucket = CLOUD.sb.storage.from("photos");
        const { error } = await bucket.upload(path, blob, { contentType: blob.type, cacheControl: "31536000", upsert: false });
        if (error) { console.warn("Envoi de la photo impossible", error); return dataUrl; }
        const url = bucket.getPublicUrl(path)?.data?.publicUrl;
        return url || dataUrl;
    } catch (e) {
        console.warn("Envoi de la photo impossible", e);
        return dataUrl;
    }
}

// Les photos de produits passent par readImageFile : elle renvoie maintenant une adresse en ligne
if (typeof readImageFile === "function") {
    const _readImageFile_p = readImageFile;
    readImageFile = async function () {
        const d = await _readImageFile_p.apply(this, arguments);
        return ayoUploadDataUrl(d, "produit");
    };
}

// Une fois connecté : les anciennes photos gardées dans les données partent dans le stockage
let ayoMigrating = false;
async function ayoMigratePhotos() {
    if (ayoMigrating || !ayoCanUpload() || !CLOUD.ready) return;
    const jobs = [];
    (appState.customProducts || []).forEach(c => { if (/^data:image\//.test(c.image || "")) jobs.push([c, "image", "produit"]); });
    Object.values(appState.catalog || {}).forEach(o => { if (o && /^data:image\//.test(o.image || "")) jobs.push([o, "image", "produit"]); });
    if (appState.company && /^data:image\//.test(appState.company.logo || "")) jobs.push([appState.company, "logo", "logo"]);
    if (!jobs.length) return;
    ayoMigrating = true;
    const ws = appState.activeWorkspace;
    let moved = 0;
    for (const [obj, key, kind] of jobs) {
        const url = await ayoUploadDataUrl(obj[key], kind);
        if (appState.activeWorkspace !== ws) break;
        if (url && url !== obj[key]) { obj[key] = url; moved++; }
    }
    ayoMigrating = false;
    if (moved) {
        try {
            (appState.customProducts || []).forEach(c => { if (c.image && typeof PASTRY_BASE !== "undefined" && PASTRY_BASE[c.id]) PASTRY_BASE[c.id].images = [c.image]; });
            if (typeof applyCatalogOverrides === "function") applyCatalogOverrides();
        } catch (e) {}
        saveAppState();
        try { renderAll(); if (typeof renderBackOfficeAll === "function") renderBackOfficeAll(); } catch (e) {}
    }
}
setInterval(() => { if (!document.hidden) ayoMigratePhotos(); }, 8000);

// Prévenir avant que la mémoire du navigateur soit pleine (environ 5 Mo)
let ayoQuotaWarned = false;
if (typeof saveAppState === "function") {
    const _saveAppState_p = saveAppState;
    saveAppState = function () {
        const r = _saveAppState_p.apply(this, arguments);
        if (!ayoQuotaWarned) {
            let size = 0;
            try { size = (localStorage.getItem(STORAGE_KEY) || "").length; } catch (e) {}
            if (size > 4000000) {
                ayoQuotaWarned = true;
                showToast("La mémoire de ce navigateur est presque pleine. Connectez-vous à votre compte en ligne pour que vos photos y soient rangées.", "info");
            }
        }
        return r;
    };
}
