  /* ---------- Sorties vers la carte ---------- */
  async function envoyer(cmd) {
    if (state.writer) {
      journal('→ ' + cmd, 'tx');
      try {
        await state.writer.write(encodeur.encode(cmd + '\n'));
      } catch (e) {
        journal("Erreur d'envoi : " + e.message, 'err');
        perdreLaCarte();
      }
    } else {
      journal(cmd + '   (simulation, carte non connectée)', 'sim');
    }
  }
  function sortie(vivant, cle, cmd) {
    if (!vivant()) return;   // ancienne version du programme : n'envoie plus rien
    if (state.cache[cle] === cmd) return;   // n'envoie que les changements
    state.cache[cle] = cmd;
    envoyer(cmd);
  }
  const STOP = { arret: true };
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  // Une « sortie » par lancement du programme : quand on modifie les blocs pendant l'exécution,
  // l'ancienne version s'arrête toute seule (son numéro n'est plus le bon) et la nouvelle prend le relais.
  const creerOut = (id) => {
  const vivant = () => state.running && state.execution === id;
  // Interroge la carte (« R » numérique, « A » analogique) ; renvoie la valeur, ou null si elle ne répond pas.
  const interroger = async (self, cle, cmd) => {
    verifier(self);
    if (!state.writer) return 0;   // simulation : aucune carte, la broche est lue à 0
    const valeur = await new Promise((resolve) => {
      (state.lectures[cle] = state.lectures[cle] || []).push(resolve);
      state.writer.write(encodeur.encode(cmd + '\n')).catch(() => resolve(null));
      setTimeout(() => resolve(null), 700);
    });
    verifier(self);
    if (valeur === null && !state.alerteLecture) {
      state.alerteLecture = true;
      journal("La carte ne répond pas à la lecture de la broche " + String(cle).replace('A', '') + ". Si tu as téléversé le programme avant l'ajout de ce bloc, clique de nouveau sur « Téléverser le programme dans la carte ».", 'err');
    }
    return valeur === null ? 0 : valeur;
  };
  // Une pile de blocs s'arrête si ce lancement est périmé ou si « arrêter les autres scripts » l'a exclue.
  const verifier = (self) => {
    if (!vivant()) throw STOP;
    if (self && self.annule) throw STOP;   // pile relancée par un nouveau message
    if (o.exclu !== null && self && o.exclu !== self.num) throw STOP;
  };
  const o = {
    exclu: null,   // numéro de la seule pile autorisée à continuer (« arrêter les autres scripts »)
    num: -1,
    led: (pin, on) => { delete state.cache['M' + pin]; sortie(vivant, 'L' + pin, 'L,' + pin + ',' + (on ? 1 : 0)); },
    servo: (pin, a) => { delete state.cache['M' + pin]; sortie(vivant, 'S' + pin, 'S,' + pin + ',' + clamp(Math.round(Number(a) || 0), 0, 180)); },
    pwm: (pin, v) => { delete state.cache['M' + pin]; sortie(vivant, 'P' + pin, 'P,' + pin + ',' + clamp(Math.round(Number(v) || 0), 0, 255)); },
    son: (pin, hz) => { delete state.cache['M' + pin]; sortie(vivant, 'T' + pin, 'T,' + pin + ',' + (Number(hz) > 0 ? clamp(Math.round(Number(hz)), 31, 20000) : 0)); },
    note: async function (pin, hz, s) { o.son(pin, hz); await this.wait(s); o.son(pin, 0); },
    envoyer: (nom) => { envoyerMessage(id, nom); },
    envoyerEtAttendre: async function (nom) { await envoyerMessage(id, nom); verifier(this); },
    procManquante: (nom) => { throw new Error('Le bloc « ' + nom + ' » n\'est pas défini : place son bloc « définir » dans l\'espace de travail.'); },
    lettre: (n, t) => { t = String(t); n = Math.round(Number(n) || 0); return n >= 1 && n <= t.length ? t[n - 1] : ''; },
    liste: (v, nom) => (Array.isArray(v[nom]) ? v[nom] : (v[nom] = [])),
    lSupprimer: (v, nom, n) => { n = Math.round(Number(n) || 0); const l = o.liste(v, nom); if (n >= 1 && n <= l.length) l.splice(n - 1, 1); },
    lInserer: (v, nom, n, x) => { n = Math.round(Number(n) || 0); const l = o.liste(v, nom); l.splice(clamp(n - 1, 0, l.length), 0, x); },
    lRemplacer: (v, nom, n, x) => { n = Math.round(Number(n) || 0); const l = o.liste(v, nom); if (n >= 1 && n <= l.length) l[n - 1] = x; },
    lElement: (v, nom, n) => { n = Math.round(Number(n) || 0); const l = o.liste(v, nom); return n >= 1 && n <= l.length ? l[n - 1] : ''; },
    mode: (pin, m) => sortie(vivant, 'M' + pin, 'M,' + pin + ',' + clamp(Math.round(Number(m) || 0), 0, 2)),
    read: async function (pin) { return interroger(this, pin, 'R,' + pin + ',0'); },
    readAnalog: async function (pin) { return interroger(this, 'A' + pin, 'A,' + pin + ',0'); },
    tick: async function () { await sleep(50); verifier(this); },
    wait: async function (s) {
      const fin = Date.now() + Math.max(0, Number(s) || 0) * 1000;
      while (Date.now() < fin) { await sleep(Math.min(50, Math.max(1, fin - Date.now()))); verifier(this); }
      verifier(this);
    },
    autres: function () { if (vivant()) o.exclu = this.num; },
    arretTout: async function () { if (vivant()) setTimeout(arreter, 0); throw STOP; },
    alea: (a, b) => {
      const x = Math.round(Number(a) || 0), y = Math.round(Number(b) || 0);
      return Math.min(x, y) + Math.floor(Math.random() * (Math.abs(y - x) + 1));
    },
    map: (x, a, b, c, d) => {
      x = Number(x) || 0; a = Number(a) || 0; b = Number(b) || 0; c = Number(c) || 0; d = Number(d) || 0;
      return b === a ? c : (x - a) * (d - c) / (b - a) + c;
    },
    chrono: () => Math.round(Date.now() - state.chrono0) / 1000,
    razChrono: () => { if (vivant()) state.chrono0 = Date.now(); },
    log: (t) => { if (vivant() && state.cache['T'] !== t) { state.cache['T'] = t; journal('Programme : ' + t, 'prog'); } }
  };
  return o;
  };
  // Une copie de « out » par pile de blocs (chacune a son numéro).
  const sortiePile = (o, num) => Object.assign(Object.create(o), { num });
  let out = creerOut(0);

  const ai = {
    is: (c, seuil) => (state.preds[c] || 0) * 100 >= seuil,
    conf: (c) => Math.round((state.preds[c] || 0) * 100),
    top: () => state.top
  };

