'use strict';

/**
 * Prüft, was die Oberfläche über Pro anzeigt: das Modul, den
 * Menüeintrag, das Blatt dahinter und die Hinweise in der
 * Geräteakte.
 */

const fs = require('fs');
const path = require('path');
const PS = require('../public/js/prostatus.js');
const M = require('../public/js/menue.js');
const I = require('../public/js/i18n.js');
const P = path.join(__dirname, '..', 'public', 'js') + path.sep;

let ok = 0, fehler = 0;
function p(n, ist, soll) {
  if (JSON.stringify(ist) === JSON.stringify(soll)) ok++;
  else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(ist) + '\n  soll: ' + JSON.stringify(soll)); }
}

const JETZT = Date.parse('2026-12-30T18:00:00Z');
const KONTINGENT = { monat: '2026-12', gesamt: 200, verbraucht: 1, rest: 199 };
const JA = { pro: true, frei: false, gueltigBis: null, kontingent: KONTINGENT };
const NEIN = { pro: false, frei: false, gueltigBis: null, kontingent: null };

function modul(o) {
  const w = Object.assign({ angemeldet: true, konto: 'A@b.de', token: 'tok', jetzt: JETZT,
    gemerkt: null, antwort: { status: 200, d: JA }, rufe: 0 }, o);
  w.m = PS.erzeuge({
    jetzt: () => w.jetzt, angemeldet: () => w.angemeldet, konto: () => w.konto,
    token: () => w.token, lesen: async () => w.gemerkt, setzen: async m => { w.gemerkt = m; },
    hole: async () => {
      w.rufe++;
      if (w.antwort === 'weg') throw new Error('kein Netz');
      return { status: w.antwort.status, json: async () => w.antwort.d };
    }
  });
  return w;
}

(async () => {
  /* ---------- Lagen ---------- */
  p('abgemeldet', modul({ angemeldet: false }).m.stand().lage, 'abgemeldet');
  p('noch keine Antwort', modul().m.stand().lage, 'unbekannt');
  {
    const w = modul();
    p('Pro', await w.m.laden(), { lage: 'pro', gueltigBis: null, kontingent: KONTINGENT });
    p('gemerkt mit Konto', [w.gemerkt.konto, w.gemerkt.pro], ['a@b.de', true]);
    p('kein Token gemerkt', JSON.stringify(w.gemerkt).indexOf('tok'), -1);

    w.antwort = 'weg';
    p('ohne Netz bleibt Pro', (await w.m.laden()).lage, 'pro');
    w.antwort = { status: 503, d: { code: 'NICHT_PRUEFBAR' } };
    p('gestörter Server bleibt Pro', (await w.m.laden()).lage, 'pro');
    w.antwort = { status: 401, d: { code: 'ANMELDUNG' } };
    p('abgelaufenes Token bleibt Pro', (await w.m.laden()).lage, 'pro');
    w.antwort = { status: 200, d: null };
    p('unlesbare Antwort bleibt Pro', (await w.m.laden()).lage, 'pro');

    w.jetzt = Date.parse('2027-01-02T00:00:00Z');
    p('Rest vom Vormonat wird nicht gezeigt', w.m.stand().kontingent, null);

    w.konto = 'andere@b.de';
    p('anderes Konto erbt nichts', w.m.stand().lage, 'unbekannt');
    w.konto = 'A@b.de'; w.angemeldet = false;
    p('nach dem Abmelden', w.m.stand().lage, 'abgemeldet');
  }
  {
    const w = modul({ antwort: { status: 200, d: NEIN } });
    p('kein Pro', (await w.m.laden()).lage, 'kein');
    w.antwort = { status: 200, d: { pro: true, frei: true, gueltigBis: null, kontingent: null } };
    p('Freikonto', (await w.m.laden()).lage, 'frei');
  }
  {
    const w = modul({ antwort: { status: 200, d: Object.assign({}, JA, { gueltigBis: '2026-12-31T00:00:00Z' }) } });
    p('noch gültig', (await w.m.laden()).lage, 'pro');
    w.jetzt = Date.parse('2027-01-01T00:00:00Z');
    p('abgelaufen ohne neue Auskunft ist unbekannt, nicht kein', w.m.stand().lage, 'unbekannt');
  }
  p('Server ohne Pro', (await modul({ antwort: { status: 503, d: { code: 'AUS' } } }).m.laden()).lage, 'aus');
  p('alter Server', (await modul({ antwort: { status: 404, d: null } }).m.laden()).lage, 'aus');

  /* ---------- Sparsam fragen ---------- */
  {
    const w = modul();
    await w.m.laden(); await w.m.laden(true);
    p('frische Zusage reicht', w.rufe, 1);
    await w.m.laden();
    p('das Menü fragt trotzdem', w.rufe, 2);
    w.jetzt += PS.FRISCH_MS + 1; await w.m.laden(true);
    p('nach zehn Minuten wieder', w.rufe, 3);
    await Promise.all([w.m.laden(), w.m.laden()]);
    p('gleichzeitig nur einmal', w.rufe, 4);
    w.token = null; await w.m.laden();
    p('ohne Token keine Anfrage', w.rufe, 4);
  }
  {
    const w = modul({ antwort: { status: 200, d: NEIN } });
    await w.m.laden(true); await w.m.laden(true);
    p('eine Absage wird immer neu geprüft', w.rufe, 2);
  }
  {
    const w = modul({ gemerkt: { konto: 'a@b.de', pro: false, zeit: JETZT } });
    p('gemerkt steht ohne Netz bereit', [(await w.m.vorbereiten()).lage, w.rufe], ['kein', 0]);
    const x = modul({ gemerkt: { pro: 'ja' } });
    p('Unsinn auf dem Gerät zählt nicht', (await x.m.vorbereiten()).lage, 'unbekannt');
    const y = modul(); await y.m.laden(); await y.m.keinMerken();
    p('Absage der KI gilt sofort', y.m.stand().lage, 'kein');
  }

  /* ---------- Menü ---------- */
  const lage = pro => ({ driveDa: true, kontoSteuerbar: true, angemeldet: true, sprache: 'de', pro });
  p('ohne Auskunft kein Eintrag', M.schluessel(lage(undefined), I.t).indexOf('pro'), -1);
  p('Server ohne Pro: kein Eintrag', M.schluessel(lage({ lage: 'aus' }), I.t).indexOf('pro'), -1);
  p('sonst ganz oben', M.schluessel(lage({ lage: 'kein' }), I.t)[0], 'pro');
  p('Rest in der Zeile', M.proZeile({ lage: 'pro', kontingent: KONTINGENT }, I.t),
    'Aktiv – noch 199 von 200 KI-Aktionen in diesem Monat');
  ['unbekannt', 'abgemeldet', 'kein', 'pro', 'frei'].forEach(l => {
    ['de', 'en'].forEach(s => {
      I.setze(s);
      p('Text für ' + l + ' ' + s, M.proZeile({ lage: l }, I.t).indexOf('pro.'), -1);
      p('Blatt ohne rohe Schlüssel ' + l + ' ' + s,
        />\s*(pro|menue|drive)\.[a-z]/.test(M.proBlattHtml({ lage: l }, I.t)), false);
    });
  });
  I.setze('de');
  const blatt = l => M.proBlattHtml(l, I.t);
  p('Balken mit Verbrauch', /<progress[^>]*max="200" value="1"/.test(blatt({ lage: 'pro', kontingent: KONTINGENT })), true);
  p('ohne Pro kein Balken', /<progress/.test(blatt({ lage: 'kein' })), false);
  p('abgemeldet: Weg zur Anmeldung', /data-menue="anmelden"/.test(blatt({ lage: 'abgemeldet' })), true);
  p('wer Pro hat, liest nichts vom Kaufen', /Kaufen/.test(blatt({ lage: 'pro' })), false);
  p('Werte werden maskiert', /<script/.test(blatt({ lage: 'pro',
    kontingent: { rest: 1, verbraucht: '<script', gesamt: '"><script' } })), false);

  /* ---------- Geräteakte ---------- */
  const B = require('./beispiel.js');
  async function akte(gemerkt, kann) {
    const objekt = JSON.parse(JSON.stringify(B.OBJEKT)); objekt.schemaVersion = 1;
    const lager = { 'homeiq:objekt': JSON.stringify(objekt),
      'homeiq:einstellungen': JSON.stringify({ schemaVersion: 1, pro: gemerkt }) };
    const huelle = { innerHTML: '', addEventListener() {}, querySelectorAll: () => [], querySelector: () => null };
    const rufe = [];
    const win = { HOMEIQ_CLIENT_ID: 'x', setTimeout, clearTimeout,
      localStorage: { getItem: k => k in lager ? lager[k] : null,
        setItem: (k, v) => { lager[k] = String(v); }, removeItem: k => { delete lager[k]; } },
      location: { search: '', reload() {} },
      fetch: (a) => { rufe.push(a); return Promise.resolve({ status: 200, json: async () =>
        a.indexOf('faehigkeiten') !== -1
          ? Object.assign({ ki: true, kiZwecke: ['rechnung', 'typenschild'], kiLogin: true }, kann)
          : gemerkt }); },
      document: { readyState: 'complete', querySelectorAll: () => [], querySelector: () => null,
        addEventListener() {}, getElementById: id => id === 'huelle' ? huelle : null } };
    ['fristen', 'hersteller', 'selbsthilfe', 'intervalle', 'brennstoff', 'objekt', 'speicher', 'sync',
      'drive', 'drive-web', 'belege', 'prostatus', 'app', 'i18n', 'menue', 'belegleser', 'typenschild',
      'uebernahme', 'handbuch'].forEach(m => new Function('window', 'module', 'document',
      fs.readFileSync(P + m + '.js', 'utf8'))(win, { exports: {} }, win.document));
    win.DriveWeb = { erzeuge: () => ({ vorhanden: () => true, tokenLesen: () => 'tok',
      status: () => ({ angemeldet: true, konto: 'a@b.de', verbunden: true }),
      laden: async () => null, sichern: async () => null, stand: async () => null }) };
    new Function('window', 'document', fs.readFileSync(P + 'seite-geraeteakte.js', 'utf8'))(win, win.document);
    await new Promise(r => setTimeout(r, 80));
    return { html: huelle.innerHTML, rufe };
  }
  const gemerkt = d => Object.assign({ konto: 'a@b.de', zeit: Date.now() }, d);
  {
    const a = await akte(gemerkt(NEIN), { pro: true });
    p('ohne Pro steht der Hinweis da', /class="prohinweis"/.test(a.html), true);
    p('und kein Knopf, der abgewiesen wird', /data-rechnung-waehlen|data-schildScan-waehlen/.test(a.html), false);
    p('der Server wird gefragt', a.rufe.filter(x => /pro\/check/.test(x)).length, 1);
  }
  {
    const a = await akte(gemerkt(JA), { pro: true });
    p('mit Pro kein Hinweis', /class="prohinweis"/.test(a.html), false);
    p('mit Pro die Knöpfe', /data-rechnung-waehlen/.test(a.html), true);
  }
  {
    const a = await akte(null, { pro: false });
    p('Server ohne Pro: alles wie bisher', [/class="prohinweis"/.test(a.html),
      /data-rechnung-waehlen/.test(a.html)], [false, true]);
    /* Eine Frage stellt der Abgleich, bevor er zum ersten Mal für
       dieses Konto etwas hochlädt (App.proDriveFragen). Die Seite
       selbst fragt nicht. */
    p('nur die eine Frage des Abgleichs', a.rufe.filter(x => /pro\/check/.test(x)).length, 1);
  }

  /* ---------- Der Server sagt es, und die App darf fragen ---------- */
  {
    const { server } = require('../server.js');
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const basis = 'http://127.0.0.1:' + server.address().port;
    p('faehigkeiten nennt Pro', (await (await fetch(basis + '/api/faehigkeiten')).json()).pro, false);
    const app = 'https://appassets.androidplatform.net';
    const r = await fetch(basis + '/api/pro/check', { method: 'POST', headers: { origin: app } });
    p('Antwort für die Android-App freigegeben', r.headers.get('access-control-allow-origin'), app);
    const v = await fetch(basis + '/api/pro/check', { method: 'OPTIONS', headers: { origin: app } });
    p('Anmelde-Kopf für die App erlaubt',
      /x-id-token/i.test(v.headers.get('access-control-allow-headers') || ''), true);
    await new Promise(z => server.close(z));
  }

  console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
  process.exit(fehler ? 1 : 0);
})().catch(e => { console.log('FEHLER: Abbruch\n  ' + (e && e.stack)); process.exit(1); });
