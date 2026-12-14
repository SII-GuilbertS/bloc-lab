  /* ---------- Carte virtuelle : le programme à l'écran est exécuté sans matériel, en temps simulé ---------- */
  // entrees = [{ t, sorte: 'num'|'ana'|'ia', cible: broche ou classe, val }] : ce qu'on fait à la carte et à quel moment.
  // Renvoie { traces: { 'N13': [[t, valeur], …], 'S9': …, 'T8': … }, erreur }. N = sortie (0 à 255), S = servo, T = son.
  // Une heure simulée ne prend qu'un instant : on saute d'une attente à la suivante.
  const PAS_MAX = 200000;
  const laisserAvancer = () => new Promise((resolve) => {
    const canal = new MessageChannel();   // passe après toutes les promesses en attente, sans les 4 ms de setTimeout
    canal.port1.onmessage = () => { canal.port1.close(); resolve(); };
    canal.port2.postMessage(0);
  });

  async function simulerProgramme(entrees, duree) {
    const c = compiler();
    const fonctions = c.starts.map((x) => fabriquer(c, x));
    const image = c.frame.trim() ? fabriquer(c, c.frame) : null;
    c.messages.forEach((m) => { m.fn = fabriquer(c, m.code); });
    c.surveillants.forEach((w) => { w.fn = fabriquer(c, w.code); w.cond = fabriquer(c, 'return (' + w.cond + ');'); });

    let t = 0, chrono0 = 0, fini = false, erreur = null, graine = 1, numPile = 100;
    let minuteries = [];
    const ecritures = [], modes = {}, v = {};
    const actions = entrees.slice().sort((a, b) => a.t - b.t);
    const derniere = (sorte, cible) => actions.filter((a) => a.t <= t + 1e-9 && a.sorte === sorte && (cible === undefined || String(a.cible) === String(cible))).pop();
    const attente = (s) => new Promise((resolve) => { minuteries.push({ a: t + Math.max(0.001, s), resolve }); });
    const ecrire = (cle, val) => { if (!fini) ecritures.push([t, cle, val]); };
    const octet = (x, max) => clamp(Math.round(Number(x) || 0), 0, max);

    const ia = {
      is: (classe, seuil) => ia.conf(classe) >= seuil,
      conf: (classe) => { const a = derniere('ia'); return a && a.cible === classe ? Math.round(a.val) : 0; },
      top: () => { const a = derniere('ia'); return a ? a.cible : ''; }
    };
    const verifier = (pile) => {
      if (fini || pile.annule || (o.exclu !== null && o.exclu !== pile.num)) throw STOP;
    };
    // Les calculs (listes, texte…) viennent de la sortie habituelle ; tout ce qui touche au matériel ou au temps est remplacé.
    const o = Object.assign(Object.create(creerOut(-1)), {
      exclu: null,
      num: -1,
      led: (pin, on) => ecrire('N' + pin, on ? 255 : 0),
      pwm: (pin, x) => ecrire('N' + pin, octet(x, 255)),
      servo: (pin, a) => ecrire('S' + pin, octet(a, 180)),
      son: (pin, hz) => ecrire('T' + pin, Number(hz) > 0 ? clamp(Math.round(Number(hz)), 31, 20000) : 0),
      note: async function (pin, hz, s) { this.son(pin, hz); await this.wait(s); this.son(pin, 0); },
      mode: (pin, m) => { modes[pin] = Number(m); },
      read: async function (pin) { verifier(this); const a = derniere('num', pin); return a ? (a.val ? 1 : 0) : (modes[pin] === 1 ? 1 : 0); },
      readAnalog: async function (pin) { verifier(this); const a = derniere('ana', pin); return a ? octet(a.val, 1023) : 0; },
      tick: async function () { await attente(0.05); verifier(this); },
      wait: async function (s) {
        const fin = t + Math.max(0, Number(s) || 0);
        do { await attente(Math.min(0.05, fin - t)); verifier(this); } while (t < fin - 1e-6);
      },
      envoyer: (nom) => { envoyerSimule(nom); },
      envoyerEtAttendre: async function (nom) { await envoyerSimule(nom); verifier(this); },
      autres: function () { o.exclu = this.num; },
      arretTout: async function () { fini = true; throw STOP; },
      alea: (a, b) => {
        const x = Math.round(Number(a) || 0), y = Math.round(Number(b) || 0);
        graine = (graine * 48271) % 2147483647;   // hasard rejouable : la note ne change pas d'un essai à l'autre
        return Math.min(x, y) + (graine % (Math.abs(y - x) + 1));
      },
      chrono: () => Math.round((t - chrono0) * 1000) / 1000,
      razChrono: () => { chrono0 = t; },
      log: () => {}
    });
    const echec = (e) => { if (e !== STOP && !erreur) erreur = (e && e.message) || String(e); };
    const lancerPile = (fn, num) => {
      const pile = sortiePile(o, num);
      return { pile, p: fn(ia, pile, v).then(() => {}, echec) };
    };
    const messages = c.messages.map((m) => ({ nom: m.nom, fn: m.fn, pile: null }));
    function envoyerSimule(nom) {
      return Promise.all(messages.filter((h) => h.nom === nom).map((h) => {
        if (h.pile) h.pile.annule = true;
        const r = lancerPile(h.fn, ++numPile);
        h.pile = r.pile;
        return r.p;
      }));
    }
    const surveiller = async (w) => {
      const pile = sortiePile(o, ++numPile);
      let avant = false, lancee = null;
      while (!fini) {
        const vrai = !!(await w.cond(ia, pile, v));
        if (vrai && !avant) {
          if (lancee) lancee.annule = true;
          lancee = lancerPile(w.fn, ++numPile).pile;
        }
        avant = vrai;
        await attente(0.1);
      }
    };
    const boucler = async () => {
      const pile = sortiePile(o, -1);
      while (!fini) { await image(ia, pile, v); await attente(0.1); }
    };

    fonctions.forEach((f, i) => lancerPile(f, i));
    c.surveillants.forEach((w) => { surveiller(w).catch(echec); });
    if (image) boucler().catch(echec);

    for (let pas = 0; ; pas++) {
      await laisserAvancer();
      if (erreur || fini || !minuteries.length) break;
      const suivant = Math.min(...minuteries.map((m) => m.a));
      if (suivant > duree + 1e-9) break;
      if (pas >= PAS_MAX) { erreur = 'le programme fait trop de choses sans attendre'; break; }
      t = Math.round(suivant * 1000) / 1000;
      const pretes = minuteries.filter((m) => m.a <= t + 1e-6);
      minuteries = minuteries.filter((m) => m.a > t + 1e-6);
      pretes.forEach((m) => m.resolve());
    }
    fini = true;
    minuteries.forEach((m) => m.resolve());   // les piles encore en attente s'arrêtent
    return { traces: tracesDe(ecritures), erreur };
  }

  // Ne garde que les changements : à un même instant, seule la dernière valeur compte.
  function tracesDe(ecritures) {
    const parSortie = {};
    ecritures.forEach(([t, cle, val]) => {
      const l = parSortie[cle] || (parSortie[cle] = []);
      if (l.length && l[l.length - 1][0] === t) l[l.length - 1][1] = val;
      else l.push([t, val]);
    });
    const traces = {};
    Object.keys(parSortie).forEach((cle) => {
      let avant = cle[0] === 'S' ? null : 0;
      const changements = parSortie[cle].filter(([, val]) => { const change = val !== avant; avant = val; return change; });
      if (changements.length) traces[cle] = changements;
    });
    return traces;
  }

