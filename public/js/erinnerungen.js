'use strict';

/**
 * HomeIQ – was wann erinnert werden soll
 * ==================================================================
 *
 * Diese Datei entscheidet, woran die App erinnert. Sie zeigt nichts
 * an und schickt nichts: Sie macht aus dem Datenstand eine Liste,
 * und wer sie braucht, holt sie sich.
 *
 * So lässt sich die Entscheidung prüfen, ohne ein Telefon in der
 * Hand zu haben – und auf Android muss der Java-Teil nicht wissen,
 * was eine Gewährleistung ist.
 *
 * Zwei Arten von Terminen, und der Unterschied ist wichtig:
 *
 *   Eine Wartung, die heute fällig wird, kann man heute erledigen.
 *   Eine Gewährleistung, die heute endet, ist heute zu spät. Für
 *   Ansprüche zählt die Meldung VORHER, und zwar mit genug
 *   Vorlauf, um noch zu schreiben, zu telefonieren und zu warten.
 *
 * Darum trägt jeder Eintrag seinen eigenen Vorlauf. VehicleIQ hat
 * das am Format des Datums festgemacht ("YYYY-MM" heißt mit
 * Vorwarnung); hier steht es ausdrücklich dabei, weil HomeIQ
 * taggenaue Fristen hat und die Regel sonst unsichtbar wäre.
 */

/* Den Vorlauf bringt der Eintrag mit: Bei Aufgaben steht er am
   Gerät (eine Heizungswartung will anders vorbereitet werden als
   ein Filterwechsel), bei Ansprüchen sind es 30 Tage – die Spanne,
   in der eine Rüge noch in Ruhe möglich ist: Beleg suchen, Händler
   anschreiben, auf Antwort warten.

   Wichtig ist, dass es dieselbe Zahl ist, die auch die Oberfläche
   gelb färbt. Zwei Vorstellungen von "bald" in einer App heißt:
   Die Liste sagt das eine, die Meldung das andere.

   Diese Werte greifen nur, wo am Eintrag nichts steht. */
var VORLAUF = { anspruch: 30, aufgabe: 14 };

/** Diese Lagen sind erledigt oder unbekannt – dazu gibt es nichts zu melden. */
var NICHT_MELDEN = { unbekannt: true };

/* Nicht `text`: Den Namen hat belegleser.js schon, und im Browser
   liegen alle Skripte im selben globalen Raum – wer zuletzt
   geladen wird, gewinnt, und zwar lautlos. */
function nurText(wert) { return String(wert == null ? '' : wert); }

/**
 * Die Zeile unter der Überschrift.
 *
 * Sie muss allein stehen können: Auf dem Sperrbildschirm steht
 * kein Gerätename daneben, keine Spalte, keine App. Also Gerät,
 * Datum und – wo es zählt – der Gegenüber hinein.
 */
function begleitText(e) {
  var teile = [];
  if (e.geraetName) teile.push(nurText(e.geraetName));
  if (e.art === 'anspruch' && e.gegenueber) teile.push('gegenüber ' + nurText(e.gegenueber));
  if (e.datum) teile.push(datumDeutsch(e.datum));
  return teile.join(' · ');
}

function datumDeutsch(iso) {
  var t = nurText(iso);
  if (t.length !== 10) return t;
  return t.slice(8, 10) + '.' + t.slice(5, 7) + '.' + t.slice(0, 4);
}

function ueberschrift(e) {
  if (e.art === 'anspruch') return nurText(e.titel) + ' endet';
  return nurText(e.titel);
}

/**
 * Macht aus einem Datenstand die Liste der Erinnerungen.
 *
 * `bestand`  der ganze Stand, also alle Haushalte
 * `stichtag` "YYYY-MM-DD", der Tag, von dem aus gerechnet wird
 * `F`        das Fristen-Modul
 * `OB`       das Objekt-Modul
 *
 * Rückgabe: [{ id, titel, text, faellig, vorlauf, art, geraetId }]
 *
 * Was fehlt, fehlt mit Absicht:
 *
 *   Ohne Datum keine Erinnerung. Ein Termin, von dem niemand weiß,
 *   wann er ist, lässt sich nicht melden – er steht in der App,
 *   und dort gehört er auch hin.
 *
 *   Was schon abgelaufen ist, wird einmal gemeldet und dann nicht
 *   mehr. Darum kümmert sich die Empfängerseite: Sie merkt sich,
 *   was sie gesagt hat. Eine App, die jeden Morgen dieselbe
 *   abgelaufene Frist meldet, wird stummgeschaltet.
 */
function ausBestand(bestand, stichtag, F, OB) {
  if (!bestand || !F || !OB) return [];
  var haushalte = Array.isArray(bestand.objekte) ? bestand.objekte : [];
  var raus = [];
  var gesehen = {};

  haushalte.forEach(function (haushalt) {
    var liste;
    try {
      liste = OB.alleFristen(haushalt, stichtag, F) || [];
    } catch (e) {
      /* Ein Haushalt mit beschädigten Daten darf die Erinnerungen
         der anderen nicht verhindern. */
      return;
    }

    liste.forEach(function (e) {
      if (!e || !e.id || !e.datum) return;
      if (e.fehler) return;
      if (NICHT_MELDEN[e.status]) return;
      if (VORLAUF[e.art] === undefined) return;

      /* Dasselbe Dokument kann an zwei Geräten hängen; dieselbe
         Kennung darf trotzdem nur einmal melden. */
      var schluessel = e.art + ':' + e.id + ':' + e.datum;
      if (gesehen[schluessel]) return;
      gesehen[schluessel] = true;

      raus.push({
        id: e.art + '_' + e.id,
        titel: ueberschrift(e),
        text: begleitText(e),
        faellig: e.datum,
        vorlauf: Number.isInteger(e.vorlauf) ? e.vorlauf : VORLAUF[e.art],
        art: e.art,
        geraetId: e.geraetId || null
      });
    });
  });

  /* Der nächste Termin zuerst. Wird die Liste einmal zu lang für
     eine Meldung, soll das Dringende oben stehen. */
  raus.sort(function (a, b) {
    return a.faellig < b.faellig ? -1 : (a.faellig > b.faellig ? 1 : 0);
  });
  return raus;
}

/**
 * Hat sich gegenüber der zuletzt übergebenen Liste etwas geändert?
 *
 * Die Liste geht bei jedem Speichern an die App, und das ist oft.
 * Sie jedes Mal neu zu setzen hieße, die Alarme jedes Mal neu zu
 * planen – unnötige Arbeit auf einem Telefon, das gerade im
 * Hintergrund liegt.
 */
function gleich(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  if (a.length !== b.length) return false;
  for (var i = 0; i < a.length; i++) {
    if (a[i].id !== b[i].id || a[i].faellig !== b[i].faellig
        || a[i].vorlauf !== b[i].vorlauf || a[i].titel !== b[i].titel
        || a[i].text !== b[i].text) return false;
  }
  return true;
}

var Erinnerungen = {
  VORLAUF: VORLAUF,
  ausBestand: ausBestand,
  gleich: gleich,
  datumDeutsch: datumDeutsch
};

if (typeof module !== 'undefined' && module.exports) module.exports = Erinnerungen;
if (typeof window !== 'undefined') window.Erinnerungen = Erinnerungen;
