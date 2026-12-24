'use strict';

/**
 * Prüft das Verkleinern von Bildern. Die Rechnung (welche Größe
 * kommt heraus) steht ohne Browser da und wird direkt geprüft; für
 * den Rest gibt es ein Fenster aus Attrappen, das sich wie ein
 * Browser verhält – einschließlich der Fälle, in denen es das
 * nicht tut.
 */

const path = require('path');
const B = require(path.join(__dirname, '..', 'public', 'js', 'bild.js'));

let ok = 0, fehler = 0;
const p = (n, i, s) => {
  if (JSON.stringify(i) === JSON.stringify(s)) ok++;
  else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(i) +
    '\n  soll: ' + JSON.stringify(s)); }
};

/* ---------- Die Rechnung ---------- */

p('Hochformat wird auf die lange Kante gerechnet',
  B.zielGroesse(3000, 4000, 2000), { breite: 1500, hoehe: 2000, 'nötig': true });
p('Querformat genauso',
  B.zielGroesse(4000, 3000, 2000), { breite: 2000, hoehe: 1500, 'nötig': true });
p('Quadrat', B.zielGroesse(2400, 2400, 2000), { breite: 2000, hoehe: 2000, 'nötig': true });

/* Kleinere Bilder werden nicht vergroessert - ein Scan mit 800
   Pixeln bleibt, wie er ist. */
p('kleines Bild bleibt',
  B.zielGroesse(800, 600, 2000), { breite: 800, hoehe: 600, 'nötig': false });
p('genau auf der Grenze bleibt',
  B.zielGroesse(2000, 1200, 2000), { breite: 2000, hoehe: 1200, 'nötig': false });
p('ohne Maße kein Ziel',
  B.zielGroesse(0, 0, 2000), { breite: 0, hoehe: 0, 'nötig': false });

/* Ein sehr schmales Bild darf nicht auf null Pixel schrumpfen. */
const schmal = B.zielGroesse(6000, 3, 2000);
p('nie auf null', schmal.hoehe >= 1, true);

/* ---------- Lohnt es sich? ---------- */

p('deutlich kleiner lohnt', B.lohnt(6000000, 300000), true);
p('kaum kleiner lohnt nicht', B.lohnt(100000, 95000), false);
p('groesser lohnt nicht', B.lohnt(50000, 80000), false);

/* ---------- Was ueberhaupt in Frage kommt ---------- */

p('JPEG ja', B.istBild('image/jpeg'), true);
p('PNG ja', B.istBild('image/png'), true);
p('HEIC ja (Versuch lohnt)', B.istBild('image/heic'), true);
p('PDF nein', B.istBild('application/pdf'), false);
p('SVG nein', B.istBild('image/svg+xml'), false);
p('nichts nein', B.istBild(''), false);

/* ---------- Groessenangabe ---------- */

p('Megabyte', B.groesse(6500000), '6,2 MB');
p('Kilobyte', B.groesse(310000), '303 KB');
p('Byte', B.groesse(500), '500 B');

/* ---------- Mit Fenster ---------- */

function fenster(o) {
  o = o || {};
  return {
    URL: { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} },
    Image: function () {
      const bild = this;
      setTimeout(() => {
        if (o.ladefehler) { if (bild.onerror) bild.onerror(); return; }
        bild.naturalWidth = o.breite || 4000;
        bild.naturalHeight = o.hoehe || 3000;
        if (bild.onload) bild.onload();
      }, 0);
    },
    document: {
      createElement: () => ({
        getContext: () => (o.keinKontext ? null : {
          fillRect: () => {}, drawImage: () => {}, fillStyle: ''
        }),
        toBlob: (zurueck) => {
          setTimeout(() => zurueck(o.ergebnis === null ? null
            : { size: o.ergebnis !== undefined ? o.ergebnis : 300000, type: 'image/jpeg' }), 0);
        }
      })
    }
  };
}

const foto = { name: 'IMG_0421.HEIC', type: 'image/jpeg', size: 6500000 };

(async () => {

{
  const e = await B.verkleinern(foto, { fenster: fenster({}) });
  p('verkleinert', e.verkleinert, true);
  p('neue Groesse', e.groesse, 300000);
  p('alte Groesse gemerkt', e.vorher, 6500000);
  p('wird JPEG', e.mime, 'image/jpeg');
  p('Dateiendung angepasst', e.name, 'IMG_0421.jpg');
  p('Ersparnis lesbar', B.ersparnisText(e), '6,2 MB → 293 KB');
}

{
  /* Ein PDF wird nicht angefasst. */
  const pdf = { name: 'handbuch.pdf', type: 'application/pdf', size: 8641087 };
  const e = await B.verkleinern(pdf, { fenster: fenster({}) });
  p('PDF bleibt', e.verkleinert, false);
  p('und zwar dieselbe Datei', e.datei, pdf);
}

{
  /* Schon klein genug: kein Tausch. */
  const e = await B.verkleinern({ name: 'klein.png', type: 'image/png', size: 40000 },
    { fenster: fenster({ breite: 800, hoehe: 600 }) });
  p('kleines Bild bleibt unangetastet', e.verkleinert, false);
}

{
  /* Das Ergebnis waere groesser - dann bleibt das Original. */
  const e = await B.verkleinern({ name: 'schirm.png', type: 'image/png', size: 120000 },
    { fenster: fenster({ ergebnis: 190000 }) });
  p('groesseres Ergebnis verworfen', e.verkleinert, false);
  p('Groesse unveraendert', e.groesse, 120000);
}

{
  /* Der Browser kann das Format nicht entschluesseln - HEIC auf
     manchen Geraeten. Kein Fehler, das Original bleibt. */
  const e = await B.verkleinern(foto, { fenster: fenster({ ladefehler: true }) });
  p('unlesbares Format: Original', e.verkleinert, false);
  p('und kein Absturz', e.datei, foto);
}

{
  /* Kein Zeichenkontext (sehr alte oder sparsame Browser). */
  const e = await B.verkleinern(foto, { fenster: fenster({ keinKontext: true }) });
  p('ohne Kontext: Original', e.verkleinert, false);
}

{
  /* toBlob liefert nichts. */
  const e = await B.verkleinern(foto, { fenster: fenster({ ergebnis: null }) });
  p('ohne Ergebnis: Original', e.verkleinert, false);
}

{
  /* Ohne Fenster - etwa unter Node. */
  const e = await B.verkleinern(foto, { fenster: null });
  p('ohne Browser: Original', e.verkleinert, false);
}

{
  /* Keine Datei. */
  const e = await B.verkleinern(null, { fenster: fenster({}) });
  p('ohne Datei kein Absturz', e.verkleinert, false);
}

console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
process.exit(fehler ? 1 : 0);
})();
