'use strict';

/**
 * Prüft, dass der Server mit dem läuft, was im Abbild landet.
 *
 * Der Dockerfile kopiert einzelne Dateien, nicht den ganzen Ordner.
 * Eine vergessene Zeile fällt beim Bauen nicht auf: das Abbild
 * entsteht, der Container stürzt erst beim Start ab, und Cloud Run
 * meldet nur, dass die Überarbeitung nicht bereit wurde.
 *
 * Genau das ist passiert, als ki.js dazukam. Deshalb wird hier der
 * Inhalt des Abbilds nachgebaut und der Server darin wirklich
 * gestartet – kein Docker nötig, dieselbe Frage beantwortet.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const WURZEL = path.join(__dirname, '..');
let ok = 0, fehler = 0;
const p = (n, ist, soll) => {
  if (JSON.stringify(ist) === JSON.stringify(soll)) ok++;
  else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(ist) + '\n  soll: ' + JSON.stringify(soll)); }
};

/** Liest die COPY-Zeilen aus dem Dockerfile. */
function kopien() {
  const zeilen = fs.readFileSync(path.join(WURZEL, 'Dockerfile'), 'utf8').split('\n');
  return zeilen
    .map(z => /^COPY\s+(\S+)\s+(\S+)\s*$/.exec(z.trim()))
    .filter(Boolean)
    .map(m => ({ von: m[1], nach: m[2] }));
}

const liste = kopien();
p('Dockerfile kopiert etwas', liste.length > 0, true);
p('server.js wird kopiert', liste.some(k => k.von === 'server.js'), true);
p('public wird kopiert', liste.some(k => k.von === 'public'), true);

/* Was der Server lädt, muss mitkommen. */
const eigeneModule = [];
['server.js', 'ki.js', 'pro.js'].forEach(datei => {
  const voll = path.join(WURZEL, datei);
  if (!fs.existsSync(voll)) return;
  const quelle = fs.readFileSync(voll, 'utf8');
  [...quelle.matchAll(/require\(['"]\.\/([\w.-]+)['"]\)/g)].forEach(t => eigeneModule.push(t[1]));
});
const nichtKopiert = eigeneModule.filter(m => !liste.some(k => k.von === m));
p('alle eigenen Module werden kopiert', nichtKopiert, []);

/* ---------- Der eigentliche Beweis: starten ---------- */

const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'homeiq-abbild-'));
try {
  liste.forEach(k => {
    const von = path.join(WURZEL, k.von);
    if (!fs.existsSync(von)) return;
    const ziel = k.nach === './' ? path.join(ordner, path.basename(k.von))
                                 : path.join(ordner, k.nach.replace(/^\.\//, ''));
    fs.cpSync(von, ziel, { recursive: true });
  });
  p('server.js im Abbild', fs.existsSync(path.join(ordner, 'server.js')), true);

  const port = 8400 + (process.pid % 300);
  const kind = spawn(process.execPath, ['server.js'],
    { cwd: ordner, env: Object.assign({}, process.env, { PORT: String(port) }) });

  let ausgabe = '';
  kind.stdout.on('data', d => { ausgabe += d; });
  kind.stderr.on('data', d => { ausgabe += d; });

  (async () => {
    let antwort = null;
    for (let i = 0; i < 40 && !antwort; i++) {
      await new Promise(r => setTimeout(r, 100));
      if (kind.exitCode !== null) break;
      try {
        const a = await fetch('http://127.0.0.1:' + port + '/api/gesundheit');
        if (a.ok) antwort = await a.json();
      } catch (e) { /* noch nicht bereit */ }
    }

    p('Server im Abbild startet', kind.exitCode, null);
    if (kind.exitCode !== null) {
      console.log('   Ausgabe des Servers:\n   ' +
        ausgabe.split('\n').slice(0, 6).join('\n   '));
    }
    p('antwortet auf die Gesundheitsprüfung', antwort && antwort.dienst, 'homeiq');

    /* Auch die Seite muss ausgeliefert werden – public/ fehlt sonst. */
    let seite = null;
    try {
      const a = await fetch('http://127.0.0.1:' + port + '/index.html');
      seite = a.ok ? await a.text() : null;
    } catch (e) { /* bleibt null */ }
    p('liefert die Startseite', !!(seite && seite.indexOf('HomeIQ') !== -1), true);

    /* Und die ausgelagerten Seitenskripte. */
    let skript = null;
    try {
      const a = await fetch('http://127.0.0.1:' + port + '/js/seite-uebersicht.js');
      skript = a.ok ? await a.text() : null;
    } catch (e) { /* bleibt null */ }
    p('liefert den Seitencode', !!(skript && skript.length > 1000), true);

    kind.kill();
    fs.rmSync(ordner, { recursive: true, force: true });
    console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
    process.exit(fehler ? 1 : 0);
  })();
} catch (e) {
  fs.rmSync(ordner, { recursive: true, force: true });
  throw e;
}
