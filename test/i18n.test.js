const I = require('../public/js/i18n.js');
let ok = 0, fehler = 0;
function p(n, ist, soll) {
  const g = JSON.stringify(ist) === JSON.stringify(soll);
  if (g) ok++; else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(ist) + '\n  soll: ' + JSON.stringify(soll)); }
}

/* ---------- Grundlagen ---------- */

p('Ausgangssprache ist Deutsch', I.aktuell(), 'de');
p('zwei Sprachen', I.codes(), ['de', 'en']);
p('kennt de', I.kennt('de'), true);
p('kennt EN gross', I.kennt('EN'), true);
p('kennt fr nicht', I.kennt('fr'), false);
p('kennt null nicht', I.kennt(null), false);

/* ---------- Browsersprache deuten ---------- */

p('de-AT wird de', I.erkenne('de-AT'), 'de');
p('en_US wird en', I.erkenne('en_US'), 'en');
p('fr-FR faellt auf de', I.erkenne('fr-FR'), 'de');
p('leer faellt auf de', I.erkenne(''), 'de');
p('null faellt auf de', I.erkenne(null), 'de');

/* ---------- Umschalten ---------- */

p('setze en', I.setze('en'), 'en');
p('aktuell ist en', I.aktuell(), 'en');
p('englischer Text', I.t('knopf.abbrechen'), 'Cancel');
p('unsinnige Sprache faellt zurueck', I.setze('klingonisch'), 'de');
p('deutscher Text', I.t('knopf.abbrechen'), 'Abbrechen');

/* ---------- Rückfall ---------- */

I.setze('en');
p('fehlender Schluessel liefert Schluessel', I.t('gibt.es.nicht'), 'gibt.es.nicht');
p('leerer Schluessel liefert leer', I.t(''), '');
p('null-Schluessel stuerzt nicht', I.t(null), '');
I.setze('de');

/* Ein Schlüssel, den es nur auf Deutsch gibt, muss auf Englisch den
   deutschen Text zeigen – nicht nichts. */
I.TEXTE.de['probe.nurdeutsch'] = 'Nur auf Deutsch';
I.setze('en');
p('Rueckfall auf Deutsch', I.t('probe.nurdeutsch'), 'Nur auf Deutsch');
I.setze('de');
delete I.TEXTE.de['probe.nurdeutsch'];

/* ---------- Platzhalter ---------- */

p('ein Platzhalter', I.fuelle('Alle {n} löschen', { n: 8 }), 'Alle 8 löschen');
p('derselbe mehrfach', I.fuelle('{a} und {a}', { a: 'X' }), 'X und X');
p('unbekannter bleibt stehen', I.fuelle('Hallo {name}', { andere: 1 }), 'Hallo {name}');
p('ohne Werte unveraendert', I.fuelle('Hallo {name}'), 'Hallo {name}');
p('Zahl null wird eingesetzt', I.fuelle('{n} Geräte', { n: 0 }), '0 Geräte');
p('t mit Werten', I.t('uebersicht.alleLoeschen.ja', { n: 3 }), 'Ja, alle 3 löschen');
p('Platzhalter werden nicht als Code gelesen',
  I.fuelle('{a}', { a: '<b>x</b>' }), '<b>x</b>');

/* ---------- Wörterbücher decken sich ---------- */

p('Englisch vollstaendig', I.fehlende('en'), []);
p('Englisch ohne Ueberzaehlige', I.ueberzaehlige('en'), []);
p('Deutsch vollstaendig', I.fehlende('de'), []);

/* Gleiche Platzhalter in beiden Sprachen: sonst steht im
   englischen Satz eine Zahl, die nie eingesetzt wird. */
const abweichend = Object.keys(I.TEXTE.de).filter(function (k) {
  return JSON.stringify(I.platzhalter(I.TEXTE.de[k])) !==
         JSON.stringify(I.platzhalter(I.TEXTE.en[k]));
});
p('gleiche Platzhalter in beiden Sprachen', abweichend, []);

/* Kein Text darf leer sein – ein leerer Knopf ist unsichtbar. */
const leer = [];
I.codes().forEach(function (c) {
  Object.keys(I.TEXTE[c]).forEach(function (k) {
    if (!String(I.TEXTE[c][k]).trim()) leer.push(c + ':' + k);
  });
});
p('kein leerer Text', leer, []);

/* Schlüssel sind Pfade, keine Sätze. */
const schlechteSchluessel = Object.keys(I.TEXTE.de).filter(function (k) {
  return !/^[a-zA-Z0-9]+(\.[a-zA-Z0-9]+)+$/.test(k);
});
p('Schluessel sind Pfade', schlechteSchluessel, []);

/* Englisch darf nicht einfach der deutsche Text sein. Eigennamen und
   das, was in beiden Sprachen gleich heißt, sind ausgenommen. */
const gleichErlaubt = ['marke.name', 'menue.gruppe.konto', 'menue.gruppe.app',
  /* Eigennamen: 'Google Drive' und 'HomeIQ Pro' heissen in beiden
     Sprachen so. */
  'drive.titel', 'drive.kurz', 'menue.gruppe.pro', 'pro.titel'];
const unuebersetzt = Object.keys(I.TEXTE.de).filter(function (k) {
  return gleichErlaubt.indexOf(k) === -1 && I.TEXTE.de[k] === I.TEXTE.en[k];
});
p('alles uebersetzt', unuebersetzt, []);

/* ---------- Sprachinfo ---------- */

p('Eigenname Englisch', I.sprachInfo('en').eigen, 'English');
p('Eigenname Deutsch', I.sprachInfo('de').eigen, 'Deutsch');
p('unbekannt liefert aktuelle', I.sprachInfo('xx').code, I.aktuell());
p('hat prueft je Sprache', I.hat('knopf.abbrechen', 'en'), true);
p('hat meldet Fehlendes', I.hat('gibt.es.nicht', 'en'), false);

console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
process.exit(fehler ? 1 : 0);
