/**
 * Die Zurück-Taste von Android.
 * ===========================================================
 * Ohne Zutun beendet sie die App. Das ist auf einer Seite, die aus
 * mehreren Seiten besteht, falsch: Wer aus der Übersicht in ein
 * Gerät gegangen ist, erwartet mit Zurück die Übersicht und nicht
 * den Startbildschirm des Telefons. VehicleIQ macht es seit jeher
 * richtig, HomeIQ bisher nicht.
 *
 * Die Reihenfolge ist dieselbe wie dort:
 *
 *   1. Ist etwas offen - ein Menüblatt, ein Formular, ein Dialog -,
 *      geht das zu. Nur das. Ein Zurück, das ein offenes Blatt
 *      überspringt und gleich die Seite wechselt, fühlt sich an wie
 *      ein Fehlgriff.
 *   2. Sonst eine Seite zurück im Verlauf.
 *   3. Sonst: erst beim zweiten Druck beenden, mit einem Hinweis
 *      dazwischen. Ein versehentliches Antippen soll nicht die App
 *      schließen, während jemand etwas eingetippt hat.
 *
 * Die Schritte 2 und 3 macht Android; dieses Modul beantwortet nur
 * Schritt 1. Die Seiten melden dafür an, was sie zumachen können.
 * Jede Seite kennt ihre eigenen Blätter - das Modul kennt nur die
 * Reihenfolge.
 */

function erzeugeZurueck(einst) {
  var o = einst || {};
  var w = o.fenster || (typeof window !== 'undefined' ? window : null);
  var helfer = [];

  /**
   * Eine Seite meldet an, wie sie etwas Offenes zumacht.
   * `fn` gibt true zurück, wenn sie etwas geschlossen hat.
   * Zuletzt angemeldet heißt zuerst gefragt: Was später aufging,
   * liegt oben und geht zuerst zu.
   */
  function anmelden(fn) {
    if (typeof fn === 'function') helfer.unshift(fn);
    return helfer.length;
  }

  /**
   * Von Android gerufen. Gibt true, wenn die Seite den Druck
   * verbraucht hat - dann bleibt Android stehen.
   *
   * Ein Helfer, der wirft, darf die Zurück-Taste nicht lahmlegen:
   * Dann ginge die App nicht mehr zu, und niemand wüsste warum.
   */
  function zurueck() {
    for (var i = 0; i < helfer.length; i++) {
      try {
        if (helfer[i]() === true) return true;
      } catch (e) {
        if (typeof console !== 'undefined' && console.warn) {
          console.warn('Zurück: ein Helfer hat sich verschluckt', e);
        }
      }
    }
    return false;
  }

  function registriereGlobal() {
    if (!w) return false;
    w.HomeIQ = w.HomeIQ || {};
    w.HomeIQ.zurueck = zurueck;
    return true;
  }

  return { anmelden: anmelden, zurueck: zurueck,
    registriereGlobal: registriereGlobal, anzahl: function () { return helfer.length; } };
}

var Zurueck = { erzeuge: erzeugeZurueck };

if (typeof module !== 'undefined' && module.exports) module.exports = Zurueck;
if (typeof window !== 'undefined') window.Zurueck = Zurueck;
