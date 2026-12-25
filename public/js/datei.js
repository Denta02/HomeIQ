'use strict';

/**
 * HomeIQ – Daten als Datei sichern und zurücklesen
 * ==================================================================
 *
 * Ein Weg aus der App heraus, der ohne Google auskommt. Wer kein
 * Konto will, hat sonst keine Sicherung; wer eines hat, bekommt
 * eine Kopie, die auch dann noch da ist, wenn an Drive etwas
 * schiefgeht.
 *
 * Was in der Datei steht: Haushalte, Geräte, Fristen, Ansprüche,
 * Störungen, Aufgaben, Verbräuche – alles, was in den Daten steht.
 *
 * Was NICHT darin steht: die angehängten Dateien. Belege, Fotos
 * und Handbücher liegen in der IndexedDB und in Drive, nicht im
 * JSON. Sie dort hineinzuschreiben hieße, eine 40-MB-Textdatei zu
 * erzeugen, die kein Mensch mehr öffnen kann. Die Oberfläche sagt
 * das beim Sichern, statt es den Menschen beim Zurücklesen
 * herausfinden zu lassen.
 */

/** "homeiq-2026-12-25.json" – sortierbar, nicht hübsch. */
function dateiname(jetzt) {
  var d = jetzt instanceof Date ? jetzt : new Date(jetzt || Date.now());
  function zwei(n) { return (n < 10 ? '0' : '') + n; }
  return 'homeiq-' + d.getFullYear() + '-' +
    zwei(d.getMonth() + 1) + '-' + zwei(d.getDate()) + '.json';
}

/** Der Inhalt der Datei. Eingerückt, damit man hineinsehen kann. */
function alsText(bestand) {
  return JSON.stringify(bestand || {}, null, 2);
}

/**
 * Prüft, ob das eine HomeIQ-Sicherung ist.
 *
 * Streng genug, dass eine fremde Datei nicht durchrutscht, und
 * nachsichtig genug, dass eine ältere Fassung noch geht. Gibt
 * { ok, daten, fehler, geraete, haushalte } zurück.
 *
 * Geprüft wird vor dem Übernehmen und nicht danach: Eine Datei,
 * die man erst einspielt und dann als untauglich erkennt, hat den
 * alten Stand schon überschrieben.
 */
function pruefe(text) {
  var daten;
  try {
    daten = JSON.parse(String(text || ''));
  } catch (e) {
    return { ok: false, fehler: 'Das ist keine lesbare JSON-Datei.' };
  }

  if (!daten || typeof daten !== 'object' || Array.isArray(daten)) {
    return { ok: false, fehler: 'Die Datei enthält keine HomeIQ-Daten.' };
  }
  if (!Array.isArray(daten.objekte)) {
    return { ok: false,
      fehler: 'Die Datei enthält keine Haushalte. Stammt sie aus HomeIQ?' };
  }

  var geraete = 0;
  for (var i = 0; i < daten.objekte.length; i++) {
    var o = daten.objekte[i];
    if (!o || typeof o !== 'object') {
      return { ok: false, fehler: 'Die Datei ist beschädigt: Haushalt ' + (i + 1) + '.' };
    }
    geraete += ((o.geraete) || []).length;
  }

  return {
    ok: true,
    daten: daten,
    haushalte: daten.objekte.length,
    geraete: geraete,
    stand: daten.geaendert || null
  };
}

/**
 * Macht die eingelesenen Daten zum geltenden Stand.
 *
 * Mit neuem Zeitstempel, und das ist der Kern: Ohne ihn hält der
 * Abgleich die Sicherung für alt und überschreibt sie beim
 * nächsten Start mit dem, was in Drive liegt. Genau so hat es
 * VehicleIQ gelöst, und aus gutem Grund.
 */
function alsJetzigerStand(daten, jetzt) {
  var kopie = JSON.parse(JSON.stringify(daten || {}));
  kopie.geaendert = new Date(jetzt || Date.now()).toISOString();
  return kopie;
}

var Datei = {
  dateiname: dateiname,
  alsText: alsText,
  pruefe: pruefe,
  alsJetzigerStand: alsJetzigerStand
};

if (typeof module !== 'undefined' && module.exports) module.exports = Datei;
if (typeof window !== 'undefined') window.Datei = Datei;
