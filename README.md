# AYO

AYO crée le site web d'un commerce et lui donne les services pour le faire tourner : boutique en ligne, paiement Mobile Money, commandes, agenda, stock, facture normalisée, publicité et retours clients.

Le projet est un site statique : du HTML, du CSS et du JavaScript, sans étape de compilation. Les données sont enregistrées dans **Supabase**.

## Les deux pages

| Fichier | Pour qui | Contenu |
|---|---|---|
| `index.html` | Les commerçants | Accueil d'AYO, inscription, connexion et back-office de l'entreprise |
| `boutique.html` | Les clients du commerce | La boutique en ligne, dans l'un des 5 formats |
| `admin.html` | L'équipe AYO | Administration : liste des entreprises inscrites, recherche, suivi, modification et suppression de compte à la demande |

L'adresse d'une boutique est `boutique.html#nom-de-la-boutique`.

## Ouvrir et modifier le projet

- **Dans le navigateur, sans rien installer :** sur la page GitHub du dépôt, appuyez sur la touche `.` (point). L'éditeur s'ouvre en ligne (github.dev).
- **Voir le site :** ouvrez `index.html` dans un navigateur, ou mettez le dossier en ligne (voir plus bas).

## Réglages Supabase

Les variables sont dans **`js/config.js`** :

```js
const SB_URL = "https://votre-projet.supabase.co";
const SB_KEY = "votre-cle-publique";
```

Prenez-les dans Supabase › *Project Settings* › *API* (« Project URL » et « Publishable key »).
**Ne mettez jamais la clé `service_role` / `secret`** : ce fichier est envoyé à tous les visiteurs.

Pour un nouveau projet Supabase, collez `supabase/schema.sql` dans *SQL Editor* puis cliquez sur *Run*.
Dans *Authentication* › *URL Configuration*, mettez l'adresse du site en ligne dans « Site URL ».

## Page administrateur (`admin.html`)

Réservée à l'équipe AYO, elle n'est pas indexée par les moteurs de recherche.

1. Collez `supabase/admin.sql` dans *SQL Editor* (après `schema.sql`) puis *Run*.
2. Créez votre compte sur le site comme une entreprise, puis donnez-lui le rôle d'administrateur dans *SQL Editor* :
   ```sql
   select public.make_platform_admin('votre@email.com');
   ```
3. Ouvrez `admin.html` et connectez-vous avec ce compte. Un compte qui n'est pas administrateur est refusé.

Ce que l'on y fait :

- **Rechercher** une entreprise par nom, ville, activité, e-mail ou adresse du site (les résultats se mettent à jour pendant la frappe).
- **Consulter** toutes ses données : identité, IFU/RCCM, contacts, produits, commandes, réservations, messages, avis, clients, factures, liens.
- **Exporter** la liste (CSV) ou les données d'une entreprise (JSON, commandes en CSV).
- **Suivre** chaque entreprise : statut (Nouveau, Actif, À relancer, En pause) et note interne.
- **Modifier** nom, ville, activité, adresse, IFU, RCCM, téléphone, WhatsApp, e-mail à la demande de l'entreprise. La demande est obligatoire ; l'espace de l'entreprise reçoit la modification automatiquement.
- **Supprimer** un compte à la demande : il faut recopier le nom de l'entreprise. Une copie des données est archivée dans « Comptes supprimés ».

- **Créer un compte depuis la page de connexion** : n'importe qui peut créer un compte et demander l'accès ; un administrateur accepte ou refuse la demande dans l'onglet « Administrateurs ». La page propose aussi « Mot de passe oublié ? ». Le propriétaire reçoit un e-mail à chaque nouvelle demande (fonction `notif-admin`, via Resend : secret `RESEND_API_KEY` à régler dans Supabase › *Edge Functions* › *Secrets*).
- **Gérer les administrateurs** (onglet « Administrateurs ») : créer un compte administrateur avec un mot de passe provisoire, ou donner le rôle à un compte déjà inscrit. Le premier administrateur est le **propriétaire** : lui seul peut retirer le rôle aux autres.

Chaque action est écrite dans le **journal des actions** (date, administrateur, demande, valeurs avant/après).
Les données d'administration ne sont accessibles que par des fonctions qui vérifient le rôle : la clé publique seule ne donne accès à rien.

## Services branchés pour de vrai

### Paiement Mobile Money et carte (FedaPay)

L'argent va directement sur le compte FedaPay de chaque commerçant ; AYO ne le touche jamais.

- Côté serveur : `supabase/paiements.sql` (table des clés, colonnes de paiement des commandes) et la fonction `supabase/functions/paiement` (déjà déployée sur le projet AYO).
- Côté commerçant : *Back-office* › *Paiements en ligne* › coller sa clé secrète FedaPay (`sk_sandbox_…` pour les essais, `sk_live_…` pour encaisser), puis « Tester la clé ».
- Côté client : la boutique propose « Mobile Money ou carte (FedaPay) » et « Paiement à la livraison / Retrait atelier ». Le client est envoyé sur la page de paiement FedaPay, puis revient sur la boutique, qui vérifie le paiement auprès de FedaPay. Le back-office affiche « Payé en ligne » dès que FedaPay confirme.
- Le retour automatique sur la boutique demande que le site soit en ligne (adresse `https://`).

### Partage sur Instagram, TikTok et Facebook

*Publication réseaux* › « Partager sur … » : sur téléphone, la fenêtre de partage ouvre l'appli du réseau avec un visuel prêt (format portrait, et vertical pour TikTok) et le texte. Sur ordinateur, le visuel est téléchargé, le texte copié et le réseau ouvert. La publication automatique (Metricool) pourra venir ensuite.

### Code de connexion par e-mail

Un commerçant peut demander un code à chaque connexion (à l'inscription ou dans *Mon compte*). Le code à 6 chiffres est envoyé gratuitement par Supabase.
**Réglage obligatoire une fois :** Supabase › *Authentication* › *Emails* › modèle **Magic Link** : remplacez le contenu par par exemple
`<h2>Votre code AYO</h2><p>Code de connexion : <strong>{{ .Token }}</strong></p><p>Il expire dans quelques minutes.</p>`

## Version 2 (à l'essai) : `v2/`

Une nouvelle version de l'accueil et de l'habillage, plus sobre et plus humaine, à essayer sans toucher au site actuel :
https://oswaldkora91-bot.github.io/AYO/v2/

Même application, mêmes comptes et même base de données ; seuls la page d'accueil et les couleurs et polices changent. Elle est produite par `v2/make_v2.py` à partir du site construit.

## Mettre en ligne

Le dossier se publie tel quel sur Vercel, Netlify ou tout hébergeur de fichiers statiques. `vercel.json` sert `boutique.html` à l'adresse `/boutique`.

**Avec GitHub Pages (gratuit pour un dépôt public) :** *Settings* › *Pages* › *Build and deployment* : Source « Deploy from a branch », branche `main`, dossier `/ (root)`, puis *Save*. Le site est en ligne après une ou deux minutes à l'adresse `https://oswaldkora91-bot.github.io/AYO/`. Mettez cette adresse dans Supabase › *Authentication* › *URL Configuration* (« Site URL » et « Redirect URLs »).

## Application Android

Le site s'installe comme une application sur un téléphone Android, sans passer par le Play Store :

- ouvrez le site dans **Chrome** sur le téléphone ;
- appuyez sur **« Installer l'application »** (ou « Installer la boutique ») en bas de l'écran, ou dans le menu ☰ ;
- sinon : menu ⋮ de Chrome › **« Ajouter à l'écran d'accueil »**.

Ce qui rend cela possible :

| Fichier | Rôle |
|---|---|
| `manifest-entreprise.webmanifest` | Application « AYO Pro » pour les commerçants (ouvre `index.html`) |
| `manifest-boutique.webmanifest` | Application « Boutique » pour les clients (rouvre la dernière boutique visitée) |
| `icons/` | Icônes de l'application (écran d'accueil, Android, iPhone) |
| `sw.js` | Mode hors connexion : garde une copie des fichiers du site ; les données Supabase restent toujours en direct |

Dans l'application installée, la touche **retour** d'Android ferme d'abord la fenêtre ouverte (panier, connexion, facture, menu) au lieu de quitter.
L'installation demande une adresse en **https** (GitHub Pages et Vercel le sont).

Pour publier ensuite sur le **Play Store**, collez l'adresse du site sur **pwabuilder.com** : il fabrique le paquet Android à partir de ces fichiers.

## Les 5 formats de boutique

| N° | Nom | Style |
|---|---|---|
| 1 | Éditorial chic | Blanc et noir, double page puis grille de portraits |
| 2 | Coloré & gourmand | Rouge vif et tampons ronds, une création par écran |
| 3 | Sombre cinématique | Noir et or, plat géant en plein écran |
| 4 | Commande express | Façon appli de livraison, panier collé en bas |
| 5 | Luxe en chapitres | Bordeaux et ivoire, un chapitre plein écran par création |

## Organisation des fichiers

Les fichiers sont chargés **dans l'ordre de leur numéro** : l'ordre compte, ne le changez pas.
Le code de `js/commun/` sert aux deux pages. Quand une partie est différente entre les deux pages, elle existe en deux versions portant le même nom : une dans `js/espace-entreprise/` (pour `index.html`) et une dans `js/boutique/` (pour `boutique.html`).

**`css/`**

- `00-base.css` — Base : couleurs, typographie, éléments communs
- `01-animations-du-site.css` — ANIMATIONS DU SITE
- `02-animations-partout.css` — ANIMATIONS PARTOUT
- `03-formats-modernes-animes.css` — FORMATS MODERNES & ANIMÉS
- `04-format-2-la-carte-qui-tourne.css` — Format 2 : « La carte qui tourne »
- `05-format-4-coffret-a-composer.css` — Format 4 : « Coffret à composer »
- `06-motion-v3-site-vivant.css` — MOTION v3 : site vivant
- `07-demo-en-direct-ayo-construit-un.css` — Démo en direct : AYO construit un site
- `08-format-1-vitrine-immersive.css` — Format 1 : « Vitrine immersive »
- `09-services-generes-ils-tombent-du-generateur.css` — Services générés : ils tombent du générateur et s'ouvrent
- `10-modern-v4-finitions-sur-tout-le.css` — MODERN v4 : finitions sur tout le site
- `11-back-office.css` — Back-office
- `12-ecran-plein-connexion-inscription.css` — Écran plein connexion / inscription
- `13-4-styles-de-site-un-par.css` — 4 STYLES DE SITE (un par format)
- `14-telephone-android-application-installee.css` — Téléphone Android & application installée
- `15-modele-delice-pour-la-boutique.css` — MODÈLE « DÉLICE » pour la boutique
- `16-back-office-style-delice-ca.css` — Back-office, style delice.ca
- `17-back-office-menu-lateral.css` — BACK-OFFICE : MENU LATÉRAL

**`js/`**

- `config.js` — ============================================================
- `tailwind-config.js` — Couleurs et polices de Tailwind (les couleurs suivent les variables CSS de css/00-base.css)

**`js/commun/`**

- `00-demarrage.js` — debut
- `02-security-html-escaping-anti-xss.js` — SECURITY: HTML ESCAPING (ANTI-XSS)
- `03-constants-storage-key.js` — CONSTANTS & STORAGE KEY
- `04-illustrations-vectorielles-integrees-nettes-sans.js` — ILLUSTRATIONS VECTORIELLES INTÉGRÉES (NETTES, SANS IMAGE EXTERNE)
- `05-catalogue-recipe-bom-bill-of-materials.js` — CATALOGUE & RECIPE BOM (BILL OF MATERIALS)
- `06-4-styles-de-site-un-vrai.js` — 4 STYLES DE SITE : un vrai site différent par format
- `07-default-persistent-state.js` — DEFAULT PERSISTENT STATE
- `08-outils-communs-espace-entreprise.js` — OUTILS COMMUNS ESPACE ENTREPRISE
- `09-catalogue.js` — CATALOGUE
- `10-espaces-separes-par-entreprise.js` — ESPACES SÉPARÉS PAR ENTREPRISE
- `11-etape-1-galerie-mon-site.js` — ÉTAPE 1 : GALERIE & MON SITE
- `12-etape-2-gestion-du-compte-achats.js` — ÉTAPE 2 : GESTION DU COMPTE (ACHATS, STOCK, PRODUITS, PROFIL)
- `13-en-tete-du-service-ouvert.js` — EN-TÊTE DU SERVICE OUVERT
- `14-guide-des-3-etapes.js` — GUIDE DES 3 ÉTAPES
- `15-facturation-normalisee-e-mecef-benin-mode.js` — FACTURATION NORMALISÉE (e-MECeF BÉNIN — MODE SIMULATION)
- `16-paiements-en-ligne.js` — PAIEMENTS EN LIGNE
- `17-notifications-client.js` — NOTIFICATIONS CLIENT
- `18-publicite-reseaux-sociaux.js` — PUBLICITÉ RÉSEAUX SOCIAUX
- `20-carrousel.js` — CARROUSEL
- `21-format-1-vitrine-immersive.js` — FORMAT 1 : « VITRINE IMMERSIVE »
- `22-brand-view-navigation.js` — BRAND & VIEW NAVIGATION
- `23-podium-degustation.js` — PODIUM DÉGUSTATION
- `24-social-media-deep-links.js` — SOCIAL MEDIA DEEP-LINKS
- `25-4-dynamic-site-formats.js` — 4 DYNAMIC SITE FORMATS
- `26-format-2-la-carte-qui-tourne.js` — FORMAT 2 : « LA CARTE QUI TOURNE » (une création par écran, pilotée par le défilement)
- `27-format-4-coffret-a-composer-on.js` — FORMAT 4 : « COFFRET À COMPOSER » (on remplit une boîte)
- `28-create-tenant-modal.js` — CREATE TENANT MODAL
- `29-auth-modal-2fa-live-sha-256.js` — AUTH MODAL (2FA + LIVE SHA-256)
- `31-cart-2-step-hybrid-checkout.js` — CART & 2-STEP HYBRID CHECKOUT
- `33-customer-account-enterprise-back-office.js` — CUSTOMER ACCOUNT & ENTERPRISE BACK-OFFICE
- `34-animations-apparition-au-defilement-carrousel-au.js` — ANIMATIONS : APPARITION AU DÉFILEMENT, CARROUSEL AUTO, COMPTEURS
- `35-services-generes-un-service-par-ecran.js` — Services générés : un service par écran, puis la grille complète
- `36-motion-v3-site-vivant.js` — MOTION v3 : site vivant
- `37-back-office-services-presentes-dans-le.js` — BACK-OFFICE : services présentés dans le style delice.ca
- `38-format-5-luxe-en-chapitres.js` — FORMAT 5 : LUXE EN CHAPITRES
- `39-entreprise-sites-connectes.js` — ENTREPRISE & SITES CONNECTÉS
- `40-modele-delice-remplissage-et-mouvements-de.js` — MODÈLE « DÉLICE » : remplissage et mouvements de la boutique
- `41-cloud-base-de-donnees-supabase.js` — CLOUD : base de données Supabase
- `43-application-android-pwa.js` — APPLICATION ANDROID (PWA)

**`js/espace-entreprise/`**

- `01-separation-boutique-espace-entreprise.js` — SÉPARATION BOUTIQUE / ESPACE ENTREPRISE
- `19-retours-clients-reseaux-sociaux.js` — RETOURS CLIENTS & RÉSEAUX SOCIAUX
- `30-comptes-inscription-connexion-2fa-facultative.js` — COMPTES : INSCRIPTION, CONNEXION, 2FA FACULTATIVE
- `32-agenda-reviews-contact-tickets.js` — AGENDA, REVIEWS & CONTACT TICKETS
- `42-boite-de-reception-en-ligne.js` — BOÎTE DE RÉCEPTION EN LIGNE

**`js/boutique/`**

- `01-separation-boutique-espace-entreprise.js` — SÉPARATION BOUTIQUE / ESPACE ENTREPRISE
- `19-retours-clients-reseaux-sociaux.js` — RETOURS CLIENTS & RÉSEAUX SOCIAUX
- `30-comptes-inscription-connexion-2fa-facultative.js` — COMPTES : INSCRIPTION, CONNEXION, 2FA FACULTATIVE
- `32-agenda-reviews-contact-tickets.js` — AGENDA, REVIEWS & CONTACT TICKETS
- `42-boite-de-reception-en-ligne.js` — BOÎTE DE RÉCEPTION EN LIGNE

**`supabase/`**

- `schema.sql` — -- =====================================================================

## Données enregistrées dans Supabase

| Table | Contenu |
|---|---|
| `workspaces` | Une ligne par entreprise : tout le back-office (produits, stock, factures, campagnes, réseaux…) et ce que la boutique affiche |
| `orders` | Commandes passées sur la boutique |
| `bookings` | Réservations de l'agenda |
| `reviews` | Avis clients (« publié » ou « masqué ») |
| `messages` | Demandes envoyées par le formulaire de contact |
| `customers` | Fichier clients, rempli à chaque commande, réservation ou message |

Les visiteurs ne peuvent qu'ajouter des données, par les fonctions `place_order`, `book_slot`, `post_review` et `send_message`. Seul le propriétaire d'une entreprise peut lire et modifier ses données.

## Version 2 (forme « humaine ») — site principal depuis le 4 décembre 2026

- `index.html` est la v2 : même application, nouvelle page d'accueil, barre du haut et écran de connexion redessinés, animations.
  Elle est produite par `v2/make_v2.py` à partir de l'index généré : `python3 v2/make_v2.py index.html index.html`.
- L'ancienne version (`v1/`) a été retirée du site en ligne pour la sécurité : elle reste dans l'historique Git et la branche `v2-forme-humaine`.
- `v2/` redirige maintenant vers l'adresse principale.

### Logo de l'entreprise et menu du Back-Office (v2)
- Le logo s'envoie dans Back-Office > Votre entreprise. Il est réduit à 256 px et enregistré dans `company.logo` (donc public et synchronisé avec Supabase comme le reste de `company`).
- Le code est dans `v2/v2parts/logo.html` (injecté dans `index.html` et `boutique.html`) et `v2/v2parts/bo-home.html` (accueil et menu latéral en 4 groupes).

## Qualité du site (décembre 2026)
- Pages : `confidentialite.html`, `conditions.html`, `404.html` (style `css/pages.css`, script `js/pages.js`).
- `js/commun/50-qualite-consentement-mesure.js` + `css/50-qualite.css` : bandeau de consentement, mesure d'audience sans cookie (`track_view`, voir `supabase/audience.sql`), anti-spam (pot de miel, délai minimal, 5 envois par 10 min), validations en français, case « conditions » à l'inscription, bouton « Créer ma boutique gratuitement » collant sur téléphone, lien public de la boutique (`boutique.html?shop=…`).
- Tailwind n'est plus chargé depuis son CDN : `css/00-tailwind.css` est compilé avec `node v2/tw-prod.mjs` (à relancer après avoir ajouté des classes Tailwind).
- `sitemap.xml`, `robots.txt`, `favicon.ico`, `icons/favicon.svg`, `icons/apercu-ayo.jpg` (image d'aperçu 1200×630).
- Sauvegarde des données : schéma `sauvegarde` dans Supabase (copies du 6 décembre 2026, non exposées à l'API).

## Source unique du site (important)

Ce dépôt est désormais la **seule source** du site. Les anciens scripts de génération (`make_repo.py`, dossier `src_full`) ne doivent plus être relancés : ils recréeraient les fichiers d'avant et effaceraient toutes les corrections (paiement vérifié, photos en ligne, synchronisation entre appareils, pages légales…). Modifiez directement les fichiers de ce dépôt.

- Photos et logos : envoyés dans le stockage Supabase (`photos`, un dossier par commerçant). Les anciennes photos enregistrées dans le navigateur y sont déplacées automatiquement.
- Plusieurs appareils : avant chaque envoi, les changements faits ailleurs sont récupérés et fusionnés.
- Paiement : le montant est recalculé par la fonction `paiement` côté serveur ; un montant modifié dans le navigateur est refusé.

## Sécurité (audit du 7 décembre 2026)

- Aucune clé secrète dans le code ni dans l'historique Git. La clé `sb_publishable_…` de `js/config.js` est faite pour être publique ; la clé `service_role` n'est utilisée que dans les fonctions serveur (variable d'environnement Supabase).
- Formulaires publics (commande, réservation, message, avis) contrôlés par le serveur : longueurs, formats, caractères `<` et `>` refusés dans les noms, limite par adresse IP et par boutique. Le prix d'une commande est recalculé par le serveur (`_expected_total`), paiement à la livraison compris.
- Journal des activités suspectes : table `security_events`, onglet « Sécurité » de la page admin. Les IP ne sont gardées que sous forme d'empreinte.
- Visiteurs anonymes : aucun accès direct aux tables, seulement aux fonctions publiques. Fonctions internes non appelables de l'extérieur.
- Fonctions serveur : CORS limité à `https://oswaldkora91-bot.github.io`, limite par IP sur le paiement, retour après paiement seulement vers le site AYO.
- Pages : politique de sécurité (CSP) stricte, `referrer` limité, refus d'être affichées dans le cadre d'un autre site.
- Mot de passe oublié dans l'espace entreprise : lien à usage unique, valable 1 heure.
- Script SQL : `supabase/securite.sql`.

## Adresses et anciennes versions

- Adresse officielle : https://ayo-benin.vercel.app/ (publiée automatiquement à chaque envoi sur `main`). L'adresse GitHub Pages reste active en secours.
- Lien d'une boutique : `https://ayo-benin.vercel.app/nom-boutique`.
- Chaque ancienne version est gardée dans une branche : `ancienne-version-1-premiere-version`, `ancienne-version-2-forme-humaine`, `ancienne-version-3-qualite-du-site`, `ancienne-version-4-contact`, `ancienne-version-5-securite`, `ancienne-version-6-sans-demo`.
