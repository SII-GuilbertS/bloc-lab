# bloc-lab

Programmer une carte **Arduino** par **blocs**, en français, avec la **webcam** et l'IA **Teachable Machine** — dans une seule page web (Chrome ou Edge).

Projet de technologie, cycle 4 (5ème), Collège Bétance. Objectif à terme : un « atelier de blocs en ligne » intégrable dans ÉLÉA.

## Utilisation (élèves et professeur)

1. Ouvrir `dist/ia-arduino.html` dans Chrome ou Edge (double-clic, aucune installation).
2. **Étape 1 :** brancher la carte, cliquer sur « ⬆ Téléverser le programme dans la carte » (une seule fois par carte), puis « Connecter la carte ».
3. **Étape 2 :** charger un modèle Teachable Machine (fichier `.zip` exporté en TensorFlow.js, ou lien du modèle).
4. **Étape 3 :** assembler les blocs, puis « ▶ Démarrer ».

Sans carte ni webcam, le « mode test » simule la reconnaissance et affiche les commandes dans le journal.

## Nom du projet et barre d'outils

Chaque projet a **un seul nom**, affiché en haut à gauche (au départ « Projet du 5 décembre », à la date du jour). Clique dessus, tape, puis **Entrée** pour valider ou **Échap** pour annuler. Ce nom sert au fichier téléchargé, aux exercices et à l'enregistrement.

| Bouton | Ce qu'il fait |
|---|---|
| **Nouveau** | repartir d'un projet vide |
| **Ouvrir…** | ouvrir un fichier `.json` (projet, exercice ou ancien programme) |
| **Télécharger** | un fichier au nom du projet (`mon-clignotant.json`) avec nom, consigne, modèle et blocs |
| **Partager ▾** | fichier exercice pour les élèves, et avec `api.php` : enregistrer sur mon site, mes exercices, balise iframe |
| **Tout effacer**, **◀**, **⛶** | effacer les blocs, masquer le panneau, plein écran |

**Renommer ne fait rien perdre.** Si l'exercice est déjà enregistré (site ou plateforme), seul le nom est enregistré : même exercice, même lien, les élèves gardent leur avancement, et le programme en cours de modification n'est pas envoyé. Les fichiers et copies HTML déjà téléchargés gardent l'ancien nom.

**Quand les élèves repartent-ils du programme de départ ?** Seulement quand tu enregistres un programme de départ différent (blocs, classes ou mode). Corriger le nom ou la consigne, ou déplacer un bloc, ne change rien à leur avancement.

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

## Exercices pour les élèves (`?exercice=nom`)

Un **exercice** est un petit fichier `.json` : titre, consigne, modèle, programme de départ.

**Créer un exercice (enseignant)**
1. Prépare le programme de départ avec les blocs, et charge le modèle par son lien si tu veux qu'il soit fourni aux élèves.
2. Clique sur **« Partager ▾ » → « Fichier exercice pour les élèves… »** : nom, nom du fichier, consigne, lien du modèle (facultatif).
3. Un fichier `nom.json` est téléchargé. La fenêtre donne aussi la **balise iframe** à copier.
4. Sur ton site, à côté de `index.html` (même dossier), crée un dossier `exercices` et mets-y `nom.json` (par exemple `www/atelier-blocs/exercices/nom.json`).
5. Sans `api.php`, pour le modifier plus tard : **« Ouvrir… »** avec ce fichier, modifie, puis refais le fichier exercice avec le même nom de fichier.

**Ce que voit l'élève** en ouvrant `https://ton-site/atelier-blocs/?exercice=nom` (ou la balise iframe) :
- la consigne, le modèle déjà chargé, le programme de départ prêt ;
- le nom de l'exercice en haut à gauche (non modifiable) ;
- pas de bouton d'enregistrement ni d'export, mais un bouton « ↺ Recommencer » ;
- sa progression est gardée dans son navigateur, **séparément pour chaque exercice** ; si tu changes le programme de départ, il est rechargé.

Le nom **du fichier** d'un exercice (celui du lien) ne contient que des lettres minuscules, des chiffres et des tirets. Un exercice ne s'ouvre pas depuis un simple fichier sur l'ordinateur : il faut un site (https).

**Vérifié :** les tests utilisent un faux site local et un faux modèle. **À vérifier chez toi :** le chargement d'un exercice sur ton OVH en https, avec ton vrai modèle Teachable Machine et la vraie carte.

### Enregistrer les exercices directement sur le site (PHP)

Au lieu de télécharger puis d'envoyer chaque fichier, l'outil peut écrire dans `exercices/` tout seul, grâce au petit programme `api.php` (PHP 8, hébergement OVH).

**Installation (une seule fois, d'abord dans un dossier de test sur OVH)**
1. `npm run build` : prépare le dossier `site/` (`index.html`, `arduino.html`, `api.php`, `.htaccess`).
2. `npm run mot-de-passe` : tu tapes ton mot de passe enseignant (10 caractères minimum, masqué) ; le fichier `site/config.php` est créé (mot de passe **haché**). Il faut PHP sur le PC (voir plus bas).
3. Envoie par FTP, dans le même dossier du site, **ces 5 fichiers** : `index.html`, `arduino.html`, `api.php`, `.htaccess` et `config.php`. Le dossier `exercices/` est créé automatiquement.
4. Ouvre l'outil en https, clique sur **« Partager ▾ » → « Mes exercices »**, connecte-toi, puis **« Enregistrer l'exercice actuel… »** → **« Enregistrer sur mon site »**.

**Ensuite, depuis n'importe quel PC :** ouvre l'outil sur ton site, « Mes exercices », mot de passe : liste, ouvrir, dupliquer, supprimer, copier la balise iframe. Les élèves lisent directement `exercices/nom.json` (sans mot de passe, sans PHP).

**Sécurité** : https obligatoire ; mot de passe haché dans `config.php` (jamais sur GitHub) ; 5 essais ratés = blocage 15 minutes ; noms de fichiers limités à `[a-z0-9-]` ; taille limitée ; aucun PHP exécutable dans `exercices/` ; les 5 dernières versions de chaque exercice sont gardées (`donnees/versions/`) et les suppressions vont dans `donnees/corbeille/` ; si l'exercice a été modifié depuis un autre PC, l'outil te prévient avant d'écraser.

**Mises à jour de l'outil** : renvoie `index.html`, `arduino.html` (et `api.php` s'il a changé ; **il a changé avec le renommage**). Ne touche jamais à `config.php` ni à `exercices/`.

**PHP sur le PC (pour `npm run mot-de-passe` et les tests de `api.php`)** : télécharge « PHP 8.3 x64 Non Thread Safe » (zip) sur windows.php.net, décompresse-le dans `outils/php/` (ce dossier est ignoré par git), ou indique son chemin avec la variable `PHP_PATH`. Sans PHP, `npm test` saute simplement les tests de `api.php`.

**Vérifié :** les tests lancent le vrai `api.php` sur le serveur PHP local (connexion, écriture, conflits, versions, corbeille, protections) et pilotent la vraie page. **À vérifier chez toi :** le fonctionnement sur ton OVH (https, droits d'écriture sur le dossier, `.htaccess`).

## Sur la plateforme des profs (https://app.ateliers-techno.fr)

Sur la plateforme, chaque professeur a son compte : le mot de passe unique d'`api.php` n'y sert pas.

| Bouton | Ce qu'il fait |
|---|---|
| **Nom en haut à gauche** | renommer : sur un exercice déjà enregistré, seul le nom est enregistré, aussitôt. À côté : « ✓ Enregistré », « ● Modifications non enregistrées »… |
| **Enregistrer** | nom, consigne, lien du modèle (facultatif), puis enregistrement sur ton compte. Les élèves voient aussitôt la nouvelle version. |
| **Mes exercices** | ouvrir, dupliquer, supprimer (corbeille de 30 jours) |
| **Partager ▾ → Publier (iframe)** | le lien pour les élèves et le code iframe (avec `allow="serial; camera; fullscreen"`) |
| **Partager ▾ → Exporter en HTML** | une page autonome contenant l'exercice, à déposer où tu veux. C'est une copie : après une modification, refais l'export. |
| **Nouveau** | repartir d'un exercice vide |
| **⋯** | ouvrir un fichier, télécharger une copie, tout effacer |

Cliquer sur un exercice dans « Mes travaux » l'ouvre dans l'éditeur. « ⋯ → Ouvrir un fichier… » accepte toujours un ancien fichier `.json` : enregistre-le ensuite sur ton espace.

**Modèle de l'IA :** la plateforme ne garde aucun fichier (600 Ko par exercice). Seul un modèle **par lien `https`** (ou aucun modèle) peut être enregistré. Un modèle chargé depuis des fichiers n'est pas enregistré, et un modèle rangé dans un dossier est refusé.

**Copie HTML :** elle s'ouvre en mode élève, même en double-cliquant sur le fichier. Si l'exercice a un modèle par lien, Internet est nécessaire. Il n'y a pas d'export SCORM.

**Déployer** (après les tests, avec les réglages du dépôt `plateforme-profs` voisin) :

```powershell
npm run deploy:plateforme
```

Avant chaque nouvelle version : monter `version` dans `plateforme.json` **et** `package.json`, et écrire `nouveautes`. La plateforme reçoit `dist/plateforme.html` (éditeur, qui charge `/sginfo-adapter.js`) et `dist/ia-arduino.html` (page élève et modèle de l'export HTML).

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

### Organisation

```
src/index.html, style.css, app.js   la page (HTML, styles, logique : blocs, webcam, port série, téléversement)
firmware/ia_arduino_recepteur/      programme Arduino (.ino) : récepteur de commandes série
firmware/ia_arduino_recepteur.hex   version compilée (Uno), embarquée dans la page pour le bouton « Téléverser »
src/plateforme.js                   boutons de la plateforme des profs (inactif sans sginfo-adapter.js)
plateforme.json                     description de l'outil pour la plateforme (version, fichiers, exports)
build.mjs                           assemble tout dans dist/ia-arduino.html, dist/arduino.html et dist/plateforme.html
tests/                              tests automatisés (blocs, simulation, téléversement avec fausse carte, firmware)
CLAUDE.md                           notes pour les futures sessions de développement avec Claude Code
```

## Licences des bibliothèques intégrées

Blockly, TensorFlow.js et Teachable Machine (Apache 2.0), JSZip (MIT ou GPLv3). Choisir une licence pour ce dépôt avant tout partage public.
