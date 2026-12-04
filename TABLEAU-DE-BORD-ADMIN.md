# Tableau de bord admin DZFAST

Cette mise à jour remplace uniquement le contenu de la page `/admin` par un tableau de bord sombre inspiré de la proposition visuelle. Les autres pages d'administration et leur structure ne sont pas redessinées.

## Éléments affichés

- Nombre total de commandes et commandes du jour.
- Montant total des commandes non annulées et montant du jour (présenté comme montant commandé, et non comme paiements encaissés).
- Nombre de pièces en catalogue.
- Nombre de nouvelles commandes à confirmer.
- Courbe des montants commandés sur les sept derniers jours.
- Pièces les plus commandées, calculées à partir de `order_items` hors commandes annulées.
- Alertes de stock faible (`stock <= 3`).
- Dernières commandes avec client, montant, statut et date.
- Dernières demandes de produits avec statut.

Toutes les statistiques viennent de MySQL via `GET /api/admin/dashboard`. Aucune valeur fictive n'est ajoutée lorsque la base est vide.

## Fichiers modifiés

- `backend/src/routes/admin.js` : enrichissement de `GET /dashboard` avec les agrégats et listes nécessaires.
- `frontend/src/admin/DashboardPage.jsx` : nouvelle présentation du tableau de bord et graphique SVG léger, sans dépendance de graphique supplémentaire.
- `frontend/src/admin/AdminLayout.jsx` : classe de thème sombre appliquée uniquement à la route `/admin`.
- `frontend/src/admin/PartsPage.jsx` : prise en charge du paramètre `?search=` utilisé par les raccourcis du tableau de bord.
- `frontend/src/styles.css` : styles du tableau de bord.
- `frontend/src/App.jsx` : déplacement du CSS de loader qui se trouvait par erreur à la fin du fichier JSX vers `styles.css`, afin de rétablir une syntaxe valide.

## Installation sur Windows

1. Arrêter Vite et Nodemon avec `Ctrl + C` dans leurs terminaux.
2. Extraire l'archive dans un dossier temporaire.
3. Copier les fichiers dans le projet existant avec `robocopy /E` (ne pas utiliser `/MIR`).
4. Depuis la racine du projet :

```powershell
npm run install:all
npm run check --prefix backend
npm run build:web
```

5. Redémarrer : `npm run dev:api` dans un terminal, puis `npm run dev:web` dans un second.

Aucune migration MySQL n'est nécessaire : cette mise à jour ajoute uniquement des requêtes de lecture sur les tables existantes. Elle ne change ni les produits, ni les commandes, ni les comptes, ni le fichier `.env`.

## Vérifications réalisées ici

- `node --check` réussi pour `server.js`, `routes/public.js` et `routes/admin.js`.
- Analyse syntaxique TypeScript/JSX réussie pour les 32 fichiers JS/JSX du frontend.
- Accolades CSS équilibrées.
- La compilation Vite complète et les requêtes sur la base MySQL réelle doivent être vérifiées sur le PC de développement.
