'use strict';

/** Prüft das Sichern in eine Datei und das Zurücklesen. */

const path = require('path');
const D = require(path.join(__dirname, '..', 'public', 'js', 'datei.js'));

let ok = 0, fehler = 0;
const p = (n, i, s) => {
  if (JSON.stringify(i) === JSON.stringify(s)) ok++;
  else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(i) +
    '\n  soll: ' + JSON.stringify(s)); }
};

/* ---------- Dateiname ---------- */

p('sortierbar', D.dateiname(new Date('2026-12-25T12:00:00')), 'homeiq-2026-12-25.json');
p('einstellige Monate mit Null',
  D.dateiname(new Date('2027-03-07T08:00:00')), 'homeiq-2027-03-07.json');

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
p('und sagt warum', /lesbare JSON/.test(D.pruefe('{kaputt').fehler), true);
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

console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
process.exit(fehler ? 1 : 0);
