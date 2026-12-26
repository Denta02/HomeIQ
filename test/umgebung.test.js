'use strict';

/**
 * Prüft, was nur im Browser schiefgehen kann.
 *
 * Unter Node hat jede Datei ihren eigenen Gültigkeitsbereich – zwei
 * Module dürfen dieselbe Bezeichnung tragen, ohne sich zu stören. Im
 * Browser liegen alle Skripte im selben globalen Raum: wer zuletzt
 * geladen wird, gewinnt, und zwar lautlos.
 *
 * Genau das ist passiert. `belege.js` und `speicher.js` hatten beide
 * ein `speicherImRam`. Fällt IndexedDB aus, griff der Belegspeicher
 * zur Ausweichlösung – und bekam die aus `speicher.js`, die eine
 * ganz andere Schnittstelle hat. Kein Test unter Node konnte das
 * sehen, weil es dort den Konflikt nicht gibt.
 */

const fs = require('fs');
const path = require('path');
const JS = path.join(__dirname, '..', 'public', 'js');
const SEITEN = path.join(__dirname, '..', 'public');

let ok = 0, fehler = 0;
function p(n, ist, soll) {
  const g = JSON.stringify(ist) === JSON.stringify(soll);
  if (g) ok++; else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(ist) + '\n  soll: ' + JSON.stringify(soll)); }
}

const dateien = fs.readdirSync(JS).filter(n => n.endsWith('.js')).sort();
p('Module gefunden', dateien.length >= 10, true);

/* ---------- 1. Keine Bezeichnung zweimal auf oberster Ebene ---------- */

const wo = new Map();
dateien.forEach(datei => {
  const quelle = fs.readFileSync(path.join(JS, datei), 'utf8');
  /* Oberste Ebene heißt: ohne Einrückung am Zeilenanfang. */
  const treffer = quelle.matchAll(/^(?:var|let|const|function)\s+([A-Za-z_$][\w$]*)/gm);
  for (const t of treffer) {
    if (!wo.has(t[1])) wo.set(t[1], []);
    wo.get(t[1]).push(datei);
  }
});

const doppelt = [...wo.entries()]
  .filter(([, v]) => v.length > 1)
  .map(([k, v]) => k + ' (' + v.join(', ') + ')');
p('keine Bezeichnung in zwei Modulen', doppelt, []);

/* ---------- 2. Jedes Modul hängt genau einen Namen ans Fenster ---------- */

/* Kommentare zählen nicht: in app.js steht ein Beispiel für die
   Client-ID als erklärender Text. */
function ohneKommentare(quelle) {
  return quelle.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

dateien.forEach(datei => {
  const quelle = ohneKommentare(fs.readFileSync(path.join(JS, datei), 'utf8'));
  const anhaenge = [...quelle.matchAll(/^\s*window\.([A-Za-z_$][\w$]*)\s*=[^=]/gm)]
    .map(t => t[1]);
  p(datei + ': höchstens ein Name am Fenster (' + anhaenge.join(',') + ')',
    anhaenge.length <= 1, true);
});

/* ---------- 3. Jedes Modul lässt sich unter Node laden ---------- */

/* app.js ist die Startschicht und setzt beim Laden `window.App`. Sie
   läuft nur im Browser; die Tests reichen ihr ein Fenster herein.
   Die Liste ist mit Absicht kurz – jedes weitere Modul darauf wäre
   eines, das sich nicht einzeln prüfen lässt. */
const NUR_BROWSER = ['app.js', 'client-id.js', 'server-adresse.js',
  'seite-uebersicht.js', 'seite-geraeteakte.js', 'seite-recht.js'];
/* Die seite-*.js sind der Code je Seite – ausgelagert, damit die
   Seiten ohne 'unsafe-inline' auskommen. Sie laufen nur im Browser;
   die Tests reichen ihnen ein Fenster herein. */
/* server-adresse.js steht dabei: Es ist dieselbe Art Datei wie
   client-id.js - eine Zeile Einstellung fürs Fenster, kein Modul. */
p('Liste der Nur-Browser-Dateien bleibt überschaubar', NUR_BROWSER.length, 6);

dateien.filter(d => NUR_BROWSER.indexOf(d) === -1).forEach(datei => {
  let geladen = null;
  try { geladen = require(path.join(JS, datei)); } catch (e) { geladen = e.message; }
  p(datei + ': lädt unter Node', typeof geladen, 'object');
});

/* Was hier steht, muss auch wirklich Browsercode sein – sonst wäre
   es nur eine Datei, die sich der Prüfung entzieht. */
NUR_BROWSER.forEach(datei => {
  const quelle = fs.readFileSync(path.join(JS, datei), 'utf8');
  p(datei + ': braucht ein Fenster', /\bwindow\b/.test(quelle), true);
  p(datei + ': exportiert nichts für Node', /module\.exports/.test(quelle), false);
});

/* ---------- 4. Was die Seiten laden, gibt es auch ---------- */

const seiten = fs.readdirSync(SEITEN).filter(n => n.endsWith('.html'));
seiten.forEach(seite => {
  const inhalt = fs.readFileSync(path.join(SEITEN, seite), 'utf8');
  const quellen = [...inhalt.matchAll(/<script src="js\/([\w.-]+)"><\/script>/g)].map(t => t[1]);

  /* Fremde Skripte nur von Google, und nur die Anmeldung. Jede
     weitere Adresse hier wäre Code von außen in der eigenen Seite. */
  const fremd = [...inhalt.matchAll(/<script src="(https?:\/\/[^"]+)"/g)].map(t => t[1]);
  p(seite + ': fremde Skripte nur von Google',
    fremd.filter(u => u !== 'https://accounts.google.com/gsi/client'), []);
  const fehlend = quellen.filter(q => dateien.indexOf(q) === -1);
  p(seite + ': lädt nur vorhandene Module', fehlend, []);

  /* Ein Modul zweimal zu laden setzt seinen Zustand zurück. */
  const mehrfach = quellen.filter((q, i) => quellen.indexOf(q) !== i);
  p(seite + ': kein Modul doppelt geladen', mehrfach, []);
});

/* Die Seiten prüfen beim Start, ob ihre Module da sind. Diese Prüfung
   muss jedes Modul nennen, das sie wirklich braucht – sonst scheitert
   die Seite später an einer Stelle, die nichts damit zu tun hat. */
const SEITENCODE = { 'index.html': 'seite-uebersicht.js',
                     'geraeteakte.html': 'seite-geraeteakte.js' };
Object.keys(SEITENCODE).forEach(seite => {
  const inhalt = fs.readFileSync(path.join(JS, SEITENCODE[seite]), 'utf8');
  const geprueft = [...inhalt.matchAll(/typeof window\.(\w+) === 'undefined'/g)].map(t => t[1]);
  p(seite + ': prüft mehrere Module beim Start', geprueft.length >= 4, true);
});

/* Löschen räumt die Belege mit ab, und der Sammler dafür steht in
   belege-drive.js. Fehlt er einer Seite, löscht sie weiter – nur die
   Dateien bleiben liegen, ohne Fehlermeldung. Also: Wer app.js lädt,
   lädt auch den Sammler. */
seiten.forEach(seite => {
  const inhalt = fs.readFileSync(path.join(SEITEN, seite), 'utf8');
  if (!/src="js\/app\.js"/.test(inhalt)) return;
  p(seite + ': lädt den Belegsammler', /src="js\/belege-drive\.js"/.test(inhalt), true);
  /* Dasselbe für die Termine: Fehlt das Modul, erinnert die App an
     nichts mehr - ohne Fehler, ohne Hinweis, erst Wochen später
     merkt es jemand an einer abgelaufenen Frist. */
  p(seite + ': lädt die Erinnerungen', /src="js\/erinnerungen\.js"/.test(inhalt), true);
});

/* Die Warnung vor dem Loeschen steht im Verschluss der Seitencode-
   Dateien, wo kein Test hinkommt. Sie muss aber VOR der Frage
   stehen und nicht nach dem Klick: Wer es hinterher erfaehrt, hat
   schon geloescht und kann es nicht zuruecknehmen. Also am
   Quelltext geprueft. */
[['seite-uebersicht.js', 'alleJa'], ['seite-geraeteakte.js', 'loeschen-ja']]
  .forEach(([datei, knopf]) => {
    const quelle = fs.readFileSync(path.join(JS, datei), 'utf8');
    p(datei + ': fragt nach dem Hindernis',
      /App\.loeschHindernis/.test(quelle), true);
    p(datei + ': die Warnung steht vor dem Ja-Knopf',
      quelle.indexOf('driveWarnung()') < quelle.indexOf(knopf), true);
  });

/* Nach einer Anmeldung, die den Stand aus Drive holt, muss die
   Seite neu geladen werden - sonst steht auf einem frisch
   eingerichteten Geraet weiter "Noch kein Geraet erfasst", obwohl
   alles da ist. Fuer den Weg ueber die Rueckfrage war das geloest;
   ohne Rueckfrage fehlte es, und ohne Rueckfrage ist gerade der
   haeufigste Fall. Von aussen nicht pruefbar, also am Quelltext. */
{
  const quelle = fs.readFileSync(path.join(JS, 'seite-uebersicht.js'), 'utf8');
  const stellen = (quelle.match(/App\.nachUebernahme\(/g) || []).length;
  p('seite-uebersicht.js: zieht nach der Uebernahme nach', stellen >= 2, true);

  const anmelden = quelle.indexOf('function driveAnmeldenUndWaehlen');
  const danach = quelle.slice(anmelden, anmelden + 2500);
  p('auch auf dem Weg ueber die Anmeldung',
    /App\.nachUebernahme\(/.test(danach), true);
}

/* Der Beleg-Klick muss in der App einen anderen Weg nehmen als im
   Browser: window.open oeffnet in einer WebView nichts, und zwar
   lautlos. Von aussen nicht pruefbar, also am Quelltext. */
{
  const quelle = fs.readFileSync(path.join(JS, 'seite-geraeteakte.js'), 'utf8');
  const bruecke = quelle.indexOf('dr.belegOeffnen');
  /* Mit Klammer: Der Kommentar darueber erwaehnt window.open auch,
     und zwar genau um zu sagen, dass es hier nicht geht. */
  const fenster = quelle.indexOf('window.open(');
  p('seite-geraeteakte.js: kennt den Weg ueber die Bruecke', bruecke > 0, true);
  p('seite-geraeteakte.js: fragt erst die Bruecke',
    bruecke < fenster || fenster < 0, true);
}

/* ---------- 6. Kein Script im HTML ---------- */

/* Eine strenge Content-Security-Policy wirkt nur, wenn keine Seite
   Inline-Script braucht: mit erlaubtem 'unsafe-inline' könnte
   eingeschleustes Markup ebenso gut laufen wie der eigene Code. */
seiten.forEach(seite => {
  const inhalt = fs.readFileSync(path.join(SEITEN, seite), 'utf8');
  p(seite + ': kein Inline-Script', /<script(?![^>]*\ssrc=)/i.test(inhalt), false);
  p(seite + ': keine Inline-Eventhandler',
    /\son(?:click|change|input|load|error|submit|mouseover)\s*=/i.test(inhalt), false);
});

/* ---------- 5. Keine Spuren aus der Entwicklung ---------- */

dateien.forEach(datei => {
  const quelle = fs.readFileSync(path.join(JS, datei), 'utf8');
  const ohneText = ohneKommentare(quelle).replace(/'[^'\n]*'|"[^"\n]*"/g, "''");
  p(datei + ': kein debugger', /\bdebugger\b/.test(ohneText), false);
  /* console.log in einem Modul landet in der Konsole jedes Nutzers. */
  p(datei + ': kein console.log', /console\.log\s*\(/.test(ohneText), false);
});

console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
process.exit(fehler ? 1 : 0);
