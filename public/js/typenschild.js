/**
 * HomeIQ – Typenschild lesen
 * ------------------------------------------------------------------
 * Dasselbe Prinzip wie beim Rechnungsscan, nur für das Schild am
 * Gerät: Foto hinschicken, Nummern herausbekommen, Formular füllen.
 *
 * Den Auftrag ans Modell baut `hersteller.js`. Dort steht je Marke,
 * welche Nummernarten auf dem Schild zu erwarten sind – bei Bosch
 * E-Nr. und FD, bei Dell der Service-Tag – und dort steht auch
 * "Rate nicht". Diese Tabelle gab es lange vor dem ersten
 * Modellaufruf; sie war genau dafür gedacht.
 *
 * Was hier dazukommt, ist das Misstrauen danach: Das Modell darf
 * Nummern lesen, aber nicht bestimmen, was sie bedeuten. Eine Art,
 * die der Hersteller gar nicht führt, wird zu "unbekannt" mit der
 * Beschriftung vom Schild – lieber ein Feld, das man selbst
 * einordnet, als eine Nummer unter falscher Überschrift.
 */

'use strict';

var SCHILD_ZWECK = 'typenschild';
var SCHILD_MAX_FELD = 120;
var SCHILD_MAX_NUMMERN = 12;

function herstellerModul() {
  if (typeof module !== 'undefined' && module.exports) return require('./hersteller.js');
  return (typeof window !== 'undefined') ? window.Hersteller : null;
}

function schildText(x) {
  if (x === null || x === undefined) return '';
  var s = String(x).trim();
  if (s === 'null' || s === 'undefined') return '';
  return s.length > SCHILD_MAX_FELD ? s.slice(0, SCHILD_MAX_FELD) : s;
}

/**
 * Der Auftrag ans Modell. `bekannterHersteller` ist das, was im
 * Formular schon steht – ist es gefüllt, bekommt das Modell die
 * passende Nummerntabelle statt der allgemeinen.
 */
function schildAnfrage(datenUrl, bekannterHersteller) {
  var H = herstellerModul();
  var baustein = H ? H.promptBaustein(bekannterHersteller || '') : '';

  return {
    zweck: SCHILD_ZWECK,
    temperature: 0,
    messages: [
      {
        role: 'system',
        content: 'Du liest das Typenschild eines Haushaltsgeräts.\n\n' + baustein
      },
      {
        role: 'user',
        content: [
          { type: 'schildText', schildText: 'Lies dieses Typenschild.' },
          { type: 'image_url', image_url: { url: datenUrl } }
        ]
      }
    ]
  };
}

/** Schneidet JSON aus einer Antwort, die noch Text drumherum hat. */
function schildJson(roh) {
  var s = String(roh === null || roh === undefined ? '' : roh).trim();
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try { return JSON.parse(s); } catch (e) { /* weiter unten */ }
  var auf = s.indexOf('{');
  var zu = s.lastIndexOf('}');
  if (auf === -1 || zu <= auf) return null;
  try { return JSON.parse(s.slice(auf, zu + 1)); } catch (e2) { return null; }
}

/**
 * Prüft die Antwort und ordnet die Nummern ein.
 *
 * `bekannterHersteller` entscheidet, welche Arten zulässig sind.
 * Nennt das Modell selbst einen Hersteller und das Formular hat noch
 * keinen, gilt der aus dem Bild.
 *
 * Rückgabe:
 *   { ok, fehler, hersteller, modell, nummern, hinweise, unsicher }
 */
function schildDeuten(roh, bekannterHersteller) {
  var d = schildJson(roh);
  if (!d || typeof d !== 'object') {
    return { ok: false, fehler: 'Die Antwort war kein JSON.',
             hersteller: '', modell: '', nummern: [], hinweise: [], unsicher: [] };
  }

  var H = herstellerModul();
  var marke = schildText(bekannterHersteller) || schildText(d.hersteller);
  var schema = H ? H.schemaFuer(marke) : null;
  var erlaubteArten = schema
    ? schema.nummern.map(function (f) { return f.art; })
    : [];

  var unsicher = [];
  var nummern = (Array.isArray(d.nummern) ? d.nummern : [])
    .slice(0, SCHILD_MAX_NUMMERN)
    .map(function (n) {
      var art = schildText(n && n.art).toLowerCase();
      var wert = schildText(n && n.wert);
      var beschriftung = schildText(n && n.beschriftung);

      /* Eine Art, die dieser Hersteller nicht führt, wird nicht
         stillschweigend übernommen: die Nummer bleibt, die Zuordnung
         wird offen gelassen. */
      if (art && art !== 'unbekannt' && erlaubteArten.length &&
          erlaubteArten.indexOf(art) === -1) {
        unsicher.push('„' + (beschriftung || art) + '" passt nicht zu ' + marke);
        if (!beschriftung) beschriftung = art;
        art = 'unbekannt';
      }
      return { art: art || 'unbekannt', beschriftung: beschriftung, wert: wert };
    })
    .filter(function (n) { return n.wert; });

  /* Zweimal dieselbe Art ist ein Lesefehler – die erste gilt. */
  var gesehen = {};
  nummern = nummern.filter(function (n) {
    if (n.art === 'unbekannt') return true;
    if (gesehen[n.art]) {
      unsicher.push('„' + n.art + '" kam mehrfach vor');
      return false;
    }
    gesehen[n.art] = true;
    return true;
  });

  /* Was der Hersteller erwartet und hier fehlt, meldet hersteller.js. */
  var hinweise = (H && marke)
    ? H.pruefeNummern(marke, nummern.filter(function (n) { return n.art !== 'unbekannt'; }))
    : [];

  return {
    ok: true,
    fehler: null,
    hersteller: schildText(d.hersteller),
    modell: schildText(d.modell),
    nummern: nummern,
    hinweise: hinweise,
    unsicher: unsicher
  };
}

/**
 * Was davon ins Formular darf.
 *
 * Gefüllte Felder werden nicht überschrieben: wer den Hersteller
 * schon eingetippt hat, hat ihn vermutlich richtig eingetippt.
 */
function schildNachFormular(gelesen, vorhanden) {
  if (!gelesen || !gelesen.ok) return { nummern: [] };
  var v = vorhanden || {};
  return {
    ge_hersteller: v.hersteller ? '' : gelesen.hersteller,
    ge_modell: v.modell ? '' : gelesen.modell,
    nummern: gelesen.nummern
  };
}

/**
 * Kurzfassung für das Kästchen neben den Feldern.
 *
 * Die Arten tragen hier die Beschriftung, die auch an den Feldern
 * steht – "E-Nr." statt "e_nr". Wer das Schild in der Hand hält,
 * soll vergleichen können, ohne zu übersetzen.
 */
function schildBericht(gelesen, bekannterHersteller) {
  if (!gelesen || !gelesen.ok) return { gefunden: [], unsicher: [], fehlt: [] };
  var H = herstellerModul();
  var marke = schildText(bekannterHersteller) || gelesen.hersteller;
  var gefunden = gelesen.nummern.map(function (n) {
    var name = n.beschriftung ||
      (H && n.art !== 'unbekannt' ? H.labelFuer(marke, n.art) : n.art);
    return name + ': ' + n.wert;
  });
  if (gelesen.hersteller) gefunden.unshift('Hersteller: ' + gelesen.hersteller);
  if (gelesen.modell) gefunden.unshift('Modell: ' + gelesen.modell);

  var fehlt = (gelesen.hinweise || [])
    .filter(function (h) { return h.schwere === 'fehlt'; })
    .map(function (h) { return h.text || h.art; });

  return { gefunden: gefunden, unsicher: gelesen.unsicher, fehlt: fehlt };
}

var Typenschild = {
  ZWECK: SCHILD_ZWECK,
  MAX_FELD: SCHILD_MAX_FELD,
  MAX_NUMMERN: SCHILD_MAX_NUMMERN,
  anfrage: schildAnfrage,
  jsonAusText: schildJson,
  deuteAntwort: schildDeuten,
  nachFormular: schildNachFormular,
  bericht: schildBericht
};

if (typeof module !== 'undefined' && module.exports) module.exports = Typenschild;
if (typeof window !== 'undefined') window.Typenschild = Typenschild;
