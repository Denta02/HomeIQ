/**
 * HomeIQ – Objektebene
 * ------------------------------------------------------------------
 * Fasst zusammen, was in einem Gebäude ansteht: Ansprüche, die
 * ablaufen, und Aufgaben, die fällig werden – über alle Geräte hinweg
 * in einer Liste, nach Dringlichkeit sortiert.
 *
 * Das Modul rechnet nichts selbst. Es ruft `Fristen` auf und bringt
 * die Ergebnisse in eine gemeinsame Form. Die Rechenregeln bleiben an
 * einer Stelle.
 *
 * `F` wird übergeben statt importiert, damit sich das Modul ohne
 * globalen Zustand testen lässt.
 */

'use strict';

var ARTTEXT = {
  gewaehrleistung_kauf: 'Gewährleistung aus dem Kauf',
  gewaehrleistung_werk: 'Gewährleistung auf die Reparatur',
  herstellergarantie:   'Herstellergarantie',
  garantieverlaengerung: 'Garantieverlängerung'
};

var RANG = { abgelaufen: 0, laeuft_heute_ab: 1, bald: 2, ok: 3, unbekannt: 4 };

/**
 * Alle Fristen eines Geräts in einheitlicher Form.
 * Fehlerhafte Einträge verschwinden nicht, sondern kommen mit
 * `fehler` zurück – sonst fällt eine kaputte Aufgabe still hinten runter.
 */
function fristenDesGeraets(geraet, stichtag, F) {
  var raus = [];
  if (!geraet) return raus;

  (geraet.ansprueche || []).forEach(function (a) {
    if (a.aktiv === false) return;
    try {
      var auskunft = F.anspruchsAuskunft(a, stichtag, 30);
      raus.push({
        art: 'anspruch',
        geraetId: geraet.id,
        geraetName: geraet.name,
        id: a.id,
        titel: ARTTEXT[a.art] || a.art,
        zusatz: a.bezug === 'bauteil'
          ? 'nur ' + (a.bauteil || 'Bauteil')
          : 'gesamtes Gerät',
        gegenueber: (a.gegenueber && a.gegenueber.name) || '',
        /* Beginn der Laufzeit – damit die Oberfläche zeigen kann,
           wie viel davon schon verbraucht ist. Eine Restzeit allein
           sagt nicht, ob sie viel oder wenig ist. */
        von: a.beginn || null,
        datum: auskunft.ende,
        status: auskunft.status,
        restTage: auskunft.restTage,
        /* Ab wann es "bald" heißt – und ab wann erinnert wird.
           Dieselbe Zahl, die oben in die Auskunft geht: Was die
           Oberfläche gelb färbt, soll auch die Meldung auslösen,
           sonst erklärt die eine das Gegenteil der anderen. */
        vorlauf: 30,
        fehler: null
      });
    } catch (e) {
      raus.push({
        art: 'anspruch', geraetId: geraet.id, geraetName: geraet.name, id: a.id,
        titel: ARTTEXT[a.art] || a.art, zusatz: '', gegenueber: '',
        von: null, datum: null, status: 'unbekannt', restTage: null, fehler: e.message
      });
    }
  });

  (geraet.aufgaben || []).forEach(function (auf) {
    var f = F.naechsteFaelligkeit(auf, stichtag);
    if (!f) return;
    if (f.fehler) {
      raus.push({
        art: 'aufgabe', geraetId: geraet.id, geraetName: geraet.name, id: auf.id,
        titel: f.titel || auf.titel, zusatz: '', gegenueber: '',
        von: null, datum: null, status: 'unbekannt', restTage: null, fehler: f.fehler
      });
      return;
    }
    raus.push({
      art: 'aufgabe',
      geraetId: geraet.id,
      geraetName: geraet.name,
      id: auf.id,
      titel: f.titel,
      zusatz: f.intervallBasis === 'plan' ? 'fester Plan' : 'ab Erledigung',
      gegenueber: '',
      von: f.basis || null,
      datum: f.faellig,
      status: f.status,
      restTage: f.restTage,
      /* Die Aufgabe bringt ihren Vorlauf selbst mit – er steht am
         Eintrag, weil eine Heizungswartung anders vorbereitet
         werden will als ein Filterwechsel. 14 Tage nur, wo nichts
         gesetzt ist; dieselbe Vorgabe benutzt bewerteStichtag. */
      vorlauf: Number.isInteger(auf.vorlaufTage) ? auf.vorlaufTage : 14,
      fehler: null
    });
  });

  return raus;
}

/**
 * Alle Fristen eines Objekts, sortiert: erst nach Dringlichkeit,
 * innerhalb derselben Stufe nach Datum.
 */
function alleFristen(objekt, stichtag, F) {
  var liste = [];
  ((objekt && objekt.geraete) || []).forEach(function (g) {
    liste = liste.concat(fristenDesGeraets(g, stichtag, F));
  });

  liste.sort(function (a, b) {
    var ra = RANG[a.status] === undefined ? 9 : RANG[a.status];
    var rb = RANG[b.status] === undefined ? 9 : RANG[b.status];
    if (ra !== rb) return ra - rb;
    if (!a.datum) return 1;
    if (!b.datum) return -1;
    return a.datum < b.datum ? -1 : (a.datum > b.datum ? 1 : 0);
  });

  return liste;
}

/**
 * Wie viel der Laufzeit ist verbraucht? 0 bis 1, null wenn unbekannt.
 * Abgelaufenes ergibt 1, damit der Balken voll ist statt zu überlaufen.
 */
function anteilVerbraucht(eintrag, stichtag, F) {
  if (!eintrag || !eintrag.von || !eintrag.datum) return null;
  if (!F.istGueltigesDatum(eintrag.von) || !F.istGueltigesDatum(eintrag.datum)) return null;

  var gesamt = F.tageZwischen(eintrag.von, eintrag.datum);
  if (gesamt <= 0) return 1;

  var her = F.tageZwischen(eintrag.von, stichtag);
  if (her <= 0) return 0;
  if (her >= gesamt) return 1;
  return her / gesamt;
}

/** Zählt nach Status. */
function zusammenfassung(liste) {
  var z = { gesamt: 0, abgelaufen: 0, bald: 0, ok: 0, unbekannt: 0 };
  (liste || []).forEach(function (e) {
    z.gesamt += 1;
    if (e.status === 'abgelaufen') z.abgelaufen += 1;
    else if (e.status === 'bald' || e.status === 'laeuft_heute_ab') z.bald += 1;
    else if (e.status === 'ok') z.ok += 1;
    else z.unbekannt += 1;
  });
  return z;
}

/** Die dringendsten n Einträge, Erledigtes ausgenommen. */
function naechste(liste, n) {
  var zahl = Number.isInteger(n) && n > 0 ? n : 5;
  return (liste || []).slice(0, zahl);
}

/** Fristen eines einzelnen Geräts aus einer fertigen Gesamtliste. */
function fuerGeraet(liste, geraetId) {
  return (liste || []).filter(function (e) { return e.geraetId === geraetId; });
}

/**
 * Macht einen Namen vergleichbar.
 *
 * Kleinschreibung, und Umlaute auf ihre Grundbuchstaben: Wer auf dem
 * Telefon schnell tippt, schreibt "olheizung" und meint die
 * Ölheizung. Ein Suchfeld, das daran scheitert, ist keins.
 */
function suchForm(wert) {
  return String(wert === null || wert === undefined ? '' : wert)
    .toLowerCase()
    .replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u')
    .replace(/ß/g, 'ss')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Sucht Geräte nach ihrem Namen – der Zeile, die in der Liste oben
 * steht und unter der man ein Gerät kennt.
 *
 * Mehrere Wörter wirken zusammen, nicht abwechselnd: "viess heiz"
 * findet die "Ölheizung Viessmann", obwohl die Wörter dort anders
 * herum und nicht zusammenhängend stehen. Wer tippt, weiß meist
 * zwei Bruchstücke des Namens, selten den Anfang.
 *
 * Leere Eingabe heißt "alle" – ein Suchfeld, in dem nichts steht,
 * darf nichts verbergen.
 */
function suche(geraete, text) {
  var alle = geraete || [];
  var teile = suchForm(text).split(' ').filter(Boolean);
  if (!teile.length) return alle.slice();
  return alle.filter(function (g) {
    var name = suchForm(g && g.name);
    return teile.every(function (t) { return name.indexOf(t) !== -1; });
  });
}

var Objekt = {
  ARTTEXT: ARTTEXT,
  suchForm: suchForm,
  suche: suche,
  fristenDesGeraets: fristenDesGeraets,
  alleFristen: alleFristen,
  zusammenfassung: zusammenfassung,
  anteilVerbraucht: anteilVerbraucht,
  naechste: naechste,
  fuerGeraet: fuerGeraet
};

if (typeof module !== 'undefined' && module.exports) module.exports = Objekt;
if (typeof window !== 'undefined') window.Objekt = Objekt;
