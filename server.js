/**
 * HomeIQ – Server
 * ------------------------------------------------------------------
 * Liefert public/ aus und stellt die Endpunkte bereit, die nicht im
 * Browser laufen dürfen: alles, wofür ein Schlüssel nötig ist.
 *
 * Läuft als Container auf Cloud Run. Der Port kommt aus der Umgebung,
 * Cloud Run setzt PORT – ein fest verdrahteter Port führt dort dazu,
 * dass der Dienst nie als bereit gilt.
 *
 * Geheimnisse stehen ausschließlich in Umgebungsvariablen, nie im
 * Quelltext und nie in public/.
 */

'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const KI = require('./ki.js');
const Pro = require('./pro.js');

const WURZEL = path.join(__dirname, 'public');
/* Aus, solange PRO_AN nicht gesetzt ist. Dann läuft alles wie vorher. */
const pro = Pro.erzeuge({ antworte: antwortJson });
const ki = KI.erzeuge({ pro: pro });
const PORT = Number(process.env.PORT) || 8080;

const TYPEN = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
};

/* ================================================================
 * Schutzkopfzeilen
 * ================================================================ */

/**
 * Was die Seite laden und tun darf.
 *
 * Das ist die zweite Verteidigungslinie. Die erste ist, dass alles
 * maskiert wird, was in die Seite geschrieben wird. Hält die einmal
 * nicht, sorgt diese Zeile dafür, dass eingeschleustes Script gar
 * nicht erst läuft: `script-src 'self'` erlaubt nur Dateien von
 * diesem Server, kein Inline-Script und kein eval.
 *
 * Deshalb liegt der Code jeder Seite in einer eigenen Datei. Mit
 * 'unsafe-inline' wäre die ganze Zeile wirkungslos – dann liefe
 * eingeschleustes <script> genauso wie das eigene.
 *
 * Im Einzelnen:
 *   default-src 'self'   alles andere nur von hier
 *   script-src           dazu Google Identity Services für die
 *                        Drive-Anmeldung
 *   connect-src          wohin die Seite Anfragen schicken darf:
 *                        der eigene Server, Google für Anmeldung
 *                        und Drive. Sonst nichts – ein
 *                        eingeschleustes Script könnte die Daten
 *                        nirgendwohin senden
 *   img-src data: blob:  die gescannte Rechnung wird als data:-URL
 *                        angezeigt, Belege aus IndexedDB als blob:
 *   style-src unsafe-inline  die Fristbalken setzen ihre Breite als
 *                        style-Attribut. Inline-CSS kann keinen Code
 *                        ausführen; das ist die kleinere Lockerung
 *   object-src 'none'    keine Plugins
 *   base-uri 'none'      niemand kann die Basis-Adresse verbiegen
 *                        und damit alle relativen Pfade umlenken
 *   form-action 'none'   es gibt kein Formular, das absendet
 *   frame-ancestors      niemand darf die App in einen Rahmen
 *                        stecken und Klicks abfangen
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' https://accounts.google.com https://apis.google.com",
  "connect-src 'self' https://oauth2.googleapis.com https://www.googleapis.com " +
    "https://accounts.google.com",
  "img-src 'self' data: blob:",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "media-src 'self' blob:",
  "frame-src https://accounts.google.com",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'"
].join('; ');

const SCHUTZ = {
  'Content-Security-Policy': CSP,
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  /* Für Browser, die frame-ancestors noch nicht kennen. */
  'X-Frame-Options': 'DENY',
  /* Die App braucht nichts davon. Was nicht erlaubt ist, kann auch
     nicht versehentlich erfragt werden. */
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  /* Hier steht mit Absicht KEINE Cross-Origin-Opener-Policy.
     Weder 'same-origin' noch 'same-origin-allow-popups'.

     Die Anmeldung bei Google laeuft in einem Popup. Googles Skript
     beobachtet dessen window.closed, um zu merken, ob der Mensch
     abgebrochen hat. Jede COOP-Angabe laesst Chrome diesen Zugriff
     melden - "policy would block the window.closed call" - und der
     stille Versuch beim Start endet sofort mit popup_closed. Das
     Fenster blitzt auf und ist wieder weg.

     Mit 'same-origin-allow-popups' war das Verhalten nicht besser;
     erst ohne Kopfzeile laeuft es. VehicleIQ sendet seit jeher
     keine, und dort funktioniert die Anmeldung beim Start. Das ist
     der einzige Unterschied zwischen beiden Apps an dieser Stelle.

     Was aufgegeben wird: COOP schirmt das eigene Fenster gegen
     fremde Fenster ab, die einen Griff darauf haben - eine Huerde
     gegen Spectre-artige Angriffe. Die App ist ohnehin nicht
     cross-origin-isoliert und nutzt keine Schnittstelle, die das
     verlangt. Eine Schutzschicht, die die Anmeldung verhindert,
     schuetzt niemanden; sie sorgt nur dafuer, dass gar nichts
     benutzt wird.

     Alles andere bleibt scharf: CSP, frame-ancestors, nosniff,
     Referrer-Policy, Permissions-Policy, HSTS und die
     Resource-Policy unten. */
  'Cross-Origin-Resource-Policy': 'same-origin'
};

function mitSchutz(kopf) {
  const alle = Object.assign({}, SCHUTZ, kopf);
  /* HSTS nur, wo wirklich über HTTPS ausgeliefert wird. Lokal würde
     es den Entwicklungsserver unerreichbar machen, sobald der
     Browser es sich einmal gemerkt hat. */
  if (process.env.K_REVISION) {
    alle['Strict-Transport-Security'] = 'max-age=15552000';
  }
  return alle;
}

/**
 * Der Ursprung, unter dem die eigene Android-App läuft.
 *
 * In der App kommt die Oberfläche nicht vom Server, sondern aus der
 * APK: Der WebViewAssetLoader liefert sie unter dieser festen
 * Adresse aus. Für den Browser ist das eine fremde Seite, also
 * schickt er bei jeder Anfrage an den Server einen Origin-Kopf mit
 * und verlangt vorher eine Freigabe. Ohne beides erreicht die App
 * den KI-Endpunkt nicht - sie sieht nur "nicht verfügbar".
 *
 * Diese eine Adresse freizugeben ist kein Loch: Sie beweist nichts
 * (jede App mit einem AssetLoader könnte sie verwenden), aber sie
 * verschafft auch nichts. Wer durch diese Tür kommt, steht vor
 * denselben Prüfungen wie alle anderen - Anmeldepflicht, erlaubte
 * Konten, die Client-ID im Token und das Tageslimit. Der
 * Origin-Kopf ist eine Bequemlichkeitsbremse gegen fremde
 * Webseiten, kein Schloss.
 */
const APP_URSPRUNG = 'https://appassets.androidplatform.net';

/**
 * Darf diese Anfrage über die Grenze?
 *
 * Nur die eigene App, und nur für die API. Für Dateien gibt es
 * keinen Grund: Die App hat sie in der APK.
 */
function freigabeKopf(anfrage) {
  const ursprung = ((anfrage && anfrage.headers) || {}).origin;
  if (ursprung !== APP_URSPRUNG) return null;
  return {
    'Access-Control-Allow-Origin': APP_URSPRUNG,
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, x-id-token',
    'Access-Control-Max-Age': '86400',
    /* Die Antwort hängt vom Origin ab. Ohne diese Zeile legt ein
       Zwischenspeicher die Freigabe für alle ab - oder, schlimmer,
       das Fehlen einer Freigabe. */
    'Vary': 'Origin'
  };
}

function antwortJson(antwort, status, daten, anfrage) {
  const text = JSON.stringify(daten);
  antwort.writeHead(status, mitSchutz(Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(text)
  }, freigabeKopf(anfrage) || {})));
  antwort.end(text);
}

/* ================================================================
 * Endpunkte
 * ================================================================ */

/**
 * Cloud Run prüft hiermit, ob der Dienst lebt. Muss ohne jede
 * Abhängigkeit antworten – auch wenn Firestore gerade klemmt.
 */
function gesundheit(antwort, anfrage) {
  antwortJson(antwort, 200, {
    dienst: 'homeiq',
    stand: 'läuft',
    zeit: new Date().toISOString()
  }, anfrage);
}

/**
 * Sagt dem Browser, was der Server kann. Die Oberfläche richtet sich
 * danach, statt Endpunkte zu raten, die es nicht gibt.
 *
 * Die Seite fragt das beim Start und
 * entscheidet daran, ob sie die KI-Knöpfe überhaupt zeigt.
 *
 * `anfrage` wird durchgereicht, damit die Antwort die Freigabe für
 * die App tragen kann: Ohne sie verwirft der Browser dort die
 * Antwort, die Seite sieht nichts und zeigt keine Knöpfe - die KI
 * wirkt dann abgeschaltet, obwohl sie läuft.
 */
function faehigkeiten(antwort, anfrage) {
  const k = ki.zustand();
  antwortJson(antwort, 200, {
    ki: k.an,
    kiZwecke: k.zwecke,
    kiLogin: k.login,
    pro: pro.an,
    proSchranken: pro.schranken,
    version: process.env.K_REVISION || 'lokal'
  }, anfrage);
}

const ENDPUNKTE = {
  '/api/gesundheit': gesundheit,
  '/api/faehigkeiten': faehigkeiten,
  '/api/ki': (antwort, anfrage) => ki.bearbeite(antwort, anfrage),
  '/api/pro/check': pro.check,
  '/api/pro/add': pro.add,
  '/api/pro/list': pro.list,
  '/api/konto/loeschen': pro.kontoLoeschen
};

/* ================================================================
 * Dateien
 * ================================================================ */

/**
 * Fassung der Mitgelieferten.
 *
 * Auf Cloud Run wechselt K_REVISION mit jedem Deploy, lokal nimmt
 * der Server die Uhrzeit des Starts. Beides aendert sich genau
 * dann, wenn sich auch die Dateien geaendert haben koennen.
 */
const FASSUNG = process.env.K_REVISION || ('lokal-' + Date.now());

/**
 * Haengt die Fassung an jedes eigene Stylesheet und Modul.
 *
 * Die Kopfzeile "nicht zwischenspeichern" hilft erst beim naechsten
 * Mal: Eine Datei, die schon mit "ein Jahr gueltig" im Browser
 * liegt, wird gar nicht erst erfragt. Eine andere Adresse wird
 * dagegen immer geholt. Das ist der einzige Weg, der ohne Zutun des
 * Nutzers wirkt - und genau darum geht es, denn kein Mensch soll
 * fuer unseren Fehler den Zwischenspeicher leeren muessen.
 *
 * Fremde Adressen bleiben unberuehrt: an das Skript von Google
 * gehoert unsere Fassung nicht angehaengt.
 */
function fassungAnhaengen(text) {
  return text
    .replace(/(href=")(css\/[^"?]+\.css)(")/g, '$1$2?v=' + FASSUNG + '$3')
    .replace(/(src=")(js\/[^"?]+\.js)(")/g, '$1$2?v=' + FASSUNG + '$3');
}

function dateiAusliefern(pfad, antwort) {
  /* Erst auflösen, dann prüfen: sonst käme man mit ../ aus public
     heraus. */
  const datei = path.resolve(WURZEL, '.' + pfad);
  if (!datei.startsWith(WURZEL)) {
    antwort.writeHead(403, mitSchutz({ 'Content-Type': 'text/plain; charset=utf-8' }));
    antwort.end('Verboten');
    return;
  }

  fs.readFile(datei, (fehler, inhalt) => {
    if (fehler) {
      antwort.writeHead(404, mitSchutz({ 'Content-Type': 'text/plain; charset=utf-8' }));
      antwort.end('Nicht gefunden: ' + pfad);
      return;
    }
    let endung = path.extname(datei).toLowerCase();
    if (endung === '.html') inhalt = Buffer.from(fassungAnhaengen(inhalt.toString('utf8')), 'utf8');
    /* CSS gehoert dazu: fehlt es hier, laedt der Browser nach einem
       Deploy das neue Markup, aber das alte Stylesheet - und zeigt
       etwas, das es so nie gab. Genau das ist beim Drive-Fenster
       passiert. Bilder und Schriften duerfen lange liegen bleiben,
       die aendern sich mit eigenem Namen. */
    const istSeite = endung === '.html' || endung === '.js' || endung === '.css';
    antwort.writeHead(200, mitSchutz({
      'Content-Type': TYPEN[endung] || 'application/octet-stream',
      /* Seiten und Module nicht zwischenspeichern, sonst sehen
         Nutzer nach einem Deploy noch den alten Stand. */
      'Cache-Control': istSeite ? 'no-cache, must-revalidate' : 'public, max-age=31536000'
    }));
    antwort.end(inhalt);
  });
}

/* ================================================================
 * Server
 * ================================================================ */

const server = http.createServer((anfrage, antwort) => {
  let pfad;
  try {
    pfad = decodeURIComponent((anfrage.url || '/').split('?')[0]);
  } catch (e) {
    antwort.writeHead(400, mitSchutz({ 'Content-Type': 'text/plain; charset=utf-8' }));
    antwort.end('Ungültige Adresse');
    return;
  }

  /* Die Vorabfrage des Browsers. Sie kommt vor jedem POST mit
     eigenem Kopf, trägt selbst keine Daten und will nur wissen, ob
     sie darf. Beantwortet wird sie nur für die API und nur für die
     eigene App; alles andere bekommt die übliche Abfuhr. */
  if (anfrage.method === 'OPTIONS') {
    const frei = pfad.startsWith('/api/') ? freigabeKopf(anfrage) : null;
    if (frei) {
      antwort.writeHead(204, mitSchutz(Object.assign({ 'Content-Length': '0' }, frei)));
    } else {
      antwort.writeHead(405, mitSchutz({ 'Content-Type': 'text/plain; charset=utf-8' }));
    }
    antwort.end();
    return;
  }

  const endpunkt = ENDPUNKTE[pfad];
  if (endpunkt) { endpunkt(antwort, anfrage); return; }

  if (pfad.startsWith('/api/')) {
    antwortJson(antwort, 404, { fehler: 'Unbekannter Endpunkt: ' + pfad }, anfrage);
    return;
  }

  dateiAusliefern(pfad === '/' ? '/index.html' : pfad, antwort);
});

/* Cloud Run beendet Container mit SIGTERM. Ohne sauberes Herunterfahren
   werden laufende Anfragen mitten im Satz abgeschnitten. */
process.on('SIGTERM', () => {
  server.close(() => process.exit(0));
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log('HomeIQ hört auf Port ' + PORT);
  });
}

module.exports = { server, WURZEL, CSP, SCHUTZ, mitSchutz };
