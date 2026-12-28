'use strict';

/**
 * Prüft den KI-Endpunkt ohne Netz: fetch, Metadatenserver und Uhr
 * werden hereingereicht. Geprüft wird vor allem, was passieren soll,
 * wenn etwas schiefgeht – der Endpunkt ist öffentlich erreichbar.
 */

const KI = require('../ki.js');
let ok = 0, fehler = 0;
function p(n, ist, soll) {
  const g = JSON.stringify(ist) === JSON.stringify(soll);
  if (g) ok++; else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(ist) + '\n  soll: ' + JSON.stringify(soll)); }
}
function wirft(n, fn) {
  try { fn(); fehler++; console.log('FEHLER: ' + n + ' haette werfen muessen'); } catch (e) { ok++; }
}

/* ---------- Einstellungen ---------- */

p('Vorgabe ist aus', KI.einstellungen({}).an, false);
p('an schaltet ein', KI.einstellungen({ KI_AN: 'AN' }).an, true);
p('Vorgabemodell', KI.einstellungen({}).modell, 'gemini-3.1-flash-lite');

/* Die flash-lite-Modelle gibt es nur global und in den Multiregionen
   us/eu. Eine Einzelregion als Vorgabe fuehrt zu Vertex HTTP 404
   "Publisher model not found" – genau das ist beim ersten Ausrollen
   passiert. */
p('Vorgaberegion traegt das Vorgabemodell',
  ['eu', 'us', 'global'].indexOf(KI.einstellungen({}).region) !== -1, true);
p('Einzelregion bleibt moeglich',
  KI.einstellungen({ KI_REGION: 'europe-west3' }).region, 'europe-west3');
p('eu wird zur Multiregion-Adresse',
  KI.vertexAdresse('pr', 'eu', 'm').indexOf('https://aiplatform.eu.rep.googleapis.com/'), 0);
p('Modell aus der Umgebung', KI.einstellungen({ KI_MODELL: 'x' }).modell, 'x');
p('Vorgabe-Tageslimit', KI.einstellungen({}).tagesLimit, 200);
p('Unsinniges Limit faellt auf die Vorgabe',
  KI.einstellungen({ KI_TAGESLIMIT: 'viele' }).tagesLimit, 200);
p('Null wird nicht uebernommen', KI.einstellungen({ KI_TAGESLIMIT: '0' }).tagesLimit, 200);
p('Denken nur low oder high', KI.einstellungen({ KI_THINKING: 'mittel' }).denken, '');
p('Denken low', KI.einstellungen({ KI_THINKING: 'low' }).denken, 'low');
p('Konten werden zerlegt',
  KI.einstellungen({ KI_KONTEN: ' A@b.DE , c@d.de ' }).konten, ['a@b.de', 'c@d.de']);

/* ---------- Adressen ---------- */

p('Einzelregion', KI.vertexAdresse('pr', 'europe-west1', 'm'),
  'https://europe-west1-aiplatform.googleapis.com/v1/projects/pr/locations/europe-west1/publishers/google/models/m:generateContent');
p('Multiregion eu', KI.vertexAdresse('pr', 'eu', 'm').indexOf('aiplatform.eu.rep.googleapis.com') !== -1, true);
p('global', KI.vertexAdresse('pr', 'global', 'm').indexOf('//aiplatform.googleapis.com') !== -1, true);
p('Modellname wird kodiert',
  KI.vertexAdresse('pr', 'eu', 'a/b').indexOf('a%2Fb') !== -1, true);

/* ---------- Umwandlung nach Gemini ---------- */

const um = KI.nachGemini([
  { role: 'system', content: 'Regeln' },
  { role: 'user', content: [
    { type: 'text', text: 'Lies das' },
    { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } }] }
]);
p('System getrennt', um.system, [{ text: 'Regeln' }]);
p('Ein Gespraechsteil', um.contents.length, 1);
p('Rolle user', um.contents[0].role, 'user');
p('Text uebernommen', um.contents[0].parts[0], { text: 'Lies das' });
p('Bild als inlineData',
  um.contents[0].parts[1], { inlineData: { mimeType: 'image/png', data: 'AAAA' } });
p('assistant wird model',
  KI.nachGemini([{ role: 'assistant', content: 'ja' }]).contents[0].role, 'model');
p('Zeichenkette als Inhalt geht',
  KI.nachGemini([{ role: 'user', content: 'hallo' }]).contents[0].parts[0], { text: 'hallo' });
wirft('fremde Adresse wird abgelehnt', () => KI.nachGemini([
  { role: 'user', content: [{ type: 'image_url', image_url: { url: 'https://example.com/x.png' } }] }]));

/* ---------- Antwort auslesen ---------- */

p('Text aus der Antwort',
  KI.antwortText({ candidates: [{ content: { parts: [{ text: '{"a":1}' }] } }] }), '{"a":1}');
p('Denk-Teile zaehlen nicht',
  KI.antwortText({ candidates: [{ content: { parts: [
    { text: 'hm', thought: true }, { text: 'Ergebnis' }] } }] }), 'Ergebnis');
wirft('leere Antwort wirft', () => KI.antwortText({ candidates: [{ finishReason: 'SAFETY' }] }));
wirft('gar keine Antwort wirft', () => KI.antwortText(null));

/* ---------- Körper prüfen ---------- */

const guterKoerper = JSON.stringify({
  zweck: 'rechnung',
  messages: [{ role: 'user', content: [
    { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AAAA' } }] }]
});
p('gueltiger Koerper', KI.pruefeKoerper(guterKoerper).ok, true);
p('kein JSON', KI.pruefeKoerper('{').status, 400);
p('leerer Koerper', KI.pruefeKoerper('null').status, 400);
p('fremder Zweck',
  KI.pruefeKoerper(JSON.stringify({ zweck: 'diagnose', messages: [1] })).status, 400);
p('ohne messages',
  KI.pruefeKoerper(JSON.stringify({ zweck: 'rechnung' })).status, 400);

/* Eine fremde Adresse im Bild waere ein Weg, diesen Server fremde
   Seiten abrufen zu lassen. */
p('fremde Adresse abgelehnt', KI.pruefeKoerper(JSON.stringify({
  zweck: 'rechnung', messages: [{ role: 'user', content: [
    { type: 'image_url', image_url: { url: 'http://169.254.169.254/latest' } }] }] })).status, 400);

p('fremdes Dateiformat abgelehnt', KI.pruefeKoerper(JSON.stringify({
  zweck: 'rechnung', messages: [{ role: 'user', content: [
    { type: 'image_url', image_url: { url: 'data:application/zip;base64,AA' } }] }] })).status, 415);

p('ohne Datei abgelehnt', KI.pruefeKoerper(JSON.stringify({
  zweck: 'rechnung', messages: [{ role: 'user', content: 'nur Text' }] })).status, 400);

p('zwei Dateien abgelehnt', KI.pruefeKoerper(JSON.stringify({
  zweck: 'rechnung', messages: [{ role: 'user', content: [
    { type: 'image_url', image_url: { url: 'data:image/png;base64,A' } },
    { type: 'image_url', image_url: { url: 'data:image/png;base64,B' } }] }] })).status, 400);

p('PDF erlaubt', KI.pruefeKoerper(JSON.stringify({
  zweck: 'rechnung', messages: [{ role: 'user', content: [
    { type: 'image_url', image_url: { url: 'data:application/pdf;base64,AA' } }] }] })).ok, true);

/* ---------- Begrenzung ---------- */

{
  let zeit = 1764000000000;
  const z = KI.zaehler(() => zeit);
  for (let i = 0; i < 6; i++) p('Anfrage ' + (i + 1) + ' erlaubt', z.pruefe('a', 6, 100).erlaubt, true);
  p('siebte abgelehnt', z.pruefe('a', 6, 100).erlaubt, false);
  p('Grund ist die Minute', z.pruefe('a', 6, 100).grund, 'minute');
  p('anderer Absender darf', z.pruefe('b', 6, 100).erlaubt, true);
  zeit += 61000;
  p('nach einer Minute wieder frei', z.pruefe('a', 6, 100).erlaubt, true);
}
{
  let zeit = 1764000000000;
  const z = KI.zaehler(() => zeit);
  for (let i = 0; i < 3; i++) z.pruefe('x' + i, 6, 3);
  const r = z.pruefe('y', 6, 3);
  p('Tageslimit greift', r.erlaubt, false);
  p('Grund ist der Tag', r.grund, 'tag');
  /* Eine gescheiterte Anfrage darf das Kontingent nicht kosten. */
  z.erstatten();
  p('nach Erstattung wieder eine frei', z.pruefe('y', 6, 3).erlaubt, true);
  zeit += 25 * 3600 * 1000;
  p('am naechsten Tag wieder frei', z.pruefe('z', 6, 3).erlaubt, true);
}

/* ---------- Absender ---------- */

/* Die echte Adresse steht hinten.
   -----------------------------------------------------------
   Der Kopf ist eine Kette: Jeder Vermittler haengt hinten an,
   wen er gesehen hat. Schickt der Anrufer selbst schon einen
   solchen Kopf, bleibt dessen Inhalt vorn stehen - Cloud Run
   haengt die tatsaechliche Adresse nur dahinter. Wer vorn liest,
   liest Erfundenes, und die Sperre "sechs pro Minute" ist keine,
   weil jede Anfrage eine neue Kennung bekommt. */
p('aus x-forwarded-for der letzte',
  KI.absenderVon({ headers: { 'x-forwarded-for': '1.2.3.4, 5.6.7.8' } }), '5.6.7.8');
p('erfundener Kopf aendert die Kennung nicht',
  KI.absenderVon({ headers: { 'x-forwarded-for': 'frei-erfunden, 5.6.7.8' } }),
  KI.absenderVon({ headers: { 'x-forwarded-for': 'etwas-anderes, 5.6.7.8' } }));
p('ein einzelner Eintrag',
  KI.absenderVon({ headers: { 'x-forwarded-for': '5.6.7.8' } }), '5.6.7.8');
p('Leerstellen und Luecken stoeren nicht',
  KI.absenderVon({ headers: { 'x-forwarded-for': ' , 1.2.3.4 ,  , 5.6.7.8 , ' } }), '5.6.7.8');
p('ein Kopf aus lauter Nichts faellt auf die Verbindung zurueck',
  KI.absenderVon({ headers: { 'x-forwarded-for': ' , , ' },
    socket: { remoteAddress: '9.9.9.9' } }), '9.9.9.9');
p('sonst aus dem Socket',
  KI.absenderVon({ headers: {}, socket: { remoteAddress: '9.9.9.9' } }), '9.9.9.9');
p('ohne alles', KI.absenderVon({}), 'unbekannt');

/* ---------- Anmeldung ---------- */

function holeAttrappe(antworten) {
  const rufe = [];
  const fn = (url, opt) => {
    rufe.push({ url, opt });
    const a = antworten.shift();
    if (!a) return Promise.reject(new Error('kein Eintrag mehr'));
    if (a.wirft) return Promise.reject(new Error(a.wirft));
    return Promise.resolve({
      ok: a.ok !== false, status: a.status || 200,
      json: () => Promise.resolve(a.json),
      text: () => Promise.resolve(a.text)
    });
  };
  fn.rufe = rufe;
  return fn;
}

const einstMitLogin = KI.einstellungen({ KI_AN: 'an', KI_LOGIN: 'an', HOMEIQ_CLIENT_ID: 'cid' });

(async () => {
  p('ohne Token keine Anmeldung',
    (await KI.pruefeAnmeldung('', einstMitLogin, holeAttrappe([]))).ok, false);
  p('richtiges Publikum',
    (await KI.pruefeAnmeldung('t', einstMitLogin,
      holeAttrappe([{ json: { aud: 'cid', email: 'a@b.de', email_verified: 'true' } }]))).ok, true);
  p('falsches Publikum abgelehnt',
    (await KI.pruefeAnmeldung('t', einstMitLogin,
      holeAttrappe([{ json: { aud: 'fremd', email: 'a@b.de' } }]))).ok, false);
  p('unbestaetigte Adresse abgelehnt',
    (await KI.pruefeAnmeldung('t', einstMitLogin,
      holeAttrappe([{ json: { aud: 'cid', email: 'a@b.de', email_verified: 'false' } }]))).ok, false);
  /* Ein JWT geht als id_token, alles andere als access_token. */
  {
    const h1 = holeAttrappe([{ json: { aud: 'cid', email: 'a@b.de' } }]);
    await KI.pruefeAnmeldung('eyAAA.bbb.ccc', einstMitLogin, h1);
    p('JWT als id_token', h1.rufe[0].url.indexOf('id_token=') !== -1, true);
    const h2 = holeAttrappe([{ json: { aud: 'cid', email: 'a@b.de' } }]);
    await KI.pruefeAnmeldung('ya29.abc', einstMitLogin, h2);
    p('sonst als access_token', h2.rufe[0].url.indexOf('access_token=') !== -1, true);
  }

  /* Android und Web bekommen bei Google verschiedene Client-IDs.
     Eine einzige hinterlegte Kennung sperrte eine der beiden
     Plattformen aus. */
  {
    const beide = KI.einstellungen({ KI_LOGIN: 'an',
      HOMEIQ_CLIENT_ID: 'web-cid, android-cid' });
    p('Web kommt durch',
      (await KI.pruefeAnmeldung('t', beide,
        holeAttrappe([{ json: { aud: 'web-cid', email: 'a@b.de' } }]))).ok, true);
    p('Android auch',
      (await KI.pruefeAnmeldung('t', beide,
        holeAttrappe([{ json: { aud: 'android-cid', email: 'a@b.de' } }]))).ok, true);
    p('eine dritte nicht',
      (await KI.pruefeAnmeldung('t', beide,
        holeAttrappe([{ json: { aud: 'fremd', email: 'a@b.de' } }]))).ok, false);
  }

  /* Ohne hinterlegte Kennung wird nicht geprueft, wessen App das
     Token ausgestellt hat - so haelt es VehicleIQ. Frueher war das
     ein harter Fehlschlag, der beim Einschalten von KI_LOGIN jeden
     aussperrte, auch den Entwickler. */
  {
    const ohneKennung = KI.einstellungen({ KI_LOGIN: 'an' });
    const r = await KI.pruefeAnmeldung('t', ohneKennung,
      holeAttrappe([{ json: { aud: 'egal', email: 'A@B.de', email_verified: 'true' } }]));
    p('ohne Client-ID trotzdem erkannt', r.ok, true);
    p('Adresse kleingeschrieben', r.email, 'a@b.de');
  }

  {
    /* Dann traegt KI_KONTEN den Schutz - und zwar besser, weil es
       auch gegen ein Token dieser App greift. */
    const nurChef = KI.einstellungen({ KI_LOGIN: 'an', KI_KONTEN: 'chef@haus.de' });
    p('fremdes Konto abgelehnt',
      (await KI.pruefeAnmeldung('t', nurChef,
        holeAttrappe([{ json: { aud: 'egal', email: 'wer@anders.de' } }]))).ok, false);
    p('eigenes Konto durch',
      (await KI.pruefeAnmeldung('t', nurChef,
        holeAttrappe([{ json: { aud: 'egal', email: 'chef@haus.de' } }]))).ok, true);
  }

  p('Netzfehler ist keine Anmeldung',
    (await KI.pruefeAnmeldung('t', einstMitLogin, holeAttrappe([{ wirft: 'weg' }]))).ok, false);

  const nurEines = KI.einstellungen({ KI_LOGIN: 'an', HOMEIQ_CLIENT_ID: 'cid', KI_KONTEN: 'chef@haus.de' });
  p('fremdes Konto abgelehnt',
    (await KI.pruefeAnmeldung('t', nurEines,
      holeAttrappe([{ json: { aud: 'cid', email: 'a@b.de' } }]))).ok, false);
  p('eigenes Konto erlaubt',
    (await KI.pruefeAnmeldung('t', nurEines,
      holeAttrappe([{ json: { aud: 'cid', email: 'CHEF@haus.de' } }]))).ok, true);

  /* ---------- Metadatenserver ---------- */

  {
    let zeit = 1764000000000;
    const hole = holeAttrappe([
      { text: 'mein-projekt\n' },
      { json: { access_token: 'tok1', expires_in: 3600 } },
      { json: { access_token: 'tok2', expires_in: 3600 } }
    ]);
    const m = KI.metadaten(hole, () => zeit);
    p('Projekt gelesen', await m.projektId(), 'mein-projekt');
    p('Projekt wird behalten', await m.projektId(), 'mein-projekt');
    p('Token geholt', await m.zugriffToken(), 'tok1');
    p('Token wird behalten', await m.zugriffToken(), 'tok1');
    p('nur zwei Aufrufe bisher', hole.rufe.length, 2);
    zeit += 3500 * 1000;
    p('kurz vor Ablauf neu geholt', await m.zugriffToken(), 'tok2');
    p('Metadaten-Kopf gesetzt', hole.rufe[0].opt.headers['Metadata-Flavor'], 'Google');
  }

  /* ---------- Der ganze Endpunkt ---------- */

  function anfrageAttrappe(koerper, kopf) {
    const horcher = {};
    return {
      method: 'POST',
      headers: kopf || {},
      socket: { remoteAddress: '1.1.1.1' },
      on(ereignis, fn) {
        horcher[ereignis] = fn;
        if (ereignis === 'error') {
          /* Erst wenn alle Horcher stehen, wird geliefert. */
          setTimeout(() => {
            if (koerper !== null) horcher.data(Buffer.from(koerper, 'utf8'));
            horcher.end();
          }, 0);
        }
        return this;
      }
    };
  }
  function antwortAttrappe() {
    const a = { status: 0, kopf: null, text: '' };
    a.writeHead = (s, k) => { a.status = s; a.kopf = k; };
    a.end = (t) => { a.text = t || ''; };
    a.daten = () => { try { return JSON.parse(a.text); } catch (e) { return null; } };
    return a;
  }

  /* Abgeschaltet */
  {
    const k = KI.erzeuge({ einstellungen: KI.einstellungen({}), hole: holeAttrappe([]) });
    const a = antwortAttrappe();
    await k.bearbeite(a, anfrageAttrappe(guterKoerper));
    p('abgeschaltet meldet 503', a.status, 503);
    p('abgeschaltet nennt den Code', a.daten().code, 'AUS');
    p('Zustand meldet aus', k.zustand().an, false);
  }

  /* Die eigene App darf, eine fremde Seite nicht.
     In der App kommt die Oberflaeche aus der APK und liegt unter
     appassets.androidplatform.net. Fuer den Browser ist das eine
     fremde Seite - er schickt einen Origin-Kopf, und ohne Freigabe
     verwirft er die Antwort, noch bevor die Seite sie sieht. */
  {
    const app = 'https://appassets.androidplatform.net';
    p('die App gilt als eigen',
      KI.eigenerUrsprung({ headers: { origin: app, host: 'homeiq.run.app' } }), true);
    p('eine fremde Seite nicht',
      KI.eigenerUrsprung({ headers: { origin: 'https://boese.example',
        host: 'homeiq.run.app' } }), false);
    p('die eigene Seite weiter ja',
      KI.eigenerUrsprung({ headers: { origin: 'https://homeiq.run.app',
        host: 'homeiq.run.app' } }), true);
    p('ohne Origin wie bisher durch',
      KI.eigenerUrsprung({ headers: { host: 'homeiq.run.app' } }), true);
  }

  {
    /* Und die Freigabe haengt an jeder Antwort, nicht nur an der
       guten: Ohne sie sieht die App statt "Kontingent aufgebraucht"
       nur einen Netzwerkfehler. */
    const app = 'https://appassets.androidplatform.net';
    const k = KI.erzeuge({ einstellungen: KI.einstellungen({}), hole: holeAttrappe([]) });
    const a = antwortAttrappe();
    await k.bearbeite(a, anfrageAttrappe(guterKoerper, { origin: app }));
    p('auch der Fehler traegt die Freigabe',
      a.kopf['Access-Control-Allow-Origin'], app);
    p('und sagt, dass es am Ursprung haengt', a.kopf.Vary, 'Origin');
  }

  {
    /* Ohne App-Ursprung keine Freigabe - sonst stuende sie an jeder
       Antwort, die irgendwer abholt. */
    const k = KI.erzeuge({ einstellungen: KI.einstellungen({}), hole: holeAttrappe([]) });
    const a = antwortAttrappe();
    await k.bearbeite(a, anfrageAttrappe(guterKoerper));
    p('keine Freigabe ohne Grund',
      a.kopf['Access-Control-Allow-Origin'], undefined);
  }

  /* GET wird abgewiesen */
  {
    const k = KI.erzeuge({ einstellungen: KI.einstellungen({ KI_AN: 'an' }), hole: holeAttrappe([]) });
    const a = antwortAttrappe();
    await k.bearbeite(a, { method: 'GET', headers: {} });
    p('GET meldet 405', a.status, 405);
  }

  /* Glücklicher Weg */
  {
    const hole = holeAttrappe([
      { text: 'projekt' },
      { json: { access_token: 'tok', expires_in: 3600 } },
      { json: { candidates: [{ content: { parts: [{ text: '{"positionen":[]}' }] } }] } }
    ]);
    const k = KI.erzeuge({ einstellungen: KI.einstellungen({ KI_AN: 'an' }), hole });
    const a = antwortAttrappe();
    await k.bearbeite(a, anfrageAttrappe(guterKoerper));
    p('Erfolg meldet 200', a.status, 200);
    p('Text durchgereicht', a.daten().text, '{"positionen":[]}');
    p('Modell genannt', a.daten().modell, 'gemini-3.1-flash-lite');
    const vertexRuf = hole.rufe[2];
    p('an Vertex geschickt', vertexRuf.url.indexOf('generateContent') !== -1, true);
    p('mit Token', vertexRuf.opt.headers.Authorization, 'Bearer tok');
    const gesendet = JSON.parse(vertexRuf.opt.body);
    p('JSON erzwungen', gesendet.generationConfig.responseMimeType, 'application/json');
    p('Zustand meldet an', k.zustand().an, true);
  }

  /* Vertex antwortet mit Fehler */
  {
    const hole = holeAttrappe([
      { text: 'projekt' },
      { json: { access_token: 'tok', expires_in: 3600 } },
      { ok: false, status: 500, json: { error: { message: 'kaputt' } } }
    ]);
    const k = KI.erzeuge({ einstellungen: KI.einstellungen({ KI_AN: 'an' }), hole });
    const a = antwortAttrappe();
    await k.bearbeite(a, anfrageAttrappe(guterKoerper));
    p('Vertex-Fehler meldet 502', a.status, 502);
    p('Fehlermeldung ohne Innereien', a.daten().fehler.indexOf('kaputt'), -1);
    p('Kontingent erstattet', k.zustand().rest, 200);
  }

  /* Anmeldung verlangt, aber keine da */
  {
    const k = KI.erzeuge({
      einstellungen: KI.einstellungen({ KI_AN: 'an', KI_LOGIN: 'an', HOMEIQ_CLIENT_ID: 'cid' }),
      hole: holeAttrappe([])
    });
    const a = antwortAttrappe();
    await k.bearbeite(a, anfrageAttrappe(guterKoerper));
    p('ohne Anmeldung 401', a.status, 401);
    p('Code genannt', a.daten().code, 'ANMELDUNG');
  }

  /* Zu viele Anfragen */
  {
    const hole = holeAttrappe([
      { text: 'p' }, { json: { access_token: 't', expires_in: 3600 } },
      { json: { candidates: [{ content: { parts: [{ text: '{}' }] } }] } }
    ]);
    const k = KI.erzeuge({
      einstellungen: KI.einstellungen({ KI_AN: 'an', KI_TAGESLIMIT: '1' }), hole
    });
    const a1 = antwortAttrappe();
    await k.bearbeite(a1, anfrageAttrappe(guterKoerper));
    p('erste Anfrage geht durch', a1.status, 200);
    const a2 = antwortAttrappe();
    await k.bearbeite(a2, anfrageAttrappe(guterKoerper));
    p('zweite Anfrage 429', a2.status, 429);
    p('Tageslimit benannt', a2.daten().code, 'TAGESLIMIT');
  }

  /* Unsinniger Körper */
  {
    const k = KI.erzeuge({ einstellungen: KI.einstellungen({ KI_AN: 'an' }), hole: holeAttrappe([]) });
    const a = antwortAttrappe();
    await k.bearbeite(a, anfrageAttrappe('kein json'));
    p('kaputter Koerper 400', a.status, 400);
    p('kaputter Koerper kostet nichts', k.zustand().rest, 200);
  }

  /* ==============================================================
   * Fremde Adressen abrufen
   * ==============================================================
   *
   * Das ist die Stelle, an der ein Fehler nicht ärgerlich, sondern
   * teuer wäre. Der Dienst läuft auf Cloud Run; unter
   * 169.254.169.254 liegt dort der Metadatendienst, der auf Zuruf
   * ein Zugriffstoken für das ganze Projekt herausgibt – dasselbe
   * Token, mit dem wir Vertex aufrufen. Eine Adresse aus einer
   * Suche kommt von außen und darf dorthin niemals zeigen.
   */

  ['169.254.169.254', '127.0.0.1', '10.0.0.5', '192.168.1.1', '172.16.0.1',
   '172.31.255.255', '0.0.0.0', '100.64.0.1', '224.0.0.1', '::1', 'fd00::1',
   'fe80::1', '::ffff:127.0.0.1', '999.1.1.1'].forEach(function (a) {
    p('innen: ' + a, KI.istPrivateAdresse(a), true);
  });
  ['93.184.216.34', '8.8.8.8', '172.32.0.1', '11.0.0.1', '2606:4700::1111',
   'bosch-home.de'].forEach(function (a) {
    p('aussen: ' + a, KI.istPrivateAdresse(a), false);
  });

  p('normale https-Adresse', !!KI.sichereZieladresse('https://www.bosch-home.de/h.pdf'), true);
  p('http nicht', KI.sichereZieladresse('http://www.bosch-home.de/h.pdf'), null);
  p('der Metadatendienst nicht',
    KI.sichereZieladresse('https://169.254.169.254/computeMetadata/v1/'), null);
  p('und auch nicht unter seinem Namen',
    KI.sichereZieladresse('https://metadata.google.internal/token'), null);
  p('localhost nicht', KI.sichereZieladresse('https://localhost/'), null);
  p('Name ohne Punkt nicht', KI.sichereZieladresse('https://intranet/'), null);
  p('.local nicht', KI.sichereZieladresse('https://drucker.local/x'), null);
  p('.internal nicht', KI.sichereZieladresse('https://dienst.internal/x'), null);
  p('fremder Anschluss nicht', KI.sichereZieladresse('https://bosch-home.de:8080/'), null);
  p('443 ausgeschrieben geht', !!KI.sichereZieladresse('https://bosch-home.de:443/'), true);
  p('Anmeldedaten in der Adresse nicht',
    KI.sichereZieladresse('https://nutzer:wort@bosch-home.de/'), null);
  p('file nicht', KI.sichereZieladresse('file:///etc/passwd'), null);
  p('Unsinn nicht', KI.sichereZieladresse('kein ding'), null);

  /* Der Name darf, die Adresse dahinter nicht – genau der Fall, den
     ein Namensfilter allein nicht sehen kann. */
  const nachAussen = function () { return Promise.resolve([{ address: '93.184.216.34' }]); };
  const nachInnen = function () { return Promise.resolve([{ address: '169.254.169.254' }]); };
  p('aufgeloest nach draussen', await KI.zeigtNachDraussen('x.de', nachAussen), true);
  p('Name harmlos, Ziel nicht',
    await KI.zeigtNachDraussen('handbuecher.example', nachInnen), false);
  p('eine interne Adresse reicht', await KI.zeigtNachDraussen('x.de', function () {
    return Promise.resolve([{ address: '93.184.216.34' }, { address: '10.0.0.1' }]);
  }), false);
  p('ohne Auskunft nein', await KI.zeigtNachDraussen('x.de', function () {
    return Promise.reject(new Error('kein Eintrag'));
  }), false);

  const antwort = function (st, kopf) {
    return { status: st, headers: { get: function (k) { return kopf[k.toLowerCase()] || null; } } };
  };

  const pdf = await KI.verfolge('https://bosch-home.de/h.pdf', function () {
    return Promise.resolve(antwort(200,
      { 'content-type': 'application/pdf', 'content-length': '2400000' }));
  }, nachAussen);
  p('PDF gefunden', [pdf.ok, pdf.typ, pdf.bytes], [true, 'application/pdf', 2400000]);

  let runde = 0;
  const umgeleitet = await KI.verfolge(
    'https://vertexaisearch.cloud.google.com/grounding-api-redirect/A', function () {
      runde += 1;
      return Promise.resolve(runde === 1
        ? antwort(302, { location: 'https://www.dell.com/echt.pdf' })
        : antwort(200, { 'content-type': 'application/pdf', 'content-length': '900' }));
    }, nachAussen);
  p('Weiterleitung aufgeloest', umgeleitet.adresse, 'https://www.dell.com/echt.pdf');

  /* Der Beleg ist harmlos, die Weiterleitung nicht. Jeder Schritt
     wird einzeln geprüft, nicht nur der erste. */
  const boese = await KI.verfolge(
    'https://vertexaisearch.cloud.google.com/grounding-api-redirect/B', function () {
      return Promise.resolve(antwort(302, { location: 'https://169.254.169.254/computeMetadata/v1/' }));
    }, nachAussen);
  p('Weiterleitung nach innen wird abgelehnt', [boese.ok, boese.grund], [false, 'adresse']);

  const kreis = await KI.verfolge('https://a.de/1', function () {
    return Promise.resolve(antwort(302, { location: 'https://a.de/2' }));
  }, nachAussen);
  p('Kreis endet', [kreis.ok, kreis.grund], [false, 'zu viele Weiterleitungen']);

  /* Wer HEAD nicht kann, bekommt ein GET über ein einzelnes Byte. */
  const arten = [];
  const altmodisch = await KI.verfolge('https://alt.de/h.pdf', function (u, o) {
    arten.push(o.method);
    return Promise.resolve(o.method === 'HEAD' ? antwort(405, {})
      : antwort(206, { 'content-type': 'application/pdf', 'content-length': '1' }));
  }, nachAussen);
  p('erst HEAD, dann GET', arten, ['HEAD', 'GET']);
  p('und findet doch etwas', altmodisch.ok, true);

  const weg = await KI.verfolge('https://weg.de/h.pdf', function () {
    return Promise.resolve(antwort(404, {}));
  }, nachAussen);
  p('404 ist kein Fund', [weg.ok, weg.status], [false, 404]);

  const lahm = await KI.verfolge('https://lahm.de/h.pdf', function () {
    return Promise.reject(Object.assign(new Error('zu lang'), { name: 'TimeoutError' }));
  }, nachAussen);
  p('Zeitueberschreitung faengt sich', [lahm.ok, lahm.grund], [false, 'zeit']);

  /* ---------- Der Zweck "handbuch" ---------- */
  p('handbuch ist erlaubt', KI.ERLAUBTE_ZWECKE.indexOf('handbuch') !== -1, true);
  p('Frage ohne Datei geht durch', KI.pruefeKoerper(JSON.stringify({ zweck: 'handbuch',
    messages: [{ role: 'user', content: 'Suche die Anleitung' }] })).ok, true);
  /* Sonst wäre der Textzweck ein Weg, die Dateiprüfung zu umgehen. */
  const mitDatei = KI.pruefeKoerper(JSON.stringify({ zweck: 'handbuch',
    messages: [{ role: 'user', content: [{ type: 'image_url',
      image_url: { url: 'data:image/png;base64,AA' } }] }] }));
  p('Datei beim Textzweck nicht', mitDatei.ok, false);
  p('und sagt warum', /keine Datei/.test(mitDatei.fehler), true);
  p('Rechnung unveraendert', KI.pruefeKoerper(JSON.stringify({ zweck: 'rechnung',
    messages: [{ role: 'user', content: [{ type: 'image_url',
      image_url: { url: 'data:image/png;base64,AA' } }] }] })).ok, true);

  /* ---------- Belege werden zu geprueften Funden ---------- */
  const roh = { candidates: [{ groundingMetadata: { groundingChunks: [
    { web: { uri: 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/AAA',
      title: 'bosch-home.de' } }] } }] };
  const funde = await KI.pruefeFunde(roh, {
    hole: function (u) {
      return Promise.resolve(/redirect/.test(u)
        ? antwort(302, { location: 'https://www.bosch-home.de/h/wan.pdf' })
        : antwort(200, { 'content-type': 'application/pdf', 'content-length': '2411008' }));
    },
    aufloesen: nachAussen
  });
  p('ein geprueter Fund', funde.length, 1);
  p('mit echter Adresse', funde[0].adresse, 'https://www.bosch-home.de/h/wan.pdf');
  p('und gemessener Art', [funde[0].typ, funde[0].bytes], ['application/pdf', 2411008]);
  p('ohne Belege keine Funde',
    (await KI.pruefeFunde({ candidates: [{}] }, { hole: null, aufloesen: nachAussen })).length, 0);

  console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
  process.exit(fehler ? 1 : 0);
})();
