'use strict';

/**
 * Der Weg einer Rechnung: fotografieren, lesen lassen, Gerät anlegen,
 * Beleg nach Drive.
 *
 * Anlass, 31.12.2026: Das Menü zeigte "Angemeldet", der Scan verlangte
 * trotzdem eine Anmeldung, und der Beleg blieb auf dem Telefon liegen,
 * ohne dass es jemand erfuhr.
 */

const fs = require('fs');
const path = require('path');
const P = path.join(__dirname, '..', 'public', 'js') + path.sep;
const B = require('./beispiel.js');

let ok = 0, fehler = 0;
const p = (n, i, s) => { if (JSON.stringify(i) === JSON.stringify(s)) ok++;
  else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(i) + '\n  soll: ' + JSON.stringify(s)); } };
const warte = ms => new Promise(r => setTimeout(r, ms || 40));

const RECHNUNG = { positionen: [{ bezeichnung: 'Standmixer X1', hersteller: 'Muster', modell: 'X1',
  menge: 1, preisText: '39,00', kategorie: 'haushaltsgeraet' }],
  verkaeufer: 'Musterladen', kaufdatumText: '31.12.2026', kaufdatumIso: '2026-12-31' };

/** Die Geräteseite auf einem Telefon: Android-Brücke, Konto, KI. */
async function telefon(o) {
  const objekt = JSON.parse(JSON.stringify(B.OBJEKT)); objekt.schemaVersion = 1;
  if (o.leer) objekt.geraete = [];
  const w = { hoch: [], namen: [], daten: [], tokenGeholt: 0, kopf: [], sitzung: {}, angemeldet: o.angemeldet !== false,
    drive: o.drive || 'geht', griffe: {}, horcher: {} };
  const lager = { 'homeiq:objekt': JSON.stringify(objekt), 'homeiq:einstellungen': JSON.stringify({ schemaVersion: 1 }) };
  const knoten = {}; let stand = '';
  const huelle = { innerHTML: '', addEventListener() {}, querySelectorAll: () => [],
    querySelector: s => /^#ge_\w+datei$/.test(s) && huelle.innerHTML.indexOf('id="' + s.slice(1) + '"') !== -1
      ? { addEventListener: (art, fn) => { w.griffe[s] = fn; }, click() {} } : null };
  const element = id => {
    if (id === 'huelle') return huelle;
    const html = huelle.innerHTML, ab = html.indexOf('id="' + id + '"');
    if (ab === -1) return null;
    if (html !== stand) { stand = html; Object.keys(knoten).forEach(k => delete knoten[k]); }
    /* Der Wert, der im gezeichneten Feld steht: Eingabe oder Auswahl. */
    const kopf = html.slice(html.lastIndexOf('<', ab), html.indexOf('>', ab));
    const feld = /^<select/.test(kopf)
      ? /value="([^"]*)" selected/.exec(html.slice(ab, html.indexOf('</select>', ab)))
      : / value="([^"]*)"/.exec(kopf);
    return knoten[id] = knoten[id] || { value: feld ? feld[1] : '', checked: false, style: {},
      files: [], addEventListener() {}, setAttribute() {}, focus() {}, querySelectorAll: () => [], querySelector: () => null };
  };
  const antworte = (k, inhalt, f) => setTimeout(() => win.HomeIQ.driveAntwort(k, inhalt, f), 1);
  const win = { setTimeout, clearTimeout, scrollTo() {}, scrollBy() {},
    location: { search: o.neu === false ? '' : '?neu=1', href: '', reload() {} },
    sessionStorage: { getItem: k => k in w.sitzung ? w.sitzung[k] : null,
      setItem: (k, v) => { w.sitzung[k] = String(v); }, removeItem: k => { delete w.sitzung[k]; } },
    localStorage: { getItem: k => k in lager ? lager[k] : null,
      setItem: (k, v) => { lager[k] = String(v); }, removeItem: k => { delete lager[k]; } },
    fetch: async (a, opt) => {
      if (/faehigkeiten/.test(a)) return { ok: true, status: 200, json: async () => ({ ki: true, kiLogin: true, kiZwecke: ['rechnung'] }) };
      const t = (opt.headers || {})['x-id-token']; if (/api\/ki$/.test(a)) w.kopf.push(t || null);
      return t === 'frisch' ? { ok: true, status: 200, json: async () => ({ text: JSON.stringify(Object.assign({}, RECHNUNG, o.rechnung)) }) }
        : { ok: false, status: 401, json: async () => ({ code: 'ANMELDUNG', fehler: 'Bitte anmelden.' }) };
    },
    document: { readyState: 'complete', body: { scrollHeight: 0 }, getElementById: element,
      querySelectorAll: () => [], querySelector: () => null,
      addEventListener(art, fn) { (w.horcher[art] = w.horcher[art] || []).push(fn); } },
    HomeIQBruecke: {
      driveStatus: () => JSON.stringify({ angemeldet: w.angemeldet, konto: w.angemeldet ? 'a@b.de' : '' }),
      driveLaden: k => antworte(k, ''), driveSichern: (k, t) => { w.daten.push(JSON.parse(t)); antworte(k, null, null); }, driveAnmelden: () => {},
      driveTokenHolen: k => { w.tokenGeholt++;
        if (o.tokenWeg) { antworte(k, null, 'netz: weg'); return; }
        w.sitzung.homeiq_token = 'frisch'; antworte(k, null, null); },
      driveBelegListe: k => antworte(k, '[]'), driveBelegHolen: k => antworte(k, ''), driveBelegEntfernen: k => antworte(k, null, null),
      driveBelegSichern: (k, id, b64, mime, name) => { w.hoch.push(id); w.namen.push(name);
        if (w.drive === 'haengt') return;
        if (w.drive === 'langsam') { setTimeout(() => antworte(k, 'drv_' + id), 2200); return; }
        if (w.drive === 'geht') antworte(k, 'drv_' + id); else antworte(k, null, 'netz: weg'); } } };
  if (o.altesToken) w.sitzung.homeiq_token = 'abgelaufen';
  global.FileReader = class { readAsDataURL() { this.result = 'data:image/jpeg;base64,AAAA'; setTimeout(() => this.onload(), 1); } };
  ['fristen', 'hersteller', 'selbsthilfe', 'intervalle', 'brennstoff', 'objekt', 'speicher', 'sync', 'drive',
    'drive-web', 'belege', 'belegname', 'belege-drive', 'prostatus', 'app', 'i18n', 'menue', 'belegleser',
    'typenschild', 'uebernahme', 'handbuch', 'seite-geraeteakte'].forEach(m => new Function('window', 'module', 'document',
    fs.readFileSync(P + m + '.js', 'utf8'))(win, { exports: {} }, win.document));
  await warte(60);
  w.html = () => huelle.innerHTML;
  w.klick = (attr, wert) => {
    const ziel = { getAttribute: a => a === attr ? wert : null, closest: s => s === '[' + attr + ']' ? ziel : null };
    w.horcher.click.forEach(fn => fn({ target: ziel, preventDefault() {} }));
  };
  w.scanne = async () => {
    w.griffe['#ge_rechnungdatei'].call({ files: [{ name: 'r.jpg', type: 'image/jpeg', size: 9 }] });
    await warte(60);
  };
  w.neuestes = () => win.App.zustand.bestand.objekte[0].geraete.slice(-1)[0];
  w.win = win;
  return w;
}

/** Durch die vier Fenster bis "Gerät anlegen". */
async function anlegen(w) {
  for (let i = 0; i < 3; i++) { w.klick('data-anl-weiter', '1'); await warte(5); }
  w.klick('data-ge-speichern', '1');
  await warte(120);
}

(async () => {
  {
    /* Angemeldet, aber Google gibt der App kein Token. */
    const w = await telefon({ tokenWeg: true });
    await w.scanne();
    p('nennt den Grund statt "Keine Anmeldung"',
      (w.html().match(/meldung fehler">([^<]*)/) || [])[1],
      'Du bist angemeldet, aber der Zugang ließ sich nicht erneuern: weg');
  }
  {
    const w = await telefon({ altesToken: true });
    await w.scanne();
    p('abgelaufenes Token wird vorher erneuert', [w.tokenGeholt > 0, w.kopf], [true, ['frisch']]);
    p('keine Anmeldung verlangt', /data-rechnung-anmelden/.test(w.html()), false);
    await anlegen(w);
    const g = w.neuestes();
    p('Gerät steht', [g.name, g.dokumente.length], ['Standmixer X1', 1]);
    p('Beleg geht sofort nach Drive', w.hoch, [g.dokumente[0].id]);
    p('mit Kennung und ohne offenen Vermerk',
      [g.dokumente[0].driveFileId, 'hochOffen' in g.dokumente[0]], ['drv_' + g.dokumente[0].id, false]);
  }
  {
    /* 31.12.2026: Der Beleg war oben, in den Gerätedaten in Drive
       stand er noch als offen und ohne Kennung. */
    const w = await telefon({ drive: 'langsam' });
    await w.scanne(); await anlegen(w); await warte(1900);
    p('solange der Beleg hochgeht, warten die Daten', [w.hoch.length, w.daten.length], [1, 0]);
    await warte(2200);
    const d = w.daten.slice(-1)[0].objekte[0].geraete.slice(-1)[0].dokumente[0];
    p('dann einmal, mit Kennung und ohne Vermerk', [w.daten.length, d.driveFileId, 'hochOffen' in d], [1, 'drv_' + d.id, false]);
    p('Name nach dem Gerät', w.namen, ['Standmixer X1 – Kaufbeleg 31.12.2026.jpg']);
  }
  {
    const w = await telefon({ drive: 'weg' });
    await w.scanne(); await anlegen(w); await warte(1900);
    const d = w.daten.slice(-1)[0].objekte[0].geraete.slice(-1)[0].dokumente[0];
    p('Beleg scheitert: Die Daten gehen trotzdem, mit Vermerk', [w.daten.length, d.driveFileId, d.hochOffen], [1, null, true]);
  }
  {
    const w = await telefon({ drive: 'weg' });
    await w.scanne(); await anlegen(w);
    p('Drive weg: der Beleg wird als offen gezeigt', w.win.App.offeneBelege().length, 1);
  }
  {
    const w = await telefon({ leer: true });
    await w.scanne(); await anlegen(w);
    p('erstes Gerät: erst hochladen, dann zur Übersicht',
      [w.hoch.length, w.neuestes().dokumente[0].driveFileId !== null, w.win.location.href], [1, true, 'index.html']);
  }
  {
    const w = await telefon({ leer: true, drive: 'haengt' });
    await w.scanne(); await anlegen(w);
    p('Upload hängt: Vermerk steht schon, die Seite wartet noch',
      [w.win.App.offeneBelege().length, w.win.location.href], [1, '']);
  }
  {
    const w = await telefon({});
    await w.scanne(); w.angemeldet = false; await anlegen(w);
    p('ohne Anmeldung kein Rückstand', [w.hoch.length, 'hochOffen' in w.neuestes().dokumente[0]], [0, false]);
  }
  {
    const w = await telefon({ altesToken: true, tokenWeg: true });
    p('kein neues Token: das gemerkte zählt', await w.win.App.tokenBesorgen(), 'abgelaufen');
  }
  {
    const w = await telefon({ angemeldet: false });
    w.win.App.zustand.drive.tokenHolen = undefined;
    p('ohne Anmeldung kein Token', await w.win.App.tokenBesorgen(), null);
  }

  /* ---------- Garantieverlängerung auf der Rechnung ---------- */
  const PLUS = { garantieverlaengerungen: [{ bezeichnung: 'PlusGarantie', fuerPosition: 1,
    laufzeitText: '3J', anbieter: 'Muster Versicherung AG', vertragsnummer: 'V-1' }] };
  const arten = g => g.ansprueche.map(a => a.art);
  {
    const w = await telefon({ rechnung: PLUS });
    await w.scanne();
    p('wird vor dem Speichern gesagt', /PlusGarantie“ gehört dazu: 36 Monate ab Übergabe, bis 31\.12\.2029/.test(w.html()), true);
    await anlegen(w);
    const g = w.neuestes(), v = g.ansprueche[1];
    p('ein Gerät, zwei Ansprüche', arten(g), ['gewaehrleistung_kauf', 'garantieverlaengerung']);
    p('mit allem, was man im Ernstfall braucht', [v.dauerMonate, v.beginn, v.gegenueber.name, v.grundlage, v.belegDokumentId],
      [36, '2026-12-31', 'Muster Versicherung AG', 'PlusGarantie, Vertrag V-1', g.dokumente[0].id]);
  }
  {
    const w = await telefon({ rechnung: PLUS });
    await w.scanne(); w.klick('data-verlaengerung', '1'); await warte();
    p('abwählbar', /Doch eintragen/.test(w.html()), true);
    await anlegen(w);
    p('dann nur die Gewährleistung', [w.neuestes().name, arten(w.neuestes())], ['Standmixer X1', ['gewaehrleistung_kauf']]);
  }
  {
    const w = await telefon({ rechnung: { garantieverlaengerungen: [{ bezeichnung: 'Schutzbrief', fuerPosition: 1 }] } });
    await w.scanne();
    p('ohne Laufzeit wird nicht geraten', /Ohne erkennbare Laufzeit/.test(w.html()), true);
    await anlegen(w);
    p('und nichts eingetragen', arten(w.neuestes()), ['gewaehrleistung_kauf']);
  }

  console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
  process.exit(fehler ? 1 : 0);
})().catch(e => { console.log('FEHLER: Abbruch\n  ' + (e && e.stack)); process.exit(1); });
