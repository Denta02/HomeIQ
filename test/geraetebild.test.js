'use strict';

/** Prüft das Gerätebild: Adressen, Nachreichen, Freigeben. */

const path = require('path');
const G = require(path.join(__dirname, '..', 'public', 'js', 'geraetebild.js'));

let ok = 0, fehler = 0;
const p = (n, i, s) => {
  if (JSON.stringify(i) === JSON.stringify(s)) ok++;
  else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(i) +
    '\n  soll: ' + JSON.stringify(s)); }
};

function speicher(eintraege) {
  const m = new Map(Object.entries(eintraege || {}));
  return { rufe: 0, holen(id) { this.rufe++; return Promise.resolve(m.get(id) || null); } };
}

function urlKlasse() {
  let n = 0;
  const lebend = new Set();
  return {
    erzeugt: 0, freigegeben: 0,
    createObjectURL() { n++; this.erzeugt++; lebend.add('blob:' + n); return 'blob:' + n; },
    revokeObjectURL(a) { this.freigegeben++; lebend.delete(a); },
    lebend: () => lebend.size
  };
}

function knoten(id) {
  const attr = { 'data-bild': id };
  return { attr, onerror: null,
    getAttribute: (k) => (k in attr ? attr[k] : null),
    setAttribute: (k, v) => { attr[k] = v; },
    removeAttribute: (k) => { delete attr[k]; } };
}

function wurzelMit(liste) {
  return { querySelectorAll: () => liste };
}

(async () => {
  {
    const u = urlKlasse();
    const g = G.erzeuge({ belege: speicher({ b1: { inhalt: 'BLOB' } }), URL: u });
    p('Adresse geholt', (await g.adresse('b1')).slice(0, 5), 'blob:');
    p('einmal erzeugt', u.erzeugt, 1);

    /* Dieselbe Liste wird beim Tippen im Suchfeld viele Male neu
       gezeichnet. Jedes Mal neu zu lesen waere Verschwendung, und
       jede neue Adresse bliebe im Speicher liegen. */
    await g.adresse('b1'); await g.adresse('b1');
    p('nicht noch einmal erzeugt', u.erzeugt, 1);
  }

  {
    const sp = speicher({});
    const g = G.erzeuge({ belege: sp, URL: urlKlasse() });
    p('kein Bild: null', await g.adresse('weg'), null);
    await g.adresse('weg'); await g.adresse('weg');
    p('und nicht immer wieder gesucht', sp.rufe, 1);
  }

  {
    /* Die Seite wird ohne Bilder gezeichnet und bekommt sie
       nachgereicht - sonst wartete die ganze Liste auf die
       langsamste Datei. */
    const a = knoten('b1'), b = knoten('b2'), c = knoten('fehlt');
    const g = G.erzeuge({
      belege: speicher({ b1: { inhalt: 'A' }, b2: { inhalt: 'B' } }),
      URL: urlKlasse() });
    p('zwei eingesetzt', await g.einsetzen(wurzelMit([a, b, c])), 2);
    p('erster hat eine Adresse', a.getAttribute('src').slice(0, 5), 'blob:');
    p('zweiter auch', b.getAttribute('src').slice(0, 5), 'blob:');
    p('der ohne Bild bleibt leer', c.getAttribute('src'), null);
    /* Kein leerer Rahmen, der aussieht, als waere etwas kaputt. */
    p('und wird verborgen', c.getAttribute('hidden'), 'hidden');
  }

  {
    /* Beim zweiten Zeichnen steht die Adresse schon - dann wird
       nichts angefasst. */
    const a = knoten('b1');
    const sp = speicher({ b1: { inhalt: 'A' } });
    const g = G.erzeuge({ belege: sp, URL: urlKlasse() });
    await g.einsetzen(wurzelMit([a]));
    await g.einsetzen(wurzelMit([a]));
    p('nur einmal gelesen', sp.rufe, 1);
  }

  {
    /* Ein Browser gibt eine Adresse nicht von selbst frei. Nach dem
       Loeschen eines Bildes muss sie weg, sonst waechst der
       Speicher mit jedem Austausch. */
    const u = urlKlasse();
    const g = G.erzeuge({ belege: speicher({ b1: { inhalt: 'A' } }), URL: u });
    await g.adresse('b1');
    p('bekannt', g.bekannt(), 1);
    p('vergessen meldet Erfolg', g.vergessen('b1'), true);
    p('freigegeben', u.freigegeben, 1);
    p('nichts mehr lebendig', u.lebend(), 0);
    p('unbekannte Kennung ist harmlos', g.vergessen('gibtsnicht'), false);
  }

  {
    const u = urlKlasse();
    const g = G.erzeuge({ belege: speicher({ a: { inhalt: '1' }, b: { inhalt: '2' } }), URL: u });
    await g.adresse('a'); await g.adresse('b');
    g.alleVergessen();
    p('alle freigegeben', u.lebend(), 0);
    p('und vergessen', g.bekannt(), 0);
  }

  {
    /* Ohne Speicher oder ohne URL-Klasse: kein Absturz, nur kein
       Bild. Der Node-Testlauf hat beides nicht. */
    const g = G.erzeuge({});
    p('ohne alles null', await g.adresse('b1'), null);
    p('und nichts einzusetzen', await g.einsetzen(null), 0);
  }

  {
    /* Ein Format, das der Browser nicht lesen kann - HEIC aus
       einer alten Sicherung -, laedt nicht. Dann bleibt der Platz
       leer statt mit einem kaputten Rahmen besetzt. */
    const a = knoten('b1');
    const g = G.erzeuge({ belege: speicher({ b1: { inhalt: 'A' } }), URL: urlKlasse() });
    await g.einsetzen(wurzelMit([a]));
    p('Adresse gesetzt', a.getAttribute('src').slice(0, 5), 'blob:');
    p('und sichtbar', a.getAttribute('hidden'), null);
    p('ein Fehlerweg ist da', typeof a.onerror, 'function');
    a.onerror();
    p('nach dem Fehler verborgen', a.getAttribute('hidden'), 'hidden');
  }

  {
    /* Der Dokumenteintrag: eine Stelle, damit Aufnehmen und
       Abgleich dasselbe meinen. */
    const d = G.dokument('dok_1', { name: 'IMG_1.jpg', type: 'image/jpeg', size: 900000 },
      { name: 'IMG_1.jpg', mime: 'image/jpeg', groesse: 120000 });
    p('Typ bild', d.typ, 'bild');
    p('verkleinerte Groesse zaehlt', d.groesseBytes, 120000);
    p('noch nicht in Drive', d.driveFileId, null);
    const ohne = G.dokument('dok_2', null, null);
    p('auch ohne Datei brauchbar', ohne.mime, 'image/jpeg');
  }

  /* ---------- Nachliefern aus Drive ----------
     Ein Geraetebild entsteht auf dem Telefon. Im Browser lag es
     deshalb nie im Belegspeicher - und blieb unsichtbar, obwohl
     die Datei in Drive liegt. */
  {
    const u = urlKlasse();
    let gefragt = [];
    const g = G.erzeuge({
      belege: speicher({}), URL: u,
      nachliefern: (id) => { gefragt.push(id); return Promise.resolve('AUS DRIVE'); }
    });
    p('aus Drive nachgeliefert', (await g.adresse('b9')).slice(0, 5), 'blob:');
    p('genau danach gefragt', gefragt.join(','), 'b9');

    /* Die Adresse steht jetzt - kein zweiter Weg nach Drive. */
    await g.adresse('b9');
    p('nur einmal gefragt', gefragt.length, 1);
  }

  {
    /* Auch Drive hat nichts: Dann gilt es als fehlend, und es
       wird nicht bei jedem Neuzeichnen neu gefragt. */
    const u = urlKlasse();
    let gefragt = 0;
    const g = G.erzeuge({
      belege: speicher({}), URL: u,
      nachliefern: () => { gefragt++; return Promise.resolve(null); }
    });
    p('nichts da', await g.adresse('weg'), null);
    await g.adresse('weg'); await g.adresse('weg');
    p('und nur einmal gefragt', gefragt, 1);
  }

  {
    /* Ein Fehler beim Holen darf die Liste nicht umwerfen. */
    const g = G.erzeuge({
      belege: speicher({}), URL: urlKlasse(),
      nachliefern: () => Promise.reject(new Error('Drive weg'))
    });
    p('Fehler wird zu null', await g.adresse('kaputt'), null);
  }

  {
    /* Zwanzig Bilder in einer Liste duerfen nicht zwanzig
       gleichzeitige Anfragen an Drive werden. */
    const u = urlKlasse();
    let offen = 0, hoechstens = 0;
    const g = G.erzeuge({
      belege: speicher({}), URL: u,
      nachliefern: () => {
        offen++;
        if (offen > hoechstens) hoechstens = offen;
        return new Promise((f) => setTimeout(() => { offen--; f('BLOB'); }, 5));
      }
    });
    const knoten4 = ['n1', 'n2', 'n3', 'n4'].map(knoten);
    await g.einsetzen(wurzelMit(knoten4));
    p('alle vier gesetzt', knoten4.filter((k) => k.getAttribute('src')).length, 4);
    p('nie mehr als eine Anfrage gleichzeitig', hoechstens, 1);
  }

  {
    /* Was lokal liegt, geht nicht ueber Drive. */
    let gefragt = 0;
    const g = G.erzeuge({
      belege: speicher({ b1: { inhalt: 'BLOB' } }), URL: urlKlasse(),
      nachliefern: () => { gefragt++; return Promise.resolve('AUS DRIVE'); }
    });
    await g.adresse('b1');
    p('lokal bleibt lokal', gefragt, 0);
  }

  console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
  process.exit(fehler ? 1 : 0);
})();
