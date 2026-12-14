  /* ---------- Écran du professeur : composer les critères ---------- */
  function majBoutonCriteres() {
    $('btnVerifier').style.display = state.criteres.length ? '' : 'none';
  }
  function definirCriteres(liste) {
    state.criteres = lireCriteres(liste);
    majBoutonCriteres();
  }
  function criteresModifies() {
    majBoutonCriteres();
    sauvegardeAuto();
    majEtatProjet();
  }
  function ajouterCritere(c) {
    c.id = 'c' + Math.random().toString(36).slice(2, 8);
    state.criteres.push(c);
    criteresModifies();
  }

  const element = (nom, attributs, texte) => {
    const e = Object.assign(document.createElement(nom), attributs || {});
    if (texte !== undefined) e.textContent = texte;
    return e;
  };
  function resumeAttendu(c) {
    const tout = [];
    Object.keys(c.attendu || {}).forEach((cle) => c.attendu[cle].forEach(([t, val]) => tout.push([t, decrireChangement(cle, val)])));
    tout.sort((a, b) => a[0] - b[0]);
    if (!tout.length) return 'Attendu : aucune sortie ne change.';
    return 'Attendu : ' + tout.slice(0, 6).map(([t, d]) => d + ' à ' + secondes(t)).join(' ; ') + (tout.length > 6 ? ' ; … (' + tout.length + ' changements)' : '') + '.';
  }

  function listerCriteres() {
    const liste = $('crListe');
    liste.innerHTML = '';
    state.criteres.forEach((c, i) => {
      const li = element('li');
      const ligne = element('div', { className: 'ligne-critere' });
      const libelle = element('input', { type: 'text', value: c.libelle, className: 'cr-libelle' });
      libelle.setAttribute('aria-label', 'Texte du critère');
      libelle.addEventListener('input', () => { c.libelle = libelle.value; criteresModifies(); });
      const points = element('input', { type: 'number', min: 0, max: 100, value: c.points, className: 'cr-points', title: 'Points' });
      points.setAttribute('aria-label', 'Points');
      points.addEventListener('input', () => { c.points = Math.max(0, Number(points.value) || 0); criteresModifies(); majTotal(); });
      const retirer = element('button', { type: 'button', className: 'mini cr-retirer', title: 'Retirer ce critère' }, '✕');
      retirer.addEventListener('click', () => { state.criteres.splice(i, 1); criteresModifies(); listerCriteres(); });
      ligne.append(libelle, points, retirer);
      li.appendChild(ligne);
      if (c.type === 'blocs') {
        const sens = element('select', { className: 'cr-sens' });
        sens.append(element('option', { value: '' }, 'Ces blocs doivent être là'), element('option', { value: '1' }, 'Ces blocs ne doivent PAS être là'));
        sens.value = c.interdit ? '1' : '';
        sens.addEventListener('change', () => { c.interdit = sens.value === '1'; criteresModifies(); });
        li.appendChild(sens);
      } else if (c.type === 'max') {
        li.appendChild(element('div', { className: 'aide' }, 'Le programme ne dépasse pas ' + c.max + ' blocs.'));
      } else {
        li.appendChild(element('div', { className: 'aide' }, 'Essai de ' + secondes(c.duree) + '. ' + resumeAttendu(c)));
      }
      liste.appendChild(li);
    });
    majTotal();
  }
  function majTotal() {
    const total = state.criteres.reduce((s, c) => s + (Number(c.points) || 0), 0);
    $('crTotal').textContent = state.criteres.length ? 'Total : ' + total + ' points.' : 'Aucun critère pour le moment.';
  }

  // Une ligne « à telle seconde, telle entrée prend telle valeur ».
  function ligneAction() {
    const li = element('div', { className: 'ligne-action' });
    const t = element('input', { type: 'number', min: 0, max: 120, step: 0.5, value: 1, className: 'ac-t' });
    t.setAttribute('aria-label', 'Moment en secondes');
    const sorte = element('select', { className: 'ac-sorte' });
    sorte.append(element('option', { value: 'num' }, 'la broche (bouton)'), element('option', { value: 'ana' }, 'le capteur analogique'));
    if (!sansIa()) sorte.append(element('option', { value: 'ia' }, 'la caméra voit'));
    const cible = element('select', { className: 'ac-cible' });
    const val = element('input', { type: 'number', className: 'ac-val' });
    val.setAttribute('aria-label', 'Valeur');
    const unite = element('span', { className: 'aide' });
    const majCible = () => {
      const choix = sorte.value === 'num' ? BROCHES : sorte.value === 'ana' ? BROCHES_ANA : state.connues.map((x) => [x, x]);
      cible.innerHTML = '';
      choix.forEach(([texte, v]) => cible.appendChild(element('option', { value: v }, texte)));
      val.value = sorte.value === 'num' ? 1 : sorte.value === 'ana' ? 500 : 90;
      val.max = sorte.value === 'num' ? 1 : sorte.value === 'ana' ? 1023 : 100;
      val.min = 0;
      unite.textContent = sorte.value === 'num' ? '(0 ou 1)' : sorte.value === 'ana' ? '(0 à 1023)' : '% de confiance';
    };
    sorte.addEventListener('change', majCible);
    majCible();
    const retirer = element('button', { type: 'button', className: 'mini', title: 'Retirer cette action' }, '✕');
    retirer.addEventListener('click', () => li.remove());
    li.append(element('span', {}, 'À'), t, element('span', {}, 's,'), sorte, cible, element('span', {}, '='), val, unite, retirer);
    return li;
  }
  const lireActions = () => Array.from($('crActions').children).map((li) => ({
    t: Math.max(0, Number(li.querySelector('.ac-t').value) || 0),
    sorte: li.querySelector('.ac-sorte').value,
    cible: li.querySelector('.ac-cible').value,
    val: Number(li.querySelector('.ac-val').value) || 0
  })).filter((a) => a.cible !== '');

  async function enregistrerSituation() {
    const message = (texte) => { $('crMessage').textContent = texte; };
    const duree = clamp(Number($('crDuree').value) || 5, 1, 120);
    const entrees = lireActions();
    let r;
    try { r = await simulerProgramme(entrees, duree); }
    catch (e) { message('Le programme à l\'écran est incomplet : ' + e.message); return; }
    if (r.erreur) { message('Le programme à l\'écran s\'arrête sur une erreur : ' + r.erreur); return; }
    const libelle = $('crNom').value.trim() || 'Essai ' + (state.criteres.filter((c) => c.type === 'execution').length + 1);
    ajouterCritere({ type: 'execution', libelle, points: 5, duree, entrees, attendu: r.traces });
    $('crNom').value = '';
    message('Situation ajoutée. Vérifie ci-dessus que le résultat attendu est le bon.');
    listerCriteres();
  }

  function ouvrirCriteres() {
    listerCriteres();
    $('crMessage').textContent = '';
    if (!$('dlgCriteres').open) $('dlgCriteres').showModal();
  }
  $('btnCriteres').addEventListener('click', ouvrirCriteres);
  $('btnCrFermer').addEventListener('click', () => $('dlgCriteres').close());
  $('btnCrAction').addEventListener('click', () => $('crActions').appendChild(ligneAction()));
  $('btnCrSituation').addEventListener('click', enregistrerSituation);
  $('btnCrMax').addEventListener('click', () => {
    const max = Math.max(1, Math.round(Number($('crMax').value) || 10));
    ajouterCritere({ type: 'max', libelle: 'Programme court (' + max + ' blocs au plus)', points: 2, max });
    listerCriteres();
  });
  $('btnCrEssayer').addEventListener('click', () => { $('dlgCriteres').close(); verifierExercice(); });

