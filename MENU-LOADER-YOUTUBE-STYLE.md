# Menu sombre et skeleton de navigation DZFAST

- Le loader de navigation ne contient plus de texte visible ni de spinner : il affiche uniquement des placeholders animés (skeleton shimmer).
- Le squelette reprend une structure de navigation latérale sombre, puis une barre supérieure et des cartes de contenu.
- Le menu de l'administration est organisé en groupes (Principal, Catalogue, Activité, Système) avec un fond presque noir, des icônes, des libellés et un élément actif gris, inspiré de la navigation montrée en référence.
- Le contenu des pages d'administration, les formulaires, tableaux et statistiques ne sont pas restructurés.
- Aucun ajout de dépendance, aucun changement MySQL et aucune modification du fichier `.env`.
- Le loader reste accessible via `role=status` et `aria-busy`, sans texte visible.
