  /* ---------- Critères lus dans les blocs : « ces blocs doivent (ou ne doivent pas) être dans le programme » ---------- */
  // Le « motif » est un morceau de programme construit par le professeur. L'élève peut mettre d'autres blocs autour
  // et entre : ce qui compte, c'est que ceux du motif y soient, dans le même ordre et au même niveau d'imbrication.
  const ENTREES_PILE = ['DO', 'ELSE', 'STACK'];
  const blocDe = (entree) => entree && (entree.block || entree.shadow);
  const pile = (bloc) => { const l = []; for (let b = bloc; b; b = b.next && b.next.block) if (b.enabled !== false) l.push(b); return l; };

  // Les variables sont désignées par leur nom : leur identifiant change d'un programme à l'autre.
  function nommerVariables(bloc, noms) {
    if (!bloc || typeof bloc !== 'object') return bloc;
    if (Array.isArray(bloc)) return bloc.map((x) => nommerVariables(x, noms));
    const r = {};
    Object.keys(bloc).forEach((k) => {
      if (k === 'VAR' && bloc[k] && bloc[k].id) r[k] = noms[bloc[k].id] || bloc[k].name || '';
      else r[k] = nommerVariables(bloc[k], noms);
    });
    return r;
  }
  function programmeSauve() {
    const s = Blockly.serialization.workspaces.save(ws);
    const noms = {};
    (s.variables || []).forEach((x) => { noms[x.id] = x.name; });
    return ((s.blocks && s.blocks.blocks) || []).filter((b) => b.enabled !== false).map((b) => nommerVariables(b, noms));
  }
  // Toutes les piles du programme (les principales et celles rangées à l'intérieur d'autres blocs) et tous les blocs.
  function inventaire(hauts) {
    const piles = [], blocs = [];
    const visiter = (bloc) => {
      blocs.push(bloc);
      Object.keys(bloc.inputs || {}).forEach((k) => {
        const e = bloc.inputs[k];
        if (ENTREES_PILE.includes(k)) { const l = pile(blocDe(e)); if (l.length) piles.push(l); l.forEach(visiter); }
        else if (e.block && e.block.enabled !== false) visiter(e.block);
      });
    };
    hauts.forEach((h) => { const l = pile(h); piles.push(l); l.forEach(visiter); });
    return { piles, blocs };
  }
  function correspond(motif, bloc) {
    if (!bloc || bloc.enabled === false || motif.type !== bloc.type) return false;
    const champs = motif.fields || {};
    if (!Object.keys(champs).every((k) => String(champs[k]) === String((bloc.fields || {})[k]))) return false;
    return Object.keys(motif.inputs || {}).every((k) => {
      const voulu = blocDe(motif.inputs[k]);
      if (!voulu) return true;   // trou laissé vide dans le motif : n'importe quoi convient
      const trouve = blocDe((bloc.inputs || {})[k]);
      return ENTREES_PILE.includes(k) ? dansLOrdre(pile(voulu), pile(trouve)) : correspond(voulu, trouve);
    });
  }
  function dansLOrdre(motifs, liste) {
    let i = 0;
    liste.forEach((b) => { if (i < motifs.length && correspond(motifs[i], b)) i++; });
    return i === motifs.length;
  }
  function motifPresent(motif, hauts) {
    const { piles, blocs } = inventaire(hauts);
    const suite = pile(motif);
    return suite.length === 1 ? blocs.some((b) => correspond(suite[0], b)) : piles.some((p) => dansLOrdre(suite, p));
  }
  const nombreDeBlocs = (hauts) => inventaire(hauts).blocs.filter((b) => !/^(math_number|text)$/.test(b.type)).length;

  // Le motif est tiré d'un bloc de l'écran (avec son contenu et les blocs accrochés dessous).
  function motifDepuis(bloc) {
    const noms = {};
    ws.getAllVariables().forEach((x) => { noms[x.getId()] = x.name; });
    const nettoyer = (v) => {
      if (Array.isArray(v)) return v.map(nettoyer);
      if (!v || typeof v !== 'object') return v;
      const r = {};
      Object.keys(v).forEach((k) => { if (!['id', 'x', 'y', 'enabled', 'collapsed'].includes(k)) r[k] = nettoyer(v[k]); });
      return r;
    };
    const brut = nommerVariables(Blockly.serialization.blocks.save(bloc, { addNextBlocks: true }), noms);
    return nettoyer(brut);
  }

  Blockly.ContextMenuRegistry.registry.register({
    id: 'blocLabCritere',
    scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
    weight: 200,
    displayText: () => 'Critère : exiger ces blocs',
    preconditionFn: () => (document.body.classList.contains('mode-exercice') ? 'hidden' : 'enabled'),
    callback: (cible) => {
      ajouterCritere({ type: 'blocs', libelle: ('Les blocs « ' + cible.block.toString(60) + ' » sont là'), points: 2, motif: motifDepuis(cible.block), interdit: false });
      ouvrirCriteres();
    }
  });

