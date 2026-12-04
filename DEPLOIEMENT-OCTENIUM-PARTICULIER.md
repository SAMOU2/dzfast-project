# DZFAST — Préparation au forfait Octenium Particulier

Ce guide prépare le projet pour un hébergement mutualisé cPanel. Il ne garantit pas à lui seul que le forfait peut exécuter l'API : **Octenium doit confirmer une version Node.js moderne**.

## 1. Compatibilité à confirmer avant l'achat

La page commerciale Octenium annonce Node.js, cPanel, 150 Go, 5 boîtes e-mail, sauvegarde hebdomadaire et SSL. Sa fiche technique détaillée indique aussi 5 bases MySQL et MySQL 5.x.

En revanche, l'article Octenium consacré à `Setup Node.js App` mentionne Node.js 6.x, 8.x, 9.x ou 10.x. Ces versions ne conviennent pas à cette version de DZFAST : le backend utilise les modules ES, `helmet` 8 et des dépendances modernes. Demandez une confirmation écrite de **Node.js 22 ou 24**, de l'exécution persistante d'Express via Passenger et de la version exacte de MySQL. Ne commandez pas avant cette confirmation.

## 2. Architecture prévue

- `https://votredomaine.dz` : frontend React compilé en fichiers statiques, déposés dans `public_html`.
- `https://api.votredomaine.dz` : API Express lancée comme application Node.js cPanel/Passenger.
- MySQL : une base créée depuis cPanel, utilisée par l'API.
- Images des produits : dossier `backend/uploads` servi par l'API sous `/uploads`.

Le frontend de production ne nécessite pas un processus Node.js permanent : Vite le compile une fois en fichiers statiques. Node.js reste nécessaire pour l'API Express.

## 3. Création de la base MySQL dans cPanel

1. Ouvrir **MySQL Databases** dans cPanel.
2. Créer une base, par exemple `dzfast` (cPanel peut la préfixer : `compte_dzfast`).
3. Créer un utilisateur dédié, par exemple `dzadmin` (également potentiellement préfixé).
4. Associer l'utilisateur à la base et lui accorder les privilèges requis pour créer/modifier les tables.
5. Noter l'hôte MySQL exact indiqué par Octenium. Il peut être `localhost`, mais ne le supposez pas si le panneau donne une autre valeur.

Le forfait indique 5 bases MySQL sur sa fiche technique ; DZFAST n'en utilise qu'une.

## 4. Préparer l'API dans cPanel

À effectuer uniquement après confirmation de Node.js 22/24 :

1. Créer un sous-domaine `api.votredomaine.dz`.
2. Dans **Setup Node.js App**, créer une application de production.
3. Choisir Node.js 22 ou 24.
4. Définir l'application root, par exemple `dzfast-api`, et le startup file `src/server.js`.
5. Copier le contenu du dossier `backend/` dans le dossier de l'application (sans `node_modules`).
6. Lancer **Run NPM Install** depuis le gestionnaire cPanel.
7. Ajouter les variables d'environnement décrites ci-dessous. Pour Passenger, mettre `CPANEL_PASSENGER=1` et ne pas définir `PORT`.
8. Démarrer/redémarrer l'application dans cPanel.

Variables d'environnement minimales :

```env
NODE_ENV=production
CPANEL_PASSENGER=1
CLIENT_ORIGIN=https://votredomaine.dz,https://www.votredomaine.dz
JWT_SECRET=une_valeur_aleatoire_longue_et_secrete_de_32_caracteres_ou_plus
JWT_EXPIRES_IN=8h
DB_HOST=valeur_fournie_par_octenium
DB_PORT=3306
DB_NAME=prefixe_dzfast
DB_USER=prefixe_dzadmin
DB_PASSWORD=mot_de_passe_mysql
DB_CONNECTION_LIMIT=5
DB_CREATE_IF_MISSING=false
SUPERADMIN_NAME=Super Admin
SUPERADMIN_EMAIL=admin@votredomaine.dz
SUPERADMIN_PASSWORD=un_mot_de_passe_unique_de_10_caracteres_ou_plus
UPLOAD_DIR=uploads
```

Ne publiez jamais `.env`, ne partagez pas les identifiants et ne les mettez pas dans React. `VITE_*` est visible dans le navigateur et ne doit contenir aucun secret.

### Initialiser les tables

Une fois l'application installée et ses variables DB définies, ouvrir le terminal cPanel/SSH, entrer dans le dossier de l'application et exécuter une seule fois :

```bash
npm run init-db
```

Sur cPanel, le script se connecte à une base déjà créée : il n'essaie pas de faire `CREATE DATABASE`, car les comptes MySQL mutualisés n'ont généralement pas ce privilège. Il crée les tables, insère les 58 wilayas, les marques et catégories de départ et crée le superadmin.

Puis redémarrer l'application Node.js.

## 5. Compiler et publier React

Sur votre ordinateur, dans le dossier `frontend/` :

1. Copier `.env.production.example` vers `.env.production`.
2. Modifier `VITE_API_URL` avec l'adresse réelle de votre API, par exemple `https://api.votredomaine.dz/api`.
3. Exécuter :

```bash
npm install
npm run build
```

4. Envoyer **le contenu** du dossier `frontend/dist/` dans `public_html/` avec le gestionnaire de fichiers ou FTP.

Le fichier `frontend/public/.htaccess` est copié dans `dist/` par Vite et permet aux routes React (ex. `/suivi`, `/admin/login`) de retourner vers `index.html` sur un serveur Apache compatible.

## 6. Tests après publication

- Ouvrir `https://api.votredomaine.dz/api/health` : résultat attendu `status: ok` et `database: connected`.
- Ouvrir le site, vérifier catalogue et images.
- Se connecter à `/admin/login` avec le superadmin configuré.
- Configurer les tarifs domicile/Stopdesk des 58 wilayas.
- Créer une pièce de test et passer une commande de test.
- Vérifier que le stock diminue, que le suivi fonctionne avec code + téléphone et qu'une annulation restaure le stock.

## 7. Limites et bonnes pratiques du forfait mutualisé

- Le forfait est mutualisé : ressources CPU/RAM et nombre de processus Node autorisés doivent être confirmés par Octenium.
- Préférer une seule application Express, un seul pool MySQL modeste (5 connexions par défaut), pas de Docker, pas de PM2/root : laisser cPanel Passenger gérer le processus.
- Le plan annonce des sauvegardes hebdomadaires ; effectuer aussi des exports SQL réguliers et conserver une copie hors hébergement.
- Le plan annonce une limite de 150 Go et 5 boîtes e-mail ; optimiser les images et surveiller l'espace utilisé.
- Les tarifs des wilayas sont initialisés à zéro : les définir avant l'ouverture commerciale.

## 8. Si Octenium ne propose que Node.js 6–10

Ne déployez pas le backend actuel sur ces versions. Elles sont obsolètes et incompatibles avec la pile moderne de DZFAST. Choisissez un hébergement Node.js moderne (VPS ou plateforme adaptée) et vérifiez si MySQL Octenium accepte les connexions distantes avant d'envisager de conserver seulement la base chez Octenium.

## Médias 360° et 3D des pièces

La fiche admin accepte une seule photo JPG/PNG/WebP de 5 Mo maximum. La boutique applique à cette photo un effet interactif de perspective 2.5D local (React/CSS), sans clé API ni service payant. Les fichiers sont servis depuis `/uploads`. Les anciens GLB et anciennes séquences 360° restent conservés pour compatibilité, mais ne sont plus demandés dans le nouveau formulaire.

Pour une base DZFAST déjà créée, exécutez `npm --prefix backend run init-db` après le déploiement du nouveau code : la migration ajoute `parts.model_3d_url` et crée `part_360_images` sans réinitialiser les données existantes. Gardez `DB_CREATE_IF_MISSING=false` sur cPanel.

Avant l'achat de l'hébergement, confirmer auprès d'Octenium les limites d'upload et de stockage du forfait. Le backend limite la photo principale à 5 Mo.


## Variables complémentaires pour les améliorations UX et le partage

Dans `backend/.env`, ajouter l'URL publique réelle du site pour produire les liens canoniques des aperçus Facebook/Instagram :

```env
PUBLIC_SITE_URL=https://votredomaine.dz
```

Dans `frontend/.env.production`, configurer l'URL de l'API (elle est publique, ne jamais y placer de mot de passe ou de secret) :

```env
VITE_API_URL=https://api.votredomaine.dz/api
```

L'URL de partage social à utiliser est fournie par l'API sur `/api/public/share/parts/:id`; cette route renvoie les balises Open Graph côté serveur, puis redirige le visiteur vers la fiche React. Les métadonnées ajoutées par React servent en plus aux navigateurs et aux outils de partage exécutant JavaScript.

## Panier, langues et médias

- Le panier appelle `/api/public/cart/validate` pour rafraîchir prix, disponibilité et stock. La création de commande recalcule de toute façon les prix et revérifie le stock dans une transaction MySQL.
- Les pages publiques suivent la langue FR/AR. Le choix est mémorisé dans le navigateur; le document passe en `dir=rtl` en arabe.
- Les images sélectionnées dans l'administration sont redimensionnées et encodées en WebP dans le navigateur avant l'envoi. Les anciennes images déjà stockées ne sont pas automatiquement recompressées.
- L’image principale est chargée seule. L’effet de perspective n’ajoute aucun téléchargement de modèle. `@google/model-viewer` reste chargé à la demande uniquement pour les anciens produits déjà associés à un GLB.
