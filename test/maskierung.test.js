'use strict';

/**
 * Prüft, dass nichts aus den Daten als Markup in der Seite landet.
 *
 * Die Seiten bauen ihr HTML als Zeichenkette zusammen und setzen es
 * mit innerHTML ein. Ein einziges vergessenes esc() reicht dann, und
 * ein Gerätename wird zu ausführbarem Code. Das ist kein
 * theoretischer Fall: Die Daten kommen aus Rechnungen, die ein
 * Modell gelesen hat, und aus Drive, also von einem anderen Gerät.
 *
 * Statt den Quelltext zu durchsuchen wird hier gezeichnet und das
 * Ergebnis angesehen – geprüft wird, was herauskommt, nicht, wie es
 * geschrieben wurde.
 */

const fs = require('fs');
const P = require('path').join(__dirname, '..', 'public') + '/';

let ok = 0, fehler = 0;
const p = (n, ist, soll) => {
  if (JSON.stringify(ist) === JSON.stringify(soll)) ok++;
  else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(ist) + '\n  soll: ' + JSON.stringify(soll)); }
};

/* Die Nutzlast bricht auf drei Wegen aus: aus Text, aus einem
   Attributwert und über eine Adresse. */
const GIFT = '<img src=x onerror="boom()">" onmouseover="boom()" <svg onload="boom()">';
const G = (n) => GIFT + ' ' + n;

function geraet(id, name) {
  return {
    id: id, name: G(name), kategorie: 'haushaltsgeraet', status: 'aktiv',
    standort: G('Keller'), notiz: G('Notiz'),
    identitaet: { hersteller: G('Bosch'), modell: G('WAU'),
      nummern: [{ art: 'e_nr', wert: G('E12'), beschriftung: G('Schild') }],
      eprelId: null, typenschildFotoId: null },
    kauf: { art: 'neu', datum: '2026-08-15', vertragsDatum: '', verkaeufer: G('Markt'),
            preisCent: 189900, belegDokumentId: null },
    handbuch: { url: 'javascript:boom()', quelle: G('Quelle'), dokumentId: null },
    ansprueche: [{ id: 'a1', art: 'gewaehrleistung_kauf', bezug: 'geraet', bauteil: G('Trommel'),
      gegenueber: { rolle: 'verkaeufer', name: G('Verkäufer') }, beginn: '2026-08-15',
      beginnKey: 'uebergabe', beginnBezeichnung: G('Übergabe'), dauerMonate: 24,
      endeManuell: null, grundlage: G('Grundlage'), verlaengerungen: [],
      belegDokumentId: null, aktiv: true }],
    aufgaben: [{ id: 't1', titel: G('Filter'), quelle: G('vorlage'), intervallWert: 6,
      intervallEinheit: 'monate', intervallBasis: 'erledigung', letzteErledigung: '2026-09-01',
      erledigungen: [{ id: 'e1', datum: '2026-09-01', ausfuehrender: G('selbst'), notiz: G('ok') }],
      pflichtArt: 'empfehlung', hinweis: G('Hinweis'), aktiv: true }],
    stoerungen: [{ id: 's1', datum: '2026-10-01', titel: G('Pumpe'), beschreibung: G('kaputt'),
      status: 'offen', schritte: [{ id: 'x1', datum: '2026-10-02', art: 'reparatur',
        wer: G('Werkstatt'), text: G('getauscht'), kostenCent: 1000 }] }],
    lieferungen: [{ id: 'l1', datum: '2027-01-02', einheit: 'liter', mengeHundertstel: 200000,
      gesamtCent: 190000, volltankung: true, lieferant: G('Huber'), notiz: G('Notiz') }],
    dokumente: [{ id: 'd1', titel: G('Rechnung'), typ: 'kaufbeleg', dateiname: G('bon.png'),
      mime: 'image/png', groesseBytes: 100, driveFileId: null, ocrText: G('Text'),
      bezug: { art: 'geraet', id: id }, erstellt: '2026-08-15' }]
  };
}

const BESTAND = { schemaVersion: 2, geaendert: '2026-12-01T00:00:00Z', objekte: [
  { id: 'h1', name: G('Haus'), typ: 'haus', adresse: G('Str. 5'), baujahr: 1990,
    gebaeude: { nutzung: 'privat', einheiten: 1 }, geaendert: '2026-12-01T00:00:00Z',
    geraete: [geraet('g1', 'Waschmaschine'), geraet('g2', 'Heizung')] }] };

/* ---------- Dieselbe Attrappe wie in den anderen Seitentests ---------- */

function seitenSkript(seite) {
  /* Der Code der Seite liegt seit der Content-Security-Policy in
     einer eigenen Datei und nicht mehr als <script> im HTML. */
  const nach = { 'index.html': 'seite-uebersicht.js',
                 'geraeteakte.html': 'seite-geraeteakte.js' };
  return fs.readFileSync(P + 'js/' + nach[seite], 'utf8');
}

function bau(seite, suche) {
  const lager = { 'homeiq:objekt': JSON.stringify(BESTAND) };
  const knoten = [];
  const statisch = ['huelle', 'ladefehler'];
  function mach(id) {
    const huelle = knoten.find(x => x._id === 'huelle');
    const da = statisch.indexOf(id) !== -1 ||
      (huelle && huelle.innerHTML.indexOf('id="' + id + '"') !== -1);
    if (!da) return null;
    let k = knoten.find(x => x._id === id);
    if (!k) {
      k = { _id: id, innerHTML: '', textContent: '', value: '', checked: false, hidden: false,
        style: {}, open: false, className: '', files: [], disabled: false,
        addEventListener() {}, setAttribute() {}, getAttribute() { return null; },
        querySelectorAll() { return []; }, querySelector() { return null; },
        focus() {}, closest() { return null; }, setSelectionRange() {}, selectionStart: 0 };
      knoten.push(k);
    }
    return k;
  }
  const win = {
    localStorage: { getItem: k => (k in lager ? lager[k] : null),
      setItem: (k, v) => { lager[k] = String(v); }, removeItem: k => { delete lager[k]; } },
    location: { search: suche || '', reload() {}, href: '' },
    setTimeout, clearTimeout, prompt: () => null, confirm: () => false, alert: () => {}
  };
  win.document = { readyState: 'complete', getElementById: mach,
    querySelectorAll: () => [], querySelector: () => null, addEventListener() {},
    createElement: () => ({ className: '', innerHTML: '', addEventListener() {},
      querySelector: () => null, querySelectorAll: () => [] }),
    body: { appendChild() {} } };

  ['fristen', 'hersteller', 'selbsthilfe', 'intervalle', 'brennstoff', 'objekt', 'speicher',
   'sync', 'drive', 'drive-web', 'belege', 'app', 'i18n', 'menue', 'belegleser', 'typenschild']
    .forEach(m => new Function('window', 'module', 'document',
      fs.readFileSync(P + 'js/' + m + '.js', 'utf8'))(win, { exports: {} }, win.document));

  new Function('window', 'document',
    seitenSkript(seite))(win, win.document);
  return { win, mach };
}

/**
 * Sucht im gezeichneten HTML nach dem, was nicht drinstehen darf.
 * Die maskierte Fassung (&lt;img …) ist ausdrücklich erlaubt – sie
 * ist der Beweis, dass maskiert wurde.
 */
function pruefeHtml(name, html) {
  /* Entscheidend ist, ob die Nutzlast ROH im HTML steht. Nach
     "onerror=" zu suchen taugt nicht: in der maskierten Fassung
     steht das Wort ebenfalls, nur als harmloser Text
     (onerror=&quot;boom()&quot;), und der Test schlüge grundlos an. */
  p(name + ': Nutzlast nicht roh enthalten', html.indexOf(GIFT), -1);
  p(name + ': kein Element eingeschleust', /<img\s+src=x/i.test(html), false);
  p(name + ': kein svg eingeschleust', /<svg\s+onload/i.test(html), false);
  p(name + ': kein script eingeschleust', /<script/i.test(html), false);
  p(name + ': keine javascript:-Adresse', /(?:href|src)\s*=\s*"javascript:/i.test(html), false);
  /* Gegenprobe: die Nutzlast muss überhaupt angekommen sein, sonst
     prüft dieser Test eine leere Seite. */
  p(name + ': Nutzlast maskiert vorhanden', html.indexOf('&lt;img src=x') !== -1, true);
}

(async () => {
  {
    const a = bau('index.html');
    await new Promise(r => setTimeout(r, 250));
    const h = a.mach('huelle').innerHTML;
    /* Ohne diese Prüfung hätte eine Fehlerseite den Test bestanden:
       in ihr steht keine Nutzlast, also auch keine rohe. */
    p('Übersicht: wirklich gezeichnet', /Start fehlgeschlagen/.test(h), false);
    pruefeHtml('Übersicht', h);
  }
  {
    const a = bau('geraeteakte.html', '?g=g1');
    await new Promise(r => setTimeout(r, 250));
    const h2 = a.mach('huelle').innerHTML;
    p('Geräteakte: wirklich gezeichnet', /Start fehlgeschlagen/.test(h2), false);
    pruefeHtml('Geräteakte', h2);
  }
  {
    /* Auch das Formular: dort stehen die Werte in Attributen. */
    const a = bau('geraeteakte.html', '?neu=1');
    await new Promise(r => setTimeout(r, 250));
    /* Im Assistenten steht Fenster 1 offen; die Felder der
       anderen prueft derselbe Durchlauf beim Blaettern nicht -
       dafuer gibt es klick.test.js. */
    const html = a.mach('huelle').innerHTML;
    p('Formular: wirklich gezeichnet', /Start fehlgeschlagen/.test(html), false);
    p('Formular: Nutzlast nicht roh enthalten', html.indexOf(GIFT), -1);
    p('Formular: kein Element eingeschleust', /<img\s+src=x/i.test(html), false);
    p('Formular: keine javascript:-Adresse',
      /(?:href|src)\s*=\s*"javascript:/i.test(html), false);
  }

  /* Das Menü und die Haushaltswahl bauen ihr HTML selbst. */
  {
    const M = require('../public/js/menue.js');
    const I = require('../public/js/i18n.js');
    pruefeHtml('Haushaltsblatt', M.haushaltMarkup(
      [{ id: 'h1', name: G('Haus'), geraete: 2, aktiv: true }], I.t));
    const lage = { driveDa: true, kontoSteuerbar: true, angemeldet: true,
                   konto: G('a@b.de'), sprache: 'de' };
    pruefeHtml('Menü', M.markup(lage, I.t));
  }

  console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
  process.exit(fehler ? 1 : 0);
})();
