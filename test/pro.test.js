'use strict';

/**
 * Prüft den Pro-Zugang ohne Netz.
 *
 * Statt einzelner vorgegebener Antworten steht hier ein kleines
 * Firestore, das sich merkt, was geschrieben wurde, und
 * Vorbedingungen durchsetzt. Nur so lässt sich zeigen, worauf es
 * ankommt: dass zwei gleichzeitige Anfragen nicht dasselbe
 * Kontingent zweimal ausgeben.
 */

const Pro = require('../pro.js');
const KI = require('../ki.js');

let ok = 0, fehler = 0;
function p(n, ist, soll) {
  if (JSON.stringify(ist) === JSON.stringify(soll)) ok++;
  else { fehler++; sagen('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(ist) + '\n  soll: ' + JSON.stringify(soll)); }
}

/* Was der Server ins Protokoll schreibt, ist hier gewollt und würde
   den Lauf nur zumüllen. Gesammelt wird es trotzdem. */
const protokoll = [];
const sagen = console.log;
console.error = console.log = (...a) => protokoll.push(a.join(' '));
const NUMMER = '258276716536';
const EIGENE = NUMMER + '-web.apps.googleusercontent.com';
const SECRET = 'ein-langes-kennwort-fuer-tests';
const JETZT = Date.parse('2026-12-30T10:00:00Z');

/* ---------- Nachgebaute Außenwelt ---------- */

const verpackt = w => w === null ? { nullValue: null }
  : typeof w === 'boolean' ? { booleanValue: w }
    : typeof w === 'number' ? { integerValue: String(w) }
      : w instanceof Date ? { timestampValue: w.toISOString() } : { stringValue: w };

function welt(o) {
  const w = {
    konten: new Map(), zaehler: 0, rufe: [], vertex: 0,
    vertexFehler: false, dbFehler: false, dbFehlt: false, metaFehler: false,
    jetzt: JETZT, vorSchreiben: null, tokens: {}
  };
  Object.assign(w, o);
  w.setze = (email, felder) => {
    const f = {};
    Object.keys(felder).forEach(k => { f[k] = verpackt(felder[k]); });
    w.konten.set(email, { fields: f, updateTime: 'stand-' + (++w.zaehler) });
  };
  w.wert = (email, feld) => {
    const d = w.konten.get(email);
    return d && d.fields[feld] ? Object.values(d.fields[feld])[0] : undefined;
  };
  /* tok-a@b.de ist ein gültiges Token für a@b.de aus unserer App. */
  const antwort = (status, json, text) => ({
    ok: status < 300, status, json: async () => json, text: async () => text
  });
  w.hole = async (url, opt) => {
    w.rufe.push({ url, opt });
    if (url.indexOf('http://metadata.google.internal') === 0) {
      if (w.metaFehler) throw new Error('Metadatenserver weg');
      if (/numeric-project-id$/.test(url)) return antwort(200, null, NUMMER);
      if (/project-id$/.test(url)) return antwort(200, null, 'homeiq-test');
      return antwort(200, { access_token: 'dienst', expires_in: 3600 });
    }
    if (url.indexOf('https://oauth2.googleapis.com/tokeninfo') === 0) {
      const t = decodeURIComponent(url.split('_token=')[1]);
      if (w.tokens[t]) return antwort(200, w.tokens[t]);
      if (t.indexOf('tok-') === 0) {
        return antwort(200, { aud: EIGENE, email: t.slice(4), email_verified: 'true' });
      }
      return antwort(400, { error: 'invalid_token' });
    }
    if (url.indexOf('https://firestore.googleapis.com/') === 0) {
      await new Promise(r => setTimeout(r, 0));
      if (w.dbFehler) return antwort(500, { error: { status: 'INTERNAL', message: 'kaputt' } });
      if (w.dbFehlt) {
        return antwort(404, { error: { status: 'NOT_FOUND',
          message: 'The database (default) does not exist for project homeiq-test' } });
      }
      const wurzel = 'projects/homeiq-test/databases/(default)/documents/proUsers/';
      if (/:runQuery$/.test(url)) {
        const f = JSON.parse(opt.body).structuredQuery.where.fieldFilter;
        const t = [...w.konten.entries()].filter(([, d]) => {
          const x = (d.fields[f.field.fieldPath] || {}).timestampValue;
          return f.op === 'LESS_THAN' && x && Date.parse(x) < Date.parse(f.value.timestampValue);
        });
        w.suchen = (w.suchen || 0) + 1;
        if (w.suchFehler) return antwort(403, [{ error: { status: 'PERMISSION_DENIED', message: 'nein' } }]);
        return antwort(200, t.length ? t.map(([e, d]) =>
          ({ document: Object.assign({ name: wurzel + e }, d) })) : [{ readTime: 'x' }]);
      }
      if (/:commit$/.test(url)) {
        const s = JSON.parse(opt.body).writes[0];
        if (s.delete) {
          if (w.vorSchreiben) { const f = w.vorSchreiben; w.vorSchreiben = null; f(); }
          const wen = s.delete.slice(wurzel.length);
          if (s.currentDocument && (!w.konten.get(wen) ||
              w.konten.get(wen).updateTime !== s.currentDocument.updateTime)) {
            return antwort(400, { error: { status: 'FAILED_PRECONDITION', message: 'stale' } });
          }
          w.konten.delete(wen);
          return antwort(200, { writeResults: [{}] });
        }
        const email = s.update.name.slice(wurzel.length);
        if (w.vorSchreiben) { const f = w.vorSchreiben; w.vorSchreiben = null; f(); }
        const da = w.konten.get(email);
        if (s.currentDocument && (!da || da.updateTime !== s.currentDocument.updateTime)) {
          return antwort(400, { error: { status: 'FAILED_PRECONDITION', message: 'stale' } });
        }
        const felder = Object.assign({}, da ? da.fields : {});
        s.updateMask.fieldPaths.forEach(k => { felder[k] = s.update.fields[k]; });
        (s.updateTransforms || []).forEach(t => {
          felder[t.fieldPath] = { timestampValue: new Date(w.jetzt).toISOString() };
        });
        w.konten.set(email, { fields: felder, updateTime: 'stand-' + (++w.zaehler) });
        return antwort(200, { writeResults: [{}] });
      }
      const rest = url.split('/documents/proUsers')[1];
      if (rest[0] === '?') {
        const alle = [...w.konten.entries()];
        const ab = Number((/pageToken=(\d+)/.exec(rest) || [])[1] || 0);
        const stueck = alle.slice(ab, ab + 2);      /* kleine Seiten, damit geblättert wird */
        const r = { documents: stueck.map(([e, d]) => Object.assign({ name: wurzel + e }, d)) };
        if (ab + 2 < alle.length) r.nextPageToken = String(ab + 2);
        return antwort(200, r);
      }
      const email = decodeURIComponent(rest.slice(1));
      const d = w.konten.get(email);
      if (!d) {
        return antwort(404, { error: { status: 'NOT_FOUND',
          message: 'Document "' + wurzel + email + '" not found.' } });
      }
      return antwort(200, Object.assign({ name: wurzel + email }, d));
    }
    if (/aiplatform/.test(url)) {
      w.vertex++;
      if (w.vertexFehler) return antwort(500, { error: { message: 'Vertex kaputt' } });
      return antwort(200, { candidates: [{ content: { parts: [{ text: '{"a":1}' }] } }] });
    }
    throw new Error('Unerwartete Adresse: ' + url);
  };
  return w;
}

const UMGEBUNG = { PRO_AN: 'an', ADMIN_SECRET: SECRET, KI_AN: 'an' };

function dienst(w, umgebung) {
  const u = Object.assign({}, UMGEBUNG, umgebung);
  const pro = Pro.erzeuge({
    einstellungen: Pro.einstellungen(u), hole: w.hole, jetzt: () => w.jetzt,
    antworte: (a, status, daten) => { a.writeHead(status, {}); a.end(JSON.stringify(daten)); }
  });
  const ki = KI.erzeuge({
    einstellungen: KI.einstellungen(u), hole: w.hole, jetzt: () => w.jetzt, pro
  });
  return { pro, ki };
}

let ip = 0;
function anfrage(kopf, koerper, methode) {
  const h = {};
  return {
    method: methode || 'POST', headers: kopf || {},
    socket: { remoteAddress: '10.0.0.' + (++ip) },
    on(e, fn) {
      h[e] = fn;
      if (e === 'error') setTimeout(() => {
        if (koerper) h.data(Buffer.from(koerper, 'utf8'));
        h.end();
      }, 0);
      return this;
    }
  };
}
function antwort() {
  const a = { status: 0, text: '' };
  a.writeHead = s => { a.status = s; };
  a.end = t => { a.text = t || ''; };
  a.daten = () => JSON.parse(a.text);
  return a;
}
async function ruf(fn, kopf, koerper, methode) {
  const a = antwort();
  await fn(a, anfrage(kopf, koerper, methode));
  return { status: a.status, daten: a.daten() };
}
const FRAGE = JSON.stringify({ zweck: 'hilfe', messages: [{ role: 'user', content: 'Was heißt E24?' }] });
const kiRuf = (d, email) => ruf(d.ki.bearbeite, { 'x-id-token': 'tok-' + email }, FRAGE);

(async () => {
  /* ---------- Einstellungen ---------- */
  p('Vorgabe ist aus', Pro.einstellungen({}).an, false);
  p('an schaltet ein', Pro.einstellungen({ PRO_AN: ' AN ' }).an, true);
  {
    const kopf = { 'x-id-token': 'tok-a@b.de' };
    const frage = async s => (await ruf(dienst(welt(), { PRO_SCHRANKEN: s }).pro.check, kopf)).daten;
    p('Schranke steht in der Auskunft', (await frage('an')).schranken, true);
    p('ohne Schalter steht dort nichts', 'schranken' in (await frage('')), false);
  }
  p('Kontingent Vorgabe', Pro.einstellungen({}).kontingent, 200);
  p('Kontingent aus der Umgebung', Pro.einstellungen({ PRO_KONTINGENT: '50' }).kontingent, 50);
  p('unsinniges Kontingent', Pro.einstellungen({ PRO_KONTINGENT: '-3' }).kontingent, 200);
  p('Tageslimit ohne Pro wie bisher', KI.einstellungen({}).tagesLimit, 200);
  p('Tageslimit mit Pro als Notbremse', KI.einstellungen({ PRO_AN: 'an' }).tagesLimit, 3000);
  p('eigener Wert gewinnt', KI.einstellungen({ PRO_AN: 'an', KI_TAGESLIMIT: '9' }).tagesLimit, 9);

  /* ---------- Kennung ---------- */
  p('kleingeschrieben', Pro.kontoKennung(' A@B.de '), 'a@b.de');
  ['', null, 'a', 'a@b', 'a/b@c.de', 'a@b.de/x', 'a b@c.de', 'x'.repeat(250) + '@b.de']
    .forEach(e => p('keine Kennung: ' + String(e).slice(0, 12), Pro.kontoKennung(e), null));

  /* ---------- Kennwort ---------- */
  p('richtiges Kennwort', Pro.secretStimmt(SECRET, SECRET), true);
  p('falsches Kennwort', Pro.secretStimmt(SECRET + 'x', SECRET), false);
  p('beides fehlt', Pro.secretStimmt(undefined, undefined), false);
  p('Variable fehlt', Pro.secretStimmt('', ''), false);
  p('zu kurzes Kennwort sperrt', Pro.secretStimmt('kurz', 'kurz'), false);

  /* ---------- Client-ID ---------- */
  p('eigene Client-ID', Pro.eigeneClientId(EIGENE, NUMMER), true);
  p('fremde Client-ID', Pro.eigeneClientId('999-x.apps.googleusercontent.com', NUMMER), false);
  p('Nummer nur als Anfang', Pro.eigeneClientId(NUMMER + '9-x.apps.googleusercontent.com', NUMMER), false);
  p('ohne Projektnummer nie', Pro.eigeneClientId('-x.apps.googleusercontent.com', ''), false);

  /* ---------- Pro oder nicht ---------- */
  const bis = t => ({ aktiv: true, gueltigBis: { zeit: t } });
  p('unbefristet', Pro.eintragIstPro({ aktiv: true, gueltigBis: null }, JETZT), true);
  p('noch gültig', Pro.eintragIstPro(bis('2027-01-01T00:00:00Z'), JETZT), true);
  p('abgelaufen', Pro.eintragIstPro(bis('2026-12-30T09:59:59Z'), JETZT), false);
  p('nicht aktiv', Pro.eintragIstPro({ aktiv: false, gueltigBis: null }, JETZT), false);
  p('"true" als Text zählt nicht', Pro.eintragIstPro({ aktiv: 'true' }, JETZT), false);
  p('Datum als Text ist nicht unbefristet',
    Pro.eintragIstPro({ aktiv: true, gueltigBis: '2020' }, JETZT), false);

  /* ---------- Abgeschaltet: alles wie vorher ---------- */
  {
    const w = welt(); const d = dienst(w, { PRO_AN: '' });
    for (const n of ['check', 'add', 'list']) {
      const r = await ruf(d.pro[n], { 'x-id-token': 'tok-a@b.de', 'x-secret': SECRET });
      p(n + ' aus', [r.status, r.daten.code], [503, 'AUS']);
    }
    p('ausgeschaltet fragt niemanden', w.rufe.length, 0);
    const r = await kiRuf(d, 'a@b.de');
    p('KI läuft ohne Pro wie bisher', r.status, 200);
    p('ohne Datenbank', w.rufe.some(x => /firestore/.test(x.url)), false);
  }

  /* ---------- Eigener Stand ---------- */
  {
    const w = welt(); const d = dienst(w, { KI_KONTEN: 'Chef@b.de' });
    const check = t => ruf(d.pro.check, t ? { 'x-id-token': t } : {});
    p('ohne Anmeldung', (await check('')).status, 401);
    p('ungültiges Token', (await check('quatsch')).status, 401);
    p('nur POST', (await ruf(d.pro.check, {}, null, 'GET')).status, 405);
    p('fremde Seite', (await ruf(d.pro.check, { origin: 'https://boese.example', host: 'x' })).status, 403);

    p('ohne Eintrag kein Pro', (await check('tok-a@b.de')).daten,
      { pro: false, frei: false, gespeichert: false, gueltigBis: null, kontingent: null });
    p('nachsehen legt nichts an', w.konten.size, 0);

    w.setze('a@b.de', { aktiv: true, gueltigBis: new Date('2027-01-30T00:00:00Z'),
      kontingentMonat: '2026-12', kontingentVerbraucht: 54, purchaseToken: 'geheim' });
    const r = await check('tok-a@b.de');
    p('Pro mit Stand', r.daten, { pro: true, frei: false, gespeichert: true, gueltigBis: '2027-01-30T00:00:00.000Z',
      kontingent: { monat: '2026-12', gesamt: 200, verbraucht: 54, rest: 146 } });
    p('Freikonto', (await check('tok-chef@b.de')).daten.frei, true);

    /* Ein Pro-Kunde meldet sich bei einer fremden App an. Deren
       Token darf hier nichts wert sein. */
    w.tokens.fremd = { aud: '999-x.apps.googleusercontent.com', email: 'a@b.de', email_verified: 'true' };
    p('Token einer fremden App', (await check('fremd')).status, 401);

    /* "Weiß ich nicht" ist nicht "kein Pro". */
    w.dbFehler = true;
    let s = await check('tok-a@b.de');
    p('Datenbank gestört', [s.status, s.daten.code, 'pro' in s.daten], [503, 'NICHT_PRUEFBAR', false]);
    w.dbFehler = false; w.dbFehlt = true;
    s = await check('tok-a@b.de');
    p('Datenbank nicht angelegt', [s.status, s.daten.code], [503, 'NICHT_PRUEFBAR']);
    p('Grund steht im Protokoll', protokoll.some(z => /does not exist/.test(z)), true);
  }
  {
    const w = welt({ metaFehler: true }); const d = dienst(w);
    const s = await ruf(d.pro.check, { 'x-id-token': 'tok-a@b.de' });
    p('Projektnummer unbekannt', [s.status, s.daten.code], [503, 'NICHT_PRUEFBAR']);
  }

  /* ---------- KI nur mit Pro ---------- */
  {
    const w = welt(); const d = dienst(w, { KI_KONTEN: 'chef@b.de' });
    p('KI verlangt jetzt Anmeldung', d.ki.zustand().login, true);
    p('ohne Anmeldung', (await ruf(d.ki.bearbeite, {}, FRAGE)).status, 401);
    let r = await kiRuf(d, 'a@b.de');
    p('ohne Pro', [r.status, r.daten.code], [403, 'PRO_NOETIG']);
    p('ohne Pro kein KI-Aufruf', w.vertex, 0);

    w.setze('a@b.de', { aktiv: true, gueltigBis: null, quelle: 'playstore', purchaseToken: 'x' });
    r = await kiRuf(d, 'a@b.de');
    p('mit Pro', [r.status, r.daten.text], [200, '{"a":1}']);
    p('eine Aktion gebucht', w.wert('a@b.de', 'kontingentVerbraucht'), '1');
    p('im richtigen Monat', w.wert('a@b.de', 'kontingentMonat'), '2026-12');
    p('der Kauf bleibt stehen', w.wert('a@b.de', 'purchaseToken'), 'x');

    r = await kiRuf(d, 'chef@b.de');
    p('Freikonto darf', r.status, 200);
    p('Freikonto ohne Eintrag', w.konten.has('chef@b.de'), false);

    /* Nichts geliefert, nichts berechnet. */
    w.vertexFehler = true;
    r = await kiRuf(d, 'a@b.de');
    p('KI gestört', r.status, 502);
    p('zurückgegeben', w.wert('a@b.de', 'kontingentVerbraucht'), '1');
    w.vertexFehler = false;

    /* Unbrauchbare Anfrage kostet nichts. */
    r = await ruf(d.ki.bearbeite, { 'x-id-token': 'tok-a@b.de' }, 'kein json');
    p('kaputter Inhalt', r.status, 400);
    p('kostet nichts', w.wert('a@b.de', 'kontingentVerbraucht'), '1');

    /* Aufgebraucht, und im neuen Monat wieder frei. */
    w.setze('a@b.de', { aktiv: true, gueltigBis: null, kontingentMonat: '2026-12', kontingentVerbraucht: 199 });
    p('die 200. geht noch', (await kiRuf(d, 'a@b.de')).status, 200);
    r = await kiRuf(d, 'a@b.de');
    p('die 201. nicht', [r.status, r.daten.code], [429, 'KONTINGENT']);
    p('nicht darüber gezählt', w.wert('a@b.de', 'kontingentVerbraucht'), '200');
    w.jetzt = Date.parse('2027-01-01T00:00:01Z');
    p('neuer Monat', (await kiRuf(d, 'a@b.de')).status, 200);
    p('beginnt bei eins', w.wert('a@b.de', 'kontingentVerbraucht'), '1');

    /* Abgelaufen */
    w.setze('a@b.de', { aktiv: true, gueltigBis: new Date('2026-12-31T00:00:00Z') });
    p('abgelaufen', (await kiRuf(d, 'a@b.de')).daten.code, 'PRO_NOETIG');

    /* Störung lässt niemanden umsonst durch. */
    const vorher = w.vertex;
    w.dbFehler = true;
    r = await kiRuf(d, 'fremder@b.de');
    p('bei Störung keine KI', [r.status, r.daten.code, w.vertex - vorher], [503, 'NICHT_PRUEFBAR', 0]);
    /* Seit dem Tageswechsel oben kam genau eine Anfrage bis zur KI.
       Alle abgewiesenen haben die Notbremse nicht belastet. */
    p('Notbremse erstattet', d.ki.zustand().rest, 3000 - 1);
  }

  /* ---------- Gleichzeitig ---------- */
  {
    const w = welt(); const d = dienst(w);
    w.setze('a@b.de', { aktiv: true, gueltigBis: null, kontingentMonat: '2026-12', kontingentVerbraucht: 198 });
    const r = await Promise.all([1, 2, 3, 4].map(() => d.pro.buchen('a@b.de')));
    p('vier gleichzeitig, zwei frei', r.filter(x => x.erlaubt).length, 2);
    p('genau aufgebraucht', w.wert('a@b.de', 'kontingentVerbraucht'), '200');
  }
  {
    /* Zwischen Lesen und Buchen endet das Abo. */
    const w = welt(); const d = dienst(w);
    w.setze('a@b.de', { aktiv: true, gueltigBis: null });
    w.vorSchreiben = () => w.setze('a@b.de', { aktiv: false, gueltigBis: null });
    p('Kündigung dazwischen zählt', (await d.pro.buchen('a@b.de')).code, 'PRO_NOETIG');
  }
  {
    /* Erstattung nach dem Monatswechsel lässt den neuen Monat in Ruhe. */
    const w = welt(); const d = dienst(w);
    w.setze('a@b.de', { aktiv: true, gueltigBis: null });
    const b = await d.pro.buchen('a@b.de');
    w.setze('a@b.de', { aktiv: true, gueltigBis: null, kontingentMonat: '2027-01', kontingentVerbraucht: 3 });
    p('keine Erstattung in den neuen Monat', await d.pro.erstatten('a@b.de', b), false);
    p('Stand unberührt', w.wert('a@b.de', 'kontingentVerbraucht'), '3');
  }

  /* ---------- 300 Nutzer an einem Tag ----------
     Der Einwand vom 30.12.2026: Bisher war beim 201. Schluss. */
  {
    const w = welt(); const d = dienst(w);
    let gut = 0;
    for (let n = 0; n < 300; n++) {
      w.setze('n' + n + '@b.de', { aktiv: true, gueltigBis: null });
      if ((await kiRuf(d, 'n' + n + '@b.de')).status === 200) gut++;
    }
    p('alle 300 kommen durch', gut, 300);
  }

  /* ---------- Admin ---------- */
  {
    const w = welt(); const d = dienst(w);
    const add = (kopf, email) => ruf(d.pro.add, kopf, JSON.stringify({ email }));
    p('ohne Kennwort', (await add({}, 'a@b.de')).status, 401);
    p('falsches Kennwort', (await add({ 'x-secret': 'falsch' }, 'a@b.de')).status, 401);
    p('nichts angelegt', w.konten.size, 0);
    const gut = { 'x-secret': SECRET };
    p('ungültige Adresse', (await add(gut, 'a/b@c.de')).status, 400);
    p('kein JSON', (await ruf(d.pro.add, gut, '{')).status, 400);
    p('freigeschaltet', (await add(gut, ' Neu@B.de ')).daten, { meldung: 'Pro-Status gesetzt', email: 'neu@b.de' });
    p('mit den Feldern von VehicleIQ',
      ['aktiv', 'gueltigBis', 'quelle', 'produkt', 'seit'].map(f => w.wert('neu@b.de', f)),
      [true, null, 'manuell', 'homeiq_pro', '2026-12-30T10:00:00.000Z']);
    p('zweimal ändert nichts', (await add(gut, 'neu@b.de')).daten.meldung, 'Bereits Pro');

    /* Wer freigeschaltet wird, behält seinen Zähler. */
    w.setze('alt@b.de', { aktiv: true, gueltigBis: new Date('2026-01-01T00:00:00Z'),
      kontingentMonat: '2026-12', kontingentVerbraucht: 7, purchaseToken: 'geheim' });
    await add(gut, 'alt@b.de');
    p('Zähler bleibt', w.wert('alt@b.de', 'kontingentVerbraucht'), '7');

    w.setze('c@b.de', { aktiv: false });
    p('Liste ohne Kennwort', (await ruf(d.pro.list, {})).status, 401);
    const l = await ruf(d.pro.list, gut);
    p('Liste über mehrere Seiten', l.daten.proUsers.map(x => [x.email, x.pro]),
      [['neu@b.de', true], ['alt@b.de', true], ['c@b.de', false]]);
    p('kein Kaufbeleg in der Liste', JSON.stringify(l.daten).indexOf('geheim'), -1);
  }
  {
    /* Die Falle: Variable vergessen. */
    const w = welt(); const d = dienst(w, { ADMIN_SECRET: '' });
    p('ohne ADMIN_SECRET bleibt zu', (await ruf(d.pro.list, {})).status, 401);
    p('auch mit leerem Kopf', (await ruf(d.pro.list, { 'x-secret': '' })).status, 401);
    p('Datenbank nicht gefragt', w.rufe.length, 0);
  }
  {
    /* Durchprobieren wird gebremst. */
    const w = welt(); const d = dienst(w);
    const stati = [];
    for (let i = 0; i < 6; i++) {
      stati.push((await ruf(d.pro.list, { 'x-secret': 'f' + i, 'x-forwarded-for': '1.2.3.4' })).status);
    }
    p('sechster Versuch gebremst', stati, [401, 401, 401, 401, 401, 429]);
  }

  /* ---------- Eintrag löschen ---------- */
  {
    const w = welt(); const d = dienst(w, { KI_KONTEN: 'chef@b.de' });
    const weg = (t, koerper) => ruf(d.pro.kontoLoeschen, t ? { 'x-id-token': t } : {}, koerper);
    const ALT = { aktiv: true, gueltigBis: new Date(w.jetzt - 1000) };
    w.setze('a@b.de', ALT);
    /* Abgeschaltet statt abgelaufen: Abgelaufenes räumt der Server selbst weg. */
    w.setze('opfer@b.de', { aktiv: false, gueltigBis: null });
    w.setze('chef@b.de', { aktiv: true });

    p('löschen ohne Anmeldung', (await weg('')).status, 401);
    w.tokens.fremd = { aud: '999-x.apps.googleusercontent.com', email: 'a@b.de', email_verified: 'true' };
    p('löschen mit fremdem Token', (await weg('fremd')).status, 401);
    p('nichts passiert', w.konten.size, 3);

    p('löschen', (await weg('tok-a@b.de', JSON.stringify({ email: 'opfer@b.de' }))).daten, { geloescht: true });
    p('nur der eigene, egal was in der Anfrage steht', [...w.konten.keys()], ['opfer@b.de', 'chef@b.de']);
    p('zweimal löschen ist kein Fehler', (await weg('tok-a@b.de')).status, 200);
    p('Freikonto sieht seinen Eintrag',
      (await ruf(d.pro.check, { 'x-id-token': 'tok-chef@b.de' })).daten.gespeichert, true);

    w.dbFehler = true;
    const r = await weg('tok-opfer@b.de');
    p('Störung wird nicht als gelöscht gemeldet', [r.status, r.daten.code], [503, 'NICHT_GELOESCHT']);
    w.dbFehler = false;
    p('und der Eintrag steht noch', w.konten.has('opfer@b.de'), true);
  }

  /* ---------- Laufendes Pro ist ein Vertrag ---------- */
  {
    const w = welt(); const d = dienst(w);
    const weg = async () => {
      const r = await ruf(d.pro.kontoLoeschen, { 'x-id-token': 'tok-a@b.de' });
      return [r.status, r.daten.code || r.daten.geloescht, w.konten.has('a@b.de')];
    };
    const spaeter = new Date(w.jetzt + 86400000), frueher = new Date(w.jetzt - 1000);
    w.setze('a@b.de', { aktiv: true, gueltigBis: spaeter, purchaseToken: 'kauf' });
    p('gekauft und laufend: bleibt', await weg(), [409, 'PRO_AKTIV', true]);
    p('und Pro geht weiter', (await kiRuf(d, 'a@b.de')).status, 200);
    w.setze('a@b.de', { aktiv: true, gueltigBis: null });
    p('unbefristet: bleibt', await weg(), [409, 'PRO_AKTIV', true]);
    w.setze('a@b.de', { aktiv: true, gueltigBis: frueher });
    p('abgelaufen: weg', await weg(), [200, true, false]);
    w.setze('a@b.de', { aktiv: false, gueltigBis: null });
    p('abgeschaltet: weg', await weg(), [200, true, false]);

    /* Zwischen Prüfen und Löschen trifft ein Kauf ein. */
    w.setze('a@b.de', { aktiv: true, gueltigBis: frueher });
    w.vorSchreiben = () => w.setze('a@b.de', { aktiv: true, gueltigBis: spaeter, purchaseToken: 'neu' });
    p('Kauf im selben Augenblick bleibt', await weg(), [409, 'PRO_AKTIV', true]);
  }

  /* ---------- Beendetes Pro verschwindet von selbst ---------- */
  {
    const TAG = 86400000;
    const w = welt(); const d = dienst(w);
    const check = () => ruf(d.pro.check, { 'x-id-token': 'tok-frager@b.de' });
    const da = () => [...w.konten.keys()].sort();
    const vorbei = new Date(w.jetzt - 1000);
    w.setze('alt@b.de', { aktiv: true, gueltigBis: vorbei });
    w.setze('gekauft@b.de', { aktiv: true, gueltigBis: vorbei, purchaseToken: 'abo' });
    w.setze('laeuft@b.de', { aktiv: true, gueltigBis: new Date(w.jetzt + TAG / 2) });
    w.setze('immer@b.de', { aktiv: true, gueltigBis: null });
    p('Auskunft trotz Aufräumen richtig', (await check()).daten.pro, false);
    p('nur Beendetes ist weg, Käufe bleiben', da(), ['gekauft@b.de', 'immer@b.de', 'laeuft@b.de']);

    w.jetzt += TAG - 1; await check();
    p('höchstens einmal am Tag', [w.suchen, da().length], [1, 3]);
    w.jetzt += 1; await check();
    p('am nächsten Tag wieder', [w.suchen, da()], [2, ['gekauft@b.de', 'immer@b.de']]);

    w.setze('alt@b.de', { aktiv: true, gueltigBis: vorbei });
    w.vorSchreiben = () => w.setze('alt@b.de', { aktiv: true, gueltigBis: new Date(w.jetzt + 9 * TAG) });
    w.jetzt += TAG; await check();
    p('Verlängerung im selben Augenblick bleibt', w.konten.has('alt@b.de'), true);

    w.suchFehler = true; w.jetzt += TAG;
    p('Aufräumen gestört: Auskunft kommt trotzdem', (await check()).status, 200);
  }

  /* ---------- Am echten Server ---------- */
  {
    const { server } = require('../server.js');
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const basis = 'http://127.0.0.1:' + server.address().port;
    for (const n of ['check', 'add', 'list']) {
      const r = await fetch(basis + '/api/pro/' + n, { method: 'POST' });
      p('Server: ' + n + ' ist aus', [r.status, (await r.json()).code], [503, 'AUS']);
    }
    {
      const r = await fetch(basis + '/api/konto/loeschen', { method: 'POST' });
      p('Server: löschen ist angeschlossen', [r.status, (await r.json()).code], [503, 'AUS']);
    }
    /* Der Admin-Kopf wird keiner Webseite freigegeben, auch der App nicht. */
    const v = await fetch(basis + '/api/pro/add', { method: 'OPTIONS',
      headers: { origin: 'https://appassets.androidplatform.net' } });
    p('Admin-Kopf nicht freigegeben',
      /x-secret/i.test(v.headers.get('access-control-allow-headers') || ''), false);
    await new Promise(r => server.close(r));
  }

  p('kein Token im Protokoll', protokoll.some(z => /tok-|Bearer|geheim/.test(z)), false);

  sagen('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
  process.exit(fehler ? 1 : 0);
})().catch(e => { sagen('FEHLER: Abbruch\n  ' + (e && e.stack)); process.exit(1); });
