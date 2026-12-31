# Confidentialité

Lola n'a pas de serveur, pas de compte et pas de statistiques d'usage. La bibliothèque est stockée dans le navigateur.

| Autorisation | Raison |
|---|---|
| Accès à tous les sites | lire les tableaux, ouvrir les PDF, repérer une vidéo dès sa lecture, capturer un plan quand tu le demandes |
| `scripting` | lancer la lecture des tableaux quand le panneau est ouvert |
| `storage`, `unlimitedStorage` | garder les projets hors ligne |
| `downloads` | enregistrer les vidéos |
| `alarms`, `notifications` | relire les pages que tu suis et te prévenir d'un changement |
| `nativeMessaging` | confier le lien d'une vidéo au compagnon, si tu l'as installé et que tu cliques sur « La télécharger ? » |
| `sidePanel` | afficher le panneau |

Les requêtes réseau vont seulement vers les sites que tu consultes ou que tu choisis :

- PDF affiché, taille et téléchargement de la vidéo et, sur YouTube, titre et chaîne de la vidéo que tu gardes ;
- pages que tu demandes de suivre, de préparer hors ligne, de relire ou de parcourir avec une recette ;
- liens d'une page, quand tu cherches la source d'un chiffre ;
- Zotero, sur ton propre ordinateur, quand tu cliques sur « Envoyer à Zotero ».

Le compagnon reçoit seulement le lien de la vidéo, sans tes mots de passe ni tes cookies. Il contacte le site de la vidéo et, au premier usage, les sites officiels de Python, uv (GitHub) et des bibliothèques (PyPI).

La lecture d'image et la traduction se font sur ton ordinateur. Le navigateur peut télécharger la langue auprès de son éditeur au premier usage.

À savoir :

- La copie témoin garde ce que la page affichait, y compris des informations personnelles si tu étais connecté. Elle part avec le projet quand tu l'exportes ou le partages. Tu peux la désactiver en bas de l'onglet « Cette page ».
- Un site peut techniquement voir quels termes de ton glossaire sont soulignés sur sa page.
