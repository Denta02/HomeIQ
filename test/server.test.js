'use strict';

/**
 * Startet den Server auf einem freien Port und fragt ihn ab.
 * Prüft nicht nur, dass er antwortet, sondern auch, dass er
 * Ausbruchsversuche aus public/ abweist.
 */

const http = require('http');
const { server } = require('../server.js');

let ok = 0, fehler = 0;
const p = (n, i, s) => { if (JSON.stringify(i) === JSON.stringify(s)) ok++;
  else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(i) + '\n  soll: ' + JSON.stringify(s)); } };

function hole(port, pfad) {
  return new Promise((aufloesen, ablehnen) => {
    http.get({ host: '127.0.0.1', port, path: pfad }, (a) => {
      let text = '';
      a.on('data', (s) => { text += s; });
      a.on('end', () => aufloesen({ status: a.statusCode, kopf: a.headers, text }));
    }).on('error', ablehnen);
  });
}

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;

  /* Startseite */
  const start = await hole(port, '/');
  p('Startseite ausgeliefert', start.status, 200);
  p('als HTML', start.kopf['content-type'].indexOf('text/html') === 0, true);
  p('nicht zwischengespeichert', start.kopf['cache-control'].indexOf('no-cache') === 0, true);
  p('Inhalt ist die Übersicht', start.text.indexOf('HomeIQ') !== -1, true);

  /* Module */
  const modul = await hole(port, '/js/fristen.js');
  p('Modul ausgeliefert', modul.status, 200);
  p('als JavaScript', modul.kopf['content-type'].indexOf('text/javascript') === 0, true);
  p('kein Raten des Typs', modul.kopf['x-content-type-options'], 'nosniff');

  /* Gar keine COOP. Jede Angabe laesst Chrome den Zugriff auf
     window.closed melden, und der stille Anmeldeversuch endet
     sofort mit popup_closed. VehicleIQ sendet auch keine, und dort
     funktioniert die Anmeldung beim Start. */
  p('keine Opener-Policy', start.kopf['cross-origin-opener-policy'], undefined);
  /* Der Rest bleibt scharf - die Lockerung gilt genau einer Kopfzeile. */
  p('Resource-Policy bleibt', start.kopf['cross-origin-resource-policy'], 'same-origin');
  p('Typ wird nicht geraten', start.kopf['x-content-type-options'], 'nosniff');
  p('CSP steht', /default-src/.test(start.kopf['content-security-policy'] || ''), true);

  const akte = await hole(port, '/geraeteakte.html');
  p('zweite Seite erreichbar', akte.status, 200);

  /* Fassung an den eigenen Dateien. Die Kopfzeile allein hilft erst
     beim naechsten Mal; eine Datei, die schon mit "ein Jahr gueltig"
     im Browser liegt, wird gar nicht mehr erfragt. Eine andere
     Adresse dagegen schon. */
  p('Stylesheet traegt eine Fassung', /css\/homeiq\.css\?v=/.test(start.text), true);
  p('Module tragen eine Fassung', /js\/app\.js\?v=/.test(start.text), true);
  p('fremde Adressen bleiben unberuehrt',
    /accounts\.google\.com\/gsi\/client"/.test(start.text), true);
  const mitFassung = await hole(port, '/css/homeiq.css?v=irgendwas');
  p('Datei trotz Fassung auffindbar', mitFassung.status, 200);

  /* Zwischenspeicher. Alles, was sich mit einem Deploy aendert, ohne
     den Namen zu wechseln, muss nachgefragt werden. Stand CSS einmal
     ein Jahr im Browser, sah der Nutzer neues Markup mit altem
     Stylesheet - beim Drive-Fenster wurden daraus Riesenwolken. */
  const stil = await hole(port, '/css/homeiq.css');
  p('Stylesheet ausgeliefert', stil.status, 200);
  p('Stylesheet wird nachgefragt',
    /no-cache/.test(stil.kopf['cache-control'] || ''), true);
  p('Stylesheet nicht ein Jahr festgehalten',
    /max-age=31536000/.test(stil.kopf['cache-control'] || ''), false);
  p('Seite wird nachgefragt',
    /no-cache/.test(start.kopf['cache-control'] || ''), true);
  p('Modul wird nachgefragt',
    /no-cache/.test(modul.kopf['cache-control'] || ''), true);

  /* Endpunkte */
  const g = await hole(port, '/api/gesundheit');
  p('Gesundheit antwortet', g.status, 200);
  p('nennt den Dienst', JSON.parse(g.text).dienst, 'homeiq');
  p('nennt den Stand', JSON.parse(g.text).stand, 'läuft');

  const f = await hole(port, '/api/faehigkeiten');
  p('Fähigkeiten antworten', f.status, 200);
  p('KI ohne Schlüssel aus', JSON.parse(f.text).ki, false);
  p('Version gemeldet', typeof JSON.parse(f.text).version, 'string');

  const unbekannt = await hole(port, '/api/gibtsnicht');
  p('unbekannter Endpunkt', unbekannt.status, 404);
  p('als JSON, nicht als HTML', unbekannt.kopf['content-type'].indexOf('application/json') === 0, true);

  /* Nicht vorhandene Datei */
  const weg = await hole(port, '/gibtsnicht.html');
  p('fehlende Datei', weg.status, 404);

  /* Ausbruch aus public/ */
  for (const versuch of ['/../package.json', '/../../etc/passwd', '/%2e%2e/package.json']) {
    const r = await hole(port, versuch);
    p('Ausbruch abgewehrt: ' + versuch, r.status === 403 || r.status === 404, true);
    p('kein Inhalt verraten: ' + versuch, /homeiq|root:/.test(r.text) && r.status === 200, false);
  }

  /* Ungültige Prozentkodierung darf nicht abstürzen */
  const kaputt = await hole(port, '/%ZZ');
  p('ungültige Adresse', kaputt.status, 400);

  /* ---- Die Vorabfrage des Browsers aus der App ---- */

  const APP = 'https://appassets.androidplatform.net';

  function anfragen(port, pfad, methode, kopf) {
    return new Promise((aufloesen, ablehnen) => {
      const r = http.request({ host: '127.0.0.1', port, path: pfad,
        method: methode, headers: kopf || {} }, (a) => {
        let text = '';
        a.on('data', (s) => { text += s; });
        a.on('end', () => aufloesen({ status: a.statusCode, kopf: a.headers, text }));
      });
      r.on('error', ablehnen);
      r.end();
    });
  }

  {
    /* Vor jedem POST mit eigenem Kopf fragt der Browser erst, ob er
       darf. Bleibt diese Frage unbeantwortet, kommt die eigentliche
       Anfrage nie los - und in der App fehlt die KI, ohne dass
       irgendwo ein Fehler steht. */
    const v = await anfragen(port, '/api/ki', 'OPTIONS', { origin: APP });
    p('Vorabfrage beantwortet', v.status, 204);
    p('mit Freigabe fuer die App', v.kopf['access-control-allow-origin'], APP);
    p('und dem eigenen Kopf darin',
      /x-id-token/i.test(v.kopf['access-control-allow-headers'] || ''), true);
    p('haengt am Ursprung', v.kopf.vary, 'Origin');
  }

  {
    /* Eine fremde Seite bekommt keine. */
    const v = await anfragen(port, '/api/ki', 'OPTIONS',
      { origin: 'https://boese.example' });
    p('fremde Vorabfrage abgewiesen', v.status, 405);
    p('ohne Freigabe', v.kopf['access-control-allow-origin'], undefined);
  }

  {
    /* Und fuer Dateien gar nicht: Die App hat sie in der APK. */
    const v = await anfragen(port, '/index.html', 'OPTIONS', { origin: APP });
    p('Dateien brauchen keine Freigabe', v.status, 405);
  }

  {
    /* Die Faehigkeiten holt die App beim Start - ohne Freigabe sieht
       sie dort nichts und schaltet die KI-Knoepfe gar nicht erst an. */
    const f = await anfragen(port, '/api/faehigkeiten', 'GET', { origin: APP });
    p('Faehigkeiten mit Freigabe', f.kopf['access-control-allow-origin'], APP);
  }

  await new Promise((r) => server.close(r));
  /* ---------- Schutzkopfzeilen ---------- */

const S = require('../server.js');

/* Die Policy wirkt nur ohne 'unsafe-inline' bei script-src. Mit
   erlaubtem Inline-Script liefe eingeschleustes <script> genauso
   wie der eigene Code – die Zeile waere dann Zierde. */
p('kein unsafe-inline fuer Script',
  /script-src[^;]*unsafe-inline/.test(S.CSP), false);
p('kein unsafe-eval', S.CSP.indexOf('unsafe-eval'), -1);
p('Vorgabe ist self', S.CSP.indexOf("default-src 'self'") !== -1, true);
p('keine Plugins', S.CSP.indexOf("object-src 'none'") !== -1, true);
p('Basis-Adresse gesperrt', S.CSP.indexOf("base-uri 'none'") !== -1, true);
p('kein Rahmen von aussen', S.CSP.indexOf("frame-ancestors 'none'") !== -1, true);
p('Formulare senden nirgendwohin', S.CSP.indexOf("form-action 'none'") !== -1, true);

/* Wohin die Seite ueberhaupt senden darf: eingeschleustes Script
   koennte die Daten sonst irgendwohin schicken. */
const verbindung = /connect-src ([^;]+)/.exec(S.CSP)[1];
p('connect-src nennt nur Eigenes und Google',
  verbindung.split(' ').every(q => q === "'self'" || /^https:\/\/[\w.]+google(apis)?\.com$/.test(q)), true);
p('connect-src erlaubt kein *', verbindung.indexOf('*'), -1);

['X-Content-Type-Options','Referrer-Policy','X-Frame-Options','Permissions-Policy',
 'Cross-Origin-Resource-Policy'].forEach(k => {
  p('Kopfzeile ' + k, typeof S.SCHUTZ[k], 'string');
});
/* Und eine, die es bewusst nicht gibt: siehe die Begruendung im
   Server. Sie wieder einzufuehren bricht die Anmeldung. */
p('keine Opener-Policy', 'Cross-Origin-Opener-Policy' in S.SCHUTZ, false);
p('Kamera und Mikrofon abgeschaltet',
  /camera=\(\)/.test(S.SCHUTZ['Permissions-Policy']) &&
  /microphone=\(\)/.test(S.SCHUTZ['Permissions-Policy']), true);

/* HSTS nur dort, wo wirklich HTTPS ausgeliefert wird – lokal wuerde
   es den Entwicklungsserver unerreichbar machen. */
const vorher = process.env.K_REVISION;
delete process.env.K_REVISION;
p('lokal kein HSTS', S.mitSchutz({})['Strict-Transport-Security'], undefined);
process.env.K_REVISION = 'test-1';
p('in der Cloud mit HSTS',
  typeof S.mitSchutz({})['Strict-Transport-Security'], 'string');
if (vorher === undefined) delete process.env.K_REVISION; else process.env.K_REVISION = vorher;

p('eigene Kopfzeilen gewinnen',
  S.mitSchutz({ 'Content-Type': 'text/plain' })['Content-Type'], 'text/plain');

/* ---------- Ursprung der Anfrage ---------- */

const KI = require('../ki.js');
p('ohne Origin durchgelassen', KI.eigenerUrsprung({ headers: { host: 'a.de' } }), true);
p('eigener Origin durchgelassen',
  KI.eigenerUrsprung({ headers: { origin: 'https://a.de', host: 'a.de' } }), true);
p('fremder Origin abgewiesen',
  KI.eigenerUrsprung({ headers: { origin: 'https://boese.de', host: 'a.de' } }), false);
p('Origin null durchgelassen',
  KI.eigenerUrsprung({ headers: { origin: 'null', host: 'a.de' } }), true);
p('Proxy-Host zaehlt',
  KI.eigenerUrsprung({ headers: { origin: 'https://a.de', host: 'intern:8080',
    'x-forwarded-host': 'a.de' } }), true);

console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
  process.exit(fehler ? 1 : 0);
})();
