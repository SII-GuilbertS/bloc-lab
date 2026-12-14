  /* ---------- Menus déroulants de la barre d'outils ---------- */
  function majMenus(ouvreur) {
    document.querySelectorAll('.menu').forEach((m) => {
      const b = m.querySelector('.menu-ouvrir'), liste = m.querySelector('.menu-liste');
      const ouvrir = b === ouvreur && liste.hidden;
      liste.hidden = !ouvrir;
      b.setAttribute('aria-expanded', String(ouvrir));
    });
  }
  document.addEventListener('click', (e) => majMenus(e.target.closest('.menu-ouvrir')));
  // Blockly retient certains clics : on ferme aussi dès l'appui en dehors d'un menu.
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.menu')) majMenus(null); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') majMenus(null); });

