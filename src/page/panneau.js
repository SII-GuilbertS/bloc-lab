  /* ---------- Panneau de gauche repliable, plein écran ---------- */
  function nommerBouton(id, icone, nom) {
    const b = $(id);
    b.textContent = icone; b.title = nom; b.setAttribute('aria-label', nom);
  }
  function majPanneau(replie) {
    document.body.classList.toggle('panneau-replie', replie);
    nommerBouton('btnPanneau', replie ? '▶' : '◀', replie ? 'Afficher le panneau' : 'Masquer le panneau');
    try { localStorage.setItem('ia-arduino-panneau', replie ? '1' : '0'); } catch (e) { /* sans importance */ }
    Blockly.svgResize(ws);
  }
  async function basculerPleinEcran() {
    if (document.fullscreenElement) { try { await document.exitFullscreen(); } catch (e) { /* déjà sorti */ } return; }
    if (!document.fullscreenEnabled) {
      alerte(dansIframe()
        ? "Le plein écran n'est pas autorisé ici : le site qui contient cette page doit ajouter « fullscreen » dans l'attribut allow de l'iframe."
        : "Ton navigateur n'autorise pas le plein écran sur cette page.");
      return;
    }
    try { await document.documentElement.requestFullscreen(); }
    catch (e) { journal('Plein écran impossible : ' + e.message, 'err'); }
  }
  try { if (localStorage.getItem('ia-arduino-panneau') === '1') majPanneau(true); } catch (e) { /* rien à restaurer */ }

