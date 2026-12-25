'use strict';

/** Prüft, woran die App erinnert – und woran nicht. */

const path = require('path');
const P = (n) => require(path.join(__dirname, '..', 'public', 'js', n));
const E = P('erinnerungen.js');
const F = P('fristen.js');
const OB = P('objekt.js');

let ok = 0, fehler = 0;
const p = (n, i, s) => {
  if (JSON.stringify(i) === JSON.stringify(s)) ok++;
  else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(i) +
    '\n  soll: ' + JSON.stringify(s)); }
};

const STICHTAG = '2026-12-25';

function haushalt(geraete) {
  return { id: 'h1', name: 'Zuhause', geraete: geraete };
}
function bestand(haushalte) {
  return { schemaVersion: 2, geaendert: '2026-12-25T10:00:00.000Z', objekte: haushalte };
}

/* ---------- Ansprüche ---------- */

{
  const g = {
    id: 'g1', name: 'Xiaomi TV', ansprueche: [{
      id: 'ans_1', art: 'gewaehrleistung_kauf', bezug: 'geraet',
      gegenueber: { rolle: 'verkaeufer', name: 'Xiaomi Technology' },
      beginn: '2026-12-06', dauerMonate: 24, aktiv: true
    }], aufgaben: []
  };
  const liste = E.ausBestand(bestand([haushalt([g])]), STICHTAG, F, OB);

  p('ein Anspruch wird gemeldet', liste.length, 1);
  p('mit sprechender Ueberschrift', /endet$/.test(liste[0].titel), true);
  p('das Geraet steht dabei', /Xiaomi TV/.test(liste[0].text), true);
  p('und der Gegenueber', /gegenüber Xiaomi Technology/.test(liste[0].text), true);
  p('Datum in lesbarer Form', /06\.12\.2028/.test(liste[0].text), true);
  p('faellig ist das Ende', liste[0].faellig, '2028-12-06');

  /* Eine Gewaehrleistung, die heute endet, ist heute zu spaet. */
  p('mit 30 Tagen Vorlauf', liste[0].vorlauf, 30);
}

/* ---------- Aufgaben ---------- */

{
  const g = {
    id: 'g2', name: 'Heizung', ansprueche: [], aufgaben: [{
      id: 'auf_1', titel: 'Wartung', aktiv: true, intervallBasis: 'plan',
      intervallWert: 12, intervallEinheit: 'monate',
      ankerDatum: '2026-03-01', vorlaufTage: 21, erledigungen: []
    }]
  };
  const liste = E.ausBestand(bestand([haushalt([g])]), STICHTAG, F, OB);
  p('eine Aufgabe wird gemeldet', liste.length, 1);
  p('Titel ohne Zusatz', liste[0].titel, 'Wartung');
  /* Die Aufgabe bringt ihren Vorlauf selbst mit. */
  p('der eigene Vorlauf gilt', liste[0].vorlauf, 21);

  const ohne = { id: 'g5', name: 'Filter', ansprueche: [], aufgaben: [{
    id: 'auf_2', titel: 'Filter wechseln', aktiv: true, intervallBasis: 'plan',
    intervallWert: 6, intervallEinheit: 'monate', ankerDatum: '2026-03-01',
    erledigungen: [] }] };
  p('ohne eigenen Vorlauf die Vorgabe',
    E.ausBestand(bestand([haushalt([ohne])]), STICHTAG, F, OB)[0].vorlauf, 14);
  p('Art steht dabei', liste[0].art, 'aufgabe');
  p('und das Geraet', liste[0].geraetId, 'g2');
}

/* ---------- Was nicht gemeldet wird ---------- */

{
  /* Ohne Datum keine Erinnerung: Ein Termin, von dem niemand weiss,
     wann er ist, laesst sich nicht melden. */
  const ohneDatum = {
    id: 'g3', name: 'Ofen', aufgaben: [], ansprueche: [{
      id: 'ans_x', art: 'gewaehrleistung_kauf', beginn: '', dauerMonate: null, aktiv: true
    }]
  };
  const liste = E.ausBestand(bestand([haushalt([ohneDatum])]), STICHTAG, F, OB);
  p('ohne Datum nichts', liste.length, 0);

  /* Ein abgeschalteter Anspruch ist keiner. */
  const aus = {
    id: 'g4', name: 'Ofen', aufgaben: [], ansprueche: [{
      id: 'ans_y', art: 'gewaehrleistung_kauf', beginn: '2026-01-01',
      dauerMonate: 24, aktiv: false
    }]
  };
  p('abgeschaltet nichts', E.ausBestand(bestand([haushalt([aus])]), STICHTAG, F, OB).length, 0);

  p('leerer Bestand', E.ausBestand(bestand([]), STICHTAG, F, OB), []);
  p('gar kein Bestand', E.ausBestand(null, STICHTAG, F, OB), []);
  p('Bestand ohne objekte', E.ausBestand({ schemaVersion: 2 }, STICHTAG, F, OB), []);
}

/* ---------- Mehrere Haushalte ---------- */

{
  const a = haushalt([{ id: 'g1', name: 'TV', aufgaben: [], ansprueche: [{
    id: 'ans_1', art: 'gewaehrleistung_kauf', beginn: '2026-12-06',
    dauerMonate: 24, aktiv: true }] }]);
  const b = { id: 'h2', name: 'Wohnung', geraete: [{ id: 'g9', name: 'Therme',
    aufgaben: [], ansprueche: [{ id: 'ans_9', art: 'gewaehrleistung_kauf',
      beginn: '2026-01-06', dauerMonate: 24, aktiv: true }] }] };

  const liste = E.ausBestand(bestand([a, b]), STICHTAG, F, OB);
  p('beide Haushalte zaehlen', liste.length, 2);
  /* Der naechste Termin zuerst - wird die Liste zu lang, steht das
     Dringende oben. */
  p('nach Datum sortiert', liste.map(x => x.faellig), ['2028-01-06', '2028-12-06']);

  /* Ein beschaedigter Haushalt darf die anderen nicht verhindern. */
  const kaputt = { id: 'h3', name: 'Kaputt', geraete: null };
  p('kaputter Haushalt stoert nicht',
    E.ausBestand(bestand([a, kaputt]), STICHTAG, F, OB).length, 1);
}

/* ---------- Vergleich ---------- */

{
  /* Die Liste geht bei jedem Speichern an die App. Ohne Vergleich
     wuerden die Alarme jedes Mal neu geplant. */
  const x = [{ id: 'a', titel: 'T', text: 'x', faellig: '2027-01-01', vorlauf: 30 }];
  const y = [{ id: 'a', titel: 'T', text: 'x', faellig: '2027-01-01', vorlauf: 30 }];
  p('gleich erkannt', E.gleich(x, y), true);
  p('anderes Datum faellt auf',
    E.gleich(x, [{ id: 'a', titel: 'T', text: 'x', faellig: '2027-02-01', vorlauf: 30 }]), false);
  p('anderer Text faellt auf',
    E.gleich(x, [{ id: 'a', titel: 'T', text: 'y', faellig: '2027-01-01', vorlauf: 30 }]), false);
  p('andere Laenge faellt auf', E.gleich(x, []), false);
  p('nichts gegen nichts', E.gleich([], []), true);
  p('kein Feld ist nicht gleich', E.gleich(x, null), false);
}

/* ---------- Datumsform ---------- */

{
  p('deutsches Datum', E.datumDeutsch('2028-12-06'), '06.12.2028');
  p('nur Monat bleibt', E.datumDeutsch('2028-12'), '2028-12');
  p('leer bleibt leer', E.datumDeutsch(''), '');
}

console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
process.exit(fehler ? 1 : 0);
