  // La page telle qu'elle a été chargée (avant toute modification) : sert de modèle à « Exporter pour les élèves ».
  const SOURCE = '<!DOCTYPE html>\n' + document.documentElement.outerHTML;

  /* ---------- Utilitaires ---------- */
  const $ = (id) => document.getElementById(id);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const encodeur = new TextEncoder();

  const state = {
    classes: [],        // classes du modèle (ou du mode test)
    connues: [],        // classes connues = modèle + classes déjà utilisées dans les blocs
    preds: {},          // probabilités 0..1 par classe
    top: '',
    model: null,
    testMode: false,
    analyse: false,
    occupe: false,
    derniere: 0,
    stream: null,
    port: null, writer: null, reader: null, lecture: null, deconnexionVoulue: false,
    lectures: {}, alerteLecture: false, running: false, frameFn: null, execution: 0, codeCourant: { starts: [], frame: '' }, idBoucle: 0, cleSauvegarde: 'ia-arduino-programme', exercice: null, exerciceEnEdition: null, titre: '', consigne: '', telecharge: null, modeleUrl: '', cameraPerdue: false, enRelance: false, derniereCamera: null, minuterieCamera: null, codeDemarrage: '', codeImage: '',
    cache: {},
    criteres: [],       // critères de notation de l'exercice (voir evaluation/)
    vars: {}, chrono0: Date.now(), messages: ['message1'], ex: null, numPile: 100,
    mode: 'ia'          // 'ia' (IA + Arduino) ou 'arduino' (Arduino seul)
  };

