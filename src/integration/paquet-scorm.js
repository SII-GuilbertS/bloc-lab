  /* ---------- Paquet SCORM 1.2 (Moodle, Éléa) : la page élève et sa description, dans un fichier .zip ---------- */
  const TABLE_CRC = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  function crc32(octets) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < octets.length; i++) c = TABLE_CRC[(c ^ octets[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  // Fichier .zip sans compression (JSZip n'est pas dans la page « Arduino seul »).
  function fabriquerZip(fichiers) {
    const u16 = (n) => [n & 0xFF, (n >> 8) & 0xFF];
    const u32 = (n) => u16(n & 0xFFFF).concat(u16(n >>> 16));
    const morceaux = [], annuaire = [];
    let position = 0, tailleAnnuaire = 0;
    fichiers.forEach(([nom, texte]) => {
      const n = encodeur.encode(nom), d = encodeur.encode(texte);
      const commun = [].concat(u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc32(d)), u32(d.length), u32(d.length), u16(n.length), u16(0));
      const entete = Uint8Array.from([].concat(u32(0x04034B50), commun));
      const fiche = Uint8Array.from([].concat(u32(0x02014B50), u16(20), commun, u16(0), u16(0), u16(0), u32(0), u32(position)));
      morceaux.push(entete, n, d);
      annuaire.push(fiche, n);
      position += entete.length + n.length + d.length;
      tailleAnnuaire += fiche.length + n.length;
    });
    const fin = Uint8Array.from([].concat(u32(0x06054B50), u16(0), u16(0), u16(fichiers.length), u16(fichiers.length), u32(tailleAnnuaire), u32(position), u16(0)));
    return new Blob(morceaux.concat(annuaire, [fin]), { type: 'application/zip' });
  }

  const xml = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  function manifesteScorm(id, titre) {
    return '<?xml version="1.0" encoding="UTF-8"?>\n'
      + '<manifest identifier="blocklab-' + xml(id) + '" version="1.0" xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2" xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2">\n'
      + '  <metadata><schema>ADL SCORM</schema><schemaversion>1.2</schemaversion></metadata>\n'
      + '  <organizations default="org"><organization identifier="org"><title>' + xml(titre) + '</title>\n'
      + '    <item identifier="item" identifierref="res"><title>' + xml(titre) + '</title><adlcp:masteryscore>' + SEUIL_REUSSITE + '</adlcp:masteryscore></item>\n'
      + '  </organization></organizations>\n'
      + '  <resources><resource identifier="res" type="webcontent" adlcp:scormtype="sco" href="index.html"><file href="index.html"/></resource></resources>\n'
      + '</manifest>\n';
  }

  function exporterScorm() {
    const ex = projetAExporter();
    const nom = (fabriquerId(state.titre) || 'exercice') + '-scorm.zip';
    telechargerFichier(fabriquerZip([['imsmanifest.xml', manifesteScorm(ex.id, state.titre)], ['index.html', pageEleve(ex, ' data-scorm="1"')]]), nom, 'application/zip');
    sauvegardeAuto();
    $('expMessage').textContent = 'Paquet téléchargé : ' + nom + '. Dans Moodle, ajoute une activité « Paquet SCORM » et dépose ce fichier.'
      + (state.criteres.length ? '' : ' Il n\'a aucun critère : Moodle notera seulement que l\'activité a été faite.');
    journal('Paquet SCORM exporté : ' + nom, 'info');
  }
  $('btnExportScorm').addEventListener('click', exporterScorm);

