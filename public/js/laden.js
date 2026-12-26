/**
 * Der Ladebalken.
 * ===========================================================
 * Ein dünner Streifen am oberen Rand, solange etwas läuft, das
 * länger dauern kann als ein Lidschlag: der Abgleich mit Drive,
 * ein Beleg auf dem Weg aus Drive, eine KI-Anfrage, der Weg von
 * der Übersicht in ein Gerät.
 *
 * Warum überhaupt: Bis zum 26.12.2026 war jede dieser Wartezeiten
 * nicht von "fertig, es gab nichts" zu unterscheiden. Das hat
 * nicht nur Menschen gekostet, die auf einen leeren Bildschirm
 * sahen, sondern auch einen ganzen Abend Fehlersuche - niemand
 * konnte sagen, ob der Abgleich lief, hing oder gar nicht erst
 * angefangen hatte.
 *
 * Drei Entscheidungen stecken darin:
 *
 * **Zählen, nicht schalten.** Mehrere Dinge laufen gleichzeitig -
 * Abgleich, Belege, eine KI-Anfrage. Ein einfaches An/Aus wäre
 * beim ersten `aus` falsch. Jeder Anmeldende bekommt eine Marke
 * zurück und gibt sie zurück; der Balken geht, wenn die letzte
 * zurück ist. Eine Marke zweimal zurückgeben zählt einmal.
 *
 * **Erst nach einer kurzen Weile zeigen.** Was in 80 Millisekunden
 * durch ist, soll nichts aufblitzen lassen. Ein Balken, der bei
 * jedem Tastendruck zuckt, ist schlimmer als keiner.
 *
 * **Und dann eine Weile bleiben.** Wer ihn einmal gesehen hat,
 * soll ihn nicht nach 50 Millisekunden wieder verschwinden sehen -
 * das liest sich als Fehler, nicht als Erfolg.
 */

var LADEN_VERZUG_MS = 180;
var LADEN_MINDEST_MS = 400;

/**
 * Nach dieser Zeit geht der Balken aus, auch wenn niemand seine
 * Marke zurückgegeben hat.
 *
 * Ein Balken, der nie endet, ist eine Lüge - er behauptet Arbeit,
 * wo nichts mehr geschieht. Die Zeitlimits an den Wegen nach
 * draußen sorgen dafür, dass das kaum vorkommt; dies ist das Netz
 * darunter, für den Fall, dass jemand eine Marke vergisst.
 */
var LADEN_HOECHSTENS_MS = 90000;

function erzeugeLaden(einst) {
  var o = einst || {};
  var dok = o.dokument || (typeof document !== 'undefined' ? document : null);
  var spaeter = o.setTimeout || (typeof setTimeout !== 'undefined' ? setTimeout : null);
  var abbrechen = o.clearTimeout || (typeof clearTimeout !== 'undefined' ? clearTimeout : null);
  var verzug = typeof o.verzug === 'number' ? o.verzug : LADEN_VERZUG_MS;
  var mindest = typeof o.mindest === 'number' ? o.mindest : LADEN_MINDEST_MS;
  var hoechstens = typeof o.hoechstens === 'number' ? o.hoechstens : LADEN_HOECHSTENS_MS;
  var jetzt = o.jetzt || function () { return Date.now(); };

  var offen = {};
  var naechste = 1;
  var sichtbar = false;
  var seit = 0;
  var uhrAn = null;
  var uhrAus = null;
  var uhrNotaus = null;
  var knoten = null;

  function anzahl() {
    return Object.keys(offen).length;
  }

  function balken() {
    if (!dok || !dok.body) return null;
    if (knoten && knoten.parentNode) return knoten;
    knoten = dok.createElement('div');
    knoten.className = 'ladebalken';
    /* Für Vorleseprogramme: eine Statusmeldung, kein Schmuck. */
    knoten.setAttribute('role', 'status');
    knoten.setAttribute('aria-label', 'Lädt');
    dok.body.appendChild(knoten);
    return knoten;
  }

  function zeigen() {
    uhrAn = null;
    if (!anzahl()) return;
    sichtbar = true;
    seit = jetzt();
    var b = balken();
    if (b) b.classList.add('an');
  }

  function verstecken() {
    uhrAus = null;
    if (anzahl()) return;      /* inzwischen läuft wieder etwas */
    sichtbar = false;
    if (knoten) knoten.classList.remove('an');
  }

  /** Meldet Arbeit an. Die Marke gehört zurückgegeben. */
  function an(grund) {
    var marke = naechste++;
    offen[marke] = grund || true;
    if (!sichtbar && !uhrAn && spaeter) uhrAn = spaeter(zeigen, verzug);
    if (uhrAus && abbrechen) { abbrechen(uhrAus); uhrAus = null; }
    /* Das Netz darunter: Nach spätestens anderthalb Minuten ist
       Schluss, auch wenn niemand seine Marke zurückgibt. */
    if (!uhrNotaus && spaeter && hoechstens > 0) {
      uhrNotaus = spaeter(notaus, hoechstens);
    }
    return marke;
  }

  function notaus() {
    uhrNotaus = null;
    if (!anzahl()) return;
    offen = {};
    if (uhrAn && abbrechen) { abbrechen(uhrAn); uhrAn = null; }
    verstecken();
    if (typeof console !== 'undefined' && console.warn) {
      console.warn('Ladebalken: niemand hat sich zurückgemeldet, Balken abgeschaltet.');
    }
  }

  /** Gibt eine Marke zurück. Unbekannte Marken sind harmlos. */
  function aus(marke) {
    if (!(marke in offen)) return anzahl();
    delete offen[marke];
    if (anzahl()) return anzahl();

    if (uhrAn && abbrechen) { abbrechen(uhrAn); uhrAn = null; }
    if (uhrNotaus && abbrechen) { abbrechen(uhrNotaus); uhrNotaus = null; }
    if (!sichtbar) return 0;

    var gesehen = jetzt() - seit;
    if (gesehen >= mindest) { verstecken(); return 0; }
    if (!uhrAus && spaeter) uhrAus = spaeter(verstecken, mindest - gesehen);
    return 0;
  }

  /**
   * Nimmt ein Versprechen ab: an, und am Ende wieder aus - auch
   * wenn es schiefgeht. Der Fehler läuft unverändert weiter.
   */
  function waehrend(versprechen, grund) {
    var marke = an(grund);
    return Promise.resolve(versprechen).then(function (w) {
      aus(marke); return w;
    }, function (f) {
      aus(marke); throw f;
    });
  }

  return {
    an: an, aus: aus, waehrend: waehrend,
    laeuft: function () { return anzahl() > 0; },
    sichtbar: function () { return sichtbar; },
    offen: anzahl
  };
}

/**
 * Die eine Instanz je Seite.
 *
 * Abgleich, Belege und Oberfläche müssen denselben Balken meinen,
 * sonst zählt jeder für sich und der Streifen geht, während noch
 * etwas läuft.
 */
var gemeinsame = null;
function gemeinsam(einst) {
  if (!gemeinsame) gemeinsame = erzeugeLaden(einst);
  return gemeinsame;
}

var Laden = {
  erzeuge: erzeugeLaden,
  gemeinsam: gemeinsam,
  VERZUG_MS: LADEN_VERZUG_MS,
  MINDEST_MS: LADEN_MINDEST_MS,
  HOECHSTENS_MS: LADEN_HOECHSTENS_MS
};

if (typeof module !== 'undefined' && module.exports) module.exports = Laden;
if (typeof window !== 'undefined') window.Laden = Laden;
