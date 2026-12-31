'use strict';

/**
 * Prüft die Schranke "Drive und mehrere Haushalte nur mit Pro".
 *
 * Drei Zusagen, die halten müssen:
 *   1. Ohne den Schalter auf dem Server ändert sich nichts.
 *   2. Gesperrt heißt: nichts hinauf, nichts herunter, nichts gelöscht.
 *   3. Im Zweifel – Störung, kein Netz – läuft die Sicherung weiter.
 */

const fs = require('fs');
const path = require('path');
const Pro = require('../pro.js');
const PS = require('../public/js/prostatus.js');
const Sync = require('../public/js/sync.js');
const S = require('../public/js/speicher.js');
const M = require('../public/js/menue.js');
const I = require('../public/js/i18n.js');
const P = path.join(__dirname, '..', 'public', 'js') + path.sep;

let ok = 0, fehler = 0;
function p(n, ist, soll) {
  if (JSON.stringify(ist) === JSON.stringify(soll)) ok++;
  else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(ist) + '\n  soll: ' + JSON.stringify(soll)); }
}
const warte = ms => new Promise(r => setTimeout(r, ms));
const TAG = 24 * 60 * 60 * 1000;

const geraet = (id, zeit) => ({ id, bezeichnung: id, geaendert: zeit });
const bestand = (zeit, geraete) => ({ schemaVersion: 1, geaendert: zeit,
  objekte: [{ id: 'h1', name: 'Haus', geaendert: zeit, geraete }] });
const ids = b => b.objekte[0].geraete.map(g => g.id).sort();

/* ---------- Abgleich allein ---------- */
function abgleich(tor, fern) {
  const w = { fern: fern || null, gelesen: 0, geschrieben: 0 };
  w.sp = S.erzeuge(S.speicherImRam(), 't:');
  w.sy = Sync.erzeuge(Object.assign({ speicher: w.sp, name: 'objekt', verzoegerungMs: 1, backoffMs: 1,
    zusammenfuehren: S.zusammenfuehren,
    drive: { laden: async () => { w.gelesen++; return w.fern && JSON.parse(JSON.stringify(w.fern)); },
      sichern: async o => { w.geschrieben++; w.fern = JSON.parse(JSON.stringify(o)); } } }, tor));
  return w;
}

/* ---------- Ganze App ---------- */
async function app(o) {
  const lager = { 'homeiq:objekt': JSON.stringify(o.bestand || bestand('2026-12-01T10:00:00Z', [geraet('a', '2026-12-01T10:00:00Z')])),
    'homeiq:einstellungen': JSON.stringify({ schemaVersion: 1, pro: o.gemerkt || null }) };
  const w = { rufe: [], gelesen: 0, geschrieben: 0, belege: [], antwort: o.antwort, kann: o.kann || {},
    status: Object.assign({ angemeldet: true, konto: 'a@b.de', verbunden: true }, o.status) };
  const win = { HOMEIQ_CLIENT_ID: 'x', setTimeout, clearTimeout,
    localStorage: { getItem: k => k in lager ? lager[k] : null,
      setItem: (k, v) => { lager[k] = String(v); }, removeItem: k => { delete lager[k]; } },
    location: { search: '', reload() {} },
    fetch: async a => {
      w.rufe.push(a);
      if (w.antwort === 'weg') throw new Error('kein Netz');
      return { status: 200, json: async () => /faehigkeiten/.test(a) ? w.kann : w.antwort };
    },
    document: { readyState: 'complete', querySelectorAll: () => [], querySelector: () => null,
      addEventListener() {}, getElementById: () => null } };
  ['objekt', 'speicher', 'sync', 'drive', 'drive-web', 'belege', 'belege-drive', 'prostatus', 'app']
    .filter(m => fs.existsSync(P + m + '.js'))
    .forEach(m => new Function('window', 'module', 'document',
      fs.readFileSync(P + m + '.js', 'utf8'))(win, { exports: {} }, win.document));
  const merke = name => async () => { w.belege.push(name); return name === 'belegListe' ? [] : { id: 'x' }; };
  win.DriveWeb = { erzeuge: () => ({ vorhanden: () => true, tokenLesen: () => w.status.angemeldet ? 'tok' : null,
    status: () => w.status,
    laden: async () => { w.gelesen++; return null; }, sichern: async () => { w.geschrieben++; },
    stand: async () => null, belegListe: merke('belegListe'), belegSichern: merke('belegSichern'),
    belegEntfernen: merke('belegEntfernen'), belegSuchen: merke('belegSuchen'),
    belegHolen: async () => { w.belege.push('belegHolen'); return 'data:image/png;base64,AAAA'; } }) };
  await win.App.starten();
  await warte(60);
  w.App = win.App;
  w.fragen = () => w.rufe.filter(a => /pro\/check/.test(a)).length;
  return w;
}
/* Ein Beleg, der wirklich auf dem Gerät liegt. */
async function belegDazu(w) {
  const dok = { id: 'd1', name: 'Rechnung', art: 'rechnung' };
  w.App.zustand.bestand.objekte[0].geraete[0].dokumente = [dok];
  await w.App.zustand.belege.ablegen('d1', 'data:image/png;base64,AAAA', { name: 'Rechnung' });
  return dok;
}
const KEIN = { pro: false, frei: false, gueltigBis: null, kontingent: null };
const HAT = Object.assign({}, KEIN, { pro: true });
const ZU = Object.assign({ schranken: true }, KEIN);
const HAT_ZU = Object.assign({ schranken: true }, HAT);
const gemerkt = (d, alter) => Object.assign({ konto: 'a@b.de', zeit: Date.now() - (alter || 0) }, d);

(async () => {
  /* ---------- Server ---------- */
  p('Vorgabe ist aus', Pro.einstellungen({ PRO_AN: 'an' }).schranken, false);
  p('nur "an" schaltet ein', ['ja', '1', 'aus', ''].map(x =>
    Pro.einstellungen({ PRO_SCHRANKEN: x }).schranken), [false, false, false, false]);
  p('an schaltet ein', Pro.einstellungen({ PRO_SCHRANKEN: ' An ' }).schranken, true);
  p('ohne Pro keine Schranke', Pro.erzeuge({ einstellungen: Pro.einstellungen({ PRO_SCHRANKEN: 'an' }) }).schranken, false);
  p('mit Pro schon', Pro.erzeuge({ einstellungen: Pro.einstellungen({ PRO_AN: 'an', PRO_SCHRANKEN: 'an' }) }).schranken, true);

  /* ---------- Merken ---------- */
  const status = (merk, lage) => {
    const m = PS.erzeuge({ angemeldet: () => lage.an, konto: () => lage.konto, lesen: async () => merk });
    return m.vorbereiten().then(() => m.gesperrt());
  };
  const AN = { an: true, konto: 'a@b.de' };
  p('ohne Pro, Schranke an: zu', await status(gemerkt(ZU), AN), true);
  p('Schranke aus: offen', await status(gemerkt(KEIN), AN), false);
  p('mit Pro: offen', await status(gemerkt(HAT_ZU), AN), false);
  p('Freikonto: offen', await status(gemerkt(Object.assign({}, ZU, { frei: true })), AN), false);
  p('nichts bekannt: offen', await status(null, AN), false);
  p('fremdes Konto: offen', await status(gemerkt(ZU), { an: true, konto: 'c@d.de' }), false);
  p('Anmeldung abgelaufen: weiter zu', await status(gemerkt(ZU), { an: false, konto: 'a@b.de' }), true);
  p('ganz abgemeldet: offen', await status(gemerkt(ZU), { an: false, konto: '' }), false);

  /* ---------- Abgleich ---------- */
  {
    let zu = true, gefragt = 0;
    const tor = { darf: async () => { gefragt++; return !zu; }, gesperrt: () => zu };
    const w = abgleich(tor, bestand('2026-12-02T10:00:00Z', [geraet('drive', '2026-12-02T10:00:00Z')]));
    await w.sp.sichern('objekt', bestand('2026-12-01T10:00:00Z', [geraet('hier', '2026-12-01T10:00:00Z')]));
    const r = await w.sy.beimStart(null);
    p('gesperrt: der hiesige Stand bleibt', ids(r.daten), ['hier']);
    p('gesperrt: Drive nicht angefasst', [w.gelesen, w.geschrieben], [0, 0]);
    p('eigene Lage, kein Fehler', [w.sy.zustand().drive, w.sy.zustand().letzterFehler], ['pro', null]);

    await w.sy.aenderung(bestand('x', [geraet('hier', '2026-12-01T10:00:00Z'), geraet('neu', '2026-12-30T10:00:00Z')]));
    await w.sy.sofortSchreiben(); await w.sy.nachholen(); await warte(20);
    p('Änderung geht nicht hinauf', w.geschrieben, 0);
    p('und fragt nicht jedes Mal den Server', gefragt, 1);
    p('liegt aber hier', ids((await w.sp.laden('objekt')).daten), ['hier', 'neu']);
    p('und ist vermerkt', (await w.sy.vermerkLesen()).offen, true);
    p('die Lage bleibt', w.sy.zustand().drive, 'pro');

    const e = await w.sy.einschalten();
    p('Laden wird erklärt', [e.proNoetig, /Pro/.test(e.fehler), w.gelesen], [true, true, 0]);

    /* Pro gekauft: Beide Seiten müssen überleben. */
    zu = false;
    const n = await w.sy.beimStart(null); await warte(20);
    p('mit Pro kommt alles zusammen', ids(n.daten), ['drive', 'hier', 'neu']);
    p('auch in Drive', ids(w.fern), ['drive', 'hier', 'neu']);
  }
  {
    /* Die Absage kommt erst beim Schreiben. */
    const w = abgleich({ darf: async () => false });
    await w.sy.aenderung(bestand('x', [geraet('a', 'x')])); await warte(20);
    p('späte Absage: nichts geschrieben, Vermerk offen',
      [w.geschrieben, w.sy.zustand().drive, (await w.sy.vermerkLesen()).offen], [0, 'pro', true]);
  }
  {
    const w = abgleich({});
    await w.sy.aenderung(bestand('x', [geraet('a', 'x')])); await warte(20);
    p('ohne Tor wie bisher', [w.geschrieben, w.sy.zustand().drive], [1, 'aktuell']);
  }

  /* ---------- App ---------- */
  {
    const w = await app({ gemerkt: gemerkt(KEIN), antwort: KEIN });
    p('Schalter aus: Drive läuft', w.gelesen, 1);
    p('Schalter aus: keine Nachfrage', w.fragen(), 0);
    await w.App.belegHochladen(await belegDazu(w));
    await w.App.belegeEntfernen([{ id: 'd2', driveFileId: 'x' }]);
    p('Schalter aus: Belege gehen hinauf und weg',
      [w.belege.indexOf('belegSichern') !== -1, w.belege.indexOf('belegEntfernen') !== -1], [true, true]);
    p('Schalter aus: Haushalt ohne Warten', [await w.App.haushaltErlaubt(), w.rufe.length], [true, 0]);
  }
  {
    const w = await app({ gemerkt: gemerkt(ZU), antwort: ZU });
    p('gesperrt: Drive bleibt zu', [w.gelesen, w.geschrieben], [0, 0]);
    p('gesperrt: vorher noch einmal gefragt', w.fragen(), 1);
    const dok = await belegDazu(w);
    p('Hochladen sagt, warum nicht', (await w.App.belegHochladen(dok)).grund, 'pro');
    p('mit Vermerk für später', dok.hochOffen, true);
    p('aber ohne Hinweis, der nichts tut', w.App.offeneBelege().length, 0);
    await w.App.belegeEntfernen([{ id: 'd2', driveFileId: 'x' }]);
    await w.App.belegeAbgleichen(); await w.App.offeneNachholen();
    p('Belege: weder hinauf noch gelöscht', w.belege, []);
    w.App.zustand.bestand.objekte[0].geraete[0].dokumente.push({ id: 'd2', name: 'Alt', driveFileId: 'x' });
    await w.App.belegBesorgen('d2');
    p('Ansehen geht weiter', w.belege.indexOf('belegHolen') !== -1, true);
    p('Löschen warnt mit dem richtigen Grund', w.App.loeschHindernis(), 'pro');
    p('kein zweiter Haushalt', await w.App.haushaltErlaubt(), false);
    w.antwort = HAT_ZU;
    p('nach dem Kauf sofort', await w.App.haushaltErlaubt(), true);
    p('und der Beleg meldet sich', w.App.offeneBelege().length, 1);
  }
  {
    const w = await app({ antwort: ZU });
    p('erstes Mal: erst fragen, dann nichts hochladen', [w.fragen(), w.gelesen, w.geschrieben], [1, 0, 0]);
  }
  {
    const w = await app({ antwort: 'weg' });
    p('nie eine Antwort: Drive läuft', w.gelesen, 1);
  }
  {
    const w = await app({ gemerkt: gemerkt(HAT_ZU, 2 * TAG), antwort: 'weg' });
    p('Pro und Server weg: Drive läuft', w.gelesen, 1);
  }
  {
    const w = await app({ gemerkt: gemerkt(HAT_ZU, 2 * TAG), antwort: HAT_ZU });
    p('Altes wird nebenher aufgefrischt', w.fragen(), 1);
    const x = await app({ gemerkt: gemerkt(HAT_ZU), antwort: HAT_ZU });
    p('Junges nicht', x.fragen(), 0);
  }
  {
    const ab = { angemeldet: false, konto: null, verbunden: false };
    const w = await app({ status: ab, kann: { proSchranken: true } });
    p('abgemeldet, Schranke an: erst anmelden', await w.App.haushaltErlaubt(), false);
    const x = await app({ status: ab, kann: {} });
    p('abgemeldet, Schranke aus: offen', await x.App.haushaltErlaubt(), true);
    const y = await app({ status: ab, antwort: 'weg' });
    p('abgemeldet, kein Netz: offen', await y.App.haushaltErlaubt(), true);
  }

  /* ---------- Oberfläche ---------- */
  ['de', 'en'].forEach(s => {
    I.setze(s);
    const b = M.driveBlattHtml({ zustand: 'pro', eingerichtet: true, konto: 'a@b.de' }, I.t);
    p('Drive-Blatt erklärt und führt weiter ' + s, [/data-drive="pro"/.test(b),
      /driveSchalter|data-drive="sichern"/.test(b), />\s*(drive|pro)\.[a-z]/.test(b)], [true, false, false]);
    p('Text für die Löschwarnung ' + s, I.t('loeschen.drive.pro') === 'loeschen.drive.pro', false);
  });
  I.setze('de');
  const blatt = (st, a) => M.proBlattHtml(st, I.t, a);
  p('Pro-Blatt nennt Drive nur mit Schranke', [/Google Drive sichern/.test(blatt({ lage: 'kein' })),
    /Google Drive sichern/.test(blatt({ lage: 'kein', schranken: true }))], [false, true]);
  p('Anlass wird maskiert', /<b>x/.test(blatt({ lage: 'kein' }, '<b>x')), false);

  console.log(ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
  process.exit(fehler ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
