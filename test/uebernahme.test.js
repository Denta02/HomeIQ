'use strict';

/**
 * Prüft die eine Regel, nach der ein nachträglicher Scan arbeitet:
 * Er ersetzt, und er sagt, was er ersetzt hat.
 *
 * Die Fälle, die hier wehtun, sind nicht die offensichtlichen. Ein
 * leeres Feld zu füllen darf keinen Hinweis erzeugen, sonst steht
 * nach jedem Scan eine Liste da, in der das Wichtige untergeht. Und
 * ein Foto, auf dem etwas fehlt, darf nichts löschen – die Nummer
 * war vielleicht nur verdeckt.
 */

const U = require('../public/js/uebernahme.js');

let ok = 0, fehler = 0;
const p = (n, ist, soll) => {
  if (JSON.stringify(ist) === JSON.stringify(soll)) ok++;
  else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(ist) + '\n  soll: ' + JSON.stringify(soll)); }
};

/* ---------- ersetze ---------- */
{
  let w = [];
  p('gelesener Wert gewinnt', U.ersetze(w, 'Hersteller', 'Delll', 'Dell'), 'Dell');
  p('und wird benannt', w, ['Hersteller: „Delll" → „Dell"']);

  w = [];
  p('leeres Feld wird gefuellt', U.ersetze(w, 'Modell', '', 'XPS 15'), 'XPS 15');
  p('ohne Hinweis', w, []);

  w = [];
  p('gleicher Wert bleibt', U.ersetze(w, 'Hersteller', 'Dell', 'Dell'), 'Dell');
  p('ohne Hinweis', w, []);

  w = [];
  p('nichts gelesen loescht nichts', U.ersetze(w, 'Preis', '1899,00', ''), '1899,00');
  p('ohne Hinweis', w, []);

  w = [];
  p('beides leer bleibt leer', U.ersetze(w, 'Modell', '', ''), '');
  p('null wie leer', U.ersetze(w, 'Modell', null, undefined), '');
  p('Leerzeichen zaehlen nicht', U.ersetze(w, 'Modell', '  Dell  ', ' Dell '), 'Dell');
  p('kein Hinweis fuer Leerzeichen', w, []);
}

/* ---------- lesbar ---------- */
{
  const paare = [['neu', 'neu'], ['gebraucht_privat', 'gebraucht, von privat']];
  p('Schluessel wird Beschriftung', U.lesbar('gebraucht_privat', paare), 'gebraucht, von privat');
  p('Unbekanntes bleibt stehen', U.lesbar('eigenbau', paare), 'eigenbau');
  p('ohne Liste', U.lesbar('neu', null), 'neu');
  p('leer bleibt leer', U.lesbar(null, paare), '');
}

/* ---------- nummerName ---------- */
{
  p('Beschriftung vom Schild gewinnt',
    U.nummerName({ art: 'unbekannt', beschriftung: 'PPID' }, null, 'Dell'), 'PPID');
  p('sonst die des Feldes',
    U.nummerName({ art: 'service_tag' }, null, 'Dell'), 'Service-Tag');
  p('bekannte Marke, bekannte Art',
    U.nummerName({ art: 'e_nr' }, null, 'Bosch'), 'E-Nr.');
  p('alte Beschriftung als Rueckfall',
    U.nummerName({ art: 'unbekannt' }, { beschriftung: 'Werk-Nr.' }, 'Dell'), 'Werk-Nr.');
  p('ohne alles der Schluessel',
    U.nummerName({ art: 'unbekannt' }, null, ''), 'unbekannt');
}

/* ---------- nummernVereinen ---------- */
{
  let w = [];
  const vorhanden = [
    { art: 'service_tag', wert: 'ALT0000' },
    { art: 'unbekannt', beschriftung: 'PPID', wert: 'VONHAND' }
  ];
  const gelesen = [{ art: 'service_tag', wert: 'NEU1234' }];
  const raus = U.nummernVereinen(vorhanden, gelesen, w, 'Dell');

  p('gleiche Art wird ersetzt',
    raus.map(n => n.art + '=' + n.wert),
    ['service_tag=NEU1234', 'unbekannt=VONHAND']);
  p('und benannt', w, ['Service-Tag: „ALT0000" → „NEU1234"']);

  /* Der Fehler, den es vorher gab: zwei Schluessel, die sich nie
     treffen, also zweimal dieselbe Nummer im Datensatz. */
  p('keine Dopplung', raus.filter(n => n.art === 'service_tag').length, 1);

  w = [];
  const dazu = U.nummernVereinen(vorhanden, [{ art: 'fd', wert: '9901' }], w, 'Dell');
  p('neue Art kommt dazu', dazu.length, 3);
  p('ans Ende', dazu[2].art, 'fd');
  p('ohne Hinweis, nichts verdraengt', w, []);

  w = [];
  const leer = U.nummernVereinen(vorhanden, [{ art: 'service_tag', wert: '' }], w, 'Dell');
  p('leer gelesen loescht nicht', leer[0].wert, 'ALT0000');
  p('und meldet nichts', w, []);

  w = [];
  p('nichts vorhanden', U.nummernVereinen([], gelesen, w, 'Dell').length, 1);
  p('nichts gelesen', U.nummernVereinen(vorhanden, [], w, 'Dell').length, 2);
  p('beides nichts', U.nummernVereinen(null, null, w, ''), []);
  p('Muell wird uebergangen',
    U.nummernVereinen([null, { wert: 'ohne Art' }], [undefined], w, '').length, 0);

  /* Gleicher Wert, andere Schreibweise: kein Hinweis, aber auch
     keine zweite Zeile im Datensatz. */
  w = [];
  const gleich = U.nummernVereinen([{ art: 'service_tag', wert: ' H7QL4M3 ' }],
    [{ art: 'service_tag', wert: 'H7QL4M3' }], w, 'Dell');
  p('gleicher Wert, kein Hinweis', w, []);
  p('trotzdem nur einmal', gleich.length, 1);
}

/* ---------- hinweisText ---------- */
{
  p('nichts ersetzt, kein Satz', U.hinweisText([]), '');
  p('leer bleibt leer', U.hinweisText(null), '');
  p('einer ohne Zahl',
    U.hinweisText(['Hersteller: „A" → „B"']),
    'Ersetzt: Hersteller: „A" → „B". Stimmt etwas nicht, ändere es unten von Hand.');
  p('mehrere mit Zahl',
    U.hinweisText(['A', 'B']).indexOf('Ersetzt (2): A · B.'), 0);
  /* Der Ausweg gehoert dazu: ein Hinweis ohne ihn waere eine
     Mitteilung, mit der niemand etwas anfangen kann. */
  p('nennt den Ausweg',
    U.hinweisText(['A']).indexOf('von Hand') !== -1, true);
}

console.log(ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
process.exit(fehler ? 1 : 0);
