# Chargement de navigation DZFAST — sans modification de l'interface admin

Cette mise à jour ajoute uniquement un overlay de chargement temporaire lors d'un changement de route.

- Le layout admin existant (`AdminLayout.jsx`) n'est pas modifié.
- Aucune page admin, aucun menu, tableau, formulaire, style persistant ou disposition admin n'est modifié.
- Le contenu admin reste visible derrière un voile discret pendant le chargement.
- La carte de chargement reprend le skeleton sombre à trois barres.
- Le loader attend au minimum 320 ms et la fin des requêtes Axios suivies (maximum 12 secondes).
- Le même loader fonctionne lors de la navigation publique et de la navigation admin.
- Aucune dépendance, migration MySQL, variable `.env` ou API payante n'est ajoutée.

## Installation

1. Arrêter Vite avec Ctrl+C.
2. Extraire l'archive dans un nouveau dossier.
3. Copier son dossier `dzfast-project` dans le projet existant sans utiliser `/MIR`.
4. Exécuter `npm run build:web`.
5. Relancer `npm run dev:web`.

Le seul composant administratif qui reste inchangé est l'ensemble de l'interface admin ; `App.jsx`, `api.js`, `styles.css` et le nouveau composant `GlobalRouteLoader.jsx` portent l'intégration technique du loader.
