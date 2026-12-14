  /* ---------- Classes, barres et reconnaissance ---------- */
  function afficherClasses() {
    const boiteBarres = $('barres');
    boiteBarres.innerHTML = '';
    state.classes.forEach((c) => {
      const ligne = document.createElement('div');
      ligne.className = 'barre';
      ligne.dataset.classe = c;
      const nom = document.createElement('span'); nom.className = 'nom'; nom.textContent = c; nom.title = c;
      const piste = document.createElement('span'); piste.className = 'piste';
      const rempli = document.createElement('span'); rempli.className = 'rempli';
      piste.appendChild(rempli);
      const pct = document.createElement('span'); pct.className = 'pct'; pct.textContent = '0 %';
      ligne.append(nom, piste, pct);
      if (state.testMode) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'mini'; b.textContent = 'Simuler';
        b.addEventListener('click', () => simuler(c));
        ligne.appendChild(b);
      } else {
        ligne.style.gridTemplateColumns = '110px 1fr 48px';
      }
      boiteBarres.appendChild(ligne);
    });
  }
  function majBarres() {
    document.querySelectorAll('.barre').forEach((ligne) => {
      const c = ligne.dataset.classe;
      const p = Math.round((state.preds[c] || 0) * 100);
      ligne.querySelector('.rempli').style.width = p + '%';
      ligne.querySelector('.pct').textContent = p + ' %';
      ligne.classList.toggle('top', c === state.top && p > 0);
    });
    const r = $('reconnu');
    r.textContent = '';
    if (state.top) {
      const b = document.createElement('b'); b.textContent = state.top;
      r.append('Classe la plus probable : ', b);
    }
  }
  function simuler(c) {
    state.classes.forEach((k) => { state.preds[k] = k === c ? 1 : 0; });
    state.top = c;
    majBarres();
  }
  function nouvellesClasses(liste) {
    state.classes = liste.slice();
    ajouterConnues(liste);
    state.preds = {}; state.top = '';
    liste.forEach((c) => { state.preds[c] = 0; });
    afficherClasses();
    majBarres();
    actualiserListes();
    majBoutons();
  }

