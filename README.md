# bloc-lab

Programmer une carte **Arduino** par **blocs**, en français, avec la **webcam** et l'IA **Teachable Machine** — dans une seule page web (Chrome ou Edge).

Projet de technologie, cycle 4 (5ème), Collège Bétance. Objectif à terme : un « atelier de blocs en ligne » intégrable dans ÉLÉA.

## Utilisation (élèves et professeur)

1. Ouvrir `dist/ia-arduino.html` dans Chrome ou Edge (double-clic, aucune installation). À la première visite, choisir la carte et cocher « IA image » pour suivre les étapes ci-dessous.
2. **Étape 1 :** brancher la carte, cliquer sur « ⬆ Téléverser le programme dans la carte » (une seule fois par carte), puis « Connecter la carte ».
3. **Étape 2 :** charger un modèle Teachable Machine (fichier `.zip` exporté en TensorFlow.js, ou lien du modèle).
4. **Étape 3 :** assembler les blocs, puis « ▶ Démarrer ».

Sans carte ni webcam, le « mode test » simule la reconnaissance et affiche les commandes dans le journal.

## Le projet : son nom et ses boutons

En haut de la page : le **nom du projet**, son état, et les boutons du projet. La ligne du dessous pilote le programme (« ▶ Démarrer », « ■ Arrêter », mode, panneau, plein écran).

Chaque projet a **un seul nom** (au départ « Projet du 5 décembre », à la date du jour). Clique dessus, tape, puis **Entrée** pour valider ou **Échap** pour annuler. Ce nom sert aux fichiers téléchargés.

| Bouton | Ce qu'il fait |
|---|---|
| **⬇ Télécharger le projet** | un fichier au nom du projet (`mon-clignotant.json`) avec nom, consigne, modèle et blocs : c'est lui qui permet de **retravailler** |
| **Ouvrir…** | ouvrir un fichier `.json` (projet, exercice ou ancien programme) |
| **⋯ → Nouveau projet** | repartir d'un projet vide, après avoir choisi la carte (voir ci-dessous) |
| **⋯ → Exporter pour les élèves…** | la page HTML à leur donner (voir plus bas) |

À côté du nom : « Brouillon gardé dans ce navigateur » (rien n'a encore été téléchargé), « ✓ Téléchargé » ou « ● Modifié depuis le dernier téléchargement ». Le brouillon reste dans le navigateur de ce PC : seul le fichier téléchargé se conserve et se transporte.

## Nouveau projet : la carte et l'IA image

À la première visite, puis à chaque **⋯ → Nouveau projet**, une fenêtre demande :

- **la carte** : pour le moment, seulement « Arduino » ;
- la case **« Utiliser aussi l'IA image »** : décochée, on pilote la carte Arduino avec les blocs ; cochée, on a en plus la webcam, le modèle Teachable Machine et les blocs « IA ».

La case propose le dernier choix fait (décochée la première fois). La page `dist/arduino.html`, toujours sans IA, et les pages élèves n'affichent pas cette fenêtre.

## Arduino seul (sans IA)

Deux façons d'avoir les blocs et la carte, sans webcam ni modèle :

- **La page `dist/arduino.html`** (ou `site/arduino.html`) : toujours sans IA, environ deux fois plus légère, utilisable hors ligne.
- **La liste « Mode »** en haut de la page complète : « IA + Arduino » ou « Arduino seul ». Le choix est mémorisé. On ne peut pas passer en « Arduino seul » tant que le programme contient des blocs « IA ».

En « Arduino seul » : brancher la carte, téléverser (une fois), connecter, assembler les blocs, « ▶ Démarrer ». Un exercice créé dans ce mode s'ouvre sans IA chez l'élève, sur les deux pages. Il ne faut **pas** retéléverser le programme de la carte pour cette mise à jour.

## Blocs disponibles

| Catégorie | Blocs |
|---|---|
| Événements (jaune) | « quand le programme démarre » (les blocs dessous s'exécutent une fois), « quand je reçois un message », « envoyer le message » (avec ou sans « et attendre »), « quand \<condition\> » (à chaque passage de faux à vrai), « quand la broche passe à haut / bas » |
| Contrôle (orange) | répéter indéfiniment, répéter n fois, répéter jusqu'à ce que, répéter tant que, sortir de la boucle, attendre n secondes, attendre jusqu'à ce que, si / alors, si / alors / sinon, arrêter (tout / ce script / les autres scripts) |
| IA (violet) | « l'IA reconnaît … à plus de … % », « confiance de … », « classe la plus probable » |
| Arduino (bleu-vert) | régler la broche en entrée / entrée avec pull-up / sortie, mettre la broche (D2–D13, A0–A5) à haut / bas, lire l'état de la broche, **lire la broche analogique A0–A5 (0 à 1023)**, servomoteur (0–180°), sortie PWM, écrire dans le journal |
| Son (mauve) | jouer une note (Do4 à Do6) sur un buzzer pendant n secondes, jouer une fréquence, arrêter le son |
| Capteurs (bleu) | chronomètre (en secondes), remettre le chronomètre à zéro |
| Opérateurs (vert) | calculs, nombre aléatoire entre a et b, comparaisons, et / ou / non, vrai / faux, reste de la division, arrondi, racine carrée et autres fonctions, borner (entre un minimum et un maximum), convertir d'une échelle à une autre (comme `map` d'Arduino), nombres, texte, assembler deux textes, longueur d'un texte, lettre n d'un texte, « contient » |
| Variables (orange foncé) | créer une variable, mettre … à …, ajouter à … (la valeur est 0 tant qu'on n'a rien rangé dedans ; toutes les piles de blocs partagent les variables) |
| Listes (rouge) | « Créer une liste », ajouter, supprimer l'élément n, supprimer tous les éléments, insérer en position n, remplacer l'élément n, élément n, longueur, contient (les positions commencent à 1) |
| Mes blocs (rose) | « définir » un bloc (avec la roue dentée on ajoute des paramètres, avec ou sans valeur retournée) ; le bloc créé apparaît dans l'onglet et s'utilise comme les autres |

Les entrées analogiques, le mode des broches (dont le pull-up) et le son demandent le programme de la carte à jour : **retéléverser** le programme dans la carte (bouton « Téléverser… ») une fois après la mise à jour de la page. Sans carte (simulation), une lecture analogique ou numérique donne 0.

Les blocs ont l'allure de ceux de mBlock. Les anciens programmes enregistrés sont convertis automatiquement (« au démarrage » devient « quand le programme démarre »). L'ancien bloc « à chaque image de la webcam » n'est plus proposé, mais il fonctionne encore dans un ancien programme.

Les broches D0 et D1 sont volontairement absentes : elles servent à la liaison USB.

## Intégrer l'atelier dans un site (iframe)

1. Lancer `npm run build`, puis mettre en ligne le **contenu du dossier `site/`** (`index.html`, copie de `dist/ia-arduino.html`, et si tu veux la page sans IA `arduino.html`) dans un sous-dossier de l'hébergement (OVH : `www/atelier-blocs/`), sur une adresse **https** (hébergement du collège, GitHub Pages, serveur ÉLÉA…). Chaque page est autonome : rien d'autre à héberger.
2. Dans la page du site, ajouter la balise suivante (exemple complet : `exemples/integration-iframe.html`) :

```html
<iframe src="https://mon-site.fr/atelier-blocs/" title="Atelier de blocs Arduino"
        allow="serial; camera; fullscreen" style="width:100%; height:90vh; border:0"></iframe>
```

- `allow="serial; camera"` est **indispensable** : sans lui, Chrome interdit la carte et la webcam dans l'iframe. Ajoute `fullscreen` (comme ci-dessus) pour que le bouton « ⛶ Plein écran » de l'outil fonctionne ; sans lui, le bouton explique ce qu'il manque.
- Le bouton « ◀ Masquer le panneau » replie la colonne de gauche (carte, modèle, webcam) pour agrandir les blocs ; le choix est mémorisé.
- Le site qui contient l'iframe doit lui aussi être en **https** (sauf essai en local).
- Si ça ne marche pas, la page l'écrit dans son journal : « Cette page est intégrée dans un autre site qui ne l'autorise pas… ».
- Le serveur ne doit pas envoyer d'en-tête `X-Frame-Options` ni `Content-Security-Policy: frame-ancestors` qui interdit votre site, ni de `Permissions-Policy` qui bloque `serial` ou `camera`.
- Chrome ou Edge sur ordinateur uniquement. Le programme des élèves est mémorisé dans le navigateur (localStorage) ; certains réglages de confidentialité peuvent l'empêcher dans une iframe, ce qui n'empêche pas de programmer.

**Vérifié :** les tests ouvrent la page dans une iframe `allow="serial; camera"` (adresse locale) : elle se charge sans erreur et Web Serial y est disponible. **À vérifier chez vous :** la connexion à la vraie carte et la webcam depuis votre site réel en https.

## Donner un exercice aux élèves

**Préparer (enseignant)**
1. Donne un nom au projet et prépare le programme de départ avec les blocs.
2. Ouvre « **Pour les élèves (professeur)** » (en bas de la colonne de gauche) et écris la consigne.
3. Pour fournir le modèle, charge-le **par son lien** (étape 2). Un modèle chargé depuis des fichiers n'est pas mis dans la copie.
4. **⬇ Télécharger le projet** (à garder pour le modifier plus tard), puis **⋯ → Exporter pour les élèves… → Télécharger le HTML**.

La **page HTML** contient tout l'outil et ton exercice : tu la déposes sur Éléa, l'ENT ou une clé USB. Elle s'ouvre même en double-cliquant (Chrome ou Edge) ; Internet n'est nécessaire que si le modèle vient d'un lien. C'est une **copie figée** : après une modification, refais l'export. Le **SCORM** n'est pas encore disponible.

**Ce que voit l'élève** : le nom (non modifiable), la consigne, le modèle déjà chargé, le programme de départ et un bouton « ↺ Recommencer ». Sa progression est gardée dans son navigateur, **séparément pour chaque exercice**. Si tu exportes une nouvelle copie, il ne repart du programme de départ que si tu as changé les blocs, les classes ou le mode (pas pour un nom ou une consigne corrigés).

### Sur un site : `?exercice=nom`

Les exercices déjà en ligne continuent de fonctionner : à côté de `index.html`, le fichier `exercices/nom.json` (un projet téléchargé, renommé) s'ouvre chez l'élève avec `https://ton-site/atelier-blocs/?exercice=nom`, y compris dans une iframe (voir plus haut). Le nom du fichier ne contient que des lettres minuscules, des chiffres et des tirets. Cette adresse ne fonctionne que depuis un site, pas depuis un fichier ouvert sur l'ordinateur.

### L'enregistrement « sur mon site » (`api.php`) a été retiré

Depuis la version 1.3.0, l'outil n'écrit plus sur le site : pour enregistrer en ligne, il y a la plateforme des profs. Si tu avais installé `api.php`, supprime `api.php`, `.htaccess` et `config.php` de ton hébergement par FTP ; garde le dossier `exercices/`.

**Vérifié :** les tests ouvrent la copie HTML comme un simple fichier, avec un faux modèle. **À vérifier chez toi :** la copie déposée sur Éléa ou l'ENT, avec ton vrai modèle et la vraie carte.

## Sur la plateforme des profs (https://app.ateliers-techno.fr)

Sur la plateforme, chaque professeur a son compte. Une barre remplace l'en-tête : **← Mes travaux** · BlockLab · **nom du projet** (modifiable) · état · **Enregistrer** · **Partager** · **⋯**. Dessous restent Démarrer, Arrêter, le mode, les pastilles, le panneau et le plein écran. La consigne s'écrit dans « Pour les élèves (professeur) », à gauche ; le modèle donné aux élèves est celui chargé par son lien à l'étape 2.

| Bouton | Ce qu'il fait |
|---|---|
| **Nom du projet** | renommer : sur un exercice déjà enregistré, seul le nom est enregistré, aussitôt. L'état dit « ✓ Enregistré », « Modifications non enregistrées »… |
| **Enregistrer** | enregistre aussitôt sur ton compte : nom, consigne, lien du modèle et blocs. Les élèves voient la nouvelle version. |
| **Partager** | copier l'iframe (avec `allow="serial; camera; fullscreen"`) ou le lien élèves (projet enregistré) ; télécharger le HTML (possible sans enregistrer : ce qui est à l'écran), avec la date du dernier export. SCORM : pas encore disponible. |
| **⋯** | Nouveau projet, Dupliquer (« Copie de … »), Ouvrir un fichier, Télécharger une copie (.json) |

Les exercices se retrouvent et se suppriment dans « Mes travaux » (la liste « Mes exercices » n'existe plus) ; un clic y ouvre l'éditeur. Un fichier ouvert devient un nouvel exercice : il n'écrase jamais celui qui était ouvert. Quitter avec du travail non enregistré propose « Annuler », « Quitter sans enregistrer » ou « Enregistrer et quitter ». Si la barre ne peut pas s'afficher, la page se comporte comme le fichier autonome.

**Modèle de l'IA :** la plateforme ne garde aucun fichier (600 Ko par exercice). Seul un modèle **par lien `https`** (ou aucun modèle) peut être enregistré. Un modèle chargé depuis des fichiers n'est pas enregistré, et un modèle rangé dans un dossier est refusé.

**Copie HTML :** elle s'ouvre en mode élève, même en double-cliquant sur le fichier. Si l'exercice a un modèle par lien, Internet est nécessaire. L'export SCORM n'est pas encore disponible.

**Déployer** (après les tests, avec les réglages du dépôt `plateforme-profs` voisin) :

```powershell
npm run deploy:plateforme
```

Avant chaque nouvelle version : monter `version` dans `plateforme.json` **et** `package.json`, et écrire `nouveautes`. La plateforme reçoit `dist/plateforme.html` (éditeur avec la barre, qui charge `/sginfo-adapter.js`) et `dist/ia-arduino.html` (page élève et modèle de l'export HTML).

**Vérifié** avec une fausse plateforme et un faux adaptateur. **Pas essayé** : la vraie plateforme, et la carte et la webcam dans l'iframe (Élea, ENT) avec le vrai matériel.

## Développement

Prérequis : Node.js 20+.

```bash
npm install          # bibliothèques (Blockly, TensorFlow.js, Teachable Machine, JSZip) et Playwright
npm run build        # écrit dist/ia-arduino.html et dist/arduino.html (bibliothèques incluses)
npm test             # construit puis lance les tests automatisés
npm run firmware     # recompile le programme Arduino (nécessite arduino-cli, voir scripts/compile-firmware.mjs)
```

Les tests pilotent un vrai navigateur. Si Playwright n'a pas de navigateur, indiquer Chrome/Edge :

```bash
CHROME_PATH="/chemin/vers/chrome" npm test          # Linux / macOS
```

Sous Windows : si Chrome est installé normalement, `npm test` suffit (vérifié sur le PC de Sylvain, 12 tests réussis). Sinon, indiquer le chemin de Chrome ou d'Edge :

```powershell
# PowerShell
$env:CHROME_PATH = "C:\Program Files\Google\Chrome\Application\chrome.exe"; npm test
# ou avec Edge
$env:CHROME_PATH = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"; npm test
```

```bat
:: Invite de commandes (cmd)
set CHROME_PATH=C:\Program Files\Google\Chrome\Application\chrome.exe && npm test
```

Les fins de ligne sont gérées par `.gitattributes` (le fichier `.hex` reste en LF).

### Noter un exercice et le mettre dans Moodle

1. Construis ton **corrigé**, puis clique sur **★ Critères**.
   - « Essayer le programme » : décris la situation (par exemple « à 1 s, la broche D2 = 1 ») et enregistre. Ce que fait ton corrigé devient le résultat attendu.
   - Clic droit sur un bloc, « Critère : exiger ces blocs » : ces blocs doivent (ou ne doivent pas) être dans le programme.
   - Tu peux aussi limiter le nombre de blocs.
2. Règle les points, puis remets le **programme de départ** des élèves : les critères restent.
3. Menu **⋯ → Exporter pour les élèves… → Télécharger le SCORM**.
4. Dans Moodle, ajoute une activité **Paquet SCORM** et dépose le fichier `.zip`.

L'élève clique sur **✔ Vérifier** : il voit les critères réussis, et Moodle garde sa meilleure note et son programme. La vérification se fait avec une carte et une caméra **simulées** : elle ne contrôle ni le câblage ni le modèle d'IA. La note est calculée dans le navigateur : un élève habile peut la falsifier.

### Organisation

```
src/index.html, style.css           la page (HTML, styles)
src/blocs/                          les blocs : définitions, code produit, boîte à outils, apparence
src/programme/                      compilation et exécution du programme
src/cartes/arduino-uno/             broches et téléversement de la carte
src/cartes/virtuelle/               carte simulée, pour la vérification
src/evaluation/                     critères, vérification, bilan
src/integration/                    paquet SCORM et suivi dans Moodle
src/communication/                  liaison USB
src/ia/                             webcam, modèle Teachable Machine, classes
src/projet/                         nom, brouillon, nouveau projet, exercices, exports
src/page/                           journal, boutons, menus, panneau, mode
src/etat.js, src/demarrage.js       données partagées, lancement de la page
firmware/ia_arduino_recepteur/      programme Arduino (.ino) : récepteur de commandes série
firmware/ia_arduino_recepteur.hex   version compilée (Uno), embarquée dans la page pour le bouton « Téléverser »
src/barre.js                        barre commune des outils de la plateforme (reprise d'Atelier Réseau)
src/plateforme.js                   branchement de BlockLab sur cette barre (inactif sans sginfo-adapter.js)
plateforme.json                     description de l'outil pour la plateforme (version, fichiers, exports)
build.mjs                           assemble tout dans dist/ia-arduino.html, dist/arduino.html et dist/plateforme.html
tests/                              tests automatisés (blocs, simulation, téléversement avec fausse carte, firmware)
CLAUDE.md                           notes pour les futures sessions de développement avec Claude Code
```

## Licences des bibliothèques intégrées

Blockly, TensorFlow.js et Teachable Machine (Apache 2.0), JSZip (MIT ou GPLv3). Choisir une licence pour ce dépôt avant tout partage public.
