'use strict';

/**
 * Was ein Scan mit dem übernimmt, was schon dasteht.
 *
 * Beim Anlegen eines Geräts ist das Formular leer, da stellt sich
 * die Frage nicht. Nachträglich schon: Dort steht etwas – von Hand
 * eingetragen, vielleicht falsch, vielleicht richtiger als das Foto.
 *
 * Die Regel ist eine einzige, und sie steht hier, weil sie sonst in
 * der Seite vergraben wäre: Das Foto ersetzt, und was es ersetzt
 * hat, wird benannt. Nicht gefragt, nicht stillschweigend
 * überschrieben – benannt. Wer es besser weiß, ändert das Feld
 * danach von Hand; das ist ein Klick, und es ist der Weg, den die
 * Geräteakte ohnehin für jede Änderung vorsieht.
 *
 * Ein leeres Feld zu füllen ist keine Ersetzung und wird nicht
 * gemeldet – sonst stünde bei jedem Scan eine Liste da, in der das
 * Wichtige untergeht.
 */

function uebText(wert) {
  return String(wert === null || wert === undefined ? '' : wert).trim();
}

/**
 * Setzt einen gelesenen Wert und merkt sich, was er verdrängt hat.
 *
 * Zurück kommt der Wert, der ins Feld gehört: der gelesene, wenn
 * einer da ist, sonst der alte. Nichts gelesen heißt nie "löschen" –
 * ein Foto, auf dem der Preis fehlt, darf keinen Preis entfernen.
 */
function ersetze(liste, label, altWert, neuWert) {
  var alt = uebText(altWert);
  var neu = uebText(neuWert);
  if (!neu) return alt;
  if (alt && alt !== neu) liste.push(label + ': „' + alt + '" → „' + neu + '"');
  return neu;
}

/** Schlüssel einer Auswahlliste lesbar machen: "heizung_oel" → "Ölheizung". */
function lesbar(wert, paare) {
  var treffer = (paare || []).filter(function (x) { return x && x[0] === wert; })[0];
  return treffer ? treffer[1] : String(wert === null || wert === undefined ? '' : wert);
}

function uebHersteller() {
  return (typeof window !== 'undefined' && window.Hersteller) ||
    (typeof require === 'function' ? uebRequire('./hersteller.js') : null);
}

function uebRequire(pfad) {
  try { return require(pfad); } catch (e) { return null; }
}

/**
 * Die Beschriftung einer Nummernart, so wie sie am Feld steht.
 *
 * "Service-Tag", nicht "service_tag" – wer den Hinweis liest, hält
 * das Gerät in der Hand und sucht die Beschriftung, die auf dem
 * Schild und im Formular steht.
 */
function nummerName(gelesen, alt, marke) {
  var g = gelesen || {};
  if (g.beschriftung) return g.beschriftung;
  if (alt && alt.beschriftung) return alt.beschriftung;
  if (!g.art || g.art === 'unbekannt') return g.art || '';
  var H = uebHersteller();
  return (H && H.labelFuer ? H.labelFuer(marke || '', g.art) : '') || g.art;
}

/**
 * Führt gelesene Nummern mit den vorhandenen zusammen.
 *
 * Gleiche Art ersetzt gleiche Art; was von Hand eingetragen wurde
 * und nicht auf dem Foto stand, bleibt stehen. Der Schlüssel ist
 * allein die Art – eine Beschriftung mitzuschlüsseln hieße, dass
 * sich dieselbe E-Nr. nie trifft und zweimal im Datensatz landet,
 * einmal vom Schild und einmal von Hand.
 *
 * Die Reihenfolge bleibt: erst die vorhandenen, dann neu
 * hinzugekommene. Ein Feld soll nach einem Scan nicht woanders
 * stehen als vorher.
 */
function nummernVereinen(vorhanden, gelesen, weg, marke) {
  var nach = {};
  var reihe = [];
  var merke = weg || [];

  (vorhanden || []).forEach(function (n) {
    if (!n || !n.art) return;
    if (!(n.art in nach)) reihe.push(n.art);
    nach[n.art] = n;
  });

  (gelesen || []).forEach(function (n) {
    if (!n || !n.art) return;
    var alt = nach[n.art];
    /* Ein leer gelesenes Feld löscht nichts und verdrängt nichts:
       Auf dem Foto war die Nummer vielleicht nur verdeckt. Die
       Prüfung steht vor dem Hinweis – sonst meldet der Scan eine
       Ersetzung, die er gar nicht vornimmt. */
    if (!uebText(n.wert) && alt) return;
    if (alt && uebText(alt.wert) && uebText(alt.wert) !== uebText(n.wert)) {
      merke.push(nummerName(n, alt, marke) + ': „' + uebText(alt.wert) +
        '" → „' + uebText(n.wert) + '"');
    }
    if (!(n.art in nach)) reihe.push(n.art);
    nach[n.art] = n;
  });

  return reihe.map(function (a) { return nach[a]; });
}

/**
 * Der Satz unter dem Scan-Ergebnis.
 *
 * Er sagt, was ersetzt wurde, und wie man es richtigstellt. Ohne den
 * zweiten Teil wäre der Hinweis eine Mitteilung ohne Ausweg.
 */
function hinweisText(liste) {
  var l = liste || [];
  if (!l.length) return '';
  return (l.length === 1 ? 'Ersetzt: ' : 'Ersetzt (' + l.length + '): ') +
    l.join(' · ') + '. Stimmt etwas nicht, ändere es unten von Hand.';
}

var Uebernahme = {
  ersetze: ersetze,
  lesbar: lesbar,
  nummerName: nummerName,
  nummernVereinen: nummernVereinen,
  hinweisText: hinweisText
};

if (typeof module !== 'undefined' && module.exports) module.exports = Uebernahme;
if (typeof window !== 'undefined') window.Uebernahme = Uebernahme;
