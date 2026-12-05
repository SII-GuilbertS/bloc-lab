# À faire

## Autres contenus (décembre 2026)
- [x] Lot 1 : mode « Arduino seul » (page `arduino.html` + liste « Mode »). À essayer avec la vraie carte, puis à mettre en ligne (OVH, plateforme 1.1.0).
- [ ] Lot 2 : sprites comme dans Scratch (d'abord un seul sprite, puis plusieurs et une bibliothèque).
- [ ] Lot 3 : sprites reliés à l'Arduino. Sens de « 2 modes » à confirmer.

## Plateforme des profs (app.ateliers-techno.fr)
- [x] Boutons « Enregistrer sur mon espace », « Mes exercices », « Publier (iframe) », « Exporter en HTML » ; `plateforme.json` (1.0.0) ; tests avec une fausse plateforme.
- [x] **Côté plateforme** : limite d'imbrication relevée (500 niveaux).
- [ ] Essayer en ligne : enregistrer, publier, lien élève, export HTML, « Mes travaux ».
- [ ] Essayer avec le vrai matériel : carte et webcam sur le lien élève, dans une iframe Élea, et depuis la copie HTML.
- [ ] Export SCORM : à décider après ces essais.
- [ ] Barre commune `sginfo-barre.js` : l'intégrer quand la plateforme la fournira (elle remplacera l'en-tête et les boutons `pf*`).

## Mode autonome (hors plateforme)
- [x] 1.3.0 : « Télécharger le projet », « Ouvrir… », export HTML pour les élèves, consigne dans la colonne de gauche ; `api.php` retiré.
- [ ] Si `api.php` avait été envoyé sur OVH : supprimer `api.php`, `.htaccess` et `config.php` par FTP (garder `exercices/`).
- [ ] Essayer la copie HTML déposée sur Éléa / l'ENT, avec le vrai modèle et la vraie carte.
- [ ] Fichiers du modèle inclus dans la copie HTML (usage hors ligne).

## Déploiement par FTP (`npm run deploy`)
Idée : envoyer `site/index.html` sur OVH (`www/atelier-blocs/`) en une commande, après les tests.

- [ ] Ajouter `basic-ftp` (devDependency) et le script `scripts/deploy.mjs`, commande `npm run deploy`.
- [ ] Avant l'envoi : `npm test` doit passer, être sur `main`, aucun changement non commité.
- [ ] Afficher ce qui sera envoyé (fichier, taille, dossier distant) et demander « Envoyer ? ».
- [ ] Option `--simulation` : tout faire sauf l'envoi.
- [ ] Identifiants dans `.env` (ignoré par git) + `.env.exemple` sans mot de passe. Ne jamais les mettre dans le dépôt ni dans une conversation.
- [ ] Utiliser FTPS (FTP chiffré) ; SFTP si l'offre OVH le permet.
- [ ] Test avec un faux serveur FTP local ; le vrai envoi reste à vérifier sur OVH.
- [ ] Documenter dans le README (section « Mettre en ligne »).

Infos à fournir avant de commencer : adresse du serveur FTP, dossier distant, adresse https finale, SFTP possible ou non.

## À vérifier sur la vraie carte (jamais testé avec le matériel)
- [ ] Modification du programme en direct pendant l'exécution (clignotement).
- [ ] Rendu des blocs style mBlock (lisibilité du texte blanc sur le jaune).
- [ ] Carte et webcam dans l'iframe sur le vrai site en https.

## Évolutions envisagées
- [ ] Entrées analogiques (A0–A5) : capteur de lumière, potentiomètre (nécessite de retéléverser le programme).
- [ ] Buzzer / tonalité (nécessite de retéléverser le programme).
- [ ] Sauvegarde et partage de projets (export / import de fichier).
- [ ] Bouton « Exporter pour mon site » (zip avec modèle et programme de départ).
- [ ] Événement « à chaque image de la webcam » dans la catégorie Événements, si besoin.
