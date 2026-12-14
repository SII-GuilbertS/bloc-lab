  /* ---------- Vérification : chaque critère est essayé, puis les points sont additionnés ---------- */
  const TYPES_CRITERE = ['blocs', 'max', 'execution'];
  const lireCriteres = (liste) => (Array.isArray(liste) ? JSON.parse(JSON.stringify(liste)).filter((c) => c && TYPES_CRITERE.includes(c.type)) : []);
  const TOLERANCE_VALEUR = { N: 8, S: 3, T: 2 };

  const nomBroche = (n) => (Number(n) >= 14 ? 'A' + (n - 14) : 'D' + n);
  const secondes = (t) => String(Math.round(t * 10) / 10).replace('.', ',') + ' s';
  function decrireChangement(cle, val) {
    const broche = nomBroche(cle.slice(1));
    if (cle[0] === 'S') return 'le servomoteur ' + broche + ' à ' + val + '°';
    if (cle[0] === 'T') return val ? 'un son de ' + val + ' Hz sur ' + broche : 'le silence sur ' + broche;
    if (val === 0) return broche + ' éteinte';
    return val === 255 ? broche + ' allumée' : broche + ' à la puissance ' + val;
  }

  // Compare ce qu'a fait le programme à ce qu'on attendait. On compare les durées entre deux changements
  // (et pas les heures), pour qu'un petit retard ne s'ajoute pas à chaque tour de boucle.
  function ecartTraces(attendu, obtenu, duree) {
    const cles = Array.from(new Set(Object.keys(attendu).concat(Object.keys(obtenu))));
    for (const cle of cles) {
      const a = attendu[cle] || [], o = obtenu[cle] || [];
      for (let i = 0; i < a.length; i++) {
        const [t, val] = a[i];
        if (!o[i]) return 'Il manque quelque chose : vers ' + secondes(t) + ', on attendait ' + decrireChangement(cle, val) + '.';
        if (Math.abs(o[i][1] - val) > TOLERANCE_VALEUR[cle[0]]) return 'Vers ' + secondes(t) + ', on attendait ' + decrireChangement(cle, val) + ', pas ' + decrireChangement(cle, o[i][1]) + '.';
        const voulu = i ? t - a[i - 1][0] : t, fait = i ? o[i][0] - o[i - 1][0] : o[i][0];
        if (Math.abs(fait - voulu) > Math.max(0.3, voulu * 0.1)) {
          return 'Le moment n\'est pas le bon : ' + decrireChangement(cle, val) + ' après ' + secondes(fait) + ' au lieu de ' + secondes(voulu) + '.';
        }
      }
      const enTrop = o[a.length];
      if (enTrop && enTrop[0] <= duree - 0.5) return 'En trop : vers ' + secondes(enTrop[0]) + ', ' + decrireChangement(cle, enTrop[1]) + ' alors qu\'on ne l\'attendait pas.';
    }
    return '';
  }

  async function essayerCritere(c) {
    if (c.type === 'max') {
      const n = nombreDeBlocs(programmeSauve());
      return { reussi: n > 0 && n <= c.max, aide: n > c.max ? 'Ton programme a ' + n + ' blocs, le maximum est ' + c.max + '.' : (n ? '' : 'Ton programme est vide.') };
    }
    if (c.type === 'blocs') {
      const hauts = programmeSauve();
      const present = motifPresent(c.motif, hauts);
      if (c.interdit) return { reussi: hauts.length > 0 && !present, aide: present ? 'Tu as utilisé des blocs à éviter.' : '' };
      return { reussi: present, aide: present ? '' : 'Ces blocs ne sont pas (tous) à leur place dans ton programme.' };
    }
    try {
      // Sans rien à exécuter, un essai « rien ne doit bouger » serait réussi sans travail.
      if (rienAExecuter(compiler())) return { reussi: false, aide: 'Ton programme est vide.' };
      const r = await simulerProgramme(c.entrees || [], c.duree + 1);
      const ecart = r.erreur ? 'Le programme s\'arrête sur une erreur : ' + r.erreur : ecartTraces(c.attendu || {}, r.traces, c.duree);
      return { reussi: !ecart, aide: ecart };
    } catch (e) {
      return { reussi: false, aide: 'Le programme est incomplet : ' + e.message };
    }
  }

  // { note sur 100, points, total, resultats: [{ libelle, points, reussi, aide }] }
  async function noterProgramme(criteres) {
    const resultats = [];
    for (const c of criteres) {
      const r = await essayerCritere(c);
      resultats.push({ id: c.id, libelle: c.libelle, points: Number(c.points) || 0, reussi: r.reussi, aide: r.aide });
    }
    const total = resultats.reduce((s, r) => s + r.points, 0);
    const points = resultats.reduce((s, r) => s + (r.reussi ? r.points : 0), 0);
    return { note: total ? Math.round(100 * points / total) : 0, points, total, resultats };
  }

