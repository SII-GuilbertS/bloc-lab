  /* ---------- Blocs : outils communs ---------- */
  const Blockly = window.Blockly;
  const JSNS = window.javascript || { javascriptGenerator: Blockly.JavaScript, Order: Blockly.JavaScript };
  const G = JSNS.javascriptGenerator;
  const O = JSNS.Order;
  // Valeur branchée dans l'entrée « n » d'un bloc, ou « d » si elle est vide.
  const deux = (b, g, n, d) => g.valueToCode(b, n, O.NONE) || d;

