'use strict';

/**
 * Prüft den Browser-Adapter gegen eine Attrappe von Google Identity
 * Services und eine Attrappe der Drive-REST-Schnittstelle.
 */

const path = require('path');
const DW = require(path.join(__dirname, '..', 'public', 'js', 'drive-web.js'));

let ok = 0, fehler = 0;
const p = (n, i, s) => { if (JSON.stringify(i) === JSON.stringify(s)) ok++;
  else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(i) + '\n  soll: ' + JSON.stringify(s)); } };
async function wirft(n, fn, teil) {
  try { await fn(); fehler++; console.log('FEHLER: ' + n + ' hätte ablehnen müssen'); }
  catch (e) { if (teil && e.message.indexOf(teil) === -1) { fehler++; console.log('FEHLER: ' + n + ' Text: ' + e.message); } else ok++; }
}

/* Google Identity Services */
function gisAttrappe(opts) {
  const o = opts || {};
  let zaehler = 0;
  return {
    rufe: [],
    accounts: {
      oauth2: {
        initTokenClient(k) {
          const self = this;
          self.rufe = self.rufe || [];
          return {
            requestAccessToken(zusatz) {
              zaehler++;
              /* Was Google ueber die Kontoauswahl mitgeteilt wird -
                 daran haengt, ob der Auswahlschirm erscheint. */
              self.rufe.push(zusatz && zusatz.prompt !== undefined
                ? zusatz.prompt : k.prompt);
              setTimeout(() => {
                /* Google meldet ein Nein ueber error_callback, nicht
                   ueber callback - genau das kam beim Start an. */
                if (o.fehlerTyp) { k.error_callback({ type: o.fehlerTyp }); return; }
                if (o.stumm) return;   /* gar keine Antwort */
                if (o.fehler) { k.callback({ error: o.fehler }); return; }
                if (o.scopeAbgelehnt) { k.callback({ access_token: 't' + zaehler }); return; }
                k.callback({ access_token: 't' + zaehler, expires_in: o.laufzeit || 3600 });
              }, 0);
            }
          };
        },
        hasGrantedAllScopes() { return !o.scopeAbgelehnt; },
        revoke(t, cb) { cb && cb(); }
      }
    },
    _anzahl: () => zaehler,
    _prompts: function () { return this.accounts.oauth2.rufe || []; }
  };
}

/* Drive-REST */
function driveAttrappe(opts) {
  const o = opts || {};
  const zustand = { datei: o.datei || null, inhalt: o.inhalt || null, uploads: 0,
    rufe: [], ordner: (o.ordner || []).slice(), angelegt: [], verschoben: [] };
  const antwort = (status, koerper) => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => koerper,
    text: async () => (typeof koerper === 'string' ? koerper : JSON.stringify(koerper))
  });

  let ersteAbgelaufen = o.einmal401 || false;

  zustand.fetch = async (url, e) => {
    zustand.rufe.push({ url, methode: (e && e.method) || 'GET',
      token: e && e.headers && e.headers.Authorization });

    if (url.indexOf('oauth2/v3/userinfo') !== -1) {
      return antwort(200, { email: 'Dennis@Example.DE' });
    }
    if (ersteAbgelaufen) { ersteAbgelaufen = false; return antwort(401, { error: {} }); }
    if (o.statusFehler) return antwort(o.statusFehler, { error: { errors: [{ reason: o.grund || '' }] } });

    /* Ordnersuche. Die App fragt nach Name und Elternteil; die
       Attrappe fuehrt dieselbe Buchhaltung wie Drive, damit das
       Anlegen nicht bei jedem Aufruf neu passiert. */
    if (url.indexOf('files?q=') !== -1 && url.indexOf('folder') !== -1) {
      const name = decodeURIComponent(url).match(/name='([^']+)'/);
      const eltern = decodeURIComponent(url).match(/'([^']+)' in parents/);
      const treffer = zustand.ordner.filter((f) =>
        f.name === (name && name[1]) &&
        (eltern ? f.parents[0] === eltern[1] : true));
      return antwort(200, { files: treffer.map((f) => ({ id: f.id, name: f.name })) });
    }
    if (url.indexOf('files?q=') !== -1) {
      return antwort(200, { files: zustand.datei ? [zustand.datei] : [] });
    }
    /* Ordner anlegen: POST auf den gewoehnlichen Endpunkt, kein Upload. */
    if (url.indexOf('/drive/v3/files?fields=id') !== -1 && e && e.method === 'POST') {
      const b = JSON.parse(e.body);
      const neuer = { id: 'ord' + (zustand.ordner.length + 1), name: b.name,
        parents: b.parents || [] };
      zustand.ordner.push(neuer);
      zustand.angelegt.push(b.name);
      return antwort(200, { id: neuer.id });
    }
    /* Verschieben. */
    if (url.indexOf('addParents=') !== -1 && e && e.method === 'PATCH') {
      const ziel = decodeURIComponent(url.match(/addParents=([^&]+)/)[1]);
      const weg = url.match(/removeParents=([^&]+)/);
      zustand.verschoben.push({ ziel: ziel, weg: weg ? decodeURIComponent(weg[1]) : null });
      if (zustand.datei) zustand.datei.parents = [ziel];
      return antwort(200, { id: zustand.datei && zustand.datei.id });
    }
    if (url.indexOf('alt=media') !== -1) {
      return antwort(200, zustand.inhalt === null ? '' : JSON.stringify(zustand.inhalt));
    }
    if (url.indexOf('/upload/drive/v3/files') !== -1) {
      zustand.uploads++;
      zustand.datei = zustand.datei || { id: 'neu1' };
      return antwort(200, { id: zustand.datei.id });
    }
    return antwort(404, {});
  };
  return zustand;
}

function sitzungAttrappe() {
  const d = {};
  return { getItem: k => (k in d ? d[k] : null), setItem: (k, v) => { d[k] = String(v); },
    removeItem: k => { delete d[k]; }, _d: d };
}

function bau(gisOpt, driveOpt) {
  const gis = gisAttrappe(gisOpt);
  const dr = driveAttrappe(driveOpt);
  const s = sitzungAttrappe();
  const a = DW.erzeuge({ clientId: 'abc.apps.googleusercontent.com', google: gis,
    fetchFn: dr.fetch, sitzung: s, jetzt: () => 1750000000000 });
  return { a, gis, dr, s };
}

(async () => {

/* --- Verfügbarkeit --- */
{
  const { a } = bau();
  p('vorhanden mit Client-ID', a.vorhanden(), true);
  const ohne = DW.erzeuge({ clientId: '', google: null, fetchFn: null });
  p('ohne alles nicht vorhanden', ohne.vorhanden(), false);
  p('Status meldet den Grund', ohne.status().fehler !== null, true);
  await wirft('laden ohne GIS', () => ohne.laden(), 'nicht geladen');
}

/* --- Anmeldung --- */
{
  const { a, s } = bau();
  p('vorher nicht angemeldet', a.status().angemeldet, false);
  p('anmelden klappt', await a.anmelden(), true);
  p('danach angemeldet', a.status().angemeldet, true);
  p('Konto kleingeschrieben', a.status().konto, 'dennis@example.de');
  p('Token in der Sitzung', s._d.homeiq_token !== undefined, true);

  await a.abmelden();
  p('nach Abmelden leer', a.status().angemeldet, false);
  p('Token entfernt', s._d.homeiq_token, undefined);
}

/* --- Fehlendes Drive-Häkchen --- */
{
  const { a } = bau({ scopeAbgelehnt: true });
  await wirft('Scope abgelehnt', () => a.anmelden(), 'nicht erlaubt');
}
{
  const { a } = bau({ fehler: 'access_denied' });
  await wirft('Anmeldung abgebrochen', () => a.anmelden(), 'abgebrochen');
}
{
  /* Nur was der Mensch selbst geschlossen oder verweigert hat, führt
     zur Frage "offline weiterarbeiten?". Ein vom Browser
     blockiertes Fenster hat er nie gesehen. */
  const art = async o => !!(await bau(o).a.anmelden().then(() => null, e => e)).abgebrochen;
  p('was als Abbruch zählt', [await art({ fehler: 'access_denied' }), await art({ scopeAbgelehnt: true }),
    await art({ fehlerTyp: 'popup_closed' }), await art({ fehlerTyp: 'popup_failed_to_open' }),
    await art({ fehler: 'server_error' })], [true, true, true, false, false]);
}

/* --- Laden --- */
{
  const { a } = bau({}, { datei: null });
  p('leeres Drive ergibt null', await a.laden(), null);
}
{
  const { a } = bau({}, {
    datei: { id: 'd1', appProperties: { stand: '1700000000000' }, modifiedTime: '2026-01-01T00:00:00Z' },
    inhalt: { name: 'Haus', geraete: [] }
  });
  p('Objekt geladen', (await a.laden()).name, 'Haus');
  p('Stand ohne Herunterladen', await a.stand(), 1700000000000);
}
{
  /* Ältere Datei ohne appProperties: Änderungszeit zählt */
  const { a } = bau({}, { datei: { id: 'd1', modifiedTime: '2026-01-01T00:00:00Z' }, inhalt: {} });
  p('Rückfall auf modifiedTime', await a.stand(), Date.parse('2026-01-01T00:00:00Z'));
}
{
  /* Beschädigte Datei in Drive: muss abgelehnt werden, nicht als
     "noch nichts da" durchgehen. Der eigene fetch muss beim Erzeugen
     übergeben werden – später getauscht greift er nicht mehr. */
  const kaputterFetch = async (url) => url.indexOf('alt=media') !== -1
    ? { ok: true, status: 200, text: async () => '{kaputt', json: async () => null }
    : { ok: true, status: 200, json: async () => ({ files: [{ id: 'd1' }] }) };
  const a = DW.erzeuge({ clientId: 'abc', google: gisAttrappe(),
    fetchFn: kaputterFetch, sitzung: sitzungAttrappe() });
  await wirft('kaputtes JSON abgelehnt', () => a.laden(), 'kein gültiges JSON');

  /* Leere Datei ist dagegen legitim: angelegt, noch nichts drin */
  const leererFetch = async (url) => url.indexOf('alt=media') !== -1
    ? { ok: true, status: 200, text: async () => '', json: async () => null }
    : { ok: true, status: 200, json: async () => ({ files: [{ id: 'd1' }] }) };
  const b = DW.erzeuge({ clientId: 'abc', google: gisAttrappe(),
    fetchFn: leererFetch, sitzung: sitzungAttrappe() });
  p('leere Datei ergibt null', await b.laden(), null);
}

/* --- Sichern --- */
{
  const { a, dr } = bau({}, { datei: null });
  p('erster Upload', await a.sichern({ name: 'Neu', geaendert: '2026-05-01T10:00:00Z' }), true);
  p('einmal hochgeladen', dr.uploads, 1);
  p('als POST angelegt', dr.rufe.some(r => r.methode === 'POST'), true);
}
{
  const { a, dr } = bau({}, { datei: { id: 'd1', appProperties: { stand: '1000' } } });
  await a.sichern({ name: 'Neuer', geaendert: '2026-05-01T10:00:00Z' });
  p('bestehende Datei geändert', dr.rufe.some(r => r.methode === 'PATCH'), true);
}
{
  /* Drive ist neuer: nicht überschreiben */
  const spaeter = Date.parse('2027-01-01T00:00:00Z');
  const { a, dr } = bau({}, { datei: { id: 'd1', appProperties: { stand: String(spaeter) } } });
  await wirft('neuerer Stand geschützt',
    () => a.sichern({ name: 'Alt', geaendert: '2026-05-01T10:00:00Z' }), 'neuerer Stand');
  p('nichts hochgeladen', dr.uploads, 0);
}
{
  const { a } = bau();
  const zirkel = {}; zirkel.selbst = zirkel;
  await wirft('Zirkelbezug abgelehnt', () => a.sichern(zirkel), 'JSON');
}

/* --- Abgelaufenes Token --- */
{
  const { a, gis, dr } = bau({}, { einmal401: true, datei: null });
  await a.anmelden();
  const vorher = gis._anzahl();
  p('Anfrage nach Erneuerung erfolgreich', await a.laden(), null);
  p('genau einmal erneuert', gis._anzahl() - vorher, 1);
}

/* --- Fehlerarten --- */
{
  const { a } = bau();
  p('Speicher voll', a.fehlerArt({ status: 403, grund: 'storageQuotaExceeded' }), 'speicher');
  p('Berechtigung', a.fehlerArt({ status: 403, grund: '' }), 'berechtigung');
  p('Drosselung ist kein Rechteproblem', a.fehlerArt({ status: 403, grund: 'rateLimitExceeded' }), 'unbekannt');
  p('Netzfehler', a.fehlerArt(new TypeError('failed to fetch')), 'netz');
  p('nichts übergeben', a.fehlerArt(null), 'unbekannt');
}

/* --- Dieselbe Schnittstelle wie der Android-Adapter --- */
{
  const DA = require(path.join(__dirname, '..', 'public', 'js', 'drive.js'));
  const android = DA.erzeuge({ bruecke: null });
  const { a } = bau();
  for (const name of ['laden', 'sichern', 'status', 'vorhanden']) {
    p('beide bieten ' + name, [typeof android[name], typeof a[name]], ['function', 'function']);
  }
}

/* ---------- Rechte der Anmeldung ---------- */

/* Ohne "email" nennt Google beim Prüfen des Tokens keine Adresse,
   und eine Anmeldepflicht am KI-Endpunkt waere nicht umsetzbar. */
p('Scope enthaelt drive.file', DW.SCOPE.indexOf('drive.file') !== -1, true);
p('Scope enthaelt openid', DW.SCOPE.indexOf('openid') !== -1, true);
p('Scope enthaelt email', /(^|\s)email(\s|$)/.test(DW.SCOPE), true);
p('Pflichtrecht ist drive.file', DW.PFLICHT_SCOPE, 'https://www.googleapis.com/auth/drive.file');

/* Geprüft wird nur das Recht mit eigenem Häkchen. Gegen den ganzen
   Scope-String geprüft, schlüge die Anmeldung fehl, obwohl Drive
   erlaubt wurde. */
{
  const geprueft = [];
  const gis = { accounts: { oauth2: {
    initTokenClient: (e) => ({ requestAccessToken: () => e.callback({ access_token: 'tok' }) }),
    hasGrantedAllScopes: (antwort, scope) => { geprueft.push(scope); return true; }
  } } };
  const d = DW.erzeuge({ clientId: 'cid', google: gis,
    fetchFn: () => Promise.resolve({ ok: false, status: 401, json: () => Promise.resolve({}) }),
    sitzung: null });
  await d.anmelden().then(() => {}, () => {});
  p('nur drive.file geprueft', geprueft, ['https://www.googleapis.com/auth/drive.file']);
  p('nach der Anmeldung ein Token', d.tokenLesen(), 'tok');
  await d.abmelden();
  p('nach dem Abmelden keins', d.tokenLesen(), null);
}

p('ohne Anmeldung kein Token',
  DW.erzeuge({ clientId: 'cid', google: null, sitzung: null }).tokenLesen(), null);

/* ---------- Kontoauswahl ---------- */

/* Wer zwei Adressen hat, muss waehlen koennen. Ohne
   prompt 'select_account' nimmt Google stillschweigend die einzige
   offene Sitzung - und die zweite Adresse bliebe unerreichbar. */
{
  const u = bau();
  await u.a.anmelden(true);
  p('erzwungene Auswahl sagt es Google', u.gis._prompts().slice(-1)[0], 'select_account');
  p('und loescht das alte Konto vorher', u.a.status().konto !== null, true);
}

{
  const u = bau();
  await u.a.anmelden(false);
  p('ohne Erzwingen bleibt es Google ueberlassen', u.gis._prompts().slice(-1)[0], '');
}

{
  /* Das stille Erneuern darf niemanden behelligen: Es laeuft im
     Hintergrund, wenn ein Token abgelaufen ist. */
  const u = bau({ datei: { id: 'd1' }, inhalt: { a: 1 } });
  await u.a.anmelden(false);
  u.gis.accounts.oauth2.rufe = [];
  await u.a.laden().catch(() => null);
  const still = u.gis._prompts();
  p('stilles Erneuern fragt nicht',
    still.every(x => x === 'none' || x === undefined || x === ''), true);
}

/* --- Ordner und Umzug --- */
{
  /* Erstes Sichern ohne alles: beide Ordner entstehen, die Datei
     wird gleich darin angelegt. */
  const { a, dr } = bau({}, {});
  await a.anmelden();
  await a.sichern({ geaendert: '2026-12-18T10:00:00.000Z', objekte: [] });
  p('HomeIQ und Daten angelegt', dr.angelegt, ['HomeIQ', 'Daten']);
  p('nichts verschoben', dr.verschoben.length, 0);
}

{
  /* Zweites Sichern in derselben Sitzung: die Ordner sind bekannt,
     es wird nicht erneut gesucht oder angelegt. */
  const { a, dr } = bau({}, {});
  await a.anmelden();
  await a.sichern({ geaendert: '2026-12-18T10:00:00.000Z', objekte: [] });
  const nachErstem = dr.angelegt.length;
  await a.sichern({ geaendert: '2026-12-18T11:00:00.000Z', objekte: [] });
  p('Ordner nur einmal angelegt', dr.angelegt.length, nachErstem);
}

{
  /* Der Umzug: eine Datei aus der Wurzel landet in HomeIQ/Daten,
     und zwar verschoben, nicht kopiert. */
  const { a, dr } = bau({}, {
    datei: { id: 'alt1', modifiedTime: '2026-12-01T00:00:00.000Z', parents: ['root'] }
  });
  await a.anmelden();
  await a.sichern({ geaendert: '2026-12-18T10:00:00.000Z', objekte: [] });
  p('genau ein Umzug', dr.verschoben.length, 1);
  p('aus der Wurzel heraus', dr.verschoben[0].weg, 'root');
  p('in den Daten-Ordner', dr.verschoben[0].ziel, dr.ordner[1].id);
  p('keine zweite Datei angelegt', dr.datei.id, 'alt1');
}

{
  /* Liegt sie schon richtig, wird nicht noch einmal verschoben. */
  const { a, dr } = bau({}, {
    ordner: [{ id: 'ordA', name: 'HomeIQ', parents: [] },
             { id: 'ordB', name: 'Daten', parents: ['ordA'] }],
    datei: { id: 'alt1', modifiedTime: '2026-12-01T00:00:00.000Z', parents: ['ordB'] }
  });
  await a.anmelden();
  await a.sichern({ geaendert: '2026-12-18T10:00:00.000Z', objekte: [] });
  p('kein unnoetiger Umzug', dr.verschoben.length, 0);
  p('vorhandene Ordner genutzt', dr.angelegt.length, 0);
}

{
  /* Laden findet die Datei auch nach dem Umzug: die Suche fragt
     nach dem Namen, nicht nach dem Platz. */
  const { a } = bau({}, {
    ordner: [{ id: 'ordA', name: 'HomeIQ', parents: [] },
             { id: 'ordB', name: 'Daten', parents: ['ordA'] }],
    datei: { id: 'alt1', modifiedTime: '2026-12-01T00:00:00.000Z', parents: ['ordB'] },
    inhalt: { schemaVersion: 2, objekte: [{ name: 'Zuhause' }] }
  });
  await a.anmelden();
  const geladen = await a.laden();
  p('Datei im Ordner gefunden', geladen.objekte[0].name, 'Zuhause');
}

{
  /* Scheitert das Anlegen des Ordners, wird trotzdem gesichert.
     Ordnung ist kein Grund, einen Stand zu verlieren. */
  const gis = gisAttrappe({});
  const dr = driveAttrappe({});
  const echt = dr.fetch;
  dr.fetch = async (url, e) => {
    if (url.indexOf('/drive/v3/files?fields=id') !== -1 && e && e.method === 'POST') {
      return { ok: false, status: 500, json: async () => ({ error: {} }), text: async () => '' };
    }
    return echt(url, e);
  };
  const a = DW.erzeuge({ clientId: 'abc.apps.googleusercontent.com', google: gis,
    fetchFn: dr.fetch, sitzung: sitzungAttrappe(), jetzt: () => 1750000000000 });
  await a.anmelden();
  p('gesichert trotz Ordnerfehler',
    await a.sichern({ geaendert: '2026-12-18T10:00:00.000Z', objekte: [] }), true);
  p('Daten sind oben angekommen', dr.uploads, 1);
}

/* --- Der stille Versuch kennt kein Scheitern --- */
{
  /* Google antwortet mit popup_closed: kein Token ohne Dialog.
     Das ist beim Start der Normalfall fuer jeden, der sich nie
     angemeldet hat - und darf keinen Fehler erzeugen. */
  const gis = gisAttrappe({ fehlerTyp: 'popup_closed' });
  const dr = driveAttrappe({});
  const a = DW.erzeuge({ clientId: 'abc.apps.googleusercontent.com', google: gis,
    fetchFn: dr.fetch, sitzung: sitzungAttrappe(), jetzt: () => 1750000000000 });
  let gefangen = null;
  await a.laden().catch((e) => { gefangen = e; });
  p('als Lage gemeldet, nicht als Ausfall', gefangen && gefangen.nichtAngemeldet, true);
  p('und so einsortiert', DW.fehlerArt ? DW.fehlerArt(gefangen) : a.fehlerArt(gefangen), 'anmeldung');
  p('kein Netzaufruf versucht', dr.rufe.length, 0);
}

{
  /* Beim ausdruecklichen Anmelden bleibt ein Abbruch ein Fehler:
     Dort hat der Mensch geklickt und erwartet eine Antwort. */
  const gis = gisAttrappe({ fehlerTyp: 'popup_closed' });
  const dr = driveAttrappe({});
  const a = DW.erzeuge({ clientId: 'abc.apps.googleusercontent.com', google: gis,
    fetchFn: dr.fetch, sitzung: sitzungAttrappe(), jetzt: () => 1750000000000 });
  let gefangen = null;
  await a.anmelden().catch((e) => { gefangen = e; });
  p('Abbruch wird gemeldet', /abgebrochen/.test(gefangen && gefangen.message), true);
  p('aber nicht als fehlende Anmeldung', !!(gefangen && gefangen.nichtAngemeldet), false);
}

{
  /* Google antwortet gar nicht. Ohne Frist haengt der Start fuer
     immer und die Seite wird nie fertig. */
  const gis = gisAttrappe({ stumm: true });
  const dr = driveAttrappe({});
  const a = DW.erzeuge({ clientId: 'abc.apps.googleusercontent.com', google: gis,
    fetchFn: dr.fetch, sitzung: sitzungAttrappe(), jetzt: () => 1750000000000,
    stillFristMs: 20 });
  const begonnen = Date.now();
  let gefangen = null;
  await a.laden().catch((e) => { gefangen = e; });
  p('gibt auf statt zu haengen', gefangen && gefangen.nichtAngemeldet, true);
  p('und zwar zuegig', Date.now() - begonnen < 1000, true);
}

/* --- Ein abgelaufenes Token ist keine Anmeldung --- */
{
  /* Genau die Lage aus der Konsole: Ein Token liegt noch im
     Speicher, Drive antwortet mit 401, und die Oberflaeche meldet
     trotzdem "Angemeldet als ...". */
  const sitz = sitzungAttrappe();
  sitz.setItem('homeiq_token', 'altes-token');
  sitz.setItem('homeiq_token_bis', String(1750000000000 - 1000));
  sitz.setItem('homeiq_konto', 'dennis@example.de');
  const a = DW.erzeuge({ clientId: 'abc.apps.googleusercontent.com',
    google: gisAttrappe({ fehlerTyp: 'popup_closed' }),
    fetchFn: driveAttrappe({}).fetch, sitzung: sitz, jetzt: () => 1750000000000 });
  const st = a.status();
  p('gilt nicht als angemeldet', st.angemeldet, false);
  p('Konto bleibt bekannt', st.konto, 'dennis@example.de');
  p('und ist aus dem Speicher geraeumt', sitz.getItem('homeiq_token'), null);
}

{
  /* Mit Laufzeit gilt es. */
  const sitz = sitzungAttrappe();
  sitz.setItem('homeiq_token', 'frisches-token');
  sitz.setItem('homeiq_token_bis', String(1750000000000 + 600000));
  const a = DW.erzeuge({ clientId: 'abc.apps.googleusercontent.com',
    google: gisAttrappe({}), fetchFn: driveAttrappe({}).fetch,
    sitzung: sitz, jetzt: () => 1750000000000 });
  p('gueltiges Token zaehlt', a.status().angemeldet, true);
}

{
  /* Aus einer aelteren Fassung ohne vermerkte Grenze: gilt als
     abgelaufen. Frueher bekam es eine Chance - und genau daran hing
     eine Anzeige "angemeldet", hinter der nichts mehr stand: jede
     Anfrage lief in ein 401, der Abgleich gab stillschweigend auf. */
  const sitz = sitzungAttrappe();
  sitz.setItem('homeiq_token', 'token-ohne-grenze');
  const a = DW.erzeuge({ clientId: 'abc.apps.googleusercontent.com',
    google: gisAttrappe({}), fetchFn: driveAttrappe({}).fetch,
    sitzung: sitz, jetzt: () => 1750000000000 });
  p('Token ohne Grenze gilt nicht', a.status().angemeldet, false);
  p('und ist geraeumt', sitz.getItem('homeiq_token'), null);
}

{
  /* Antwortet Drive mit 401 und der stille Nachholversuch scheitert,
     wird das Token weggeworfen - sonst blitzt bei jedem Zugriff
     wieder ein Fenster auf. */
  const sitz = sitzungAttrappe();
  sitz.setItem('homeiq_token', 'totes-token');
  sitz.setItem('homeiq_token_bis', String(1750000000000 + 600000));
  const dr = driveAttrappe({});
  dr.fetch = async () => ({ ok: false, status: 401,
    json: async () => ({ error: {} }), text: async () => '' });
  const a = DW.erzeuge({ clientId: 'abc.apps.googleusercontent.com',
    google: gisAttrappe({ fehlerTyp: 'popup_closed' }), fetchFn: dr.fetch,
    sitzung: sitz, jetzt: () => 1750000000000 });
  let gefangen = null;
  await a.laden().catch((e) => { gefangen = e; });
  p('als fehlende Anmeldung gemeldet', gefangen && gefangen.nichtAngemeldet, true);
  p('Token weggeworfen', sitz.getItem('homeiq_token'), null);
  p('danach nicht mehr angemeldet', a.status().angemeldet, false);
}

{
  /* Die Laufzeit aus Googles Antwort wird vermerkt. */
  const sitz = sitzungAttrappe();
  const a = DW.erzeuge({ clientId: 'abc.apps.googleusercontent.com',
    google: gisAttrappe({ laufzeit: 3600 }), fetchFn: driveAttrappe({}).fetch,
    sitzung: sitz, jetzt: () => 1750000000000 });
  await a.anmelden();
  p('Grenze vermerkt', Number(sitz.getItem('homeiq_token_bis')),
    1750000000000 + 3540 * 1000);
}

/* --- Das Konto ueberlebt den Neustart --- */
{
  /* Der eigentliche Grund, warum beim Start nichts passierte: Das
     Konto lag in der Sitzung und war nach dem Schliessen des
     Browsers weg. Ohne Konto versucht die App gar nichts. */
  const bleibt = sitzungAttrappe();          /* steht fuer localStorage */
  const sitz1 = sitzungAttrappe();
  const a1 = DW.erzeuge({ clientId: 'abc.apps.googleusercontent.com',
    google: gisAttrappe({}), fetchFn: driveAttrappe({}).fetch,
    sitzung: sitz1, dauerhaft: bleibt, jetzt: () => 1750000000000 });
  await a1.anmelden();
  await a1.konto ? a1.konto() : null;

  /* Neue Sitzung, dieselbe Maschine. */
  const a2 = DW.erzeuge({ clientId: 'abc.apps.googleusercontent.com',
    google: gisAttrappe({}), fetchFn: driveAttrappe({}).fetch,
    sitzung: sitzungAttrappe(), dauerhaft: bleibt, jetzt: () => 1750000000000 });
  p('Konto ist noch bekannt', !!a2.status().konto, true);
  p('Token aber nicht', a2.status().angemeldet, false);
}

{
  /* Wer sich vor dieser Aenderung angemeldet hat, hat das Konto
     noch in der Sitzung liegen. Es wird uebernommen statt
     verworfen. */
  const sitz = sitzungAttrappe();
  sitz.setItem('homeiq_konto', 'alt@example.de');
  const bleibt = sitzungAttrappe();
  const a = DW.erzeuge({ clientId: 'abc.apps.googleusercontent.com',
    google: gisAttrappe({}), fetchFn: driveAttrappe({}).fetch,
    sitzung: sitz, dauerhaft: bleibt, jetzt: () => 1750000000000 });
  p('altes Konto gefunden', a.status().konto, 'alt@example.de');
  p('und dauerhaft uebernommen', bleibt.getItem('homeiq_konto'), 'alt@example.de');
}

{
  /* Abmelden raeumt beide Ablagen. */
  const bleibt = sitzungAttrappe();
  bleibt.setItem('homeiq_konto', 'wer@example.de');
  const a = DW.erzeuge({ clientId: 'abc.apps.googleusercontent.com',
    google: gisAttrappe({}), fetchFn: driveAttrappe({}).fetch,
    sitzung: sitzungAttrappe(), dauerhaft: bleibt, jetzt: () => 1750000000000 });
  await a.abmelden();
  p('Konto vergessen', bleibt.getItem('homeiq_konto'), null);
}

{
  /* Der Abruf der Adresse scheitert. Trotzdem muss haengenbleiben,
     dass hier jemand mit Drive arbeitet - sonst faengt der naechste
     Start wieder bei null an. */
  const bleibt = sitzungAttrappe();
  const dr = driveAttrappe({});
  const echt = dr.fetch;
  dr.fetch = async (url, e) => {
    if (url.indexOf('oauth2/v3/userinfo') !== -1) {
      return { ok: false, status: 500, json: async () => ({}), text: async () => '' };
    }
    return echt(url, e);
  };
  const a = DW.erzeuge({ clientId: 'abc.apps.googleusercontent.com',
    google: gisAttrappe({}), fetchFn: dr.fetch,
    sitzung: sitzungAttrappe(), dauerhaft: bleibt, jetzt: () => 1750000000000 });
  await a.anmelden();
  p('Adresse fehlt', a.status().konto, null);
  p('Verbindung trotzdem vermerkt', a.status().verbunden, true);
}

{
  /* Frisches Geraet: nichts vermerkt, also nichts nachzuholen. */
  const a = DW.erzeuge({ clientId: 'abc.apps.googleusercontent.com',
    google: gisAttrappe({}), fetchFn: driveAttrappe({}).fetch,
    sitzung: sitzungAttrappe(), dauerhaft: sitzungAttrappe(),
    jetzt: () => 1750000000000 });
  p('nichts vermerkt', a.status().verbunden, false);
}

{
  /* Abmelden loescht auch den Vermerk - sonst kaeme beim naechsten
     Start wieder ein Anmeldefenster. */
  const bleibt = sitzungAttrappe();
  const a = DW.erzeuge({ clientId: 'abc.apps.googleusercontent.com',
    google: gisAttrappe({}), fetchFn: driveAttrappe({}).fetch,
    sitzung: sitzungAttrappe(), dauerhaft: bleibt, jetzt: () => 1750000000000 });
  await a.anmelden();
  await a.abmelden();
  p('Vermerk weg', a.status().verbunden, false);
}

{
  /* Derselbe Stand liegt schon oben: nicht noch einmal uebertragen.
     Auf dem Telefon ist das Datenvolumen fuer nichts. */
  const dr = driveAttrappe({
    datei: { id: 'd1', modifiedTime: '2026-12-01T00:00:00.000Z',
             appProperties: { stand: String(Date.parse('2026-12-18T10:00:00.000Z')) },
             parents: ['ordB'] },
    ordner: [{ id: 'ordA', name: 'HomeIQ', parents: [] },
             { id: 'ordB', name: 'Daten', parents: ['ordA'] }]
  });
  const a = DW.erzeuge({ clientId: 'abc.apps.googleusercontent.com',
    google: gisAttrappe({}), fetchFn: dr.fetch, sitzung: sitzungAttrappe(),
    dauerhaft: sitzungAttrappe(), jetzt: () => 1750000000000 });
  await a.anmelden();
  const vorher = dr.uploads;
  await a.sichern({ geaendert: '2026-12-18T10:00:00.000Z', objekte: [] });
  p('nichts uebertragen', dr.uploads, vorher);
}

{
  /* Ein neuerer Stand wird uebertragen. */
  const dr = driveAttrappe({
    datei: { id: 'd1', modifiedTime: '2026-12-01T00:00:00.000Z',
             appProperties: { stand: String(Date.parse('2026-12-18T10:00:00.000Z')) },
             parents: ['ordB'] },
    ordner: [{ id: 'ordA', name: 'HomeIQ', parents: [] },
             { id: 'ordB', name: 'Daten', parents: ['ordA'] }]
  });
  const a = DW.erzeuge({ clientId: 'abc.apps.googleusercontent.com',
    google: gisAttrappe({}), fetchFn: dr.fetch, sitzung: sitzungAttrappe(),
    dauerhaft: sitzungAttrappe(), jetzt: () => 1750000000000 });
  await a.anmelden();
  const vorher = dr.uploads;
  await a.sichern({ geaendert: '2026-12-19T10:00:00.000Z', objekte: [] });
  p('neuerer Stand geht hoch', dr.uploads, vorher + 1);
}

console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
process.exit(fehler ? 1 : 0);
})();
