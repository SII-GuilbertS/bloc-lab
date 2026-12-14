  /* ---------- Port série ---------- */
  function majPuceCarte() {
    if (state.writer) puce('puceCarte', 'Carte : connectée', 'ok');
    else puce('puceCarte', 'Carte : non connectée (simulation)', '');
    $('btnConnecter').disabled = !!state.port;
    $('btnDeconnecter').disabled = !state.port;
  }
  async function boucleLecture(lecteur) {
    const dec = new TextDecoder();
    let tampon = '';
    try {
      while (true) {
        const { value, done } = await lecteur.read();
        if (done) break;
        tampon += dec.decode(value, { stream: true });
        let i;
        while ((i = tampon.indexOf('\n')) >= 0) {
          const l = tampon.slice(0, i).trim();
          tampon = tampon.slice(i + 1);
          const m = /^R,(\d+),([01])$/.exec(l);
          const ma = /^A,(\d+),(\d+)$/.exec(l);
          if (m) { const att = state.lectures[m[1]] || []; state.lectures[m[1]] = []; att.forEach((f) => f(Number(m[2]))); }
          else if (ma) { const att = state.lectures['A' + ma[1]] || []; state.lectures['A' + ma[1]] = []; att.forEach((f) => f(Number(ma[2]))); }
          else if (l) journal('Carte : ' + l, 'rx');
        }
      }
    } catch (e) { /* port fermé ou débranché */ }
    try { lecteur.releaseLock(); } catch (e) { /* déjà libéré */ }
    if (state.port && !state.deconnexionVoulue) perdreLaCarte();
  }
  async function attacherPort(port) {
    state.deconnexionVoulue = false;
    state.port = port;
    state.writer = port.writable.getWriter();
    state.reader = port.readable.getReader();
    state.lecture = boucleLecture(state.reader);
    state.cache = {};
    majPuceCarte();
    puce('puceCarte', 'Carte : démarrage…', 'attente');
    await sleep(2000);
    if (state.writer) {
      majPuceCarte();
      journal('Carte prête. Elle doit répondre « PRET » ; sinon, clique sur « Téléverser le programme dans la carte ».', 'info');
      try { await state.writer.write(encodeur.encode('?\n')); } catch (e) { /* ignoré */ }
    }
  }
  /* Page intégrée dans un autre site (iframe) : le site doit autoriser la carte et la caméra. */
  const dansIframe = () => { try { return window.self !== window.top; } catch (e) { return true; } };
  const CONSEIL_IFRAME = " Cette page est intégrée dans un autre site qui ne l'autorise pas : le professeur doit ajouter allow=\"serial; camera\" à l'iframe (et utiliser une adresse https).";
  function conseilIframe(e) {
    return (dansIframe() && e && (e.name === 'SecurityError' || e.name === 'NotAllowedError')) ? CONSEIL_IFRAME : '';
  }
  async function connecter() {
    if (!('serial' in navigator)) {
      alerte("Le port série n'est pas disponible dans ce navigateur : utilise Chrome ou Edge sur ordinateur. Le programme reste utilisable en simulation.");
      return;
    }
    try {
      const port = await navigator.serial.requestPort();
      await port.open({ baudRate: 115200 });
      journal('Port ouvert. La carte redémarre, patiente 2 secondes…', 'info');
      await attacherPort(port);
    } catch (e) {
      journal('Connexion impossible : ' + e.message + conseilIframe(e), 'err');
      state.port = null; state.writer = null; state.reader = null;
      majPuceCarte();
    }
  }

