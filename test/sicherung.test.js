'use strict';

/**
 * Als Datei sichern und wieder laden – der Weg ohne Google und ohne
 * Pro. In der Android-App legte "Als Datei sichern" bis zum 31.12.2026
 * keine Datei ab und meldete trotzdem Erfolg: Eine WebView kennt keine
 * Downloads.
 */

const path = require('path');
const J = path.join(__dirname, '..', 'public', 'js') + path.sep;
const DA = require(J + 'drive.js'), M = require(J + 'menue.js'), I = require(J + 'i18n.js');
const Datei = require(J + 'datei.js'), BD = require(J + 'belege-drive.js');

let ok = 0, fehler = 0;
const p = (n, i, s) => { if (JSON.stringify(i) === JSON.stringify(s)) ok++;
  else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(i) + '\n  soll: ' + JSON.stringify(s)); } };

/** Eine App-Brücke wie in MainActivity: Zwischendatei, dann der Dialog. */
function telefon(o) {
  const w = { zwischen: null, abgelegt: null, name: null, teile: 0, meldungen: [], angeklickt: 0 };
  const antworte = (k, i, f) => setTimeout(() => w.drive.antwort(k, i, f), 0);
  const b = { driveLaden() {}, driveSichern() {}, driveStatus: () => '{"angemeldet":false}',
    startfrageOffen: () => !!o.frageOffen };
  if (!o.alt) {
    b.dateiTeil = (b64, neu) => { w.teile++;
      if (o.voll && w.teile === 2) return false;
      const d = Buffer.from(b64, 'base64'); w.zwischen = neu ? d : Buffer.concat([w.zwischen, d]); return true; };
    b.dateiSpeichern = (k, name, groesse) => { w.name = name;
      if (w.zwischen.length !== groesse) { antworte(k, null, 'Unvollständig.'); return; }
      if (o.abbruch) { antworte(k, null, 'abgebrochen: Nicht gespeichert.'); return; }
      w.abgelegt = w.zwischen; antworte(k, null, null); };
  }
  b.dateiWaehlen = k => { if (o.abbruch) antworte(k, null, 'abgebrochen: x');
    else antworte(k, JSON.stringify({ name: 'homeiq.zip', groesse: o.behauptet || w.eingang.length }), null); };
  b.dateiLesen = (ab, l) => { const t = w.eingang.subarray(ab, ab + l); return t.length ? Buffer.from(t).toString('base64') : null; };
  w.drive = DA.erzeuge({ bruecke: b });
  const foto = new Uint8Array(o.gross || 5000).map((_, i) => (i * 31 + (i >> 8)) & 255);
  const bestand = { schemaVersion: 2, geaendert: '2026-12-31T10:00:00Z', objekte: [{ id: 'h', name: 'Zuhause',
    geraete: [{ id: 'g', name: 'Mixer', dokumente: [{ id: 'd1', typ: 'kaufbeleg', dateiname: 'r.jpg', mime: 'image/jpeg' }] }] }] };
  w.foto = foto; w.bestand = bestand;
  global.window = { Datei: Datei, BelegeDrive: BD, setTimeout };
  global.document = { createElement: () => ({ click() { w.angeklickt++; } }) };
  global.URL.createObjectURL = () => 'blob:x'; global.URL.revokeObjectURL = () => {};
  w.menue = M.erzeuge({ dokument: null, i18n: I, aufMeldung: (t, a) => w.meldungen.push([a, t]),
    app: w.app = { zustand: { driveArt: o.browser ? 'web' : 'android', drive: o.browser ? {} : w.drive, bestand: bestand,
      belege: { holen: async () => ({ inhalt: foto, mime: 'image/jpeg' }) } } } });
  w.letzte = () => w.meldungen[w.meldungen.length - 1];
  return w;
}

(async () => {
  {
    /* Groß genug für mehrere Stücke, und die letzte Kante krumm. */
    const w = telefon({ gross: 2500001 });
    await w.menue.fuehreAus('alsDatei');
    p('in Stücken übertragen', w.teile > 2, true);
    p('Erfolg erst, wenn die Datei liegt', [w.letzte()[0], /Gesichert/.test(w.letzte()[1])], ['erfolg', true]);
    p('Name wie im Browser', w.name, Datei.dateiname());
    p('kein Download-Klick, den die WebView verschluckt', w.angeklickt, 0);
    const r = await Datei.lesen(new Uint8Array(w.abgelegt));
    p('lässt sich wieder einlesen', [r.ok, r.geraete, r.belege.length], [true, 1, 1]);
    p('der Beleg ist Byte für Byte derselbe', Buffer.compare(Buffer.from(r.belege[0].bytes), Buffer.from(w.foto)), 0);
  }
  {
    const w = telefon({ frageOffen: true });
    await w.menue.fuehreAus('alsDatei');
    p('geht ohne Konto und mit offener Startfrage', [w.letzte()[0], !!w.abgelegt], ['erfolg', true]);
  }
  {
    const w = telefon({ abbruch: true });
    await w.menue.fuehreAus('alsDatei');
    p('abgebrochen: kein Erfolg, aber auch kein Fehler', [w.letzte()[0], w.abgelegt], ['hinweis', null]);
  }
  {
    const w = telefon({ voll: true, gross: 2500001 });
    await w.menue.fuehreAus('alsDatei');
    p('Speicher voll: Fehler, und kein Dialog für eine halbe Datei', [w.letzte()[0], w.name], ['fehler', null]);
  }
  {
    const w = telefon({ alt: true });
    await w.menue.fuehreAus('alsDatei');
    p('ältere App: sagt es, statt Erfolg zu melden', [w.letzte()[0], w.angeklickt], ['fehler', 0]);
  }
  {
    const w = telefon({ browser: true });
    await w.menue.fuehreAus('alsDatei');
    p('im Browser wie bisher', [w.letzte()[0], w.angeklickt], ['erfolg', 1]);
  }

  /* ---------- Laden ---------- */
  const inDerApp = async (o, bytes) => {
    const w = telefon(o); w.eingang = bytes; w.fragen = [];
    global.window.confirm = t => { w.fragen.push(t); return false; };
    await w.menue.fuehreAus('ausDatei'); await new Promise(r => setTimeout(r, 50));
    return w; };
  {
    const quelle = telefon({ gross: 2500001 });
    await quelle.menue.fuehreAus('alsDatei');
    const w = await inDerApp({ frageOffen: true }, new Uint8Array(quelle.abgelegt));
    p('gesichert und in der App wieder gelesen, ohne Konto', [w.fragen.length, /1 Geräten/.test(w.fragen[0]), w.meldungen.length], [1, true, 0]);
    p('nicht über das Dateifeld der WebView', w.angeklickt, 0);
    const roh = await w.drive.dateiLaden();
    p('Byte für Byte', Buffer.compare(Buffer.from(roh.bytes), quelle.abgelegt), 0);
  }
  {
    /* Nach dem Laden wird neu geladen. Was zu sagen ist, muss das
       überleben. */
    const quelle = telefon({}); await quelle.menue.fuehreAus('alsDatei');
    const w = telefon({}); w.eingang = new Uint8Array(quelle.abgelegt); w.gemerkt = [];
    w.app.einstellungSetzen = async (k, v) => { w.gemerkt.push([k, v]); };
    w.app.ersetzen = async () => { w.gemerkt.push('ersetzt'); };
    w.app.zustand.belege.ablegen = async () => ({ erfolg: true });
    global.window.confirm = () => true; global.window.location = { reload() {} };
    await w.menue.fuehreAus('ausDatei'); await new Promise(r => setTimeout(r, 50));
    p('merkt sich nach dem Übernehmen, was geladen wurde', w.gemerkt,
      ['ersetzt', ['geladen', { haushalte: 1, geraete: 1, belege: 1 }]]);
  }
  {
    const w = await inDerApp({ behauptet: 9000 }, new Uint8Array(5000));
    p('fehlt ein Stück, wird nichts übernommen', [w.letzte()[0], /unvollständig/.test(w.letzte()[1]), w.fragen.length], ['fehler', true, 0]);
    const l = await inDerApp({}, new Uint8Array(0));
    p('eine leere Datei wird so genannt', /homeiq\.zip \(0 Bytes\).*leer/.test(l.letzte()[1]), true);
    const a = await inDerApp({ abbruch: true }, new Uint8Array(0));
    p('nichts gewählt: keine Meldung', a.meldungen.length, 0);
  }
  {
    const w = telefon({ browser: true });
    let feld; global.document.createElement = () => (feld = { files: [], addEventListener(a, fn) { feld.fn = fn; }, click() {} });
    const waehle = async (name, bytes) => {
      global.FileReader = class { readAsArrayBuffer(d) { this.onload({ target: { result: d.bytes } }); } };
      await w.menue.fuehreAus('ausDatei'); feld.files = [{ name, bytes }]; feld.fn();
      await new Promise(r => setTimeout(r, 20)); return w.letzte(); };
    const leer = await waehle('homeiq.zip', new ArrayBuffer(0));
    p('leer angekommen wird so genannt, mit Name und Größe',
      [leer[0], /homeiq\.zip \(0 Bytes\)/.test(leer[1]), /leer/.test(leer[1])], ['fehler', true, true]);
    const falsch = await waehle('foto.jpg', new Uint8Array([255, 216, 1, 2]).buffer);
    p('die falsche Datei auch', /foto\.jpg \(4 Bytes\).*keine HomeIQ-Sicherung/.test(falsch[1]), true);
    const halb = (await Datei.packen(w.bestand, [], () => null)).daten.slice(0, 200);
    const h = await waehle('h.zip', halb.buffer);
    p('und eine halbe', [h[0], /h\.zip \(200 Bytes\).*unvollständig/.test(h[1])], ['fehler', true]);
  }

  console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
  process.exit(fehler ? 1 : 0);
})().catch(e => { console.log('FEHLER: Abbruch\n  ' + (e && e.stack)); process.exit(1); });
