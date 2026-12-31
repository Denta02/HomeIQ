/**
 * HomeIQ – was die Oberfläche über Pro weiß
 * ------------------------------------------------------------------
 * Entschieden wird auf dem Server, bei jeder KI-Anfrage neu. Hier
 * steht nur, was die App anzeigt: im Menü den Stand, an den
 * KI-Knöpfen einen Hinweis statt eines Knopfes, der abgewiesen wird.
 * Wer diese Datei austrickst, sieht andere Texte und sonst nichts.
 *
 * Fünf Lagen, und "weiß ich nicht" ist eine eigene:
 *
 *   aus         der Server kennt kein Pro – dann erscheint nichts
 *   abgemeldet  ohne Konto keine Auskunft
 *   unbekannt   angemeldet, aber noch keine Antwort
 *   kein        angemeldet und ohne Pro
 *   pro | frei  mit Pro; `frei` ohne Kontingent
 *
 * Antwortet der Server nicht, bleibt der letzte bekannte Stand – so
 * hält es VehicleIQ auch. Aus "gerade nicht erreichbar" darf nie
 * "kein Pro" werden.
 */

'use strict';

/* So lange reicht die letzte Antwort, wenn nur eine Seite aufgeht.
   Das Menü fragt immer frisch. */
var PRO_FRISCH_MS = 10 * 60 * 1000;

function proErzeuge(einst) {
  var o = einst || {};
  var uhr = o.jetzt || function () { return Date.now(); };
  var merk = null;        // { konto, pro, frei, gueltigBis, kontingent, zeit }
  var aus = false;
  var laeuft = null;

  function angemeldet() { return !!(o.angemeldet && o.angemeldet()); }
  function konto() { return String((o.konto && o.konto()) || '').toLowerCase(); }

  /** Gehört das Gemerkte zu dem, der gerade angemeldet ist? */
  function passt() {
    if (!merk) return false;
    var k = konto();
    return !merk.konto || !k || merk.konto === k;
  }

  function stand() {
    if (aus) return { lage: 'aus' };
    if (!angemeldet()) return { lage: 'abgemeldet' };
    if (!passt()) return { lage: 'unbekannt' };
    if (merk.frei) return mitSchranken({ lage: 'frei' });
    if (!merk.pro) return mitSchranken({ lage: 'kein' });
    /* Inzwischen abgelaufen, und der Server hat sich noch nicht dazu
       geäußert: vielleicht verlängert, vielleicht nicht. */
    if (merk.gueltigBis && Date.parse(merk.gueltigBis) <= uhr()) return { lage: 'unbekannt' };
    /* Der Rest vom letzten Monat sagt nichts über diesen. */
    var monat = new Date(uhr()).toISOString().slice(0, 7);
    var k = merk.kontingent && merk.kontingent.monat === monat ? merk.kontingent : null;
    return mitSchranken({ lage: 'pro', gueltigBis: merk.gueltigBis || null, kontingent: k });
  }

  /** Gehören auch Drive und mehrere Haushalte zu Pro? Sagt der Server. */
  function mitSchranken(s) {
    if (merk && merk.schranken) s.schranken = true;
    return s;
  }

  /**
   * Sind Drive und mehrere Haushalte hier nachweislich zu?
   *
   * Auch bei abgelaufener Anmeldung, solange das Konto bekannt ist:
   * Sonst bäte die App stündlich um eine Anmeldung für einen
   * Abgleich, den dieses Konto gar nicht hat. Jeder Zweifel zählt
   * für den Menschen – eine Sicherung, die wegen einer Störung
   * ausbleibt, fehlt genau dann, wenn man sie braucht.
   */
  function gesperrt() {
    return !aus && passt() && (angemeldet() || !!konto()) &&
      !merk.pro && !merk.frei && !!merk.schranken;
  }

  /** Wie alt die letzte Antwort ist, in Millisekunden. */
  function alter() { return merk && merk.zeit ? uhr() - merk.zeit : Infinity; }

  function sichern() {
    if (!o.setzen) return Promise.resolve();
    return Promise.resolve(o.setzen(merk)).then(null, function () { /* nur Anzeige */ });
  }

  /** Holt das Gemerkte vom Gerät. Ohne Netz, also vor dem ersten Zeichnen. */
  function vorbereiten() {
    if (merk || !o.lesen) return Promise.resolve(stand());
    return Promise.resolve(o.lesen()).then(function (m) {
      if (!merk && m && typeof m.pro === 'boolean') merk = m;
      return stand();
    }, function () { return stand(); });
  }

  /**
   * Fragt den Server. Wirft nie: Ohne Antwort gilt der letzte Stand.
   * `frischReicht` spart die Frage, wenn die letzte Zusage noch jung
   * ist. Eine Absage wird immer neu geprüft – wer gerade gekauft
   * hat, soll nicht zehn Minuten warten.
   */
  function laden(frischReicht) {
    if (laeuft) return laeuft;
    if (!o.token || !o.hole) return Promise.resolve(stand());
    if (frischReicht && passt() && merk.pro && uhr() - merk.zeit < PRO_FRISCH_MS) {
      return Promise.resolve(stand());
    }

    var wer = konto();
    laeuft = Promise.resolve().then(function () {
      return o.token();
    }).then(function (tok) {
      return tok ? o.hole(tok) : null;
    }).then(function (a) {
      if (!a) return null;
      return a.json().then(null, function () { return null; }).then(function (d) {
        /* 404: ein Server, der Pro noch gar nicht kennt. */
        if (a.status === 404 || (d && d.code === 'AUS')) { aus = true; return null; }
        if (a.status !== 200 || !d || typeof d.pro !== 'boolean') return null;
        aus = false;
        merk = { konto: wer, pro: d.pro, frei: !!d.frei, gueltigBis: d.gueltigBis || null,
          kontingent: d.kontingent || null, schranken: !!d.schranken, zeit: uhr() };
        return sichern();
      });
    }).then(function () { laeuft = null; return stand(); },
            function () { laeuft = null; return stand(); });
    return laeuft;
  }

  /** Der Server hat eine KI-Anfrage mit "gehört zu Pro" abgelehnt. */
  function keinMerken() {
    aus = false;
    merk = { konto: konto(), pro: false, frei: false, gueltigBis: null,
      kontingent: null, schranken: !!(merk && merk.schranken), zeit: uhr() };
    return sichern();
  }

  return { stand: stand, vorbereiten: vorbereiten, laden: laden,
    keinMerken: keinMerken, gesperrt: gesperrt, alter: alter };
}

var ProStatus = { erzeuge: proErzeuge, FRISCH_MS: PRO_FRISCH_MS };

if (typeof module !== 'undefined' && module.exports) module.exports = ProStatus;
if (typeof window !== 'undefined') window.ProStatus = ProStatus;
