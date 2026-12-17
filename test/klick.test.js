'use strict';

/**
 * Löst echte Klicks aus, statt nur das erzeugte HTML anzusehen.
 *
 * Die bisherigen Prüfungen sahen nur, DASS ein Knopf da ist. Ein Knopf,
 * der seinen Zustand setzt, aber nirgends gezeichnet wird, blieb
 * dadurch unentdeckt – genau so war das Plus beim Handbuch kaputt.
 */

const fs = require('fs');
const path = require('path');
const P = path.join(__dirname, '..', 'public') + '/';
const B = require('./beispiel.js');

let ok = 0, fehler = 0;
const p = (n, i, s) => { if (JSON.stringify(i) === JSON.stringify(s)) ok++;
  else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(i) + '\n  soll: ' + JSON.stringify(s)); } };

function seitenSkript(seite) {
  /* Der Code der Seite liegt seit der Content-Security-Policy in
     einer eigenen Datei und nicht mehr als <script> im HTML. */
  const nach = { 'index.html': 'seite-uebersicht.js',
                 'geraeteakte.html': 'seite-geraeteakte.js' };
  return fs.readFileSync(P + 'js/' + nach[seite], 'utf8');
}

function bau(modus, anpassen) {
  const objekt = JSON.parse(JSON.stringify(B.OBJEKT));
  objekt.schemaVersion = 1;
  if (anpassen) anpassen(objekt);

  const lager = {
    'homeiq:objekt': JSON.stringify(objekt),
    'homeiq:einstellungen': JSON.stringify({ ansicht: modus, schemaVersion: 1 })
  };
  const knoten = [], statisch = ['huelle', 'ladefehler'], horcher = {};

  function mach(id) {
    const hu = knoten.find(x => x._id === 'huelle');
    const da = statisch.indexOf(id) !== -1 || (hu && hu.innerHTML.indexOf('id="' + id + '"') !== -1);
    if (!da) return null;
    let k = knoten.find(x => x._id === id);
    if (!k) {
      k = { _id: id, innerHTML: '', value: '', _griffe: {},
        addEventListener(art, fn) { (this._griffe[art] = this._griffe[art] || []).push(fn); },
        loese(art, e) { (this._griffe[art] || []).forEach(fn => fn.call(this, e || { target: this })); },
        setAttribute() {},
        getAttribute() { return null; }, querySelectorAll() { return []; },
        querySelector() { return null; }, closest() { return null; }, focus() {},
        setSelectionRange() {}, selectionStart: 0,
        files: [], style: {}, open: false };
      knoten.push(k);
    }
    return k;
  }

  const win = {
    localStorage: {
      getItem: k => (k in lager ? lager[k] : null),
      setItem: (k, v) => { lager[k] = String(v); },
      removeItem: k => { delete lager[k]; }
    },
    location: { search: '', reload() {}, href: '' },
    setTimeout, clearTimeout
  };
  win.document = { readyState: 'complete', getElementById: mach,
    querySelectorAll: () => [], querySelector: () => null,
    addEventListener(art, fn) { (horcher[art] = horcher[art] || []).push(fn); } };

  ['fristen', 'hersteller', 'selbsthilfe', 'intervalle', 'brennstoff', 'objekt',
   'speicher', 'sync', 'drive', 'drive-web', 'belege', 'app', 'i18n', 'menue',
   'belegleser', 'typenschild', 'uebernahme', 'handbuch']
    .forEach(m => new Function('window', 'module', 'document',
      fs.readFileSync(P + 'js/' + m + '.js', 'utf8'))(win, { exports: {} }, win.document));

  new Function('window', 'document',
    seitenSkript('geraeteakte.html'))(win, win.document);

  /* Klick auf ein Element, das bestimmte data-Attribute trägt.
     `weitere` bildet die zusätzlichen Attribute nach, etwa data-id –
     ohne sie findet der Code das gemeinte Element nicht. */
  function klick(attr, wert, weitere) {
    const alle = Object.assign({}, weitere || {});
    alle[attr] = wert;
    const ziel = {
      getAttribute: a => (a in alle ? alle[a] : null),
      closest: sel => (sel === '[' + attr + ']' || sel === '[' + attr + '="' + wert + '"]') ? ziel : null
    };
    (horcher.click || []).forEach(fn => fn({ target: ziel, preventDefault() {} }));
  }

  /* Einen Wert von Hand eintragen, wie ein Klick auf den Wert und
     anschließendes Tippen. */
  /* Gespeichert wird nicht per Knopf, sondern mit Enter im Feld
     oder beim Verlassen – also genau das nachstellen. */
  function eintragen(feldname, wert) {
    klick('data-direkt', feldname);
    const feld = mach('direkt_' + feldname);
    if (!feld) return false;
    feld.value = wert;
    feld.loese('keydown', { key: 'Enter', preventDefault() {}, target: feld });
    return true;
  }

  /* Vor dem ersten Speichern liegt noch die alte Form im Lager,
     danach die neue mit objekte[]. Beide Formen lesen. */
  function geraete() {
    const d = JSON.parse(lager['homeiq:objekt']);
    return d.objekte ? d.objekte[0].geraete : d.geraete;
  }

  return { win, klick, eintragen, geraete, mach,
    html: () => mach('huelle').innerHTML, lager };
}

const warte = () => new Promise(r => setTimeout(r, 40));

(async () => {

for (const modus of ['einfach', 'alles']) {

  /* Plus bei den Dokumenten */
  {
    const u = bau(modus);
    await warte();
    p(modus + ': Plus für Belege da', /data-beleg-neu="rechnung"/.test(u.html()), true);
    u.klick('data-beleg-neu', 'rechnung');
    await warte();
    p(modus + ': Belegformular erscheint', /id="bl_datei"/.test(u.html()), true);
    p(modus + ': Art vorbelegt', /value="kaufbeleg" selected/.test(u.html()), true);

    u.klick('data-beleg-abbrechen', '1');
    await warte();
    p(modus + ': Abbrechen schließt', /id="bl_datei"/.test(u.html()), false);
  }

  /* Plus beim Handbuch */
  {
    const u = bau(modus);
    await warte();
    p(modus + ': Plus fürs Handbuch da', /data-beleg-neu="handbuch"/.test(u.html()), true);
    u.klick('data-beleg-neu', 'handbuch');
    await warte();
    p(modus + ': Handbuchformular erscheint', /id="bl_datei"/.test(u.html()), true);
    p(modus + ': Art Handbuch vorbelegt', /value="handbuch" selected/.test(u.html()), true);
  }

  /* Dokumente mit Datei lassen sich öffnen und löschen */
  {
    const u = bau(modus, o => {
      o.geraete[0].dokumente.push({ id: 'dok_pdf', titel: 'Anleitung', typ: 'handbuch',
        dateiname: 'x.pdf', mime: 'application/pdf', erstellt: '2026-08-20', ocrText: '' });
    });
    await warte();
    p(modus + ': Datei öffnen angeboten', /data-beleg-oeffnen="dok_pdf"/.test(u.html()), true);
    p(modus + ': Löschen angeboten', /data-loeschen-frage="beleg"/.test(u.html()), true);

    u.klick('data-loeschen-frage', 'beleg', { 'data-id': 'dok_pdf' });
    await warte();
    p(modus + ': erst Rückfrage', /data-loeschen-ja/.test(u.html()), true);
  }

  /* Ansicht umschalten */
  {
    const u = bau(modus);
    await warte();
    const anderer = modus === 'einfach' ? 'alles' : 'einfach';
    u.klick('data-ansicht', anderer);
    await warte();
    p(modus + ': Umschalten wirkt',
      new RegExp('data-ansicht="' + anderer + '"[^>]*>').test(u.html()), true);
    p(modus + ': Wahl gemerkt',
      JSON.parse(u.lager['homeiq:einstellungen']).ansicht, anderer);
  }

  /* Gerät löschen fragt nach, statt sofort zu löschen */
  {
    const u = bau(modus);
    await warte();
    const ersteId = B.OBJEKT.geraete[0].id;
    u.klick('data-loeschen-frage', 'geraet', { 'data-id': ersteId });
    await warte();
    p(modus + ': Löschen fragt nach', /data-loeschen-ja/.test(u.html()), true);
    p(modus + ': Gerät noch da', JSON.parse(u.lager['homeiq:objekt']).geraete.length, 2);
  }
}

/* ================================================================
 * Die Gewährleistung entsteht, sobald das Kaufdatum dasteht
 * ================================================================
 *
 * Vorher entstand sie ausschließlich beim Speichern eines neuen
 * Geräts und nur, wenn das Datum zu genau diesem Zeitpunkt gültig
 * war. Wer es eine Minute später nachtrug, bekam nie einen
 * Anspruch, obwohl alle Angaben dastanden – und es sagte ihm
 * niemand.
 */
{
  /* Ein Gerät mit Kaufdatum, aber ohne Anspruch: genau die Lage
     nach einem von Hand nachgetragenen Datum. */
  const u = bau('alles', o => {
    const g = o.geraete[0];
    g.ansprueche = [];
    g.kauf.datum = '2026-02-19';
    g.kauf.art = 'neu';
    delete g.kauf.anspruchAngelegt;
  });
  await warte();
  p('vorher ohne Anspruch', u.geraete()[0].ansprueche.length, 0);

  u.eintragen('standort', 'Küche');
  await warte();
  const g = u.geraete()[0];
  p('eine Änderung genügt', g.ansprueche.length, 1);
  p('und es ist die gesetzliche', g.ansprueche[0].art, 'gewaehrleistung_kauf');
  p('ab Übergabe', g.ansprueche[0].beginn, '2026-02-19');
  p('mit dem Verkäufer', g.ansprueche[0].gegenueber.rolle, 'verkaeufer');
  p('Riegel gesetzt', g.kauf.anspruchAngelegt, true);
  /* Der Mensch soll erfahren, dass sich etwas in seinen Daten
     geändert hat. */
  p('und es wird gesagt', /Gewährleistung angelegt/.test(u.html()), true);

  /* Ein zweites Mal darf nichts entstehen. */
  u.eintragen('standort', 'Keller');
  await warte();
  p('kein zweiter beim nächsten Mal', u.geraete()[0].ansprueche.length, 1);
}

{
  /* Ohne Kaufdatum entsteht nichts – und sobald es da ist, schon. */
  const u = bau('alles', o => {
    const g = o.geraete[0];
    g.ansprueche = [];
    g.kauf.datum = '';
    g.kauf.art = 'neu';
  });
  await warte();
  u.eintragen('standort', 'Büro');
  await warte();
  p('ohne Datum kein Anspruch', u.geraete()[0].ansprueche.length, 0);
  p('und kein Riegel', !!u.geraete()[0].kauf.anspruchAngelegt, false);

  u.eintragen('kaufdatum', '2026-10-27');
  await warte();
  p('mit Datum dann doch', u.geraete()[0].ansprueche.length, 1);
  p('ab diesem Datum', u.geraete()[0].ansprueche[0].beginn, '2026-10-27');
}

{
  /* Wer schon einen hat, bekommt keinen zweiten – auch nicht beim
     ersten Speichern eines Geräts aus der Zeit vor dem Riegel. */
  const u = bau('alles', o => { delete o.geraete[0].kauf.anspruchAngelegt; });
  await warte();
  const vorher = u.geraete()[0].ansprueche.length;
  u.eintragen('standort', 'Flur');
  await warte();
  p('Anzahl unverändert', u.geraete()[0].ansprueche.length, vorher);
  p('aber Riegel gesetzt', u.geraete()[0].kauf.anspruchAngelegt, true);
}

{
  /* Bewusst gelöscht heißt gelöscht: Der Riegel verhindert, dass er
     beim nächsten Speichern ungefragt zurückkommt. */
  const u = bau('alles', o => {
    const g = o.geraete[0];
    g.ansprueche = [];
    g.kauf.datum = '2026-02-19';
    g.kauf.anspruchAngelegt = true;
  });
  await warte();
  u.eintragen('standort', 'Dachboden');
  await warte();
  p('gelöscht bleibt gelöscht', u.geraete()[0].ansprueche.length, 0);
}

console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
process.exit(fehler ? 1 : 0);
})();
