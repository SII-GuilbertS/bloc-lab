  /* ---------- Journal et puces ---------- */
  function journal(msg, type) {
    const zone = $('journal');
    const ligne = document.createElement('div');
    ligne.className = type || 'info';
    const h = new Date();
    const hh = String(h.getHours()).padStart(2, '0') + ':' + String(h.getMinutes()).padStart(2, '0') + ':' + String(h.getSeconds()).padStart(2, '0');
    ligne.textContent = hh + '  ' + msg;
    zone.appendChild(ligne);
    while (zone.children.length > 120) zone.removeChild(zone.firstChild);
    zone.scrollTop = zone.scrollHeight;
    if (type === 'err') $('journalDetails').open = true;   // une erreur ouvre le journal
  }
  function puce(id, texte, classe) {
    const e = $(id);
    e.textContent = texte;
    e.className = 'puce' + (classe ? ' ' + classe : '');
  }
  function alerte(texte) {
    const a = $('alerte');
    if (texte) { a.textContent = texte; a.style.display = 'block'; } else { a.style.display = 'none'; }
  }

