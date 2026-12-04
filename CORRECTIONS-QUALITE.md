# DZFAST — Correctifs qualité et expérience client

Cette version regroupe les corrections demandées sur l'interface React, l'API Express et les données MySQL. Elle conserve les fonctions catalogue, commandes, livraison, administration, 3D et 360°.

## Corrections incluses

1. **Suivi après actualisation** : le code de suivi est conservé dans `sessionStorage` et reste prérempli après rafraîchissement. Le téléphone n'est pas mémorisé : il demeure nécessaire pour authentifier la consultation.
2. **Français / arabe** : choix de langue accessible dans l'en-tête public, mémorisé et appliqué sur les pages publiques avec `dir=rtl` en arabe.
3. **Polices** : Manrope et DM Sans sont chargées depuis Google Fonts, avec polices système de repli.
4. **Accessibilité** : styles `:focus-visible`, annonces `aria-live` pour les retours panier/chargement et libellés de contrôles.
5. **Panier fiable** : nouvel endpoint `POST /api/public/cart/validate` renvoie les prix/stock actuels; quantités plafonnées au stock connu; le serveur recalcule encore les prix et verrouille le stock lors de la création de commande.
6. **Ajout panier** : confirmation visible dans le bouton et message annoncé par lecteur d'écran.
7. **Commander maintenant** : le formulaire s'ouvre dans une fenêtre modale, visible et défilable.
8. **Performances** : `@google/model-viewer` est importé uniquement quand un client ouvre l'onglet 3D d'un produit qui a un GLB. Les images 360° sont préchargées localement autour de l'image active, pas toutes les 36 en même temps. Les fichiers image choisis par l'admin sont redimensionnés et convertis en WebP dans le navigateur avant envoi. L'API limite les photos à 5 Mo chacune, 30 Mo cumulés et 36 cadres 360°.
9. **Réseaux sociaux** : les fiches produit définissent leurs titres/descriptions/OG tags côté navigateur; route de partage serveur `/api/public/share/parts/:id` renvoie des OG tags lisibles par les robots sociaux, avec URL canonique du site et image produit.
10. **Dashboard admin** : l'API renvoie `latest_requests`, rendu sous le panneau « Demandes récentes »; les statuts des commandes sont affichés avec leurs libellés français.
11. **Pied de page** : lien Administration retiré du pied de page public (la route `/admin/login` reste accessible directement).
12. **Accueil** : section « Les plus vendus » alimentée par `is_best_seller`.
13. **3D/360°** : la rotation 360° s'effectue au glissement du doigt/souris sans commandes précédent/suivant/rotation auto; le 3D utilise le glissement et le pincement; squelette sombre pendant le chargement.

## Installation de cette mise à jour sous Windows

1. Fermer React et Express avec `Ctrl+C` dans leurs terminaux.
2. Sauvegarder `backend/.env`, `backend/uploads/` et faire un export SQL avant de remplacer des fichiers.
3. Extraire cette archive dans un nouveau dossier, puis copier son dossier `dzfast-project` dans le projet local avec `robocopy /E` (ne pas utiliser `/MIR`, qui effacerait les fichiers supplémentaires).
4. Vérifier que `backend/.env` existe toujours. L'archive ne contient volontairement aucun vrai `.env`.
5. À la racine du projet : `npm run install:all`.
6. Vérifier le backend : `npm run check --prefix backend`.
7. Compiler React : `npm run build:web`.
8. Arrêter Express puis lancer une fois la migration idempotente : `npm --prefix backend run init-db`. Elle ajoute les structures 3D/360° sans supprimer le catalogue ou les commandes existants.
9. Lancer `npm run dev:api` dans un terminal, puis `npm run dev:web` dans un deuxième terminal.

## Variables de production à définir

- `PUBLIC_SITE_URL=https://votredomaine.dz` dans l'environnement backend, pour les liens canoniques des aperçus sociaux.
- `VITE_API_URL=https://api.votredomaine.dz/api` dans `frontend/.env.production`, pour les appels React et les URLs de partage.
- `CLIENT_ORIGIN` doit contenir la ou les origines réelles du site public.
- Ne jamais publier `.env`, `JWT_SECRET`, le mot de passe MySQL ou le mot de passe administrateur.

## Vérifications faites sur cette archive

- Syntaxe Node.js vérifiée pour `server.js`, `routes/public.js` et `routes/admin.js`.
- Analyse syntaxique JSX/JavaScript effectuée sur les 31 fichiers du frontend.
- Imports relatifs locaux vérifiés.
- Une compilation Vite complète n'a pas pu être effectuée dans l'environnement de préparation car le registre npm n'était pas disponible et le cache hors ligne ne contenait pas `@google/model-viewer`. Exécuter `npm run install:all` puis `npm run build:web` sur le PC de développement avant usage.
- Les aperçus de partage sociaux en production nécessitent de configurer les deux URLs publiques ci-dessus et d'avoir une image produit accessible.


## Mise à jour sans service 3D payant

Le formulaire Pièces utilise maintenant une seule photo principale (JPG/PNG/WebP, 5 Mo max). Les routes d’intégration Meshy et la variable `MESHY_API_KEY` ont été retirées. Le visiteur peut incliner la photo par glissement et zoomer grâce à un effet de perspective 2.5D implémenté avec React/CSS.

Cet effet ne reconstruit pas une vraie géométrie 3D à partir d’une photo unique. Les anciens fichiers GLB et images 360° restent conservés en base et continuent d’être lisibles pour les fiches déjà équipées. Aucune migration SQL n’est nécessaire pour cette modification.
