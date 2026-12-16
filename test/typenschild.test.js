const T = require('../public/js/typenschild.js');
let ok = 0, fehler = 0;
function p(n, ist, soll) {
  const g = JSON.stringify(ist) === JSON.stringify(soll);
  if (g) ok++; else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(ist) + '\n  soll: ' + JSON.stringify(soll)); }
}
const antwort = (o) => JSON.stringify(o);

/* ---------- Der Auftrag ---------- */

const a = T.anfrage('data:image/jpeg;base64,AAAA', 'Bosch');
p('Zweck ist typenschild', a.zweck, 'typenschild');
p('ohne Zufall', a.temperature, 0);
p('Bild wandert mit', a.messages[1].content[1].image_url.url, 'data:image/jpeg;base64,AAAA');
/* Der Auftrag kommt aus hersteller.js – dort steht je Marke, was auf
   dem Schild zu erwarten ist, und dort steht "Rate nicht". */
p('Prompt nennt die Bosch-Nummern', a.messages[0].content.indexOf('E-Nr.') !== -1, true);
p('Prompt verbietet Raten', a.messages[0].content.indexOf('Rate nicht') !== -1, true);
p('ohne Hersteller der allgemeine Auftrag',
  T.anfrage('data:image/png;base64,A', '').messages[0].content
    .indexOf('Hersteller ist unbekannt') !== -1, true);

/* ---------- Lesen ---------- */

const g = T.deuteAntwort(antwort({
  hersteller: 'Bosch', modell: 'WAU28T40/09',
  nummern: [{ art: 'e_nr', wert: 'WAU28T40/09' }, { art: 'fd', wert: '9905' }]
}), 'Bosch');
p('gelesen', g.ok, true);
p('Hersteller', g.hersteller, 'Bosch');
p('Modell', g.modell, 'WAU28T40/09');
p('zwei Nummern', g.nummern.length, 2);
p('nichts unsicher', g.unsicher, []);
p('keine Pflichtnummer fehlt', T.bericht(g, 'Bosch').fehlt, []);
p('Bericht nennt lesbare Namen',
  T.bericht(g, 'Bosch').gefunden.indexOf('E-Nr.: WAU28T40/09') !== -1, true);

/* Das Modell darf Nummern lesen, aber nicht bestimmen, was sie
   bedeuten: eine Art, die diese Marke nicht führt, wird offen
   gelassen statt falsch einsortiert. */
const fremd = T.deuteAntwort(antwort({
  hersteller: 'Bosch',
  nummern: [{ art: 'e_nr', wert: 'X' },
            { art: 'service_tag', beschriftung: 'ST', wert: 'ABC1234' }]
}), 'Bosch');
p('fremde Art wird unbekannt', fremd.nummern[1].art, 'unbekannt');
p('Beschriftung bleibt erhalten', fremd.nummern[1].beschriftung, 'ST');
p('Wert bleibt erhalten', fremd.nummern[1].wert, 'ABC1234');
p('und wird gemeldet', fremd.unsicher.length, 1);

/* Ohne Beschriftung wird die geratene Art zur Beschriftung – sonst
   stünde die Nummer im Formular ohne jeden Namen. */
const ohneBesch = T.deuteAntwort(antwort({
  hersteller: 'Bosch', nummern: [{ art: 'pnc', wert: '123' }] }), 'Bosch');
p('Art wird zur Beschriftung', ohneBesch.nummern[0].beschriftung, 'pnc');

/* Dieselbe Art zweimal ist ein Lesefehler. */
const doppelt = T.deuteAntwort(antwort({
  hersteller: 'Bosch',
  nummern: [{ art: 'e_nr', wert: 'erste' }, { art: 'e_nr', wert: 'zweite' }] }), 'Bosch');
p('doppelte Art einmal übernommen', doppelt.nummern.length, 1);
p('die erste gilt', doppelt.nummern[0].wert, 'erste');
p('Doppelung gemeldet', doppelt.unsicher.length, 1);

/* Fehlende Pflichtnummern meldet hersteller.js. */
const ohneFd = T.deuteAntwort(antwort({
  hersteller: 'Bosch', nummern: [{ art: 'e_nr', wert: 'X' }] }), 'Bosch');
p('fehlende FD gemeldet',
  T.bericht(ohneFd, 'Bosch').fehlt.some(x => x.indexOf('FD') !== -1), true);

/* Leere Werte sind nichts wert. */
p('leerer Wert fällt raus',
  T.deuteAntwort(antwort({ nummern: [{ art: 'e_nr', wert: '  ' }] }), '').nummern.length, 0);

/* ---------- Was schiefgehen darf ---------- */

p('kein JSON wird gemeldet', T.deuteAntwort('kann ich nicht lesen', '').ok, false);
p('kein JSON ohne Nummern', T.deuteAntwort('nope', '').nummern, []);
p('leeres Objekt ist gültig', T.deuteAntwort('{}', '').ok, true);
p('in einem Codeblock', T.jsonAusText('```json\n{"a":1}\n```'), { a: 1 });
p('Felder werden gekürzt',
  T.deuteAntwort(antwort({ hersteller: 'x'.repeat(500) }), '').hersteller.length, T.MAX_FELD);
p('Nummern begrenzt',
  T.deuteAntwort(antwort({ nummern: Array.from({ length: 50 },
    (_, i) => ({ art: 'unbekannt', beschriftung: 'n' + i, wert: 'w' + i })) }), '')
    .nummern.length, T.MAX_NUMMERN);

/* ---------- Ins Formular ---------- */

p('leeres Formular bekommt alles',
  T.nachFormular(g, { hersteller: '', modell: '' }).ge_hersteller, 'Bosch');
/* Wer den Hersteller selbst eingetippt hat, hat ihn vermutlich
   richtig eingetippt. */
p('getippter Hersteller gewinnt',
  T.nachFormular(g, { hersteller: 'Siemens', modell: '' }).ge_hersteller, '');
p('getipptes Modell gewinnt',
  T.nachFormular(g, { hersteller: '', modell: 'eigenes' }).ge_modell, '');
p('Nummern kommen immer mit',
  T.nachFormular(g, { hersteller: 'Siemens', modell: 'x' }).nummern.length, 2);
p('ohne Ergebnis nichts', T.nachFormular(null, {}), { nummern: [] });

/* ---------- Ohne bekannten Hersteller ---------- */

const blind = T.deuteAntwort(antwort({
  hersteller: 'Dell', nummern: [{ art: 'service_tag', wert: 'H7QL4M3' }] }), '');
p('Marke aus dem Bild zählt', blind.nummern[0].art, 'service_tag');
p('keine Beschwerde', blind.unsicher, []);

console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
process.exit(fehler ? 1 : 0);
