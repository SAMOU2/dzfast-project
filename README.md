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

Modifiez `backend/.env` et renseignez au minimum : `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `JWT_SECRET`, `SUPERADMIN_EMAIL` et `SUPERADMIN_PASSWORD`. Le mot de passe superadmin doit faire au moins 10 caractères. Changez impérativement les valeurs d'exemple avant le déploiement.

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

Aucun faux stock ni faux produit commercial n'est ajouté automatiquement. Les images et produits du prototype sont des exemples visuels ; les données réelles sont à saisir dans l'administration.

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

- `POST /api/admin/auth/login`, `GET /api/admin/auth/me`, `PATCH /api/admin/auth/password`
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
- Le JWT et les identifiants MySQL sont configurés via `.env` et ne doivent pas être commités.
- Avant ouverture publique : définir un `JWT_SECRET` aléatoire fort, HTTPS, sauvegardes MySQL, règles de pare-feu, politique CORS restrictive, sauvegarde du dossier `backend/uploads` et revue de sécurité/déploiement.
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

Le projet livré n'a pas été relié à une vraie instance MySQL dans cet environnement. Après configuration de votre serveur MySQL, exécutez `npm run init-db`, puis vérifiez `/api/health` avant de tester une commande complète.

## 10. Préparation pour Octenium Particulier (cPanel)

Consultez [`DEPLOIEMENT-OCTENIUM-PARTICULIER.md`](DEPLOIEMENT-OCTENIUM-PARTICULIER.md). Le script `npm run init-db` se connecte désormais à une base précréée, ce qui convient au modèle de permissions MySQL de cPanel. Pour un serveur local/VPS où l'utilisateur a le droit `CREATE DATABASE`, `DB_CREATE_IF_MISSING=true` conserve le mode de création automatique. Le lancement Passenger s'active avec `CPANEL_PASSENGER=1`.

**Blocage à vérifier avant achat :** la fiche commerciale Octenium annonce Node.js, mais leur guide cPanel actuellement publié liste Node.js 6/8/9/10. DZFAST demande Node.js 22 ou 24 ; exigez une confirmation écrite d'une version compatible et de l'exécution continue d'Express avant de commander.

## Médias produit : une photo et effet interactif gratuit

Le formulaire Administration → Pièces ne propose désormais qu’un seul champ photo : une image JPG, PNG ou WebP, de 5 Mo maximum. Le backend enregistre cette image dans `backend/uploads` et sa référence dans `part_images`.

Sur la fiche client, React applique un effet de perspective 2.5D : le visiteur peut glisser sur l’image pour l’incliner et zoomer. Cet effet utilise React et CSS, sans bibliothèque payante, sans clé API et sans appel externe.

**Limite technique :** une photo unique reste une image plane. L’effet 2.5D ne reconstitue pas les côtés, le dos ni les dimensions réelles de la pièce. Il ne s’agit pas d’un véritable modèle volumétrique. Pour afficher un vrai objet 3D, il faut toujours un fichier GLB créé séparément (par exemple avec Blender) ; les anciens GLB et les anciennes vues 360° déjà enregistrés restent lisibles pour compatibilité, mais le nouveau formulaire ne demande plus ces fichiers.

Aucune migration MySQL n’est nécessaire pour cette évolution : les colonnes et tables historiques `model_3d_url` et `part_360_images` sont conservées afin de ne pas perdre les anciens médias.

## Correctifs qualité ajoutés (décembre 2026)

- Le code de suivi est conservé dans `sessionStorage` (le téléphone n'est jamais conservé dans le navigateur).
- Le panier peut revalider prix et stocks via `POST /api/public/cart/validate`; l'API de création de commande recalcule également le tout depuis MySQL.
- Quantités client limitées au stock connu, avec actualisation serveur avant le paiement.
- Langue FR/AR globale sur les pages publiques, direction RTL et choix mémorisé.
- Chargement Google Fonts Manrope/DM Sans, styles `:focus-visible` et messages de confirmation d'ajout au panier.
- Formulaire « Commander maintenant » en fenêtre modale accessible.
- L’effet photo 2.5D ne charge aucune bibliothèque 3D supplémentaire; les anciens modèles GLB sont lus à la demande avec le composant `@google/model-viewer`.
- Images optimisées dans le navigateur avant transfert (WebP/réduction dimensions) et limite de volume totale des photos côté API.
- Route HTML dédiée aux aperçus sociaux: `/api/public/share/parts/:id`. Définir `PUBLIC_SITE_URL` côté backend et `VITE_API_URL` en production.
- Tableau de bord enrichi avec les demandes récentes et libellés de statuts lisibles; lien Administration retiré du pied de page public.
- Accueil avec la section « Les plus vendus » basée sur `is_best_seller`.

## Photo produit interactive gratuite

Une photo unique reçoit un effet de perspective 2.5D local, sans service payant. Une photo unique ne peut pas reconstruire une géométrie 3D réelle. Voir `PHOTO-INTERACTIVE-2.5D-GRATUIT.md`.

## Menu sombre et navigation skeleton

Cette version ajoute un menu latéral d'administration sombre organisé par sections et un menu public à accents sombres. Lors d'un changement de route, un écran skeleton animé inspiré des interfaces vidéo modernes apparaît sans texte visible « Chargement ». Le contenu des pages d'administration n'est pas restructuré.
Voir `MENU-LOADER-YOUTUBE-STYLE.md`.
