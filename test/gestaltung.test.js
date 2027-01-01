'use strict';

/**
 * Prüft die Gestaltung selbst, nicht nur das Verhalten.
 *
 * Anlass waren zwei Fehler, die kein Verhaltenstest finden konnte:
 *
 *   1. Eine Variable wurde beim Wechsel auf die dunkle Fassung auf
 *      einen dunklen Wert umgebogen, obwohl sie als Schriftfarbe auf
 *      dunklem Grund diente. Ergebnis: unlesbar.
 *   2. Eine Klasse hieß in der gemeinsamen Datei genauso wie in einer
 *      Seite. Beide Regeln trafen denselben Knopf, das Zeichen saß
 *      schief.
 *
 * Beides ist mechanisch nachweisbar.
 */

const fs = require('fs');
const path = require('path');
const P = path.join(__dirname, '..', 'public');

let ok = 0, fehler = 0;
const p = (n, i, s) => { if (JSON.stringify(i) === JSON.stringify(s)) ok++;
  else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(i) + '\n  soll: ' + JSON.stringify(s)); } };

const css = fs.readFileSync(path.join(P, 'css', 'homeiq.css'), 'utf8');
/* Alle Seiten, nicht eine Liste: eine neu hinzugefügte Seite soll
   nicht unbemerkt an diesen Prüfungen vorbeikommen. */
const seiten = fs.readdirSync(P).filter(n => n.endsWith('.html')).sort().map(n => ({
  name: n, inhalt: fs.readFileSync(path.join(P, n), 'utf8')
}));
p('mindestens drei Seiten geprüft', seiten.length >= 3, true);

function stil(html) {
  const t = html.match(/<style>([\s\S]*?)<\/style>/);
  return t ? t[1] : '';
}

/* ---------- Farbwerte ---------- */

const marken = {};
css.replace(/--([a-z-]+):\s*(#[0-9A-Fa-f]{6});/g, (m, n, v) => { marken[n] = v; });

function leuchtkraft(hex) {
  const c = [1, 3, 5].map(i => parseInt(hex.substr(i, 2), 16) / 255)
    .map(v => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function kontrast(a, b) {
  const l1 = leuchtkraft(a), l2 = leuchtkraft(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

/* ---------- 1. Jede Schriftfarbe auf jeder Fläche ---------- */

const flaechen = ['grund', 'karte', 'erhoben'];
const schriften = ['text', 'leise', 'stumm', 'akzent', 'rot', 'gelb', 'gruen'];

schriften.forEach(s => {
  flaechen.forEach(f => {
    const wert = kontrast(marken[s], marken[f]);
    p('Kontrast ' + s + ' auf ' + f + ' (' + wert.toFixed(2) + ':1)', wert >= 4.5, true);
  });
});

/* Zustandsfarben auf ihrer eigenen getönten Fläche */
[['rot', 'rot-t'], ['gelb', 'gelb-t'], ['gruen', 'gruen-t'], ['auf-akzent', 'akzent'],
  /* Die getönte Akzentfläche trägt im Menü den gewählten Eintrag:
     Überschrift in akzent-s, Nebenzeile in leise. */
  ['akzent-s', 'akzent-t'], ['leise', 'akzent-t']]
  .forEach(([s, f]) => {
    const wert = kontrast(marken[s], marken[f]);
    p('Kontrast ' + s + ' auf ' + f + ' (' + wert.toFixed(2) + ':1)', wert >= 4.5, true);
  });

/* ---------- 2. Keine Transparenz auf Text ---------- */

/* opacity senkt den Kontrast unsichtbar – wer eine blassere Schrift
   will, nimmt eine blassere Farbe, die sich messen lässt. */
function opacityAufText(quelle) {
  const treffer = [];
  quelle.replace(/\{([^}]*)\}/g, (m, block) => {
    if (/(^|[;\s])color\s*:/.test(block) && /opacity\s*:\s*0?\.\d/.test(block)) {
      treffer.push(block.replace(/\s+/g, ' ').trim().slice(0, 70));
    }
    return m;
  });
  return treffer;
}
p('homeiq.css: keine Transparenz auf Text', opacityAufText(css), []);
seiten.forEach(s => p(s.name + ': keine Transparenz auf Text', opacityAufText(stil(s.inhalt)), []));

/* ---------- 3. Keine doppelt vergebenen Klassennamen ---------- */

/**
 * Klassenkombinationen, die als eigenständige Regel definiert werden –
 * also ".knopf" oder ".knopf.zart", nicht ".schild .ort". Nur solche
 * können sich zwischen zwei Dateien ins Gehege kommen; eingegrenzte
 * Regeln treffen nur innerhalb ihres Bereichs.
 */
function klassen(quelle) {
  const menge = new Set();
  const ohneKommentare = quelle.replace(/\/\*[\s\S]*?\*\//g, '');
  ohneKommentare.replace(/([^{}]+)\{/g, (m, kopf) => {
    kopf.split(',').forEach(sel => {
      const t = sel.trim();
      /* Die ganze Klassenkombination zählt, nicht nur die erste.
         ".knopf.rund" erweitert ".knopf", es überschreibt es nicht –
         erst ein zweites ".knopf" wäre ein Konflikt. */
      const treffer = /^((?:\.[a-zA-Z][\w-]*)+)(?::[a-z-]+(?:\([^)]*\))?)?$/.exec(t);
      if (treffer) menge.add(treffer[1].slice(1));
    });
    return m;
  });
  return menge;
}
const gemeinsam = klassen(css);
seiten.forEach(s => {
  const eigen = klassen(stil(s.inhalt));
  const doppelt = [...eigen].filter(k => gemeinsam.has(k));
  p(s.name + ': keine Klasse doppelt definiert', doppelt, []);
});

/* ---------- 4. Jede benutzte Variable ist auch definiert ---------- */

const definiert = new Set();
css.replace(/--([a-z-]+)\s*:/g, (m, n) => { definiert.add(n); return m; });

/* Eine Seite darf auch eigene Variablen haben, die nur sie
   braucht - die Funktionsleiste etwa gibt jedem Knopf seinen
   Platz in der Dreieckskette mit. Sie gehoeren nicht in die
   gemeinsame Datei. Geprueft wird deshalb gegen die gemeinsamen
   Variablen UND die der Seite selbst. */
function unbekannteMarken(quelle) {
  const eigene = new Set(definiert);
  quelle.replace(/--([a-z-]+)\s*:/g, (m, n) => { eigene.add(n); return m; });
  const fehlend = new Set();
  quelle.replace(/var\(--([a-z-]+)\)/g, (m, n) => {
    if (!eigene.has(n)) fehlend.add(n);
    return m;
  });
  return [...fehlend];
}
p('homeiq.css: alle Variablen definiert', unbekannteMarken(css), []);
seiten.forEach(s => p(s.name + ': alle Variablen definiert', unbekannteMarken(stil(s.inhalt)), []));

/* ---------- 5. Farben kommen aus Variablen, nicht aus dem Code ---------- */

/* Einzelne Ausnahmen sind in Ordnung, aber nicht dutzendweise –
   sonst zieht der nächste Farbwechsel wieder einen Rattenschwanz
   vergessener Stellen nach sich. */
function festeFarben(quelle) {
  return (quelle.match(/#[0-9A-Fa-f]{3,6}\b/g) || []).length;
}
seiten.forEach(s => {
  const n = festeFarben(stil(s.inhalt));
  p(s.name + ': höchstens 6 feste Farbwerte (' + n + ')', n <= 6, true);
});

/* ---------- 6. Die gemeinsame Datei ist eingebunden ---------- */

seiten.forEach(s => {
  p(s.name + ': homeiq.css eingebunden',
    /<link rel="stylesheet" href="css\/homeiq\.css">/.test(s.inhalt), true);
});

/* ---------- 7. Schriftgrößen bleiben lesbar ---------- */

function zuKlein(quelle) {
  const klein = [];
  quelle.replace(/font-size:\s*([\d.]+)px/g, (m, v) => {
    if (parseFloat(v) < 11) klein.push(v + 'px');
    return m;
  });
  return klein;
}
p('homeiq.css: nichts unter 11px', zuKlein(css), []);
seiten.forEach(s => p(s.name + ': nichts unter 11px', zuKlein(stil(s.inhalt)), []));

/* ---------- 8. Mobile Ränder ---------- */

/* Ohne viewport-fit=cover liefert env(safe-area-inset-*) überall 0,
   und die Polsterung, die die Kerbe freihalten soll, ist wirkungslos. */
seiten.forEach(s => {
  p(s.name + ': viewport-fit=cover gesetzt',
    /<meta name="viewport"[^>]*viewport-fit=cover/.test(s.inhalt), true);
});
['safe-area-inset-top', 'safe-area-inset-bottom', 'safe-area-inset-left', 'safe-area-inset-right']
  .forEach(k => p('homeiq.css nutzt ' + k, css.indexOf(k) !== -1, true));

/* Der untere Abstand gehört an den Inhalt. Am Body erzeugt er einen
   Streifen unter der Seite statt Luft über dem Wischbalken. */
p('kein unterer Rand am Body',
  /body\s*\{[^}]*padding-bottom/.test(css), false);

/* ---------- 9. Marke ---------- */

seiten.forEach(s => {
  /* Der Seitencode liegt seit der Content-Security-Policy neben der
     Seite, also wird dort mitgesucht. */
  const codeDatei = { 'index.html': 'seite-uebersicht.js',
                      'geraeteakte.html': 'seite-geraeteakte.js',
                      'recht.html': 'seite-recht.js',
                      'konto-loeschen.html': 'konto-loeschen.js' }[s.name];
  const code = codeDatei && fs.existsSync(path.join(P, 'js', codeDatei))
    ? fs.readFileSync(path.join(P, 'js', codeDatei), 'utf8') : '';
  p(s.name + ': Marke im Kopf',
    /Menue\.kopfHtml|schalenkopf/.test(s.inhalt + code), true);
  p(s.name + ': Symbol eingebunden',
    /<link rel="icon" href="img\/logo\.svg"/.test(s.inhalt), true);
});
p('Logo-Datei vorhanden', fs.existsSync(path.join(P, 'img', 'logo.svg')), true);
p('Kachel fürs Startbild vorhanden', fs.existsSync(path.join(P, 'img', 'app-icon.svg')), true);

/* Tippziele: alles, was im Menü angefasst wird, muss groß genug sein.
   36px ist die untere Grenze, die sich mit dem Daumen noch trifft. */
const kleineZiele = [];
css.replace(/\.(kopf-knopf|menue-zu|mp-wahl)\s*\{([^}]*)\}/g, (m, name, block) => {
  const h = /(?:^|[;\s])(?:min-)?height:\s*([\d.]+)px/.exec(block);
  if (!h || parseFloat(h[1]) < 36) kleineZiele.push(name);
  return m;
});
p('Tippziele mindestens 36px', kleineZiele, []);

/* Das Plus im Kopf ist bewusst klein. Seine Fläche wird über ein
   unsichtbares ::after vergrößert – ohne das wäre es ein 26px-Ziel. */
/* Der gewählte Eintrag steht auf getöntem Grund. Die Nebenzeile darf
   dort nicht bei --stumm bleiben: das sind nur 4,18:1. */
p('gewählter Eintrag hellt die Nebenzeile auf',
  /\.mp > button\.an small\s*\{\s*color:\s*var\(--leise\)/.test(css), true);

p('Plus im Kopf hat eine vergrößerte Fläche',
  /\.kopf \.ortplus::after\s*\{[^}]*inset:\s*-\d/.test(css), true);

/* ---------- 10. Symbole ---------- */

const IMG = path.join(P, 'img');
const pngs = ['favicon-16', 'favicon-32', 'icon-48', 'icon-72', 'icon-96',
              'icon-144', 'icon-192', 'icon-512', 'icon-maskable-512',
              'apple-touch-180', 'wortmarke'];
pngs.forEach(n => p('PNG vorhanden: ' + n, fs.existsSync(path.join(IMG, n + '.png')), true));

/* Ein PNG mit 0 Bytes ist schlimmer als keines: der Reiter bleibt
   leer und niemand merkt warum. */
const leerePngs = pngs.filter(n => {
  const d = path.join(IMG, n + '.png');
  return fs.existsSync(d) && fs.statSync(d).size < 200;
});
p('kein leeres PNG', leerePngs, []);

/* Die ersten acht Bytes jeder PNG-Datei sind festgelegt. */
const keinePngs = pngs.filter(n => {
  const d = path.join(IMG, n + '.png');
  if (!fs.existsSync(d)) return false;
  const kopf = fs.readFileSync(d).subarray(0, 8);
  return kopf.toString('hex') !== '89504e470d0a1a0a';
});
p('alle PNG-Dateien sind wirklich PNG', keinePngs, []);

/* ---------- 11. Manifest ---------- */

const manifestPfad = path.join(P, 'manifest.webmanifest');
p('Manifest vorhanden', fs.existsSync(manifestPfad), true);
let manifest = null;
try { manifest = JSON.parse(fs.readFileSync(manifestPfad, 'utf8')); } catch (e) { manifest = null; }
p('Manifest ist gültiges JSON', manifest !== null, true);

if (manifest) {
  ['name', 'short_name', 'start_url', 'display', 'theme_color', 'background_color', 'icons']
    .forEach(f => p('Manifest hat ' + f, Object.prototype.hasOwnProperty.call(manifest, f), true));

  /* Ein Eintrag, der ins Leere zeigt, fällt erst beim Installieren auf. */
  const fehlendeSymbole = manifest.icons
    .map(i => i.src).filter(src => !fs.existsSync(path.join(P, src)));
  p('alle Manifest-Symbole existieren', fehlendeSymbole, []);

  /* Android braucht ein maskierbares Symbol, sonst klebt das Zeichen
     in einem weißen Kasten auf dem Startbildschirm. */
  p('maskierbares Symbol dabei',
    manifest.icons.some(i => (i.purpose || '').indexOf('maskable') !== -1), true);
  p('192 und 512 dabei',
    ['192x192', '512x512'].every(g => manifest.icons.some(i => i.sizes === g)), true);
  p('Manifest-Farbe ist die Grundfläche', manifest.theme_color, marken['grund']);
}

seiten.forEach(s => {
  p(s.name + ': Manifest verlinkt',
    /<link rel="manifest" href="manifest\.webmanifest">/.test(s.inhalt), true);
  p(s.name + ': theme-color gesetzt',
    /<meta name="theme-color" content="#0F1419">/.test(s.inhalt), true);
  p(s.name + ': Apple-Symbol verlinkt',
    /<link rel="apple-touch-icon"/.test(s.inhalt), true);
});

/* ---------- 12. Das Zeichen steht an vier Stellen gleich ---------- */

/* logo.svg, app-icon.svg, der Inline-Aufbau im Menü und das Werkzeug,
   das die PNGs erzeugt. Läuft eines davon weg, zeigt die App ein
   anderes Zeichen als der Startbildschirm. */
function pfade(quelle) {
  /* Das Leerzeichen vor dem d ist wichtig: ohne es trifft die Suche
     auch das d in id=". */
  return (quelle.match(/\sd="(M[^"]+)"/g) || [])
    .map(t => t.replace(/^\sd="|"$/g, '').replace(/\s+/g, ' ').trim());
}
const ausLogo = pfade(fs.readFileSync(path.join(IMG, 'logo.svg'), 'utf8'));
const ausKachel = pfade(fs.readFileSync(path.join(IMG, 'app-icon.svg'), 'utf8'));
/* Nur aus zeichenSvg(): weiter unten steht noch das Zeichen für den
   Menüknopf, das mit der Marke nichts zu tun hat. */
const menueQuelle = fs.readFileSync(path.join(P, 'js', 'menue.js'), 'utf8');
const nurZeichen = /function zeichenSvg\(\)[\s\S]*?\n}/.exec(menueQuelle);
p('zeichenSvg gefunden', !!nurZeichen, true);
const ausMenue = pfade(nurZeichen ? nurZeichen[0] : '');
const werkzeug = fs.readFileSync(path.join(__dirname, '..', 'tools', 'symbole-bauen.js'), 'utf8');
const ausWerkzeug = (werkzeug.match(/'(M[^']+)'/g) || []).map(t => t.slice(1, -1).replace(/\s+/g, ' ').trim());

p('logo.svg hat fünf Pfade', ausLogo.length, 5);
p('app-icon.svg gleich wie logo.svg', ausKachel, ausLogo);
p('Menü zeichnet dasselbe', ausMenue, ausLogo);
p('Werkzeug erzeugt dasselbe', ausWerkzeug, ausLogo);

/* ---------- Die Rechtsseite traegt keine Luecken mehr ---------- */

/* Sie muss der Markenpruefung von Google standhalten und ist die
   Seite, auf die der Zustimmungsbildschirm verweist. Eine Fassung
   mit sichtbaren Platzhaltern darf nicht versehentlich live gehen. */
{
  const recht = fs.readFileSync(
    path.join(__dirname, '..', 'public', 'recht.html'), 'utf8');
  p('keine Platzhalter', /class="luecke"/.test(recht), false);
  p('kein Warnkasten mehr', /warnkasten/.test(recht), false);
  p('kein "ergaenzen" uebrig', /ergänzen<\/span>|ergänzen"/.test(recht), false);

  /* Die drei Teile, die Google und das Gesetz erwarten. */
  p('Datenschutz da', /id="datenschutz"/.test(recht), true);
  p('Nutzungsbedingungen da', /id="nutzung"/.test(recht), true);
  p('Impressum da', /id="impressum"/.test(recht), true);

  /* Inhalte, ohne die die Seite ihren Zweck verfehlt. */
  p('Verantwortlicher benannt', /Brandl IT-Service/.test(recht), true);
  p('Anschrift da', /84435 Lengdorf/.test(recht), true);
  p('Kontakt da', /mailto:/.test(recht), true);
  p('Aufsichtsbehoerde genannt', /Landesamt für\s+Datenschutzaufsicht/.test(recht), true);
  p('Scope benannt', /drive\.file/.test(recht), true);
  /* Der Loeschweg muss den Eintrag nennen, den es wirklich gibt.
     "Daten zuruecksetzen" stand hier und existierte nie. */
  p('Loeschweg stimmt', /Konto löschen/.test(recht), true);
  p('kein erfundener Eintrag', /Daten zurücksetzen/.test(recht), false);
  p('Loeschseite verlinkt', /konto-loeschen\.html/.test(recht), true);
  p('KI-Verarbeitung benannt', /Vertex AI/.test(recht), true);
  /* Die KI haengt an der Anmeldung - das muss dastehen, sonst
     verspricht die Erklaerung mehr Anonymitaet als die App bietet. */
  p('Anmeldepflicht der KI benannt',
    /KI-Funktionen setzen eine Anmeldung/.test(recht), true);
  /* Was HomeIQ nicht tut, darf auch nicht drinstehen - abgeschrieben
     aus VehicleIQ waere genau das passiert. */
  p('keine Werbung behauptet', /AdMob/.test(recht), false);
  p('kein OBD behauptet', /OBD/.test(recht), false);
  p('kein Kauf behauptet, den es nicht gibt', /noch nicht/.test(
    (recht.match(/Kaufen lässt sich Pro[^.]*\./) || [''])[0]), true);
  /* Seit dem 30.12.2026 liegt mit Pro etwas auf dem Server. */
  p('Pro-Eintrag beschrieben', /HomeIQ Pro: Eintrag auf unserem Server/.test(recht), true);
  p('E-Mail genannt', /E-Mail-Adresse deines Google-Kontos/.test(recht), true);
  p('Ort genannt', /Firestore\) in Belgien/.test(recht), true);
  p('nicht mehr "liegt nichts"', /liegt nichts, was zu löschen/.test(recht), false);
  p('alle vier KI-Funktionen genannt', ['Rechnung scannen:', 'Typenschild lesen:',
    'Handbuch suchen:', 'KI-Hilfe bei Störungen:'].every(x => recht.indexOf(x) !== -1), true);
}

/* ---------- Die Wolke hat eine Grundgroesse ---------- */

/* Ohne sie fuellt das SVG seinen Platz aus, sobald irgendwo die
   genauere Regel fehlt oder das Stylesheet veraltet ist. */
{
  const css = fs.readFileSync(
    path.join(__dirname, '..', 'public', 'css', 'homeiq.css'), 'utf8');
  p('Grundregel fuer .wolke vorhanden',
    /^\.wolke\s*\{[^}]*width:/m.test(css), true);
}

/* ---------- Eine offene Wahl wird immer gezeigt ---------- */

/* Der Schalter bekam die offene Wahl zurueck und schrieb nur einen
   Satz darueber, statt sie anzuzeigen - ein Rest aus einem frueheren
   Entwurf, in dem der Dialog in der Geraeteakte lag. Das Ergebnis
   war ein Schalter, der nichts tat. Wer kuenftig auf
   entscheidungNoetig reagiert, muss den Dialog oeffnen. */
{
  const quelle = fs.readFileSync(
    path.join(__dirname, '..', 'public', 'js', 'seite-uebersicht.js'), 'utf8');
  const zeilen = quelle.split('\n');
  let stellen = 0, ohneDialog = [];
  zeilen.forEach((z, i) => {
    if (z.indexOf('entscheidungNoetig') === -1) return;
    if (z.trim().startsWith('*') || z.trim().startsWith('/*')) return;
    stellen++;
    const umfeld = zeilen.slice(i, i + 5).join('\n');
    if (umfeld.indexOf('driveWahlZeigen') === -1) ohneDialog.push(i + 1);
  });
  p('es gibt solche Stellen', stellen > 0, true);
  p('jede oeffnet den Dialog', ohneDialog, []);
  p('kein Verweis auf die Geraeteakte mehr',
    /Auswahl triffst du in der Geräteakte/.test(quelle), false);
}

/* ---------- Die Konto-Loesch-Seite ---------- */

/* Google Play verlangt fuer Apps mit Anmeldung einen Weg, Daten zu
   loeschen. VehicleIQ hat so eine Seite; HomeIQ bisher nicht. */
{
  const seite = fs.readFileSync(
    path.join(__dirname, '..', 'public', 'konto-loeschen.html'), 'utf8');
  p('Seite da', seite.length > 500, true);
  p('CSP gesetzt', /Content-Security-Policy/.test(seite), true);
  /* Kein Skript im Dokument: script-src 'self' laesst nur Dateien zu. */
  p('kein eingebettetes Skript',
    /<script(?![^>]*src=)[^>]*>[\s\S]*?[a-zA-Z]/.test(
      seite.replace(/<style[\s\S]*?<\/style>/g, '')), false);
  p('Modul eingebunden', /js\/konto-loeschen\.js/.test(seite), true);
  p('Papierkorb erklaert', /Papierkorb/.test(seite), true);
  p('30 Tage genannt', /30 Tage/.test(seite), true);
  p('sagt, was es NICHT anfasst', /nur\s+Dateien, die es selbst angelegt/.test(seite), true);
  /* "Dort liegt nichts" stand hier bis zum 30.12.2026 - und stimmte
     mit dem ersten Pro-Eintrag nicht mehr. */
  p('behauptet nicht mehr, der Server sei leer', /Dort liegt nichts/.test(seite), false);
  p('Serverlage benannt', /Auf unserem Server/.test(seite)
    && /Pro-Status/.test(seite), true);
  p('zwei getrennte Knöpfe', /id="loeschen"/.test(seite) && /id="serverloeschen"/.test(seite), true);
  p('laufendes Pro bleibt, und die Seite sagt es', /Solange Pro läuft, bleibt dieser Eintrag/.test(seite), true);
  p('Serveradresse geladen', /js\/server-adresse\.js/.test(seite), true);
}


/* ---- Der eigene Server in der Sicherheitsrichtlinie ---- */
/* In der App kommt die Oberflaeche aus der APK, nicht vom Server:
   'self' ist dort appassets.androidplatform.net. Ohne diesen
   Eintrag blockiert die Richtlinie jede Anfrage an den eigenen
   Server - die KI-Funktionen fehlen dann in der App, ohne dass
   irgendwo ein Fehler steht. Nur die beiden Seiten, die fragen. */
['index.html', 'geraeteakte.html'].forEach((name) => {
  const inhalt = fs.readFileSync(
    path.join(__dirname, '..', 'public', name), 'utf8');
  p(name + ': der eigene Server darf angefragt werden',
    /connect-src[^;]*homeiq-258276716536\.europe-west1\.run\.app/.test(inhalt), true);
});

/* ---- Die Funktionsleiste haelt denselben Seitenrand wie der Inhalt ---- */
/* Sie stand bei 12 px, .huelle bei 18 - beidseitig 6 px weiter
   aussen als jede Karte darueber. Sie sah breiter aus, weil sie
   es war. */
{
  const basis = fs.readFileSync(path.join(__dirname, '..',
    'public', 'css', 'homeiq.css'), 'utf8');
  const akte = fs.readFileSync(path.join(__dirname, '..',
    'public', 'geraeteakte.html'), 'utf8');
  const huelle = (basis.match(/\.huelle \{[^}]*padding: 0 (\d+)px/) || [])[1];
  const leiste = (akte.match(/\.funktionsleiste \{[^}]*padding: 8px (\d+)px/) || [])[1];
  p('Leiste und Inhalt haben denselben Seitenrand', leiste, huelle);
}

/* ---- Die fuenf Knoepfe passen bei jeder Schriftgroesse ---- */
/* Am 29.12.2026 stand "Brennstoff" halb neben dem Bildschirm.
   Fuenf gleich breite Spalten gaben jedem Wort auf einem
   360-px-Telefon 60,4 px; "Brennstoff" braucht 66,2.

   Die Loesung ist eine Kette ineinandergreifender Dreiecke:
   Fuenf davon belegen nur drei Grundseiten statt fuenf, weil
   jedes in der Luecke seiner Nachbarn sitzt. Dadurch hat ein
   Wort selbst auf 320 px noch 76,7 px. Sechs Spalten, jeder
   Knopf ueber zwei davon, jeder eine Spalte nach dem
   Vorgaenger. */
{
  const akte = fs.readFileSync(path.join(__dirname, '..',
    'public', 'geraeteakte.html'), 'utf8');
  p('sechs Spalten fuer fuenf Knoepfe',
    /grid-template-columns: repeat\(6, 1fr\)/.test(akte), true);
  p('jeder Knopf ueber zwei davon',
    /grid-column: var\(--platz\) \/ span 2/.test(akte), true);
  p('Spitze nach oben zugeschnitten',
    /\.leistenknopf\.aufwaerts \{[^}]*clip-path: polygon/.test(akte), true);
  p('Spitze nach unten zugeschnitten',
    /\.leistenknopf\.abwaerts \{[^}]*clip-path: polygon/.test(akte), true);

  const js = fs.readFileSync(path.join(__dirname, '..',
    'public', 'js', 'seite-geraeteakte.js'), 'utf8');
  p('die Knoepfe wechseln sich ab',
    /nr % 2 \? 'abwaerts' : 'aufwaerts'/.test(js), true);
  p('und kennen ihren Platz', /--platz:' \+ \(nr \+ 1\)/.test(js), true);

  /* Das Wort muss dicht an seiner Grundseite stehen, denn dort
     ist das Dreieck am breitesten. In column-reverse laeuft die
     Achse von unten nach oben: flex-end packt nach oben, an die
     Grundseite. Mit flex-start sass das Wort bei 320 px 21 px
     von der Grundseite entfernt, wo nur noch 61 px Platz sind -
     zu wenig fuer "Störungen" mit 59,6 px. */
  p('das Wort sitzt an seiner Grundseite',
    /\.leistenknopf\.abwaerts \{[^}]*justify-content: flex-end/.test(akte), true);
}

/* ---- Speichern zeigt sofort, dass es laeuft ---- */
/* Ein Geraet mit drei Aufnahmen braucht spuerbar Zeit: Jedes Bild
   wird erst verkleinert und dann einzeln hochgeladen. Vorher
   passierte in dieser Zeit sichtbar nichts, und wer das nicht
   wusste, drueckte ein zweites Mal. Der Fortschritt haengt an
   Zustand und Zeitpunkt, die kein Klicktest erreicht - darum
   prueft diese Regel die Reihenfolge im Quelltext. */
{
  const akte = fs.readFileSync(path.join(__dirname, '..',
    'public', 'js', 'seite-geraeteakte.js'), 'utf8');
  p('es gibt einen Fortschrittsbalken',
    /function speicherBalken\(\)/.test(akte), true);
  p('und er steht in der Seite',
    /speicherBalken\(\) \+/.test(akte), true);

  const i = akte.indexOf('var erstes = neu && geraete.length === 1;');
  const stueck = akte.slice(i, i + 1800);
  const gezeichnet = stueck.indexOf('zeichnen();');
  const gearbeitet = stueck.indexOf('anlegeFotosAblegen(');
  p('gezeichnet wird vor der Arbeit',
    gezeichnet > -1 && gearbeitet > -1 && gezeichnet < gearbeitet, true);
  p('und der Balken wird danach geloescht',
    /speicherStand = null;/.test(stueck), true);

  const seite = fs.readFileSync(path.join(__dirname, '..',
    'public', 'geraeteakte.html'), 'utf8');
  p('mit eigener Gestaltung', /\.speichertbalken \{/.test(seite), true);
}

/* ---- Der Weg hinein steht oben, nicht unter der Liste ---- */
/* Vorher ein rundes Plus unter den Dokumenten, daneben der Satz
   "Beleg hinzufuegen" als eigener Text: zwei Dinge fuer eine
   Handlung, und bei vier Eintraegen ausserhalb des Bildschirms -
   genau dann, wenn man sie braucht. */
{
  const js = fs.readFileSync(path.join(__dirname, '..',
    'public', 'js', 'seite-geraeteakte.js'), 'utf8');
  p('ein Knopf mit Plus und Wort darin',
    /class="knopf plusknopf"/.test(js), true);
  /* In der vollen Akzentfarbe: Das ist die Handlung, für die der
     Abschnitt da ist. */
  p('und nicht in der zarten Fassung',
    /class="knopf zart plusknopf"/.test(js), false);
  p('kein rundes Plus mehr', /knopf rund/.test(js), false);
  p('und kein eigener Hinweistext', /plushinweis/.test(js), false);
  p('er steht in der Kopfzeile',
    /dokkopfzeile[\s\S]{0,200}belegPlus\('rechnung'\)/.test(js), true);

  const akte = fs.readFileSync(path.join(__dirname, '..',
    'public', 'geraeteakte.html'), 'utf8');
  p('die Kopfzeile stellt ihn nach rechts',
    /\.dokkopfzeile \{[^}]*justify-content: space-between/.test(akte), true);
  p('und die verwaisten Regeln sind weg',
    /\.plushinweis \{|\.knopf\.rund \{/.test(akte), false);
}

/* ---- Unter der Leiste bleibt genau so viel Platz, wie sie braucht ---- */
/* Bis zum 29.12.2026 stand dafuer eine feste Zahl: 56 px. Dann
   wurde die Leiste zur Dreieckskette und 88 px hoch, die Zahl
   blieb stehen, und die letzte Zeile der Fussnote lag dahinter.
   Eine Zahl, die jemand bei jeder Aenderung nachziehen muss, ist
   eine Zahl, die irgendwann falsch ist. */
{
  const basis = fs.readFileSync(path.join(__dirname, '..',
    'public', 'css', 'homeiq.css'), 'utf8');
  p('das Polster kommt aus einer Variablen',
    /padding-bottom: var\(--inhaltsluft/.test(basis), true);
  p('mit Rueckfallwert fuer Seiten ohne Leiste',
    /var\(--inhaltsluft, calc\(/.test(basis), true);

  const akte = fs.readFileSync(path.join(__dirname, '..',
    'public', 'geraeteakte.html'), 'utf8');
  p('die Akte leitet sie aus der Leistenhoehe ab',
    /--inhaltsluft: calc\(var\(--leistenhoehe\)/.test(akte), true);

  const js = fs.readFileSync(path.join(__dirname, '..',
    'public', 'js', 'seite-geraeteakte.js'), 'utf8');
  p('und die Hoehe wird gemessen, nicht geraten',
    /function leistenhoeheMerken\(\)/.test(js), true);
  p('bei jedem Zeichnen', /leistenhoeheMerken\(\);/.test(js), true);
}

/* ---- Verstecktes bleibt versteckt ---- */
/* Am 29.12.2026 war ".versteckt" wirkungslos, sobald das Feld in
   einem Abschnitt stand: ".feld input" ist spezifischer und setzt
   width: 100%. Die versteckten Dateifelder waren so breit wie die
   Seite und standen 54 px ueber den rechten Rand hinaus - die
   ganze Seite liess sich seitlich schieben, und jede feste Leiste
   richtete sich nach dieser zu breiten Flaeche statt nach dem
   Bildschirm. Nachgemessen: Feld im Abschnitt 500 px statt 1 px,
   Scrollbreite 554 bei 500 px Sicht. */
{
  const akte = fs.readFileSync(path.join(__dirname, '..',
    'public', 'geraeteakte.html'), 'utf8');
  const regel = (akte.match(/\.versteckt \{[^}]*\}/) || [''])[0];
  p('es gibt die Regel', regel !== '', true);
  ['position', 'width', 'height', 'max-width'].forEach(function (eig) {
    p(eig + ' ist unueberschreibbar',
      new RegExp(eig + ':[^;]*!important').test(regel), true);
  });
  p('und sie bleibt bei 1px', /width: 1px !important/.test(regel), true);
}

/* ---- Handlungen zeigt nur die angetippte Zeile ---- */
/* "öffnen" und "löschen" standen an jeder Zeile - bei vier
   Dokumenten achtmal, obwohl Löschen die seltenste Handlung von
   allen ist. Und alle Zeilen sahen gleich aus: Wer den Kaufbeleg
   suchte, musste jeden Titel lesen, weil das Auge keinen Halt
   fand. */
{
  const js = fs.readFileSync(path.join(__dirname, '..',
    'public', 'js', 'seite-geraeteakte.js'), 'utf8');
  p('jede Zeile ist ein Griff', /class="dokgriff" data-dok-auf=/.test(js), true);
  p('mit einem Symbol je Art', /function dokBild\(typ\)/.test(js), true);
  p('und sagt, ob sie offen ist', /aria-expanded="/.test(js), true);

  const akte = fs.readFileSync(path.join(__dirname, '..',
    'public', 'geraeteakte.html'), 'utf8');
  /* Die Flaeche der offenen Zeile legt sich nach aussen: Mit
     einfachem padding sprang der Titel beim Oeffnen nach rechts. */
  p('die offene Zeile springt nicht',
    /\.dokzeile\.auf \{[^}]*margin: 2px -10px/.test(akte), true);
  /* Die toten Farbplaketten sind weg - sie erzeugt niemand mehr. */
  p('keine Farbplaketten mehr', /\.marke \{/.test(akte), false);
}

/* ---- Das Handbuch hat dieselbe Form wie die Dokumente ---- */
/* Vorher standen hier bis zu fuenf Dinge in einer Kette, durch
   Mittelpunkte getrennt: ein Link nach draussen, ein
   Bearbeitungsfeld, ein Dateiknopf, eine Suche. Durch die Punkte
   sahen sie alle gleich aus, obwohl sie Verschiedenes tun - und
   leere Teile erzeugten Trenner ohne Inhalt ("· ·"). */
{
  const js = fs.readFileSync(path.join(__dirname, '..',
    'public', 'js', 'seite-geraeteakte.js'), 'utf8');
  const i = js.indexOf('function handbuchZelle()');
  const zelle = js.slice(i, js.indexOf('\n  }', i));
  p('keine Kette aus Mittelpunkten mehr', /join\(' · '\)/.test(zelle), false);
  p('sondern die Form der Dokumentzeile',
    /class="dokzeile handbuchzeile"/.test(zelle), true);
  p('mit einem Satz, woran man ist', /class="doktitel"/.test(zelle), true);
  p('und den Handlungen beisammen', /class="zeilenknoepfe"/.test(zelle), true);
}

/* ---- Der Weg aus dem Betrachter liegt links ---- */
/* Die drei Kacheln der Übersicht schoben auf Telefonen unter 368 px
   die Seite in die Breite. Gemessen in Chrome: Mit diesen Werten
   passt es bis 320 px. */
{
  const seite = seiten.filter(s => s.name === 'index.html')[0].inhalt;
  const schmal = (seite.match(/@media \(max-width: 379px\) \{[\s\S]*?\n  \}/) || [''])[0];
  p('Kacheln werden auf schmalen Telefonen enger',
    [/\.bilanz div \{ padding: 14px 8px; \}/.test(schmal),
      /\.bilanz span \{ font-size: 11px;/.test(schmal)], [true, true]);
}

/* In der Geräteakte lag die Funktionsleiste über den Menüfenstern;
   deren untere Knöpfe ließen sich nicht antippen. */
{
  const ebene = (text, regel) => Number((text.match(new RegExp(regel + '[^}]*z-index: (\\d+)')) || [])[1]);
  const akte = seiten.filter(s => s.name === 'geraeteakte.html')[0].inhalt;
  const leiste = ebene(akte, '\\n  \\.funktionsleiste \\{');
  p('Leiste gefunden', leiste > 0, true);
  p('Menüfenster liegen über der Leiste', ebene(css, '\\n\\.menue \\{') > leiste, true);
}

/* Die Sicherung als Datei enthält die Belege; das Menü behauptete
   lange das Gegenteil. */
{
  const I = require('../public/js/i18n.js');
  const texte = ['de', 'en'].map(s => { I.setze(s); return I.t('menue.alsDatei.hilfe'); });
  I.setze('de');
  p('Menü sagt, dass Belege mitkommen', texte.map(t => /mit den Belegen|including the receipts/.test(t)), [true, true]);
}

/* Rechts aussen war "Schliessen" auf dem Telefon angeschnitten:
   Ist die Seite hineingezoomt, wird die Leiste fuer die breitere
   Layoutflaeche gebaut, und was rechts klebt, liegt neben dem
   Bildschirm. Links beginnt die Leiste immer sichtbar.
   Der Betrachter wird von Hand in den Baum gehaengt und von
   keinem Klicktest erreicht, darum prueft diese Regel die
   Reihenfolge im Quelltext. */
{
  const akte = fs.readFileSync(path.join(__dirname, '..',
    'public', 'js', 'seite-geraeteakte.js'), 'utf8');
  const i = akte.indexOf('betrachterkopf');
  const stueck = akte.slice(i, i + 700);
  const knopf = stueck.indexOf('data-schau-zu');
  const titel = stueck.indexOf('betrachtertitel');
  p('Betrachter: Schliessen steht vor dem Dateinamen',
    knopf > -1 && titel > -1 && knopf < titel, true);

  const seite = fs.readFileSync(path.join(__dirname, '..',
    'public', 'geraeteakte.html'), 'utf8');
  p('und der Knopf gibt seine Breite nicht her',
    /\.betrachterkopf \.knopf \{ flex: 0 0 auto; \}/.test(seite), true);
}

/* Loeschknoepfe: Unter "Dokumente" war das "Ja" der Rueckfrage
   unterstrichener Text von 18 mal 17 Pixeln. */
{
  const seite = stil(seiten.filter(s => s.name === 'geraeteakte.html')[0].inhalt);
  const regel = (wahl) => { const i = seite.indexOf(wahl); return i < 0 ? '' : seite.slice(seite.indexOf('{', i) + 1, seite.indexOf('}', i)); };
  const hoch = (text) => Number((text.match(/min-height: (\d+)px/) || [])[1] || 0) >= 44;
  p('Loeschen und Rueckfrage sind mindestens 44 px hoch',
    ['.knopf[data-loeschen-frage],', '.loeschtext', '.loeschfrage .knopf,', '.doktun .knopf,', '.seitenliste .knopf', '.wegknopf'].map(w => hoch(regel(w))),
    [true, true, true, true, true, true]);
  p('unter Dokumenten nicht wieder als Kleintext', /\.doktun [^{}]*\{[^}]*font-size: 1[0-3]/.test(seite), false);
  p('zwischen Ja und Abbrechen liegt Abstand', /gap: 8px 12px/.test(regel('.loeschfrage {')), true);
  p('die Frage steht in eigener Zeile', /flex: 1 1 100%/.test(regel('.loeschtext')), true);
  p('der Warnkasten faerbt nicht auf den Knopf ab', /border: 0/.test(regel('.loeschfrage .knopf.gefahr')), true);
  p('Abbrechen erbt nicht den Abstand des Ruecklinks', /margin: 0/.test(regel('.wegknopf.zurueck')), true);
}

console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
process.exit(fehler ? 1 : 0);
