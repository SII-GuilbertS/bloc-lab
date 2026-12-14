  const BROCHES = [];
  for (let n = 2; n <= 13; n++) BROCHES.push(['D' + n, String(n)]);
  // A0 à A5 = broches 14 à 19 : elles servent aussi d'entrées/sorties numériques.
  const BROCHES_ANA = [];
  for (let n = 0; n <= 5; n++) BROCHES_ANA.push(['A' + n, String(14 + n)]);
  BROCHES_ANA.forEach((b) => BROCHES.push(b));
  const BROCHES_PWM = [3, 5, 6, 9, 10, 11].map((n) => ['D' + n, String(n)]);

