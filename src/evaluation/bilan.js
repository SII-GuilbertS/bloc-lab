  /* ---------- Bilan montré à l'élève après « Vérifier » ---------- */
  function afficherBilan(bilan) {
    $('blNote').textContent = bilan.points + ' / ' + bilan.total + ' points (' + bilan.note + ' %)';
    const liste = $('blListe');
    liste.innerHTML = '';
    bilan.resultats.forEach((r) => {
      const li = document.createElement('li');
      li.className = r.reussi ? 'reussi' : 'rate';
      const titre = document.createElement('div');
      titre.textContent = (r.reussi ? '✅ ' : '❌ ') + r.libelle + ' (' + (r.reussi ? r.points : 0) + '/' + r.points + ')';
      li.appendChild(titre);
      if (r.aide) {
        const aide = document.createElement('div');
        aide.className = 'aide';
        aide.textContent = r.aide;
        li.appendChild(aide);
      }
      liste.appendChild(li);
    });
    if (!$('dlgBilan').open) $('dlgBilan').showModal();
  }

  let verificationEnCours = false;
  async function verifierExercice() {
    if (verificationEnCours || !state.criteres.length) return;
    verificationEnCours = true;
    $('btnVerifier').disabled = true;
    try {
      if (state.running) arreter();
      const bilan = await noterProgramme(state.criteres);
      journal('Vérification : ' + bilan.points + ' / ' + bilan.total + ' points.', 'info');
      if (state.apresVerification) state.apresVerification(bilan);
      afficherBilan(bilan);
    } finally {
      verificationEnCours = false;
      $('btnVerifier').disabled = false;
    }
  }

  $('btnVerifier').addEventListener('click', verifierExercice);
  $('btnBilanFermer').addEventListener('click', () => $('dlgBilan').close());

