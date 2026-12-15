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

p('aus x-forwarded-for',
  KI.absenderVon({ headers: { 'x-forwarded-for': '1.2.3.4, 5.6.7.8' } }), '1.2.3.4');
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

  console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
  process.exit(fehler ? 1 : 0);
})();
