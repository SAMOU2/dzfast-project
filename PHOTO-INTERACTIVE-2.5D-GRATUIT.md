# DZFAST — Photo produit interactive (sans service payant)

## Fonctionnement

- L’administrateur importe une seule photo JPG, PNG ou WebP (5 Mo maximum).
- Le backend enregistre cette photo dans `backend/uploads` et la référence dans `part_images`.
- Le frontend React applique une interaction locale de perspective : inclinaison au glissement, retour doux au repos et zoom à la molette.
- Aucun appel Meshy, aucune clé API et aucun crédit externe ne sont nécessaires.

## Limite importante

Une seule image 2D ne contient pas les informations sur les côtés, le dos ni la profondeur réelle de l’objet. L’effet appliqué est un rendu visuel 2.5D (inclinaison d’un plan), et non une reconstruction 3D volumétrique. Il ne révèle pas les faces cachées.

Pour une vraie visualisation 3D, il faut un modèle GLB créé séparément (par exemple avec Blender) ou plusieurs vues photographiques. Les anciens GLB et les anciennes séquences 360° restent conservés dans la base et leurs fichiers ne sont pas supprimés par cette mise à jour.

## Installation

```powershell
npm run install:all
npm run check --prefix backend
npm run build:web
```

Aucune migration MySQL n’est nécessaire pour le mode photo interactive. La colonne `model_3d_url` et la table `part_360_images` restent en place pour préserver les anciens médias.
