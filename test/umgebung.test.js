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
const NUR_BROWSER = ['app.js'];
p('nur ein Modul ohne Node-Lauf', NUR_BROWSER.length, 1);

dateien.filter(d => NUR_BROWSER.indexOf(d) === -1).forEach(datei => {
  let geladen = null;
  try { geladen = require(path.join(JS, datei)); } catch (e) { geladen = e.message; }
  p(datei + ': lädt unter Node', typeof geladen, 'object');
});

NUR_BROWSER.forEach(datei => {
  const quelle = fs.readFileSync(path.join(JS, datei), 'utf8');
  p(datei + ': setzt einen Namen am Fenster', /window\.\w+\s*=/.test(quelle), true);
});

/* ---------- 4. Was die Seiten laden, gibt es auch ---------- */

const seiten = fs.readdirSync(SEITEN).filter(n => n.endsWith('.html'));
seiten.forEach(seite => {
  const inhalt = fs.readFileSync(path.join(SEITEN, seite), 'utf8');
  const quellen = [...inhalt.matchAll(/<script src="js\/([\w.-]+)"><\/script>/g)].map(t => t[1]);
  const fehlend = quellen.filter(q => dateien.indexOf(q) === -1);
  p(seite + ': lädt nur vorhandene Module', fehlend, []);

  /* Ein Modul zweimal zu laden setzt seinen Zustand zurück. */
  const mehrfach = quellen.filter((q, i) => quellen.indexOf(q) !== i);
  p(seite + ': kein Modul doppelt geladen', mehrfach, []);
});

/* Die Seiten prüfen beim Start, ob ihre Module da sind. Diese Prüfung
   muss jedes Modul nennen, das sie wirklich braucht – sonst scheitert
   die Seite später an einer Stelle, die nichts damit zu tun hat. */
['index.html', 'geraeteakte.html'].forEach(seite => {
  const inhalt = fs.readFileSync(path.join(SEITEN, seite), 'utf8');
  const geprueft = [...inhalt.matchAll(/typeof window\.(\w+) === 'undefined'/g)].map(t => t[1]);
  p(seite + ': prüft mehrere Module beim Start', geprueft.length >= 4, true);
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
