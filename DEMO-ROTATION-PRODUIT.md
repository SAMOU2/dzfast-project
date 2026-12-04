# Démonstration de rotation produit DZFAST

Cette version ajoute une démonstration GIF sur la fiche produit, sous le visualiseur principal. Elle montre le geste de glissement sur un téléphone et explique comment explorer la pièce.

- GIF : `frontend/public/media/rotation-gesture-demo.gif`
- Composant : `frontend/src/components/RotationDemo.jsx`
- Intégration : `frontend/src/pages/ProductPage.jsx`

La démonstration est illustrative. Le GIF n'est pas le visualiseur interactif du produit.

Le visualiseur principal conserve ses comportements :
- photo unique : inclinaison 2.5D au glissement, zoom selon les contrôles déjà présents ;
- séquence d'images : vraie rotation photographique 360° par glissement ;
- fichier GLB existant : visualisation 3D interactive.

Une photo unique ne révèle pas les faces cachées d'une pièce. Pour une vraie rotation 360°, il faut une séquence d'images de la pièce, ou un modèle GLB pour le mode 3D.

Aucune migration MySQL n'est requise pour cette démonstration. Aucun fichier `.env` réel ni identifiant secret n'est inclus dans l'archive.
