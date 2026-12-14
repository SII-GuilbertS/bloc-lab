  /* ---------- Apparence « mBlock » : couleurs vives, retrait réduit des boucles ---------- */
  const COULEURS = {
    ev_blocks: ['#F5B800', '#C99700'], ct_blocks: ['#F28C28', '#C4701B'], ia_blocks: ['#8F5BD0', '#7140AE'],
    ar_blocks: ['#1FA3C4', '#14809B'], op_blocks: ['#52B84F', '#3E943C'],
    cp_blocks: ['#2F8FEB', '#1F6DBB'], va_blocks: ['#E8591A', '#B84511'],
    li_blocks: ['#C93A3A', '#A02828'], so_blocks: ['#BB5ADB', '#9A3CB9'], pr_blocks: ['#E0467C', '#B8325F']
  };
  const stylesBlocs = {};
  Object.keys(COULEURS).forEach((k) => { stylesBlocs[k] = { colourPrimary: COULEURS[k][0], colourSecondary: COULEURS[k][0], colourTertiary: COULEURS[k][1] }; });
  stylesBlocs.ev_blocks.hat = 'cap';
  stylesBlocs.pr_blocks.hat = 'cap';
  function recolorer(type, style) {
    const def = Blockly.Blocks[type]; const init = def.init;
    def.init = function () { init.call(this); this.setStyle(style); };
  }
  // Blocs de Blockly rangés dans nos catégories.
  ['controls_flow_statements'].forEach((t) => recolorer(t, 'ct_blocks'));
  ['logic_compare', 'logic_operation', 'logic_negate', 'logic_boolean', 'math_number', 'math_arithmetic', 'text',
    'math_random_int', 'math_modulo', 'math_round', 'math_single', 'math_constrain'].forEach((t) => recolorer(t, 'op_blocks'));
  ['variables_get', 'variables_set', 'math_change'].forEach((t) => recolorer(t, 'va_blocks'));
  ['procedures_defnoreturn', 'procedures_defreturn', 'procedures_ifreturn', 'procedures_callnoreturn', 'procedures_callreturn'].forEach((t) => recolorer(t, 'pr_blocks'));
  // Textes en français plus proches de mBlock.
  Blockly.Msg['VARIABLES_SET'] = 'mettre %1 à %2';
  Blockly.Msg['MATH_CHANGE_TITLE'] = 'ajouter à %1 : %2';
  Blockly.Msg['MATH_RANDOM_INT_TITLE'] = 'nombre aléatoire entre %1 et %2';
  Blockly.Msg['PROCEDURES_DEFNORETURN_TITLE'] = 'définir';
  Blockly.Msg['PROCEDURES_DEFRETURN_TITLE'] = 'définir';
  const THEME = Blockly.Theme.defineTheme('mblock', { name: 'mblock', base: Blockly.Themes.Zelos, blockStyles: stylesBlocs });
  const RETRAIT = 14;   // retrait des blocs dans une boucle (px) ; 32 par défaut
  class ConstantesMblock extends Blockly.zelos.ConstantProvider {
    constructor() { super(); this.STATEMENT_INPUT_PADDING_LEFT = RETRAIT; }
  }
  class RenduMblock extends Blockly.zelos.Renderer {
    makeConstants_() { return new ConstantesMblock(); }
  }
  Blockly.blockRendering.register('mblock', RenduMblock);

