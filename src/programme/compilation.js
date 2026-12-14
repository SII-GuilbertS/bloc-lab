  /* ---------- Exécution du programme ---------- */
  function compiler() {
    G.init(ws);
    const starts = [], messages = [], surveillants = [];
    let frame = '', defs = '';
    ws.getTopBlocks(true).forEach((b) => {
      const actif = b.isEnabled ? b.isEnabled() : !b.disabled;
      if (!actif) return;
      if (b.type === 'evt_start') starts.push(G.blockToCode(b));
      if (b.type === 'ia_start') starts.push(G.statementToCode(b, 'DO'));
      if (b.type === 'ia_hat') frame += G.statementToCode(b, 'DO');
      if (b.type === 'evt_message') messages.push({ nom: b.getFieldValue('MSG'), code: G.blockToCode(b) });
      if (b.type === 'evt_quand') surveillants.push({ cond: G.valueToCode(b, 'COND', O.NONE) || 'false', code: G.blockToCode(b) });
      if (b.type === 'evt_broche') surveillants.push({ cond: '(await out.read(' + Number(b.getFieldValue('PIN')) + ') == ' + Number(b.getFieldValue('ETAT')) + ')', code: G.blockToCode(b) });
      if (b.type === 'procedures_defnoreturn' || b.type === 'procedures_defreturn') defs += G.blockToCode(b);
    });
    return { starts, frame, messages, surveillants, defs, prelude: 'const P = {};\n' + defs };
  }
  function texteCode(c) {
    let s = '';
    if (c.defs) s += '// mes blocs\n' + c.defs + '\n';
    c.starts.forEach((x) => { s += '// quand le programme démarre\n' + x + '\n'; });
    (c.messages || []).forEach((m) => { s += '// quand je reçois « ' + m.nom + ' »\n' + m.code + '\n'; });
    (c.surveillants || []).forEach((w) => { s += '// quand ' + w.cond + '\n' + w.code + '\n'; });
    if (c.frame.trim()) s += '// à chaque image de la webcam\n' + c.frame;
    return s.trim() ? s : "(place un bloc « quand le programme démarre » pour commencer)";
  }
  function recompiler() {
    const c = compiler();
    $('codeAffiche').textContent = texteCode(c);
    return c;
  }
  // Ce qui, quand ça change, impose de relancer le programme (tout sauf la boucle « à chaque image »).
  const signature = (c) => JSON.stringify([c.prelude, c.starts, c.messages, c.surveillants]);
  const rienAExecuter = (c) => !c.starts.some((x) => x.trim()) && !c.frame.trim() && !c.surveillants.length;
  const fabriquer = (c, code) => new AsyncFunction('ai', 'out', 'v', c.prelude + code);
