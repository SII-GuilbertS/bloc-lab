  /* ---------- Blocs : espace de travail ---------- */
  const nombreAvecDefaut = (type, valeur) => ({ shadow: { type: 'math_number', fields: { NUM: valeur } } });
  const texteAvecDefaut = (t) => ({ shadow: { type: 'text', fields: { TEXT: t } } });
  const boite = {
    kind: 'categoryToolbox',
    contents: [
      { kind: 'category', name: 'Événements', colour: '#F5B800', contents: [
        { kind: 'block', type: 'evt_start' },
        { kind: 'block', type: 'evt_message' },
        { kind: 'block', type: 'evt_envoyer' },
        { kind: 'block', type: 'evt_envoyer_attendre' },
        { kind: 'block', type: 'evt_quand' },
        { kind: 'block', type: 'evt_broche' }] },
      { kind: 'category', name: 'Contrôle', colour: '#F28C28', contents: [
        { kind: 'block', type: 'ia_forever' },
        { kind: 'block', type: 'ctrl_repeter', inputs: { TIMES: nombreAvecDefaut('math_number', 10) } },
        { kind: 'block', type: 'ctrl_repeter_jusqua' },
        { kind: 'block', type: 'ctrl_tant_que' },
        { kind: 'block', type: 'controls_flow_statements' },
        { kind: 'block', type: 'ia_wait', inputs: { SEC: nombreAvecDefaut('math_number', 1) } },
        { kind: 'block', type: 'ctrl_attendre_jusqua' },
        { kind: 'block', type: 'ctrl_si' },
        { kind: 'block', type: 'ctrl_si_sinon' },
        { kind: 'block', type: 'ctrl_stop' }] },
      { kind: 'category', name: 'IA', colour: '#8F5BD0', contents: [
        { kind: 'block', type: 'ia_reconnait' }, { kind: 'block', type: 'ia_confiance' }, { kind: 'block', type: 'ia_top' }] },
      { kind: 'category', name: 'Arduino', colour: '#1FA3C4', contents: [
        { kind: 'block', type: 'ard_mode' },
        { kind: 'block', type: 'ard_led' },
        { kind: 'block', type: 'ard_lire' },
        { kind: 'block', type: 'ard_analog' },
        { kind: 'block', type: 'ard_servo', inputs: { ANGLE: nombreAvecDefaut('math_number', 90) } },
        { kind: 'block', type: 'ard_pwm', inputs: { VAL: nombreAvecDefaut('math_number', 128) } },
        { kind: 'block', type: 'ia_journal', inputs: { TEXT: { shadow: { type: 'text', fields: { TEXT: 'bonjour' } } } } }] },
      { kind: 'category', name: 'Son', colour: '#BB5ADB', contents: [
        { kind: 'block', type: 'son_note', inputs: { DUREE: nombreAvecDefaut('math_number', 0.5) } },
        { kind: 'block', type: 'son_freq', inputs: { FREQ: nombreAvecDefaut('math_number', 440) } },
        { kind: 'block', type: 'son_stop' }] },
      { kind: 'category', name: 'Capteurs', colour: '#2F8FEB', contents: [
        { kind: 'block', type: 'cap_chrono' }, { kind: 'block', type: 'cap_raz_chrono' }] },
      { kind: 'category', name: 'Opérateurs', colour: '#52B84F', contents: [
        { kind: 'block', type: 'math_arithmetic', inputs: { A: nombreAvecDefaut('math_number', 0), B: nombreAvecDefaut('math_number', 0) } },
        { kind: 'block', type: 'math_random_int', inputs: { FROM: nombreAvecDefaut('math_number', 1), TO: nombreAvecDefaut('math_number', 10) } },
        { kind: 'block', type: 'logic_compare' }, { kind: 'block', type: 'logic_operation' },
        { kind: 'block', type: 'logic_negate' }, { kind: 'block', type: 'logic_boolean' },
        { kind: 'block', type: 'math_modulo', inputs: { DIVIDEND: nombreAvecDefaut('math_number', 10), DIVISOR: nombreAvecDefaut('math_number', 3) } },
        { kind: 'block', type: 'math_round', inputs: { NUM: nombreAvecDefaut('math_number', 3.14) } },
        { kind: 'block', type: 'math_single', inputs: { NUM: nombreAvecDefaut('math_number', 9) } },
        { kind: 'block', type: 'math_constrain', inputs: { VALUE: nombreAvecDefaut('math_number', 50), LOW: nombreAvecDefaut('math_number', 1), HIGH: nombreAvecDefaut('math_number', 100) } },
        { kind: 'block', type: 'op_map', inputs: { A: nombreAvecDefaut('math_number', 0), B: nombreAvecDefaut('math_number', 1023), C: nombreAvecDefaut('math_number', 0), D: nombreAvecDefaut('math_number', 180) } },
        { kind: 'block', type: 'math_number' },
        { kind: 'block', type: 'text' },
        { kind: 'block', type: 'txt_assembler', inputs: { A: texteAvecDefaut('bonjour '), B: texteAvecDefaut('monde') } },
        { kind: 'block', type: 'txt_lettre', inputs: { N: nombreAvecDefaut('math_number', 1), T: texteAvecDefaut('monde') } },
        { kind: 'block', type: 'txt_longueur', inputs: { T: texteAvecDefaut('monde') } },
        { kind: 'block', type: 'txt_contient', inputs: { T: texteAvecDefaut('monde'), U: texteAvecDefaut('on') } }] },
      { kind: 'category', name: 'Variables', colour: '#E8591A', custom: 'VARIABLE' },
      { kind: 'category', name: 'Listes', colour: '#C93A3A', custom: 'LISTES' },
      { kind: 'category', name: 'Mes blocs', colour: '#E0467C', custom: 'PROCEDURE' }
    ]
  };

  // Mode « Arduino seul » : les mêmes catégories, sans « IA ».
  const boiteSansIa = { kind: 'categoryToolbox', contents: boite.contents.filter((c) => c.name !== 'IA') };
  const BLOCS_IA = ['ia_reconnait', 'ia_confiance', 'ia_top', 'ia_hat'];
  const utiliseIa = (obj) => !!obj && typeof obj === 'object' && (BLOCS_IA.includes(obj.type) || Object.values(obj).some(utiliseIa));
  const sansIa = () => state.mode === 'arduino';
  // Page légère « arduino.html » : construite sans les bibliothèques d'IA, elle reste toujours en « Arduino seul ».
  const PAGE_SANS_IA = document.body.hasAttribute('data-sans-ia');
  const AVIS_PAGE_SANS_IA = "Ce programme utilise l'IA : cette page ne la contient pas. Ouvre-le avec la page « IA + Arduino ».";

