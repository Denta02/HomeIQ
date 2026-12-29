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

/* Bis zum 27.12.2026 nahm diese Funktion als erstes Argument die
   Ansicht ("einfach" oder "alles") und jede Pruefung lief zweimal.
   Es gibt nur noch eine Ansicht. */
function bau(anpassen, suche) {
  const objekt = JSON.parse(JSON.stringify(B.OBJEKT));
  objekt.schemaVersion = 1;
  if (anpassen) anpassen(objekt);

  const lager = {
    'homeiq:objekt': JSON.stringify(objekt),
    'homeiq:einstellungen': JSON.stringify({ schemaVersion: 1 })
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
    location: { search: suche || '', reload() {}, href: '' },
    setTimeout, clearTimeout,
    /* Gescrollt wird nur mitgeschrieben, nicht ausgefuehrt. Dass
       beim Feldwechsel der Abschnitt und nicht der Seitenanfang
       angesteuert wird, laesst sich daran pruefen. */
    gescrollt: [],
    scrollBy(x, y) { win.gescrollt.push(y); },
    scrollTo(x, y) { win.gescrollt.push('zu:' + y); }
  };
  /* Der offene Abschnitt steht in diesem Prüfstand 260 Punkte
     unter dem oberen Rand. */
  win.feldOben = 260;
  /* Fensterhöhe und Seitenlänge, damit sich nachrechnen lässt,
     wie viel Luft unten nötig ist. */
  win.innerHeight = 800;
  win.scrollY = 0;
  win.luft = { style: {} };
  win.seitenHoehe = 3000;
  win.document = { readyState: 'complete', getElementById: mach,
    querySelectorAll: () => [],
    body: { get scrollHeight() { return win.seitenHoehe; } },
    querySelector: (w) => {
      if (w === '.feld:not([hidden])') {
        return { getBoundingClientRect: () => ({ top: win.feldOben }) };
      }
      if (w === '.leistenluft') return win.luft;
      return null;
    },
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

  /* Ein Formularfeld füllen, wie getippt. */
  function tippe(id, wert) {
    const f = mach(id);
    if (!f) return false;
    f.value = wert;
    return true;
  }

  return { win, klick, eintragen, geraete, mach, tippe,
    html: () => mach('huelle').innerHTML, lager };
}

const warte = () => new Promise(r => setTimeout(r, 40));


module.exports = { bau };
