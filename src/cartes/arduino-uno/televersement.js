  /* ---------- Téléversement du programme (protocole STK500, bootloader Optiboot) ---------- */
  const HEX_RECEPTEUR = `__HEX__`;
  function lireHex(texte) {
    const mem = [];
    texte.split(/\r?\n/).forEach((l) => {
      l = l.trim();
      if (l[0] !== ':') return;
      const n = parseInt(l.substr(1, 2), 16), adr = parseInt(l.substr(3, 4), 16), type = parseInt(l.substr(7, 2), 16);
      if (type !== 0) return;
      for (let i = 0; i < n; i++) mem[adr + i] = parseInt(l.substr(9 + 2 * i, 2), 16);
    });
    for (let i = 0; i < mem.length; i++) if (mem[i] === undefined) mem[i] = 0xFF;
    return Uint8Array.from(mem);
  }
  function majProgression(p, texte) {
    $('progTeleversement').style.display = 'block';
    $('progTeleversement').value = p;
    $('texteTeleversement').textContent = texte || '';
  }
  function creerLiaison(port) {
    const L = { buf: [], pend: null, err: null, writer: port.writable.getWriter(), reader: port.readable.getReader() };
    L.lire = async (n, ms) => {
      const fin = Date.now() + ms;
      while (L.buf.length < n) {
        const reste = fin - Date.now();
        if (reste <= 0) throw new Error('la carte ne répond pas');
        if (!L.pend) L.pend = L.reader.read().then((r) => { L.pend = null; if (r.done) L.err = new Error('port fermé'); else L.buf.push(...r.value); }, (e) => { L.pend = null; L.err = e; });
        await Promise.race([L.pend, sleep(reste)]);
        if (L.err) throw L.err;
      }
      return L.buf.splice(0, n);
    };
    L.ecrire = (octets) => L.writer.write(Uint8Array.from(octets));
    L.attendreOk = async (ms, etape) => {
      let r;
      try { r = await L.lire(2, ms || 1500); }
      catch (e) {
        if (e.message === 'la carte ne répond pas') throw new Error("pas de réponse à l'étape « " + (etape || 'synchronisation') + ' »');
        throw e;
      }
      if (r[0] !== 0x14 || r[1] !== 0x10) throw new Error("réponse inattendue à l'étape « " + (etape || 'synchronisation') + ' » : ' + r.map((x) => x.toString(16)).join(' '));
    };
    L.fermer = async () => {
      try { await L.reader.cancel(); } catch (e) { /* ignoré */ }
      try { L.reader.releaseLock(); } catch (e) { /* ignoré */ }
      try { L.writer.releaseLock(); } catch (e) { /* ignoré */ }
    };
    return L;
  }
  async function synchroniser(L, port, strategie) {
    const sig = (d) => port.setSignals({ dataTerminalReady: d, requestToSend: d }).catch(() => {});
    if (strategie === 'A') { await sig(false); await sleep(250); await sig(true); await sleep(80); }
    else if (strategie === 'B') { await sig(true); await sleep(250); await sig(false); await sleep(80); }
    for (let essai = 0; essai < 12; essai++) {
      L.buf.length = 0;
      await L.ecrire([0x30, 0x20]);
      try {
        await L.attendreOk(150);
        // La carte doit répondre une seconde fois : sinon c'était un faux départ (redémarrage mal synchronisé).
        await sleep(100);
        L.buf.length = 0;
        await L.ecrire([0x30, 0x20]);
        await L.attendreOk(600, 'seconde synchronisation');
        return true;
      } catch (e) { if (L.err) throw e; if (/seconde/.test(e.message)) { journal('La carte a répondu une fois puis plus rien : on essaie une autre méthode de redémarrage.', 'info'); return false; } }
    }
    return false;
  }
  async function televerser() {
    if (!('serial' in navigator)) {
      alerte("Le port série n'est pas disponible dans ce navigateur : utilise Chrome ou Edge sur ordinateur.");
      return;
    }
    if (state.running) arreter();
    $('btnTeleverser').disabled = true; $('btnConnecter').disabled = true;
    let port = null, L = null;
    try {
      const baud = Number($('vitesseCarte').value) || 115200;
      const prog = lireHex(HEX_RECEPTEUR);
      if (state.port) await deconnecter();
      port = await navigator.serial.requestPort();
      const essais = [];
      [baud, baud === 115200 ? 57600 : 115200].forEach((b) => ['B', 'A', 'N'].forEach((s) => essais.push([b, s])));
      let trouve = false;
      for (let i = 0; i < essais.length && !trouve; i++) {
        const [b, s] = essais[i];
        majProgression(0, 'Recherche de la carte (essai ' + (i + 1) + '/' + essais.length + ', ' + b + ' bauds)…');
        journal('Téléversement : essai ' + (i + 1) + '/' + essais.length + ' (' + b + ' bauds, méthode ' + s + ')', 'info');
        try { await port.open({ baudRate: b }); }
        catch (e) { throw new Error("le port est occupé ou inaccessible. Ferme les autres onglets et logiciels qui utilisent la carte (Vittascience, Arduino IDE, moniteur série), débranche puis rebranche l'USB, recharge cette page et réessaie"); }
        L = creerLiaison(port);
        trouve = await synchroniser(L, port, s);
        if (!trouve) { await L.fermer(); L = null; await port.close(); }
      }
      if (!trouve) throw new Error("la carte ne répond pas. Vérifie le câble USB (il doit transmettre les données), le choix du port, et que la carte est bien une Uno ou une Nano");
      const { ecrire, attendreOk, lire } = L;
      journal('Carte trouvée (synchronisation réussie), envoi du programme…', 'info');
      majProgression(0.05, 'Carte trouvée, envoi du programme…');
      L.buf.length = 0;
      try { await ecrire([0x50, 0x20]); await attendreOk(600, 'entrée en mode programmation'); journal('Mode programmation : OK.', 'info'); }
      catch (e) { journal('Mode programmation : ' + e.message + ' (on continue quand même)', 'err'); L.buf.length = 0; }

      const PAGE = 128;
      for (let adr = 0; adr < prog.length; adr += PAGE) {
        const bloc = Array.from(prog.subarray(adr, Math.min(adr + PAGE, prog.length)));
        while (bloc.length < PAGE) bloc.push(0xFF);
        const mot = adr >> 1;
        await ecrire([0x55, mot & 0xFF, (mot >> 8) & 0xFF, 0x20]); await attendreOk(1500, 'adresse ' + adr);
        await ecrire([0x64, 0x00, PAGE, 0x46].concat(bloc, [0x20])); await attendreOk(1500, 'écriture à l\'adresse ' + adr);
        majProgression(0.05 + 0.5 * Math.min(1, (adr + PAGE) / prog.length), 'Écriture…');
      }
      for (let adr = 0; adr < prog.length; adr += PAGE) {
        const mot = adr >> 1;
        await ecrire([0x55, mot & 0xFF, (mot >> 8) & 0xFF, 0x20]); await attendreOk(1500, 'adresse ' + adr);
        await ecrire([0x74, 0x00, PAGE, 0x46, 0x20]);
        let rep;
        try { rep = await lire(PAGE + 2, 1500); } catch (e) { throw new Error("pas de réponse à l'étape « relecture à l'adresse " + adr + ' »'); }
        if (rep[0] !== 0x14 || rep[PAGE + 1] !== 0x10) throw new Error('vérification impossible');
        for (let i = 0; i < Math.min(PAGE, prog.length - adr); i++) {
          if (rep[1 + i] !== prog[adr + i]) throw new Error('la vérification a échoué (octet ' + (adr + i) + ')');
        }
        majProgression(0.55 + 0.45 * Math.min(1, (adr + PAGE) / prog.length), 'Vérification…');
      }
      await ecrire([0x51, 0x20]); await attendreOk(1500, 'fin de programmation');
      majProgression(1, 'Programme téléversé et vérifié ✔');
      journal('Programme téléversé et vérifié (' + prog.length + ' octets).', 'info');

      await L.fermer(); L = null;
      await port.close();
      await port.open({ baudRate: 115200 });
      journal('Connexion à la carte…', 'info');
      const p = port; port = null;
      await attacherPort(p);
    } catch (e) {
      majProgression(0, 'Échec : ' + e.message);
      journal('Échec du téléversement : ' + e.message + conseilIframe(e), 'err');
      try { if (L) await L.fermer(); } catch (x) { /* ignoré */ }
      try { if (port) await port.close(); } catch (x) { /* ignoré */ }
    }
    $('btnTeleverser').disabled = false;
    majPuceCarte();
  }

