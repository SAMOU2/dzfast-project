# DZFAST - Boutique React + API Express + MySQL

Projet initialisé à partir des maquettes client/admin fournies (20 pages). Le fichier ZIP du backend mentionné dans le texte de la conversation ne figurait pas parmi les pièces jointes accessibles : le backend livré ici est donc recréé à neuf, et non fusionné avec un ancien dépôt. Le dépôt contient deux applications :

- `frontend/` : React, Vite et React Router. Boutique responsive, interface française, accueil arabe RTL, recherche, filtres, pagination, fiche produit, panier, commande sans compte, confirmation et suivi.
- `backend/` : API REST Express, MySQL, authentification JWT des administrateurs, gestion du catalogue, des commandes, du stock, des tarifs de livraison, des bannières et des comptes admin.

## 1. Prérequis

- Node.js 22 ou 24 recommandé (Node.js 22 minimum pour ce projet)
- npm 10+
- MySQL 5.7+ recommandé ; vérifier la version exacte fournie par l’hébergeur

## 2. Configuration de MySQL et de l'API

Dans un terminal :

```bash
cd backend
npm install
cp .env.example .env
```

Modifiez `backend/.env` et renseignez au minimum : `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `SUPERADMIN_EMAIL` et `SUPERADMIN_PASSWORD`. Le mot de passe superadmin doit faire au moins 10 caractères. `JWT_SECRET` est **facultatif** : s'il est absent, trop court ou laissé à la valeur d'exemple, l'API génère automatiquement des clés fortes dans `backend/.secrets/` (hors Git) et les réutilise aux redémarrages.

Initialisez la base :

```bash
npm run init-db
```

Le script crée les tables dans la base indiquée, insère les 58 wilayas avec des frais à 0 DZD, les marques de départ Apple/Samsung/Oppo/Xiaomi et les catégories Afficheur/Batterie/Caméra/Tiroir SIM. Il crée également le premier compte superadmin si l'adresse n'existe pas déjà. La base doit déjà exister, sauf si `DB_CREATE_IF_MISSING=true` et que l'utilisateur MySQL dispose du privilège `CREATE DATABASE`. Sur un hébergement cPanel comme Octenium, créez d'abord la base depuis le panneau et laissez cette option à `false`.

Lancez l'API :

```bash
npm run dev
```

API : `http://localhost:5000/api`  
Contrôle santé + connexion DB : `http://localhost:5000/api/health`

## 3. Configuration et lancement du frontend

Dans un deuxième terminal :

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Ouvrez l'adresse indiquée par Vite, généralement `http://localhost:5173`.

`VITE_API_URL` doit pointer vers la racine `/api` du backend. Pour un autre environnement, ajustez aussi `CLIENT_ORIGIN` dans `backend/.env`.

## 4. Premier démarrage de la boutique

Connectez-vous à `/admin/login` avec le compte superadmin défini dans `backend/.env`.

1. Vérifiez les marques et catégories déjà insérées.
2. Ajoutez les modèles de téléphones dans **Téléphones**.
3. Ajoutez les pièces avec leurs photos, prix et stock dans **Pièces**.
4. Configurez les frais **À domicile** et **Stopdesk** pour chacune des 58 wilayas dans **Réglages**. Les valeurs sont volontairement initialisées à 0 : elles ne doivent pas rester ainsi lors de l'ouverture de la boutique si la livraison est payante.
5. Ajoutez les bannières de l'accueil et les comptes admin nécessaires.

Aucun faux stock ni faux produit commercial n'est ajouté automatiquement par `init-db`. Pour **voir immédiatement le vrai rendu complet de la boutique et de l'admin** sans tout saisir à la main, vous pouvez lancer une fois le script de démonstration facultatif (voir détails en fin de document) :

```bash
cd backend
npm run seed:demo
```

Il copie 13 visuels WebP studio détourés (transparence alpha) dans `backend/uploads/` et remplit MySQL : 8 marques avec logos, 27 modèles, 9 catégories avec icônes, 36 pièces réalistes (**1 seule photo principale chacune, comme dans l'admin**, descriptions atelier, stocks en stock / faible / rupture), 18 commandes sur les 7 derniers jours, 5 demandes de pièces, une bannière d'accueil active et les frais de livraison des 58 wilayas encore à 0. **Il est non destructif et idempotent** : rien n'est vidé, le compte admin n'est jamais touché et il peut être relancé sans doublon.

## 5. Fonctionnement principal

### Parcours client

- Le client navigue par marque, modèle, catégorie ou recherche textuelle.
- Les listes du catalogue sont paginées (`page`, `limit`) et filtrables.
- Il peut ajouter au panier ou commander directement depuis une fiche produit.
- Le formulaire demande nom, prénom, téléphone, mode de livraison et wilaya. L'adresse est obligatoire en livraison à domicile ; elle n'est pas demandée pour Stopdesk.
- Le serveur calcule les frais depuis `delivery_rates`, vérifie les stocks dans une transaction MySQL, crée un code de suivi et enregistre les lignes de commande avec le nom et le prix au moment de l'achat.
- La page de confirmation affiche le code. `/suivi` retrouve la commande sans compte à l'aide du code et du téléphone.

### Parcours admin

- Tableau de bord et alertes de stock faible.
- Création/modification/suppression des pièces et chargement d'images JPG/PNG/WebP (5 Mo par image, 8 images au maximum par pièce).
- Gestion des marques, modèles et catégories.
- Liste et détail des commandes, évolution du statut : Nouvelle → Confirmée → Expédiée → Livrée ou Annulée.
- L'annulation remet le stock en place une seule fois. Une pièce qui figure dans une commande ne peut pas être supprimée ; son historique est préservé.
- Traitement des demandes de pièces introuvables.
- Tarifs des 58 wilayas, bannières et comptes admin.

## 6. Notifications facultatives

Les nouvelles commandes peuvent être notifiées via Telegram et/ou e-mail. Renseignez les variables `TELEGRAM_BOT_TOKEN` et `TELEGRAM_CHAT_ID` et/ou les variables `SMTP_*` et `ADMIN_NOTIFICATION_EMAIL` dans `backend/.env`. Sans configuration, l'API n'envoie pas de notification. Une panne de notification est journalisée et ne bloque pas l'enregistrement d'une commande.

## 7. Routes API principales

### Publiques

- `GET /api/public/brands`, `/categories`, `/models`, `/banners`, `/wilayas`
- `GET /api/public/parts?search=&brandId=&modelId=&categoryId=&page=1&limit=12`
- `GET /api/public/parts/:id`
- `POST /api/public/orders`
- `GET /api/public/orders/track?code=...&telephone=...`
- `POST /api/public/requests`

### Administration (JWT Bearer)

- `POST /api/admin/auth/login`, `POST /api/admin/auth/refresh`, `POST /api/admin/auth/logout`, `GET /api/admin/auth/me`, `PATCH /api/admin/auth/password`
- `GET /api/admin/dashboard`
- CRUD `/api/admin/parts`, `/brands`, `/models`, `/categories`
- `GET /api/admin/orders`, `GET /api/admin/orders/:id`, `PATCH /api/admin/orders/:id/status`
- `GET /api/admin/requests`, `PATCH /api/admin/requests/:id/status`
- `GET/PUT /api/admin/settings/delivery-rates`
- CRUD `/api/admin/settings/banners`
- Gestion superadmin : `GET/POST /api/admin/admins`, `DELETE /api/admin/admins/:id`

## 8. Sécurité et mise en production

- Helmet, limitation des tentatives login (10/15 min), commandes (60/heure) et suivi (15/15 min).
- Les mots de passe admin sont hachés avec bcrypt ; les mots de passe de création et de changement ont un minimum de 10 caractères.
- Authentification admin : access token JWT signé valable **8 h** + refresh token valable **7 jours** avec rotation à usage unique. Les refresh tokens actifs sont enregistrés **hachés (SHA-256)** dans `backend/.secrets/refresh-tokens.json` (permissions `0600`) ; ils sont révoqués à la déconnexion, au changement de mot de passe et à la suppression d'un compte admin. Le frontend renouvelle automatiquement l'access token expiré puis rejoue la requête.
- Les clés `backend/.secrets/jwt-secret.key` et `jwt-refresh-secret.key` (ou `JWT_SECRET` / `JWT_REFRESH_SECRET` définis manuellement) ne doivent pas être commitées. Sauvegarder `backend/.secrets/` en même temps que `backend/uploads/` pour conserver les sessions lors d'une réinstallation.
- Avant ouverture publique : HTTPS, sauvegardes MySQL, règles de pare-feu, politique CORS restrictive, sauvegarde des dossiers `backend/uploads` et `backend/.secrets` et revue de sécurité/déploiement.
- Les frais et la méthode de paiement ne sont pas prédéfinis au-delà des tarifs wilaya ; la maquette mentionne un placeholder pour le paiement. Le site affiche donc une confirmation téléphonique et n'invente pas de paiement en ligne.

## 9. Vérifications

Depuis `backend/` :

```bash
npm run check
```

Depuis `frontend/` :

```bash
npm run build
```

Après configuration de votre serveur MySQL, exécutez `npm run init-db`, puis éventuellement `npm run seed:demo` pour peupler la démo, et vérifiez `/api/health` avant de tester une commande complète.

## 10. Déploiement sur Octenium Particulier (cPanel)

**Blocage à vérifier avant achat :** la fiche commerciale Octenium annonce Node.js, mais leur guide cPanel publié liste Node.js 6/8/9/10. DZFAST exige **Node.js 22 ou 24** et MySQL compatible : demandez une confirmation écrite de la version Node.js, de l'exécution persistante d'Express via Passenger et de la version MySQL avant de commander.

### Architecture
- `https://votredomaine.dz` → fichiers statiques React (`frontend/dist`) déposés dans `public_html/`.
- `https://api.votredomaine.dz` → API Express lancée via **Setup Node.js App** (Passenger).
- Images envoyées depuis l'admin → `backend/uploads/`, servies sous `/uploads`.

### 1. Base MySQL dans cPanel
1. Dans **MySQL Databases**, créer une base (ex. `compte_dzfast`) et un utilisateur dédié (ex. `compte_dzadmin`).
2. Associer l'utilisateur à la base avec les privilèges de création/modification des tables.
3. Relever l'hôte MySQL exact fourni par le panneau (`localhost` ou autre) et laisser `DB_CREATE_IF_MISSING=false`.

### 2. API dans « Setup Node.js App »
1. Créer le sous-domaine `api.votredomaine.dz`, puis une application Node.js **22 ou 24** (startup file : `src/server.js`).
2. Copier le contenu de `backend/` (sans `node_modules`) dans le dossier de l'application, puis cliquer **Run NPM Install**.
3. Définir les variables d'environnement :

```env
NODE_ENV=production
CPANEL_PASSENGER=1
CLIENT_ORIGIN=https://votredomaine.dz,https://www.votredomaine.dz
PUBLIC_SITE_URL=https://votredomaine.dz
JWT_SECRET=
JWT_EXPIRES_IN=8h
DB_HOST=valeur_fournie_par_octenium
DB_PORT=3306
DB_NAME=compte_dzfast
DB_USER=compte_dzadmin
DB_PASSWORD=mot_de_passe_mysql
DB_CONNECTION_LIMIT=5
DB_CREATE_IF_MISSING=false
SUPERADMIN_NAME=Super Admin
SUPERADMIN_EMAIL=admin@votredomaine.dz
SUPERADMIN_PASSWORD=un_mot_de_passe_unique_de_10_caracteres_ou_plus
UPLOAD_DIR=uploads
```

4. Dans le terminal cPanel/SSH du dossier de l'application, exécuter une fois `npm run init-db`, puis redémarrer l'application. Le script crée les tables dans la base existante, insère les 58 wilayas (tarifs à 0 DZD à configurer), les marques/catégories de départ et le superadmin.

### 3. Frontend statique
1. En local dans `frontend/`, copier `.env.production.example` vers `.env.production` et définir `VITE_API_URL=https://api.votredomaine.dz/api` (URL publique, sans aucun secret).
2. Exécuter `npm install && npm run build`.
3. Envoyer **le contenu** de `frontend/dist/` dans `public_html/` (`public/.htaccess` est inclus pour rediriger les routes React vers `index.html`).

### 4. Vérifications après publication
- `https://api.votredomaine.dz/api/health` doit renvoyer `status: ok` et `database: connected`.
- Tester connexion `/admin/login`, tarifs des 58 wilayas, création d'une pièce, commande test, décrémentation du stock, suivi (code + téléphone) et annulation (remise en stock).
- Ne jamais publier `.env` ni `backend/.secrets/`. Sauvegarder régulièrement MySQL, `backend/uploads/` et `backend/.secrets/` (pour conserver les sessions admin 8 h / refresh 7 jours). Laisser Passenger gérer le processus (pas de PM2/Docker) avec un pool MySQL modeste (`DB_CONNECTION_LIMIT=5`).

## Médias produit : rotation 3D automatique depuis une simple photo

Le formulaire Administration → Pièces ne demande qu’une seule photo : JPG, PNG ou WebP (5 Mo maximum). La transparence d’un PNG détouré est conservée lors de l’optimisation WebP (`alpha: true`). Le backend enregistre l’image dans `backend/uploads` et sa référence dans `part_images`, sans changement de schéma MySQL.

Sur la fiche client (`/piece/:id`), **la rotation 3D s’affiche directement, sans onglets ni boutons superposés**, dès qu’une photo existe (`Photo3DRotator.jsx` + `utils/photo3d.js`), entièrement en local dans le navigateur, sans bibliothèque 3D, sans clé API et sans service payant :

- **Préparation automatique de la silhouette** : si le PNG/WebP a déjà de la transparence, elle est utilisée directement ; sinon, sur un fond clair uniforme (fond blanc studio), un flood-fill depuis les bords détoure uniquement le fond extérieur (les zones blanches internes à la pièce sont préservées), puis l’image est recadrée sur la pièce. Des garde-fous évitent tout détourage sur fond sombre/coloré ou image vide.
- **Volume 3D extrudé GPU** (`preserve-3d`, 14 tranches détourées / 10 en repli) : face avant couleur, tranche assombrie, face arrière, reflet spéculaire et ombre au sol dynamique.
- **Interactions à la main** : rotation automatique à 360° dès l’affichage (reprise 1,8 s après manipulation), **glisser main/souris/doigt avec inertie** sur toute la surface, zoom à la molette / pincement pavé tactile. Aucun bouton ni badge ne recouvre la pièce ; la discrète indication « Glissez à la main pour tourner » disparaît dès le premier glissement. Raccourcis clavier facultatifs : flèches (tourner), `+`/`-` (zoom), `Espace` (pause/reprise auto), `Échap` (réinitialiser). Sur mobile, le geste vertical reste réservé au défilement de la page (`touch-action: pan-y`).
- **Performance & accessibilité** : animation hors React (`requestAnimationFrame` → `transform` GPU), pause hors écran ou onglet masqué, cache mémoire limité à 8 pièces, `prefers-reduced-motion` respecté (auto-rotation coupée par défaut), FR/AR.
- **Repli sûr** : si la lecture canvas est bloquée (CORS non configuré pour l’origine du site) ou indisponible, la photo d’origine tourne quand même en volume 3D carte, sans erreur.
- **Aucun onglet ni bouton de changement de vue sur aucune pièce** : la meilleure vue s’affiche directement et se tourne à la main — modèle `.glb` existant en priorité (repli automatique s’il échoue), sinon vraie séquence 360° historique (glissement direct, indication auto-masquée au premier geste), sinon rotation 3D générée depuis la photo. Flèches et vignettes uniquement lorsque plusieurs photos existent. Aucune bannière explicative ni GIF de démonstration sous la photo sur la fiche produit (`RotationDemo` retiré).

**Limite technique honnête :** à partir d’une seule photo plane, le volume 3D est une extrusion simulée — la face arrière affichée est un miroir assombri de la photo, pas la vraie géométrie ni les détails invisibles du dos de la pièce (qui nécessiteraient un vrai modèle 3D/GLB ou plusieurs photos).

## Correctifs qualité ajoutés (décembre 2026)

- Le code de suivi est conservé dans `sessionStorage` (le téléphone n'est jamais conservé dans le navigateur).
- Le panier peut revalider prix et stocks via `POST /api/public/cart/validate`; l'API de création de commande recalcule également le tout depuis MySQL.
- Quantités client limitées au stock connu, avec actualisation serveur avant le paiement.
- Langue FR/AR globale sur les pages publiques, direction RTL et choix mémorisé.
- Chargement Google Fonts Manrope/DM Sans, styles `:focus-visible` et messages de confirmation d'ajout au panier.
- Formulaire « Commander maintenant » en fenêtre modale accessible.
- La rotation 3D depuis photo ne charge aucune bibliothèque 3D supplémentaire (l’ancienne vue 2.5D et les onglets `Rotation 3D / Photo / Vue 360° / Modèle 3D` ont été supprimés) ; les anciens modèles GLB sont lus à la demande avec `@google/model-viewer`.
- Images optimisées dans le navigateur avant transfert (WebP/réduction dimensions) et limite de volume totale des photos côté API.
- Route HTML dédiée aux aperçus sociaux: `/api/public/share/parts/:id`. Définir `PUBLIC_SITE_URL` côté backend et `VITE_API_URL` en production.
- Tableau de bord enrichi avec les demandes récentes et libellés de statuts lisibles; lien Administration retiré du pied de page public.
- **Les plus vendus synchronisés** (`utils/partSales.js`) : une pièce est une meilleure vente si elle a **au moins 1 unité vendue hors commandes annulées** (même base que le dashboard admin) **ou** si elle est cochée « Meilleure vente ». Même règle et même tri (`units_sold DESC`) sur l’accueil (`/public/parts?bestSeller=1&limit=4`), « Tout voir » du Catalogue (sélecteur `Tous / Nouveautés / Les plus vendus` désormais synchronisé avec `?bestSeller=1` / `?new=1`, titre adapté, badge « Top vente »), « Produits populaires → Voir tout » (`/admin/pieces?bestSeller=1`) et le sélecteur « Mise en avant » de l’admin Pièces (badge avec nombre d’unités vendues).
- **État réel du stock (Tableau de bord ↔ Pièces)** : seuil unique `LOW_STOCK_THRESHOLD` (défaut **5**, `.env`). La carte dashboard **« État du stock »** affiche la vérité comptable — `total_parts`, `total_units`, et 3 états **mutuellement exclusifs** dont la somme vaut toujours le total : **En stock (`> seuil`) + Faible (`1…seuil`) + Rupture (`0`)** (`stock_overview`), plus les vraies quantités des pièces triées par urgence (`stock_parts`) avec pastille verte/orange/rouge. « Voir tout » ouvre **toutes** les pièces (`/admin/pieces`), chaque pilule ouvre son filtre exact (`?stock=healthy|low|out`). `PartsPage` resynchronise ses filtres à chaque changement d’URL même montée sous `AdminContentSkeleton`, affiche « Réinitialiser les filtres » et un état vide explicite + « Voir toutes les pièces (N) ».
- **Médias jamais cassés** (`utils/localMedia.js`) : l’API vérifie sur le disque chaque URL `/uploads/...` (cache 10 s) — un fichier manquant/supprimé est filtré de `images` / `images360` (`null` sur les cartes → placeholder propre). Côté client (`ProductMediaViewer`), la vue 360° n’est choisie que s’il existe **au moins 2 vues** et **bascule automatiquement sur la photo principale en 3D** si une vue 360° échoue (404/réseau) : plus jamais de « vue 1 sur 1 » cassée alors que la photo existe.
- **Une seule photo principale par pièce, garantie à tous les niveaux** : l'admin n'accepte qu'une photo (`maxCount: 1`) ; `GET /api/public/parts/:id` et `GET /api/admin/parts/:id` ne renvoient **que la 1re photo valide** même si d'anciennes lignes supplémentaires subsistent dans `part_images` ; remplacer la photo dans l'admin (`PUT`) purge toutes les anciennes lignes de la pièce sans effacer du disque un fichier encore référencé ailleurs (ex. visuels `demo-*.webp` partagés) ; `ProductMediaViewer` et `SiteContentSkeleton` n'affichent **ni flèches ni vignettes** (grande photo 3D unique, sans saut de mise en page au chargement). Les visuels `demo-*.webp` réécrits sous le même nom par `seed:demo` sont servis avec `Cache-Control: public, max-age=0, must-revalidate` (revalidation ETag `304`), tandis que les uploads admin à nom unique restent en `max-age=604800, immutable`.
- **Nouveaux produits synchronisés** : une pièce est une nouveauté si elle a été **ajoutée depuis moins de `NEW_PRODUCT_DAYS` jours** (défaut **30**, `.env`, basé sur `created_at` — y compris les pièces créées avant l’option) **OU** si elle est épinglée manuellement « Nouveau produit » (`is_new = 1`, coché par défaut à la création, la conserve au-delà de 30 jours). Même règle (`IS_NEW_PRODUCT_SQL`) pour l’accueil (`?new=1&limit=4`), le badge « Nouveautés » (`is_new || is_recent`), « Tout voir » du Catalogue et le filtre « Mise en avant → Nouveaux produits » de l’admin Pièces.
- **Catalogue client entièrement fonctionnel** : fil d’Ariane **Accueil / Catalogue** cliquable (« Accueil » → `/`, « Catalogue » → tout le catalogue sans filtre + rubrique active affichée), **pagination réparée** (`setFilter('page', …)` n’efface plus le numéro de page et remonte en haut), filtres **Marque → Modèle (dépendants)** + Catégorie + Mise en avant synchronisés avec l’URL (aucun `modelId` orphelin d’une autre marque), pastilles de filtres actifs + bouton **Réinitialiser** et bouton **Voir tout le catalogue** dans l’état vide ; liens Marque et Modèle également cliquables dans les fils d’Ariane Modèle et Produit.
- **Resynchronisation sans F5** : `Cache-Control: no-store` sur `/api/*` + hook `useRefetchOnVisible` (Accueil, Catalogue, Dashboard admin, Pièces admin) qui recharge automatiquement les données au retour sur l’onglet après l’avoir quitté (aucune requête supplémentaire au montage).
- Graphique « Montants commandés » (7 jours) : vraies valeurs en DZD sur l’axe (graduations entières adaptées, jamais « 0k »), montant exact affiché au-dessus de chaque jour avec vente, infobulle date + DZD + nombre de commandes, et dates MySQL `DATE_FORMAT(..., '%Y-%m-%d')` sans décalage d’un jour en UTC+1.
- Accueil avec la section « Les plus vendus » basée sur `is_best_seller`.

## Marques et logos prédéfinis

Dans **Administration → Marques & catégories**, 23 marques disposent d'un logo vectoriel local (`frontend/public/brand-logos/*.svg`) : Apple, Samsung, Xiaomi, Oppo, Infinix, Itel, Tecno, Huawei, Honor, Realme, Vivo, Nokia, OnePlus, Redmi, Poco, ZTE, Motorola, Google Pixel, Nothing, TCL, Condor, Iris et Sony.

- Cliquer sur une marque prédéfinie remplit son nom et sélectionne son logo (`logo_url = "preset:<slug>"`).
- Saisir un nom connu (ex. `huawei`, `One Plus`, `Google Pixel`) sélectionne automatiquement le logo correspondant.
- Toute autre marque peut être ajoutée librement, avec import facultatif d'un logo JPG/PNG/WebP (≤ 2 Mo, redimensionné en WebP avec transparence conservée) ; sans logo, une initiale est affichée.
- Les marques déjà en base sans `logo_url` affichent automatiquement leur logo prédéfini dès que leur nom correspond : aucune migration SQL n'est nécessaire.
- Sur la boutique, « Acheter par marque » présente des cartes blanches épurées affichant **uniquement le logo** de chaque marque (toute la carte est cliquable vers `/marque/:id`, avec le nom de la marque en texte sobre si aucun logo n'existe), et la page `/marque/:id` affiche le logo dans son en-tête.

## Icônes prédéfinies des catégories & bandeau défilant des marques

- **Icônes prédéfinies des catégories de pièces** (`utils/categoryIcons.js` + `components/CategoryIcon.jsx`) : **15 pictogrammes vectoriels métier en `currentColor`** (Afficheur, Batterie, Caméra, Lentille caméra, Connecteur de charge, Tiroir SIM, Haut-parleur, Microphone, Nappe/Flex, Vitre arrière/Coque, Carte mère/IC, Vibreur, Boutons Power/Volume, Outils & Adhésifs, Autre pièce — dont Tiroir SIM, Nappe et Boutons dessinés sur mesure).
  - **Détection automatique par le nom** (FR/AR, accents ignorés, clés courtes en mot entier pour éviter les faux positifs, clés longues prioritaires : « Vitre caméra » → Lentille avant Caméra) : les catégories existantes (`Afficheur`, `Batterie`, `Caméra`, `Tiroir SIM`) ont immédiatement la bonne icône sur l’accueil sans modification, et une catégorie inconnue reçoit l’icône « Autre pièce » au lieu du caractère `◌`.
  - **Admin → Marques & catégories → Catégories de pièces** : aperçu en direct, grille cliquable des icônes prédéfinies, bouton **Automatique** (tant qu’aucune icône n’est forcée, `icon_url` reste `null` et suit les renommages), modification/annulation et vraies icônes dans la liste. Le backend valide `icon_url` (`sanitizeCategoryIconValue` : `preset:<slug>`, `/uploads/...`, `https://...` ou `null`).
- **« Nos marques / Acheter par marque » en bandeau publicitaire** (`components/BrandMarquee.jsx`) : cartes **logo seul** cliquables défilant **lentement de droite à gauche** (~42 px/s, durée calculée selon le nombre de logos) en boucle continue (`2` groupes identiques + `translateX(-50%)`), répétition automatique (≥ 9 tuiles par groupe) pour n’avoir **aucune coupure même avec 2–3 marques** sur grand écran, fondu latéral, **pause au survol / focus clavier**, clones retirés de la tabulation et des lecteurs d’écran, et **repli en grille statique** sous `prefers-reduced-motion: reduce`.

## Bannières de l'accueil (promotions & annonces)

- **Affichage boutique** (`HomePage.jsx` → `PromoBanner`) : dès qu'au moins une bannière est active, elle apparaît **entre « Nos marques / Acheter par marque » et « Nouveaux produits »** (plusieurs bannières s'empilent verticalement ; aucune bannière active = section totalement masquée). Fond bleu nuit, titre blanc, image de fond optionnelle assombrie (`opacity: .35`) pour garder le texte lisible.
- **Navigation cliquable** : lien interne (`/catalog?new=1`, `/catalog?search=batterie`, `/demande`…) rendu en `<Link>` React sans rechargement ; URL externe `https://…` ouverte dans un nouvel onglet (`noopener noreferrer`) ; vide = `/catalog`. Les valeurs dangereuses (`javascript:`, `//hôte`) sont rejetées par le backend (`sanitizeBannerLink`) et neutralisées côté client (repli `/catalog`, y compris pour d'anciennes lignes en base).
- **Upload dédié** (`bannerUpload.single('image')`) : instance Multer propre au champ `image` (JPG/PNG/WebP, **5 Mo max**), distincte de `images` (photos pièces) et `logo` (marques). Les erreurs Multer (`LIMIT_FILE_SIZE`, champ inattendu) renvoient `413`/`400` explicites au lieu d'une `500` générique, et tout fichier uploadé est supprimé du disque si la validation ou l'insertion SQL échoue.
- **Admin → Réglages → Bannières de l'accueil** : erreurs et confirmations affichées **directement dans le panneau** (visibles sans remonter en haut des 58 wilayas), contrôle format/poids avant envoi (saisie conservée en cas d'échec), aperçu avant enregistrement, réinitialisation complète du champ fichier après succès, bouton **Modifier / Annuler** (sans nouvelle image, l'image actuelle est conservée) et **Activer / Désactiver / Supprimer** (la suppression retire aussi le fichier `/uploads`).

## Footer boutique professionnel

- **Couleurs et contraste** : dégradé ardoise profond (`#111526 → #0b0e19`) surmonté d’un fin liseré rouge DZFAST, titres blancs, liens `#b4bdd1` lisibles (survol blanc avec micro-décalage adapté au RTL), pictogrammes rouges doux, et barre inférieure `#080b13` distincte.
- **4 colonnes équilibrées** : marque + badges « Paiement à la livraison » / « 58 wilayas desservies », **Boutique** (Catalogue, Nouveautés, Meilleures ventes, Panier), **Service client** (Suivi de commande, Demander une pièce, Commander sans compte) et **Livraison & paiement** (Domicile/Stopdesk, espèces à la réception, confirmation téléphonique). Traductions FR/AR complètes ; grille 4 → 2 → 1 colonnes.
- **Toujours collé en bas de l’écran** : `.site-layout` en colonne `min-height: 100dvh` avec `.site-footer { margin-top: auto }` élimine toute bande blanche sous le footer sur les pages courtes (recherche vide, panier vide, suivi, demande).
- **Zéro débordement horizontal mobile (320 px / 390 px)** : grille de recherche de l’en-tête en `minmax(0, 1fr)` + `min-width: 0` et espacements compacts de la navigation ≤ 760 px / ≤ 360 px — plus de bande blanche latérale lors d’un glissement horizontal sur mobile.

## Menu sombre et chargement squelette cohérent (admin & boutique)

L'administration utilise un menu latéral sombre organisé par sections, et la boutique un en-tête à accents sombres. Au clic sur un onglet admin (ou au rafraîchissement F5), le vrai menu et la vraie barre supérieure restent fixes : seule la zone `.admin-content` affiche dès la première frame un squelette adapté à la page cible (tableau et filtres pour Pièces/Commandes, étapes et 2 panneaux pour Détail commande, tarifs wilayas pour Réglages, grille sombre pour Tableau de bord, etc.).

**Côté client (boutique), même moteur que l'admin** (`components/SiteContentSkeleton.jsx` branché dans `ClientLayout`) :
- Le **vrai `SiteHeader` et le vrai `SiteFooter` restent toujours visibles et ne sont jamais remontés, recouverts ni dupliqués** ; seule la zone `.site-content-stage` affiche dès la première frame un squelette adapté à la route : **Accueil** (hero + confiance + 4 catégories + bandeau marques + 4 cartes), **Catalogue** (fil d'Ariane + recherche + 4 filtres + 12 cartes + pagination), **Marque** (logo + 6 cartes modèles), **Modèle** (8 cartes pièces), **Fiche pièce** (galerie 390 px + 4 vignettes + prix/stock/quantité/actions), **Panier**, **Suivi** et **Demande**.
- La vraie page reste montée mais masquée (`.site-content-outlet.is-loading` : `height: 0`, `overflow: hidden`, `visibility: hidden`, `aria-hidden`) : ses requêtes partent immédiatement, **sans flash de « Aucun produit » ni d'anciens résultats lors d'un changement de filtre/page**, puis le contenu rempli est révélé avec le même fondu `cs-reveal`.
- **Mêmes timings que l'admin** : 60 ms de calme après la dernière requête et plancher anti-clignotement de 220 ms uniquement si une requête API a eu lieu ; une page sans requête au montage (`/demande`, `/confirmation`, `/suivi`, `/panier` vide) est révélée dès le premier tick (~40 ms), sans délai artificiel (le footer reste exactement collé en bas sur écran haut).
- **Géométrie calquée sur les vraies pages** (cartes produit squelette = vraies cartes au pixel près, mêmes breakpoints 4 → 3 → 2 colonnes, fiche empilée 280 px sur mobile), zéro débordement horizontal jusqu'à 320 px, RTL arabe complet (`aria-label="جارٍ تحميل الصفحة"`), classes `sk-*` isolées des classes réelles, et animations coupées sous `prefers-reduced-motion: reduce`.
- Sur **Suivi de commande**, la recherche d'un code conserve le formulaire visible et affiche un squelette inline du résultat (4 étapes + récapitulatif) à la place du vide.

- Le contenu réel reste monté mais masqué pendant ses appels API : aucun flash de page vide ni double squelette.
- Le squelette disparaît dès que les requêtes sont terminées (60 ms de calme), avec un plancher anti-clignotement de 220 ms et sans attente artificielle supplémentaire.
- Retour en haut de page à chaque changement d'onglet ; re-cliquer sur l'onglet actif ne relance aucun chargement ; aucun squelette sur `/admin/login`.
- **Menu fixe et scroll indépendant sur desktop (`≥ 761 px`)** : `.admin-shell` est verrouillé à `100dvh` ; la sidebar garde exactement la hauteur de l'écran avec le logo en haut et **Superadmin / Déconnexion / Voir le site toujours visibles en bas** (seule la liste des sections défile en interne si l'écran est bas). `.admin-main` défile indépendamment sous la topbar fixe et repart en haut (`mainRef.scrollTop = 0`) à chaque changement d'onglet, quelle que soit la longueur du Dashboard ou des listes.
- En développement, si `npm run dev:web` tournait déjà avant une mise à jour du chargeur, l'arrêter (`Ctrl+C`) puis le relancer pour vider le cache mémoire de Vite.

## Jeu de démonstration complet (`npm run seed:demo`)

Depuis `backend/` (après `npm run init-db`) :

```bash
npm run seed:demo
```

Conçu pour visualiser le **vrai design** de chaque écran client et admin avec de **vraies lignes MySQL** et de **vrais fichiers sur disque** (aucune donnée fictive codée en dur dans React) :

- **Visuels locaux versionnés** (`backend/src/config/demo-assets/`, 13 fichiers WebP, ~0,44 Mo) : 12 photos studio de pièces détachées (10 pièces types + 2 variantes miroir d’écrans, 800×800) + 1 bannière panoramique (1600×320). Les 12 visuels produits sont **pré-détourés avec canal alpha** et la pièce entière reste à ≥ 40 px des bords : `Photo3DRotator` utilise directement la silhouette alpha (aucun flood-fill bloqué par une pièce touchant le cadre, aucune tranche coupée ni reste de fond en rotation 3D). Le script les copie **à plat** dans `backend/uploads/` (compatible avec `localMedia.js`).
- **Catalogue** : 8 marques disposant toutes d'un logo SVG natif (Apple, Samsung, Xiaomi, Redmi, Poco, Oppo, Infinix, Tecno), 27 modèles (dont 6 Apple et 6 Samsung), 9 catégories avec icônes `preset:*` et **36 pièces** (prix DZD réalistes, descriptions techniques complètes, **1 photo principale par fiche**, identique à la carte catalogue et à l'admin → grande photo manipulable en rotation 3D à la main, sans 2e vignette ni flèches superflues).
- **Nouveautés & meilleures ventes** : dates `created_at` étalées (16 récentes < 30 jours + 1 pièce plus ancienne épinglée `is_new = 1`, soit 17 nouveautés / 2 pages sur 36 pièces / 3 pages catalogue) ; meilleures ventes calculées **uniquement à partir des vraies quantités vendues hors commandes annulées** (`is_best_seller = 0` partout).
- **Stocks variés** : pièces en stock, **6 en stock faible** (`≤ LOW_STOCK_THRESHOLD`) et **4 en rupture** (`0`) pour voir badges, boutons désactivés et filtres admin `healthy / low / out`.
- **Commandes réalistes** : 18 commandes `DZDEMO0001` … `DZDEMO0018` réparties sur **chacun des 7 derniers jours** (dates calculées côté MySQL entre minuit et `NOW()` pour aujourd'hui : graphique DZD du dashboard rempli quelle que soit l'heure), statuts `nouvelle`, `confirmee`, `expediee`, `livree` et 1 `annulee` (`stock_restored = 1`, non déduite du stock). Frais de port lus depuis `delivery_rates`.
- **Suivi client testable immédiatement** sur `/suivi` (également affichés dans la console à la fin du script) :
  - `DZDEMO0007` + `0550789007` (expédiée)
  - `DZDEMO0012` + `0770234512` (livrée)
  - `DZDEMO0017` + `0661789017` (nouvelle)
- **Demandes & bannière** : 5 demandes de pièces (`3 nouvelles`, `2 traitées`) et 1 bannière active menant à `/catalog?new=1`.
- **Livraison 58 wilayas** : tarifs réalistes domicile/stopdesk appliqués **uniquement** aux wilayas manquantes ou encore à `0 / 0`.

**Garanties de sécurité des données :**
1. **Aucune suppression** : aucun `DROP` / `TRUNCATE` / `DELETE`, et la table `admins` n'est jamais lue ni modifiée.
2. **Personnalisations préservées** : logos de marques, images de modèles, icônes de catégories non vides et tarifs de livraison déjà configurés ne sont jamais écrasés.
3. **Idempotent** : relances illimitées sans doublons (clés stables : `slug` des pièces `dz-*`, `code_suivi`, `image_url` de la bannière, `phone + part_name` des demandes). Les galeries vides reçoivent **1 seule photo principale** ; si une pièce démo possède encore des images ajoutées par d'anciennes versions du seed (`demo-*-detail.webp` ou `demo-*-verso.webp`), elles sont retirées automatiquement pour ne garder qu'**une seule photo**, **sans jamais supprimer ni modifier une photo personnalisée** ajoutée dans l'admin.
4. **Vérité du stock à chaque relance** : `stock = MAX(0, stock_initial − Σ quantités des commandes non annulées)` en comptant aussi les vraies commandes passées sur la boutique. Annuler une commande de démo dans l'admin reste définitif et remet bien le stock à jour.
5. **Retrait pour la production** : les pièces démo sont identifiables par leur slug `dz-…` et les commandes par `DZDEMO…` ; utilisez `init-db` seul si vous ne souhaitez aucune donnée d'exemple.
