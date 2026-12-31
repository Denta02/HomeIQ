'use strict';

/** Prüft das Sichern in eine Datei und das Zurücklesen. */

const path = require('path');
const D = require(path.join(__dirname, '..', 'public', 'js', 'datei.js'));
const Zip = require(path.join(__dirname, '..', 'public', 'js', 'zip.js'));
const BD = require(path.join(__dirname, '..', 'public', 'js', 'belege-drive.js'));

let ok = 0, fehler = 0;
const p = (n, i, s) => {
  if (JSON.stringify(i) === JSON.stringify(s)) ok++;
  else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(i) +
    '\n  soll: ' + JSON.stringify(s)); }
};

/* ---------- Dateiname ---------- */

p('sortierbar', D.dateiname(new Date('2026-12-25T12:00:00')), 'homeiq-2026-12-25.zip');
p('einstellige Monate mit Null',
  D.dateiname(new Date('2027-03-07T08:00:00')), 'homeiq-2027-03-07.zip');
p('Endung auf Wunsch',
  D.dateiname(new Date('2026-12-25T12:00:00'), 'json'), 'homeiq-2026-12-25.json');

/* ---------- Was hineingeht, kommt heraus ---------- */

{
  const bestand = {
    schemaVersion: 2,
    geaendert: '2026-12-25T11:00:00.000Z',
    objekte: [{ id: 'h1', name: 'Brückenstr. 3', geraete: [
      { id: 'g1', name: 'Xiaomi TV' }, { id: 'g2', name: 'MacBook' }] }]
  };
  const text = D.alsText(bestand);
  const zurueck = D.pruefe(text);
  p('wird erkannt', zurueck.ok, true);
  p('Haushalte gezaehlt', zurueck.haushalte, 1);
  p('Geraete gezaehlt', zurueck.geraete, 2);
  p('Inhalt unveraendert', zurueck.daten, bestand);
  p('lesbar eingerueckt', text.indexOf('\n  ') !== -1, true);
}

/* ---------- Was nicht durchrutschen darf ---------- */

p('kein JSON', D.pruefe('{kaputt').ok, false);
p('und sagt warum', /keine HomeIQ-Sicherung/.test(D.pruefe('{kaputt').fehler), true);
p('leerer Text', D.pruefe('').ok, false);
p('eine Liste ist kein Bestand', D.pruefe('[1,2,3]').ok, false);
p('fremdes JSON ohne objekte', D.pruefe('{"name":"irgendwas"}').ok, false);
p('und sagt es deutlich',
  /keine Haushalte/.test(D.pruefe('{"name":"x"}').fehler), true);
p('objekte als Zahl', D.pruefe('{"objekte": 5}').ok, false);
p('beschaedigter Haushalt', D.pruefe('{"objekte":[null]}').ok, false);
p('mit Nummer des Haushalts',
  /Haushalt 1/.test(D.pruefe('{"objekte":[null]}').fehler), true);

/* Ein leerer, aber gueltiger Bestand geht durch - jemand kann
   bewusst einen leeren Stand sichern wollen. */
p('leerer Bestand ist gueltig', D.pruefe('{"objekte":[]}').ok, true);
p('mit null Geraeten', D.pruefe('{"objekte":[]}').geraete, 0);

/* ---------- Der neue Zeitstempel ---------- */

/* Ohne ihn haelt der Abgleich die Sicherung fuer alt und
   ueberschreibt sie beim naechsten Start mit dem, was in Drive
   liegt. Genau so loest es VehicleIQ. */
{
  const alt = { geaendert: '2020-01-01T00:00:00.000Z',
    objekte: [{ id: 'h1', geraete: [] }] };
  const neu = D.alsJetzigerStand(alt, new Date('2026-12-25T12:30:00Z'));
  p('neuer Zeitstempel', neu.geaendert, '2026-12-25T12:30:00.000Z');
  p('Inhalt bleibt', neu.objekte[0].id, 'h1');
  p('das Original wird nicht angefasst', alt.geaendert, '2020-01-01T00:00:00.000Z');
}

/* ---------- Die Sicherung mit Belegen ---------- */

const BESTAND = {
  schemaVersion: 2, geaendert: '2026-12-25T10:00:00.000Z',
  objekte: [{ id: 'h1', name: 'Zuhause', geraete: [{
    id: 'g1', name: 'Heizung', dokumente: [
      { id: 'd1', dateiname: 'Rechnung Heizung.pdf', mime: 'application/pdf' },
      { id: 'd2', dateiname: 'Rechnung Heizung.pdf', mime: 'application/pdf' },
      { id: 'd3', dateiname: '', mime: 'image/jpeg' }
    ] }] }]
};

(async () => {

  /* --- Namen im Ordner "belege" --- */
  {
    const n = D.belegNamen([
      { id: 'd1', dateiname: 'Rechnung.pdf', mime: 'application/pdf' },
      { id: 'd2', dateiname: 'Rechnung.pdf', mime: 'application/pdf' },
      { id: 'd3', dateiname: 'rechnung.PDF', mime: 'application/pdf' },
      { id: 'd4', dateiname: '', mime: 'image/jpeg' },
      { id: 'd5', dateiname: 'Küche: wo/hin?.pdf' }
    ]).map(e => e.datei);

    /* Zwei Rechnungen duerfen gleich heissen - im selben Ordner
       nicht, sonst ueberschreibt die eine die andere. */
    p('gleiche Namen werden nummeriert', n.slice(0, 2), ['Rechnung.pdf', 'Rechnung (2).pdf']);
    p('auch bei anderer Schreibweise', n[2], 'rechnung (3).PDF');
    p('ohne Namen die Kennung mit Endung', n[3], 'd4.jpg');
    p('verbotene Zeichen fallen weg', n[4], 'Küche_ wo_hin_.pdf');
  }

  /* --- Packen und zurueck --- */
  {
    const lager = { d1: '%PDF eins', d2: '%PDF zwei',
                    d3: new Uint8Array([0xFF, 0xD8, 1, 2, 3]) };
    const dokumente = BD.dokumenteAus(BESTAND);
    const holen = (id) => lager[id]
      ? { inhalt: lager[id], mime: 'anwendung/pruefung', dateiname: 'aus dem Speicher' }
      : null;

    const r = await D.packen(BESTAND, dokumente, holen);
    p('alle drei sind drin', r.belege, 3);
    p('nichts fehlt', r.fehlend, []);

    const inhalt = (await Zip.entpacken(r.daten)).map(e => e.name);
    p('daten.json steht zuerst', inhalt[0], 'daten.json');
    p('mit Verzeichnis und Anleitung', inhalt.slice(1, 3), ['belege.json', 'liesmich.txt']);
    p('die Belege unter eigenen Namen', inhalt.slice(3), [
      'belege/Rechnung Heizung.pdf',
      'belege/Rechnung Heizung (2).pdf',
      'belege/d3.jpg']);

    const zurueck = await D.lesen(r.daten);
    p('wird erkannt', zurueck.ok, true);
    p('Haushalte gezaehlt', zurueck.haushalte, 1);
    p('Belege kommen mit', zurueck.belege.map(b => b.id), ['d1', 'd2', 'd3']);
    p('mit Inhalt', Zip.alsText(zurueck.belege[0].bytes), '%PDF eins');
    p('mit Typ aus dem Speicher', zurueck.belege[0].mime, 'anwendung/pruefung');
    p('Bytes unveraendert', Array.from(zurueck.belege[2].bytes), [0xFF, 0xD8, 1, 2, 3]);
    p('die Daten selbst sind heil', zurueck.daten.objekte[0].geraete[0].name, 'Heizung');
  }

  /* --- Eine fehlende Datei bricht nichts ab --- */
  {
    /* Eine Sicherung, die an einer verlorenen Datei scheitert, ist
       schlechter als eine, die sagt, was fehlt. */
    const dokumente = BD.dokumenteAus(BESTAND);
    const r = await D.packen(BESTAND, dokumente, (id) =>
      id === 'd2' ? null : { inhalt: 'da', mime: 'text/plain' });
    p('die anderen sind gesichert', r.belege, 2);
    p('die fehlende wird genannt', r.fehlend, ['d2']);

    const kaputt = await D.packen(BESTAND, dokumente, (id) => {
      if (id === 'd1') return Promise.reject(new Error('Speicher streikt'));
      return { inhalt: 'da', mime: 'text/plain' };
    });
    p('auch ein Fehler beim Holen', kaputt.fehlend, ['d1']);
    p('und der Rest ist trotzdem drin', kaputt.belege, 2);
  }

  /* --- Alte JSON-Sicherungen bleiben lesbar --- */
  {
    const alt = await D.lesen(D.alsText(BESTAND));
    p('JSON wird noch gelesen', alt.ok, true);
    p('mit allen Geraeten', alt.geraete, 1);
    p('nur ohne Belege', alt.belege, []);

    const auchAlsBytes = await D.lesen(Zip.alsBytes(D.alsText(BESTAND)));
    p('auch als Bytes uebergeben', auchAlsBytes.ok, true);

    const murks = await D.lesen('{kaputt');
    p('Murks faellt weiter auf', murks.ok, false);
  }

  /* --- Ein Archiv ohne belege.json --- */
  {
    /* Wer sein Archiv selbst zusammenstellt, hat kein Verzeichnis.
       Dann ueber die Namen - aber nur, wo sie eindeutig sind:
       Lieber ein Beleg zu wenig als einer am falschen Geraet. */
    const selbstgebaut = Zip.packen([
      { name: 'daten.json', daten: D.alsText(BESTAND) },
      { name: 'belege/Rechnung Heizung.pdf', daten: 'zweideutig' },
      { name: 'belege/d3.jpg', daten: 'eindeutig nicht zuzuordnen' }
    ]);
    const r = await D.lesen(selbstgebaut);
    p('die Daten kommen an', r.ok, true);
    p('der zweideutige Name bleibt liegen', r.belege.length, 0);

    const eindeutig = Zip.packen([
      { name: 'daten.json', daten: D.alsText({ schemaVersion: 2, objekte: [{ id: 'h1',
          geraete: [{ id: 'g1', dokumente: [{ id: 'dx', dateiname: 'Garantie.pdf' }] }] }] }) },
      { name: 'belege/Garantie.pdf', daten: 'hierher gehoert sie' }
    ]);
    const r2 = await D.lesen(eindeutig);
    p('ein eindeutiger Name wird zugeordnet', r2.belege.map(b => b.id), ['dx']);
  }

  /* --- Durch den echten Belegspeicher --- */
  {
    /* Bis hierher stand eine Attrappe fuer den Speicher. Die haelt
       sich an das, was ich mir gemerkt habe - nicht an das, was
       belege.js tut. Also einmal wirklich hindurch. */
    const B = require(path.join(__dirname, '..', 'public', 'js', 'belege.js'));
    const sp = await B.erzeuge({ indexedDB: null });
    await sp.ablegen('d1', new Blob(['%PDF Rechnung']), { dateiname: 'Rechnung Heizung.pdf', mime: 'application/pdf' });
    await sp.ablegen('d2', new Blob([new Uint8Array([0xFF, 0xD8, 7, 7])]), { dateiname: 'Foto.jpg', mime: 'image/jpeg' });

    const stand = { schemaVersion: 2, objekte: [{ id: 'h1', geraete: [{ id: 'g1',
      dokumente: [{ id: 'd1', dateiname: 'Rechnung Heizung.pdf', mime: 'application/pdf' },
                  { id: 'd2', dateiname: 'Foto.jpg', mime: 'image/jpeg' }] }] }] };

    const r = await D.packen(stand, BD.dokumenteAus(stand), (id) => sp.holen(id));
    p('aus dem echten Speicher gepackt', r.belege, 2);
    p('ohne Verluste', r.fehlend, []);

    /* Und zurueck in einen leeren Speicher, wie beim Einspielen. */
    const neu = await B.erzeuge({ indexedDB: null });
    const gelesen = await D.lesen(r.daten);
    for (const b of gelesen.belege) {
      await neu.ablegen(b.id, new Blob([b.bytes], { type: b.mime }),
        { dateiname: b.dateiname, mime: b.mime, groesseBytes: b.bytes.length });
    }

    const liste = (await neu.liste()).map(e => e.id).sort();
    p('beide wieder abgelegt', liste, ['d1', 'd2']);
    const wieder = await neu.holen('d1');
    p('Dateiname ueberlebt', wieder.dateiname, 'Rechnung Heizung.pdf');
    p('Typ ueberlebt', wieder.mime, 'application/pdf');
    p('Inhalt ueberlebt', await wieder.inhalt.text(), '%PDF Rechnung');
    const foto = await neu.holen('d2');
    p('auch die Bytes eines Fotos',
      Array.from(new Uint8Array(await foto.inhalt.arrayBuffer())), [0xFF, 0xD8, 7, 7]);
  }

  /* --- Eine ZIP-Datei, die keine Sicherung ist --- */
  {
    const fremd = Zip.packen([{ name: 'urlaub.jpg', daten: 'kein HomeIQ' }]);
    const r = await D.lesen(fremd);
    p('faellt auf', r.ok, false);
    p('und sagt warum', /daten\.json/.test(r.fehler), true);
  }

  console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
  process.exit(fehler ? 1 : 0);
})();
