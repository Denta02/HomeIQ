'use strict';

/** Prüft die Rechnung hinter dem Bildzuschnitt. */

const path = require('path');
const Z = require(path.join(__dirname, '..', 'public', 'js', 'zuschnitt.js'));

let ok = 0, fehler = 0;
const p = (n, i, s) => {
  if (JSON.stringify(i) === JSON.stringify(s)) ok++;
  else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(i) +
    '\n  soll: ' + JSON.stringify(s)); }
};
const rund = (x) => Math.round(x * 1000) / 1000;

const K = 1024;   /* Zielkante */

{
  /* Der kleinste Zoom ist der, bei dem nichts durchblitzt. Bei
     einem Querformat entscheidet die Höhe, bei einem Hochformat
     die Breite. */
  p('Querformat: die Hoehe bestimmt', rund(Z.kleinsterZoom(4000, 3000, K, K)),
    rund(K / 3000));
  p('Hochformat: die Breite bestimmt', rund(Z.kleinsterZoom(3000, 4000, K, K)),
    rund(K / 3000));
  p('genau quadratisch', rund(Z.kleinsterZoom(2048, 2048, K, K)), 0.5);
  /* Ein Bild, das kleiner ist als der Rahmen, wird vergroessert -
     sonst bliebe ein Rand. */
  p('kleines Bild wird aufgezogen', Z.kleinsterZoom(512, 512, K, K), 2);
  p('ohne Masse kein Absturz', Z.kleinsterZoom(0, 0, K, K), 1);
}

{
  /* Die Anfangslage: kleinster Zoom, mittig. */
  const l = Z.anfangsLage(4000, 3000, K, K);
  p('Hoehe passt genau', rund(3000 * l.z), K);
  p('oben buendig', rund(l.y), 0);
  /* Links und rechts wird gleich viel abgeschnitten. */
  p('waagerecht mittig', rund(l.x), rund((K - 4000 * l.z) / 2));
  p('und das ist negativ', l.x < 0, true);
}

{
  /* Es darf keine Luecke entstehen. Wer das Bild nach rechts
     schiebt, bis links der Hintergrund kaeme, wird gestoppt. */
  const z = Z.kleinsterZoom(4000, 3000, K, K);
  p('nicht nach rechts aus dem Rahmen',
    Z.begrenzen(500, 0, z, 4000, 3000, K, K).x, 0);
  p('nicht nach unten', Z.begrenzen(0, 80, z, 4000, 3000, K, K).y, 0);
  const weit = Z.begrenzen(-99999, 0, z, 4000, 3000, K, K);
  p('und nicht zu weit nach links', rund(weit.x), rund(K - 4000 * z));
  p('dabei bleibt der rechte Rand buendig', rund(weit.x + 4000 * z), K);
}

{
  /* Ein Bild, das genau passt, kann sich nicht bewegen. */
  const z = 1;
  const f = Z.begrenzen(-50, 30, z, K, K, K, K);
  p('passgenau: keine Verschiebung', [f.x, f.y], [0, 0]);
}

{
  /* Zoomen um einen Punkt: Die Stelle unter dem Finger bleibt,
     wo sie ist. Ohne das wandert sie weg und man schiebt
     hinterher. */
  const quelle = { b: 4000, h: 3000 };
  let lage = Z.anfangsLage(quelle.b, quelle.h, K, K);
  const punkt = { x: 300, y: 700 };
  const vorherAnteil = {
    x: (punkt.x - lage.x) / lage.z,
    y: (punkt.y - lage.y) / lage.z
  };
  lage = Z.zoomenUm(lage, lage.z * 2, punkt.x, punkt.y, quelle.b, quelle.h, K, K);
  const nachherAnteil = {
    x: (punkt.x - lage.x) / lage.z,
    y: (punkt.y - lage.y) / lage.z
  };
  /* Senkrecht kann die Begrenzung eingreifen; waagerecht ist hier
     Luft, dort muss es genau aufgehen. */
  p('der Punkt unter dem Finger bleibt', rund(nachherAnteil.x), rund(vorherAnteil.x));
  p('und es wurde wirklich gezoomt', rund(lage.z), rund(K / 3000 * 2));
}

{
  /* Unter den kleinsten Zoom geht es nicht - sonst entstuende ein
     Rand, den die Begrenzung nicht mehr wegschieben kann. */
  const quelle = { b: 4000, h: 3000 };
  let lage = Z.anfangsLage(quelle.b, quelle.h, K, K);
  lage = Z.zoomenUm(lage, 0.0001, 500, 500, quelle.b, quelle.h, K, K);
  p('nicht kleiner als noetig', rund(lage.z), rund(Z.kleinsterZoom(4000, 3000, K, K)));
  p('und auch dann keine Luecke', rund(lage.x + 4000 * lage.z) >= K, true);
}

{
  /* Und nach oben ist auch Schluss: sechsfach reicht. */
  const quelle = { b: 4000, h: 3000 };
  let lage = Z.anfangsLage(quelle.b, quelle.h, K, K);
  lage = Z.zoomenUm(lage, 9999, 500, 500, quelle.b, quelle.h, K, K);
  p('Zoom gedeckelt', rund(lage.z), rund(Z.kleinsterZoom(4000, 3000, K, K) * 6));
}

{
  p('Fingerabstand', Z.fingerAbstand({ x: 0, y: 0 }, { x: 3, y: 4 }), 5);
  p('derselbe Finger: null', Z.fingerAbstand({ x: 7, y: 7 }, { x: 7, y: 7 }), 0);
}

{
  /* Ohne Dokument und ohne Datei: kein Absturz, nur kein
     Zuschnitt. Der Aufrufer nimmt dann das Original. */
  const z = Z.erzeuge({ fenster: null, dokument: null });
  Promise.resolve(z.oeffnen(null)).then((w) => {
    p('ohne alles null', w, null);
    console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
    process.exit(fehler ? 1 : 0);
  });
}
