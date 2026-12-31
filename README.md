<div align="center">

<img src="marque/icone-1024.png" alt="Logo de Lola" width="110">

# Lola

**Chaque chiffre a sa preuve.**

Une extension de navigateur pour extraire, vérifier, citer et partager les tableaux du web et des PDF, même hors ligne.

Version 0.8.0 · Edge, Chrome et Firefox · Licence MIT

[Installer](#installer) · [Fonctions](#ce-que-fait-lola) · [Limites](#limites) · [Contribuer](#contribuer)

</div>

---

Dans un mémoire ou un rapport, on vous demandera un jour : « D'où vient ce chiffre ? »

Lola garde la réponse au moment où vous récupérez la donnée : l'adresse, la date, une copie de la page et la citation. Chaque valeur reçoit un code court que vous collez dans votre texte :

```text
4 159 492 [LOLA-KX62X8W7:B3]
```

Plus tard, ce code vous ramène à la cellule d'origine. Lola peut aussi relire tout votre document et signaler les chiffres qui ne correspondent plus.

Elle s'adresse d'abord aux étudiants, aux chercheurs et à celles et ceux qui travaillent avec des données publiques, en particulier africaines.

| Vérifier un tableau | Le voir en carte | Contrôler son texte |
|---|---|---|
| <img src="docs/tableau.png" alt="Panneau de Lola : tableau extrait et total signalé comme faux" width="260"> | <img src="docs/carte.png" alt="Panneau de Lola : carte des régions du Cameroun" width="260"> | <img src="docs/memoire.png" alt="Panneau de Lola : un chiffre conforme et un chiffre différent de la donnée gardée" width="260"> |

*Captures faites sur une page d'exemple. Les chiffres sont fictifs.*

## Installer

Lola n'est pas encore dans les boutiques d'extensions. L'installation se fait à la main, sur ordinateur.

### Edge ou Chrome

Il faut la version 122 ou plus récente.

1. Téléchargez `lola.zip` depuis la page [Releases](../../releases) et décompressez-le dans un dossier que vous garderez.
2. Ouvrez `edge://extensions` ou `chrome://extensions`, puis activez le **mode développeur**.
3. Cliquez sur **Charger l'extension décompressée** et choisissez le dossier qui contient `manifest.json`.
4. Rechargez les onglets déjà ouverts, puis cliquez sur l'icône de Lola.

### Firefox

Il faut la version 140 ou plus récente.

1. Téléchargez `lola-firefox.zip` depuis la page [Releases](../../releases) et décompressez-le.
2. Ouvrez `about:debugging#/runtime/this-firefox`.
3. Cliquez sur **Charger un module complémentaire temporaire** et choisissez `manifest.json`.

Firefox retire un module temporaire à sa fermeture, avec vos projets. Faites une sauvegarde avant de quitter.

## Premier essai

1. Ouvrez une page qui contient un tableau, par exemple [Regions of Cameroon](https://en.wikipedia.org/wiki/Regions_of_Cameroon).
2. Cliquez sur l'icône de Lola, puis sur **Garder dans le projet** sous le tableau choisi.
3. Cliquez sur une valeur du tableau. Elle est copiée avec son code de preuve.
4. Collez-la dans votre texte.
5. Dans **Outils**, ouvrez **Vérifier mon mémoire** et collez votre passage.

## Ce que fait Lola

| | |
|---|---|
| **Extraire** | Tableaux des pages web et des PDF vers CSV, Excel ou Pandas. Lecture des PDF scannés et des photos. Import de fichiers CSV et Excel. |
| **Vérifier** | Totaux faux, doublons, valeurs manquantes ou inhabituelles. Nettoyage des unités, des dates et des noms de lieux, avec le code Python. |
| **Prouver** | Copie de la page, code de preuve, contrôle d'un document entier, recherche de la source d'un chiffre, suivi des changements, comparaison de deux sources. |
| **Analyser** | Tableaux croisés ou empilés, graphiques, cartes des régions du Cameroun et des pays d'Afrique, valeurs d'une courbe publiée en image. |
| **Écrire** | Citations APA et BibTeX, tableaux pour Word et LaTeX, envoi vers Zotero, fiche de lecture, traduction, glossaire, cartes de révision. |
| **Collecter** | Liste des fichiers d'une page, pages hors ligne, même extraction sur 50 pages au plus, suivi d'une page, atlas de sources ouvertes, aide au remplissage de formulaires. |
| **Partager** | Fichier `.lola` à fusionner sans doublon, relecture signée, paquet de cours, dossier prêt pour Claude. |
| **Citer une vidéo** | Source et minutage, captures de plans avec notes. Téléchargement proposé dès la lecture : directement pour un simple fichier, avec le [compagnon](#télécharger-une-vidéo) pour YouTube et les vidéos en flux. |

## Télécharger une vidéo

Quand une vidéo démarre, Lola demande si vous voulez la télécharger. Pour YouTube et les vidéos en flux, elle confie le lien à un petit programme, le compagnon, car une extension ne peut pas lancer Python elle-même.

**À faire une seule fois, sur Windows** : ouvrez le dossier `compagnon` et double-cliquez sur `installer.cmd`. Aucun droit d'administrateur n'est demandé.

Ensuite, à chaque « oui » :

1. Le compagnon cherche Python et la bibliothèque [yt-dlp](https://github.com/yt-dlp/yt-dlp).
2. S'ils manquent, il les installe dans un dossier à part, sans toucher à votre Python.
3. Il enregistre la vidéo dans **Téléchargements**, en 720p au plus.

Pour le retirer, double-cliquez sur `desinstaller.cmd`.

Le script s'utilise aussi seul, sur tous les systèmes, avec [uv](https://docs.astral.sh/uv/) :

```sh
uv run compagnon/video.py "LIEN"
uv run compagnon/video.py "LIEN" --qualite 1080
uv run compagnon/video.py "LIEN" --audio
```

Téléchargez vos propres vidéos, celles sous licence libre ou celles dont l'auteur vous a donné l'accord. Les conditions de YouTube limitent le téléchargement, et vous restez responsable de l'usage que vous en faites.

## Limites

- **PDF et images** : comparez toujours le résultat à l'original. Les colonnes d'un PDF sont déduites de l'alignement du texte, et la lecture d'image se trompe parfois.
- **Source d'un chiffre, comparaison et fiche de lecture** : Lola compare des mots et des nombres, sans IA. Le résultat est une piste à vérifier.
- **Copie de la page** : son empreinte aide à repérer une modification. Elle n'a pas la valeur d'un constat officiel.
- **Traduction** : elle dépend du navigateur (Edge 148 ou plus récent). Elle n'existe pas sur Firefox.
- **Tableaux chargés au défilement** : seules les lignes affichées sont prises.
- **Suivi d'une page** : il fonctionne quand le navigateur est ouvert, et pas sur les pages construites en JavaScript.
- **Vidéos** : YouTube et les flux demandent le compagnon, sur Windows. Les vidéos protégées (DRM) ne sont pas prises en charge.
- **Sauvegarde** : supprimer l'extension efface vos projets. Utilisez **Bibliothèque > Sauvegarde > Tout sauvegarder**.

## Vie privée

Lola n'a ni serveur, ni compte, ni statistiques d'usage. Vos projets restent dans votre navigateur.

Une copie de page peut contenir des informations personnelles si vous étiez connecté au site. Vérifiez-la avant de partager un projet. Le détail des autorisations et des requêtes se trouve dans [CONFIDENTIALITE.md](CONFIDENTIALITE.md).

## Contribuer

Signalez un tableau mal lu dans les [Issues](../../issues), avec l'adresse de la page et le résultat attendu. C'est l'aide la plus utile aujourd'hui.

Pour modifier le code, il faut Node.js. Il n'y a aucune compilation : modifiez un fichier, puis rechargez l'extension.

```sh
npm test                                 # tests du moteur
npm install --no-save puppeteer-core
node tests/navigateur.mjs                # parcours complet dans Edge, Chrome ou Chromium
node outils/archives.mjs                 # crée dist/lola.zip et dist/lola-firefox.zip
```

Ajoutez un test pour chaque correction du moteur.

| Dossier | Rôle |
|---|---|
| `src/lib/` | extraction, contrôle, preuves, citations, exports, stockage |
| `src/` | lecture des pages, copie témoin, vidéos, glossaire, tâches de fond |
| `src/donnees/` | contours des cartes et atlas des sources |
| `panel/` | interface |
| `compagnon/` | téléchargement des vidéos par Python, sur Windows |
| `tests/` | tests du moteur et parcours dans le navigateur |
| `outils/` | version Firefox, archives, logo |
| `vendor/` | bibliothèques incluses |

`tests/navigateur.py` est l'ancien parcours de la version 0.3.0. `navigateur.mjs` le remplace.

## Crédits

- [pdf.js](https://github.com/mozilla/pdf.js) et [Tesseract.js](https://github.com/naptha/tesseract.js), licence Apache 2.0
- [fflate](https://github.com/101arrowz/fflate), licence MIT
- [Natural Earth](https://www.naturalearthdata.com/), contours des cartes, domaine public
- Poppins et Inter, licence OFL

## Licence

Lola est distribuée sous licence [MIT](LICENSE).
