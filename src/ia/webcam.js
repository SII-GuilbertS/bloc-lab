  /* ---------- Webcam et modèle ---------- */
  const video = document.createElement('video');
  video.muted = true; video.playsInline = true;
  const canvas = $('canvasCam');
  const ctx = canvas.getContext('2d');

  function dessinerImage() {
    if (!video.videoWidth) return;
    const cw = canvas.width, ch = canvas.height;
    const rc = cw / ch, rv = video.videoWidth / video.videoHeight;
    let sx = 0, sy = 0, sw = video.videoWidth, sh = video.videoHeight;
    if (rv > rc) { sw = video.videoHeight * rc; sx = (video.videoWidth - sw) / 2; }
    else { sh = video.videoWidth / rc; sy = (video.videoHeight - sh) / 2; }
    ctx.save();
    ctx.translate(cw, 0); ctx.scale(-1, 1);          // miroir, comme dans Teachable Machine
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, cw, ch);
    ctx.restore();
  }
  async function demarrerCamera(deviceId) {
    arreterCamera();
    const contraintes = { audio: false, video: deviceId ? { deviceId: { exact: deviceId } } : { width: { ideal: 640 }, height: { ideal: 480 } } };
    const flux = await navigator.mediaDevices.getUserMedia(contraintes);
    state.stream = flux;
    state.derniereCamera = flux.getVideoTracks()[0].getSettings().deviceId || deviceId || null;
    flux.getVideoTracks().forEach((t) => t.addEventListener('ended', () => cameraPerdue(flux)));
    video.srcObject = flux;
    await video.play();
    try {
      const periph = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
      const sel = $('choixCamera');
      const courant = state.stream.getVideoTracks()[0].getSettings().deviceId;
      sel.innerHTML = '';
      periph.forEach((d, i) => {
        const o = document.createElement('option');
        o.value = d.deviceId; o.textContent = d.label || ('Caméra ' + (i + 1));
        if (d.deviceId === courant) o.selected = true;
        sel.appendChild(o);
      });
      $('ligneCamera').style.display = periph.length > 1 ? 'flex' : 'none';
    } catch (e) { /* la liste des caméras est facultative */ }
  }
  // Caméra débranchée : on le dit, puis on réessaie toute seule (et le bouton ↻ permet de réessayer à la main).
  function cameraPerdue(flux) {
    if (flux !== state.stream || state.cameraPerdue) return;
    state.cameraPerdue = true;
    state.analyse = false;
    state.preds = {}; state.top = '';
    majBarres();
    $('apercu').classList.remove('actif');
    $('apercuVide').textContent = 'La webcam est débranchée. Rebranche-la : elle redémarre toute seule (ou clique sur ↻).';
    $('btnRelancerCamera').style.display = '';
    $('btnRelancerCamera').classList.add('alerte-cam');
    journal('La webcam a été débranchée. Rebranche-la : elle redémarrera toute seule.', 'err');
    planifierRelance(2500);
  }
  function planifierRelance(delai) {
    clearTimeout(state.minuterieCamera);
    if (state.cameraPerdue && state.model) state.minuterieCamera = setTimeout(() => relancerCamera(false), delai);
  }
  async function relancerCamera(manuel) {
    if (!state.model || state.enRelance) return;
    state.enRelance = true;
    clearTimeout(state.minuterieCamera);
    try {
      try { await demarrerCamera(state.derniereCamera || undefined); }
      catch (e) { await demarrerCamera(); }   // l'ancienne caméra n'existe plus : on prend celle par défaut
      state.cameraPerdue = false;
      $('apercu').classList.add('actif');
      $('btnRelancerCamera').classList.remove('alerte-cam');
      journal('Webcam relancée.', 'info');
      lancerAnalyse();
    } catch (e) {
      if (manuel) journal("La webcam n'est pas encore disponible : " + e.message, 'err');
      planifierRelance(3000);
    }
    state.enRelance = false;
  }
  function arreterCamera() {
    state.analyse = false;
    if (state.stream) { state.stream.getTracks().forEach((t) => t.stop()); state.stream = null; }
    video.srcObject = null;
  }
  function lancerAnalyse() {
    if (sansIa()) { arreterCamera(); return; }
    state.analyse = true;
    state.idBoucle += 1;
    boucleAnalyse(state.idBoucle);
  }
  async function boucleAnalyse(id) {
    if (!state.analyse || id !== state.idBoucle) return;
    dessinerImage();
    const t = performance.now();
    if (state.model && !state.occupe && t - state.derniere >= 100) {
      state.occupe = true; state.derniere = t;
      try {
        const res = await state.model.predict(canvas);
        let meilleure = '', pm = -1;
        res.forEach((r) => {
          state.preds[r.className] = r.probability;
          if (r.probability > pm) { pm = r.probability; meilleure = r.className; }
        });
        state.top = meilleure;
        majBarres();
      } catch (e) { journal('Erreur de reconnaissance : ' + e.message, 'err'); }
      state.occupe = false;
    }
    requestAnimationFrame(() => boucleAnalyse(id));
  }
