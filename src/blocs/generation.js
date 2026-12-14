  /* ---------- Blocs : génération du code ---------- */
  G.INFINITE_LOOP_TRAP = 'await out.tick();\n';
  G.forBlock['evt_start'] = function () { return ''; };
  G.forBlock['ia_hat'] = function () { return ''; };
  G.forBlock['ia_start'] = function () { return ''; };
  G.forBlock['ctrl_si'] = function (b, g) {
    return 'if (' + (g.valueToCode(b, 'COND', O.NONE) || 'false') + ') {\n' + g.statementToCode(b, 'DO') + '}\n';
  };
  G.forBlock['ctrl_si_sinon'] = function (b, g) {
    return 'if (' + (g.valueToCode(b, 'COND', O.NONE) || 'false') + ') {\n' + g.statementToCode(b, 'DO') + '} else {\n' + g.statementToCode(b, 'ELSE') + '}\n';
  };
  G.forBlock['ctrl_repeter'] = function (b, g) {
    return 'for (let _i = 0, _n = Number(' + (g.valueToCode(b, 'TIMES', O.NONE) || '0') + ') || 0; _i < _n; _i++) {\n' + g.addLoopTrap(g.statementToCode(b, 'DO'), b) + '}\n';
  };
  G.forBlock['ctrl_tant_que'] = function (b, g) {
    return 'while (' + (g.valueToCode(b, 'COND', O.NONE) || 'false') + ') {\n' + g.addLoopTrap(g.statementToCode(b, 'DO'), b) + '}\n';
  };
  G.forBlock['ia_forever'] = function (b, g) {
    return 'while (true) {\n' + g.addLoopTrap(g.statementToCode(b, 'DO'), b) + '}\n';
  };
  G.forBlock['ctrl_attendre_jusqua'] = function (b, g) {
    return 'while (!(' + (g.valueToCode(b, 'COND', O.NONE) || 'false') + ')) {\n' + G.INFINITE_LOOP_TRAP + '}\n';
  };
  G.forBlock['ctrl_repeter_jusqua'] = function (b, g) {
    return 'while (!(' + (g.valueToCode(b, 'COND', O.NONE) || 'false') + ')) {\n' + g.addLoopTrap(g.statementToCode(b, 'DO'), b) + '}\n';
  };
  G.forBlock['ctrl_stop'] = function (b) {
    const q = b.getFieldValue('QUOI');
    if (q === 'CE') return 'return;\n';
    if (q === 'AUTRES') return 'out.autres();\n';
    return 'await out.arretTout();\n';
  };
  // Variables : stockées dans l'objet « v » partagé par toutes les piles de blocs (valeur 0 tant qu'on n'a rien rangé dedans).
  const nomVariable = (b) => {
    const v = b.workspace.getVariableById(b.getFieldValue('VAR'));
    return JSON.stringify(v ? v.name : '');
  };
  // Dans un « mes blocs », les paramètres sont des variables locales (_p0, _p1...) ; les autres variables sont globales.
  const refVariable = (b) => {
    const v = b.workspace.getVariableById(b.getFieldValue('VAR'));
    const racine = b.getRootBlock();
    if (v && racine && /^procedures_def/.test(racine.type)) {
      const i = racine.getVars().indexOf(v.name);
      if (i >= 0) return '_p' + i;
    }
    return 'v[' + nomVariable(b) + ']';
  };
  G.forBlock['variables_get'] = function (b) { return ['(' + refVariable(b) + ' ?? 0)', O.ATOMIC]; };
  G.forBlock['variables_set'] = function (b, g) {
    return refVariable(b) + ' = ' + (g.valueToCode(b, 'VALUE', O.NONE) || '0') + ';\n';
  };
  G.forBlock['math_change'] = function (b, g) {
    const n = refVariable(b);
    return n + ' = (Number(' + n + ') || 0) + (Number(' + (g.valueToCode(b, 'DELTA', O.NONE) || '0') + ') || 0);\n';
  };
  // « Mes blocs » : fonctions asynchrones rangées dans l'objet P, définies au début de chaque pile (elles voient donc « out » et « v »).
  const defProcedure = (b, g, retour) => {
    const params = b.getVars().map((_, i) => '_p' + i).join(', ');
    let corps = g.statementToCode(b, 'STACK');
    if (retour) corps += '  return ' + (g.valueToCode(b, 'RETURN', O.NONE) || 'null') + ';\n';
    return 'P[' + JSON.stringify(b.getFieldValue('NAME')) + '] = async function (' + params + ') {\n' + corps + '};\n';
  };
  G.forBlock['procedures_defnoreturn'] = function (b, g) { return defProcedure(b, g, false); };
  G.forBlock['procedures_defreturn'] = function (b, g) { return defProcedure(b, g, true); };
  const appelProcedure = (b, g) => {
    const nom = JSON.stringify(b.getFieldValue('NAME'));
    const args = (b.arguments_ || []).map((_, i) => g.valueToCode(b, 'ARG' + i, O.NONE) || 'null').join(', ');
    return '(await (P[' + nom + '] || out.procManquante(' + nom + '))(' + args + '))';
  };
  G.forBlock['procedures_callnoreturn'] = function (b, g) { return appelProcedure(b, g) + ';\n'; };
  G.forBlock['procedures_callreturn'] = function (b, g) { return [appelProcedure(b, g), O.ATOMIC]; };
  G.forBlock['procedures_ifreturn'] = function (b, g) {
    const valeur = b.hasReturnValue_ ? (g.valueToCode(b, 'VALUE', O.NONE) || 'null') : '';
    return 'if (' + (g.valueToCode(b, 'CONDITION', O.NONE) || 'false') + ') {\n  return ' + valeur + ';\n}\n';
  };
  // Messages et événements : les « chapeaux » sont rassemblés par compiler().
  G.forBlock['evt_message'] = function () { return ''; };
  G.forBlock['evt_quand'] = function () { return ''; };
  G.forBlock['evt_broche'] = function () { return ''; };
  G.forBlock['evt_envoyer'] = function (b) { return 'out.envoyer(' + JSON.stringify(b.getFieldValue('MSG')) + ');\n'; };
  G.forBlock['evt_envoyer_attendre'] = function (b) { return 'await out.envoyerEtAttendre(' + JSON.stringify(b.getFieldValue('MSG')) + ');\n'; };
  // Texte
  const deux = (b, g, n, d) => g.valueToCode(b, n, O.NONE) || d;
  G.forBlock['txt_assembler'] = function (b, g) { return ['(String(' + deux(b, g, 'A', "''") + ') + String(' + deux(b, g, 'B', "''") + '))', O.ATOMIC]; };
  G.forBlock['txt_longueur'] = function (b, g) { return ['String(' + deux(b, g, 'T', "''") + ').length', O.MEMBER]; };
  G.forBlock['txt_lettre'] = function (b, g) { return ['out.lettre(' + deux(b, g, 'N', '1') + ', ' + deux(b, g, 'T', "''") + ')', O.FUNCTION_CALL]; };
  G.forBlock['txt_contient'] = function (b, g) { return ['String(' + deux(b, g, 'T', "''") + ').includes(String(' + deux(b, g, 'U', "''") + '))', O.FUNCTION_CALL]; };
  // Listes : tableaux rangés dans « v », à partir de la position 1.
  G.forBlock['lst_ajouter'] = function (b, g) { return 'out.liste(v, ' + nomVariable(b) + ').push(' + deux(b, g, 'X', "''") + ');\n'; };
  G.forBlock['lst_supprimer'] = function (b, g) { return 'out.lSupprimer(v, ' + nomVariable(b) + ', ' + deux(b, g, 'N', '1') + ');\n'; };
  G.forBlock['lst_vider'] = function (b) { return 'out.liste(v, ' + nomVariable(b) + ').length = 0;\n'; };
  G.forBlock['lst_inserer'] = function (b, g) { return 'out.lInserer(v, ' + nomVariable(b) + ', ' + deux(b, g, 'N', '1') + ', ' + deux(b, g, 'X', "''") + ');\n'; };
  G.forBlock['lst_remplacer'] = function (b, g) { return 'out.lRemplacer(v, ' + nomVariable(b) + ', ' + deux(b, g, 'N', '1') + ', ' + deux(b, g, 'X', "''") + ');\n'; };
  G.forBlock['lst_element'] = function (b, g) { return ['out.lElement(v, ' + nomVariable(b) + ', ' + deux(b, g, 'N', '1') + ')', O.FUNCTION_CALL]; };
  G.forBlock['lst_longueur'] = function (b) { return ['out.liste(v, ' + nomVariable(b) + ').length', O.MEMBER]; };
  G.forBlock['lst_contient'] = function (b, g) { return ['out.liste(v, ' + nomVariable(b) + ').some((e) => String(e) === String(' + deux(b, g, 'X', "''") + '))', O.FUNCTION_CALL]; };
  // Son
  G.forBlock['son_note'] = function (b, g) {
    return 'await out.note(' + Number(b.getFieldValue('PIN')) + ', ' + Number(b.getFieldValue('NOTE')) + ', ' + deux(b, g, 'DUREE', '0.5') + ');\n';
  };
  G.forBlock['son_freq'] = function (b, g) { return 'out.son(' + Number(b.getFieldValue('PIN')) + ', ' + deux(b, g, 'FREQ', '440') + ');\n'; };
  G.forBlock['son_stop'] = function (b) { return 'out.son(' + Number(b.getFieldValue('PIN')) + ', 0);\n'; };
  G.forBlock['math_random_int'] = function (b, g) {
    return ['out.alea(' + (g.valueToCode(b, 'FROM', O.NONE) || '0') + ', ' + (g.valueToCode(b, 'TO', O.NONE) || '0') + ')', O.FUNCTION_CALL];
  };
  G.forBlock['op_map'] = function (b, g) {
    const c = (n, d) => g.valueToCode(b, n, O.NONE) || d;
    return ['out.map(' + c('X', '0') + ', ' + c('A', '0') + ', ' + c('B', '1023') + ', ' + c('C', '0') + ', ' + c('D', '255') + ')', O.FUNCTION_CALL];
  };
  G.forBlock['ard_mode'] = function (b) {
    return 'out.mode(' + Number(b.getFieldValue('PIN')) + ', ' + Number(b.getFieldValue('MODE')) + ');\n';
  };
  G.forBlock['ard_analog'] = function (b) {
    return ['await out.readAnalog(' + Number(b.getFieldValue('PIN')) + ')', O.AWAIT !== undefined ? O.AWAIT : O.FUNCTION_CALL];
  };
  G.forBlock['cap_chrono'] = function () { return ['out.chrono()', O.FUNCTION_CALL]; };
  G.forBlock['cap_raz_chrono'] = function () { return 'out.razChrono();\n'; };
  G.forBlock['ia_wait'] = function (b, g) {
    return 'await out.wait(' + (g.valueToCode(b, 'SEC', O.NONE) || '1') + ');\n';
  };
  G.forBlock['ia_reconnait'] = function (b) {
    return ['ai.is(' + JSON.stringify(b.getFieldValue('CLASSE')) + ', ' + Number(b.getFieldValue('SEUIL')) + ')', O.FUNCTION_CALL];
  };
  G.forBlock['ia_confiance'] = function (b) {
    return ['ai.conf(' + JSON.stringify(b.getFieldValue('CLASSE')) + ')', O.FUNCTION_CALL];
  };
  G.forBlock['ia_top'] = function () { return ['ai.top()', O.FUNCTION_CALL]; };
  G.forBlock['ard_led'] = function (b) {
    return 'out.led(' + Number(b.getFieldValue('PIN')) + ', ' + Number(b.getFieldValue('ETAT')) + ');\n';
  };
  G.forBlock['ard_lire'] = function (b) {
    return ['await out.read(' + Number(b.getFieldValue('PIN')) + ')', O.AWAIT !== undefined ? O.AWAIT : O.FUNCTION_CALL];
  };
  G.forBlock['ard_servo'] = function (b, g) {
    return 'out.servo(' + Number(b.getFieldValue('PIN')) + ', ' + (g.valueToCode(b, 'ANGLE', O.NONE) || '90') + ');\n';
  };
  G.forBlock['ard_pwm'] = function (b, g) {
    return 'out.pwm(' + Number(b.getFieldValue('PIN')) + ', ' + (g.valueToCode(b, 'VAL', O.NONE) || '0') + ');\n';
  };
  G.forBlock['ia_journal'] = function (b, g) {
    return 'out.log(String(' + (g.valueToCode(b, 'TEXT', O.NONE) || "''") + '));\n';
  };

