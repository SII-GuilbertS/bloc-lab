  // Anciens programmes : « au démarrage » (avec un trou) devient « quand le programme démarre » (blocs dessous).
  function migrer(v) {
    if (Array.isArray(v)) return v.map(migrer);
    if (v && typeof v === 'object') {
      if (v.type === 'ia_start') {
        const fait = v.inputs && v.inputs.DO && v.inputs.DO.block;
        const n = { type: 'evt_start', x: v.x, y: v.y };
        if (fait) n.next = { block: migrer(fait) };
        return n;
      }
      const r = {}; Object.keys(v).forEach((k) => { r[k] = migrer(v[k]); });
      const ent = r.inputs || {};
      if (v.type === 'controls_if') {
        const n = { type: (ent.ELSE ? 'ctrl_si_sinon' : 'ctrl_si'), inputs: {} };
        if (ent.IF0) n.inputs.COND = ent.IF0;
        if (ent.DO0) n.inputs.DO = ent.DO0;
        if (ent.ELSE) n.inputs.ELSE = ent.ELSE;
        ['next', 'x', 'y'].forEach((k) => { if (r[k] !== undefined) n[k] = r[k]; });
        return n;
      }
      if (v.type === 'controls_repeat_ext') return Object.assign(r, { type: 'ctrl_repeter' });
      if (v.type === 'controls_whileUntil') {
        const n = { type: 'ctrl_tant_que', inputs: {} };
        if (ent.BOOL) n.inputs.COND = (r.fields && r.fields.MODE === 'UNTIL') ? { block: { type: 'logic_negate', inputs: { BOOL: ent.BOOL } } } : ent.BOOL;
        if (ent.DO) n.inputs.DO = ent.DO;
        ['next', 'x', 'y'].forEach((k) => { if (r[k] !== undefined) n[k] = r[k]; });
        return n;
      }
      return r;
    }
    return v;
  }
  function chargerDonnees(donnees) {
    ajouterConnues(donnees.classes || []);
    ajouterConnues(classesDansJson(donnees.blocs, []));
    ajouterMessages(messagesDansJson(donnees.blocs, []));
    Blockly.serialization.workspaces.load(migrer(donnees.blocs), ws);
    // Un programme avec des blocs IA ne peut pas rester en « Arduino seul ».
    if (sansIa() && utiliseIa(donnees.blocs)) {
      if (PAGE_SANS_IA) { alerte(AVIS_PAGE_SANS_IA); journal(AVIS_PAGE_SANS_IA, 'err'); }
      else appliquerMode('ia');
    }
  }
  function sauvegardeAuto() {
    try { localStorage.setItem(state.cleSauvegarde, JSON.stringify({ version: 1, mode: state.mode, classes: state.connues, blocs: Blockly.serialization.workspaces.save(ws), modifie: state.exercice ? state.exercice.modifie : undefined, titre: state.titre, consigne: state.consigne, telecharge: state.telecharge || undefined, edition: state.exerciceEnEdition || undefined, criteres: state.criteres.length ? state.criteres : undefined })); }
    catch (e) { /* stockage indisponible : sans importance */ }
    if (state.apresSauvegarde) state.apresSauvegarde();
  }
  let minuterieSauvegarde = null, minuterieModification = null;
  ws.addChangeListener((e) => {
    if (e.isUiEvent) return;
    clearTimeout(minuterieSauvegarde);
    minuterieSauvegarde = setTimeout(sauvegardeAuto, 400);
    recompiler();
    clearTimeout(minuterieModification);
    minuterieModification = setTimeout(appliquerModification, 300);
  });

