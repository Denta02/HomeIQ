/**
 * Zeitlimit für Dinge, die hängen bleiben können.
 * ===========================================================
 * Jeder Weg nach draußen kann unbeantwortet bleiben: Drive
 * antwortet nicht, die Brücke zur App meldet sich nicht zurück,
 * das Netz ist weg, ohne dass es jemand sagt. Ein Versprechen,
 * das dann nie erfüllt wird, ist schlimmer als ein Fehler - es
 * sieht aus wie Arbeit.
 *
 * Am 26.12.2026 stand deshalb ein Ladebalken endlos oben auf dem
 * Bildschirm: Irgendetwas lief, niemand konnte sagen was, und
 * fertig wurde es nie. VehicleIQ hat an seiner empfindlichsten
 * Stelle - dem stillen Token - seit Langem ein Limit von drei
 * Sekunden; HomeIQ hatte nirgends eines.
 *
 * Diese Funktion gibt dem Warten ein Ende. Was danach noch
 * eintrifft, wird nicht mehr beachtet: Der Aufrufer hat seine
 * Antwort schon bekommen, und zwei Antworten auf dieselbe Frage
 * sind schlimmer als eine späte.
 */

var ZEITLIMIT_VORGABE_MS = 20000;

function mitZeitlimit(versprechen, ms, was, werkzeug) {
  var o = werkzeug || {};
  var spaeter = o.setTimeout || (typeof setTimeout !== 'undefined' ? setTimeout : null);
  var weg = o.clearTimeout || (typeof clearTimeout !== 'undefined' ? clearTimeout : null);
  var grenze = typeof ms === 'number' ? ms : ZEITLIMIT_VORGABE_MS;

  if (!spaeter || !(grenze > 0)) return Promise.resolve(versprechen);

  return new Promise(function (fertig, scheitern) {
    var raus = false;
    var uhr = spaeter(function () {
      if (raus) return;
      raus = true;
      var f = new Error((was || 'Der Vorgang') +
        ' hat nicht geantwortet (nach ' + Math.round(grenze / 1000) + ' Sekunden).');
      f.zeitlimit = true;
      scheitern(f);
    }, grenze);

    Promise.resolve(versprechen).then(function (w) {
      if (raus) return;
      raus = true;
      if (weg) weg(uhr);
      fertig(w);
    }, function (f) {
      if (raus) return;
      raus = true;
      if (weg) weg(uhr);
      scheitern(f);
    });
  });
}

var Zeitlimit = { um: mitZeitlimit, VORGABE_MS: ZEITLIMIT_VORGABE_MS };

if (typeof module !== 'undefined' && module.exports) module.exports = Zeitlimit;
if (typeof window !== 'undefined') window.Zeitlimit = Zeitlimit;
