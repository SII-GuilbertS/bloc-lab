  /* ---------- Blocs : définitions ---------- */
  const Blockly = window.Blockly;
  const JSNS = window.javascript || { javascriptGenerator: Blockly.JavaScript, Order: Blockly.JavaScript };
  const G = JSNS.javascriptGenerator;
  const O = JSNS.Order;

  function optionsClasses() {
    return state.connues.length ? state.connues.map((c) => [c, c]) : [['(charger un modèle)', '']];
  }
