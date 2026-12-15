/**
 * HomeIQ – Rechnung lesen
 * ------------------------------------------------------------------
 * Baut die Anfrage an das Modell, deutet die Antwort und bringt sie
 * in die Form, die das Geräteformular erwartet.
 *
 * Drei Grundsätze, die den Rest erklären:
 *
 * 1. Das Modell rechnet nicht. Es gibt zurück, was auf der Rechnung
 *    steht – "1.899,00 €", "15.08.2026" –, und dieses Modul rechnet
 *    daraus Cent und ISO-Datum. Ein Modell, das selbst 189900 bilden
 *    soll, verrechnet sich irgendwann um eine Null, und niemand
 *    merkt es.
 *
 * 2. Was nicht dasteht, bleibt leer. Kein Erfinden von Herstellern,
 *    keine geratenen Seriennummern. Was das Modell nicht lesen kann,
 *    meldet es als `unsicher`, und das Formular zeigt es an.
 *
 * 3. Nichts wird gespeichert. Das Ergebnis füllt das Formular aus,
 *    mehr nicht. Gespeichert wird, was der Mensch danach abschickt.
 *
 * Eine Rechnung kann mehrere Geräte enthalten. Dann wird nichts
 * ausgewählt, sondern gefragt: der teuerste Posten ist nicht
 * zwangsläufig der gemeinte.
 */

'use strict';

var ZWECK = 'rechnung';
var MAX_BYTES = 8 * 1024 * 1024;
var ERLAUBTE_TYPEN = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'];

/* Dieselben Schlüssel wie im Geräteformular. Das Modell darf nur aus
   dieser Liste wählen; alles andere wird zu 'sonstiges'. */
var GERAETE_KATEGORIEN = [
  'elektronik', 'haushaltsgeraet', 'heizung_oel', 'heizung_gas', 'gastherme',
  'klima_waermepumpe', 'rauchmelder', 'feuerloescher', 'wasser_sanitaer',
  'elektro_fest', 'druckbehaelter', 'gebaeude', 'moebel_bau', 'sonstiges'
];

var KAUFARTEN = ['neu', 'gebraucht_haendler', 'gebraucht_privat'];

function istUnterstuetzt(mime) {
  return ERLAUBTE_TYPEN.indexOf(String(mime || '').toLowerCase()) !== -1;
}

/* ================================================================
 * 1. Die Anfrage
 * ================================================================ */

/**
 * Der Auftrag an das Modell. `herstellerBaustein` kommt aus
 * hersteller.js, sobald der Hersteller bekannt ist – dort stehen die
 * Nummernarten je Marke und der Satz "Rate nicht".
 */
function prompt(herstellerBaustein) {
  var zeilen = [
    'Du liest eine Kaufrechnung oder einen Kassenbon für ein Haushaltsgerät.',
    'Antworte ausschließlich mit JSON nach diesem Schema:',
    '',
    '{',
    '  "positionen": [',
    '    {',
    '      "bezeichnung": "Text wie auf der Rechnung",',
    '      "hersteller": "Marke oder null",',
    '      "modell": "Typbezeichnung oder null",',
    '      "kategorie": "einer der erlaubten Schlüssel oder null",',
    '      "preisText": "Einzelpreis brutto, genau wie gedruckt, oder null",',
    '      "menge": 1,',
    '      "nummern": [{ "art": "seriennummer", "wert": "..." }]',
    '    }',
    '  ],',
    '  "verkaeufer": "Firma auf dem Kopf der Rechnung oder null",',
    '  "kaufdatumText": "Datum des Belegs, genau wie gedruckt, oder null",',
    '  "lieferdatumText": "Liefer- oder Übergabedatum, falls getrennt genannt, sonst null",',
    '  "gesamtText": "Rechnungsendbetrag brutto, genau wie gedruckt, oder null",',
    '  "kaufart": "neu, gebraucht_haendler, gebraucht_privat oder null",',
    '  "garantieMonate": 24,',
    '  "garantieText": "Satz zur Garantie, falls auf der Rechnung, sonst null",',
    '  "unsicher": ["Feldnamen, bei denen du dir nicht sicher bist"]',
    '}',
    '',
    'Erlaubte Kategorien: ' + GERAETE_KATEGORIEN.join(', ') + '.',
    '',
    'Regeln:',
    '- Rechne nicht. Gib Preise und Daten als Text zurück, genau so, wie',
    '  sie gedruckt sind, mit Währungszeichen und Trennzeichen.',
    '- Erfinde nichts. Steht etwas nicht auf der Rechnung, ist das Feld null.',
    '- Keine geratenen Seriennummern. Nimm nur Nummern, die als solche',
    '  ausgewiesen sind.',
    '- Nimm jeden Posten auf, der ein Gerät ist. Zubehör, Versand, Pfand,',
    '  Garantieverlängerungen und Rabattzeilen sind keine Geräte.',
    '- "garantieMonate" nur, wenn die Rechnung eine Herstellergarantie',
    '  nennt. Die gesetzliche Gewährleistung ist keine Garantie und',
    '  gehört nicht hierher.',
    '- Ist die Rechnung an einer Stelle unleserlich, lass das Feld null',
    '  und nenne es in "unsicher".',
    '',
    'Zum Datum:',
    '- Das Belegdatum steht meist im Kopf und ist beschriftet mit',
    '  "Rechnungsdatum", "Belegdatum", "Datum", "Kaufdatum", "Bon vom",',
    '  "Rechnung vom" oder steht neben der Rechnungsnummer. Auf einem',
    '  Kassenbon steht es oft unten, zusammen mit der Uhrzeit.',
    '- Steht nur ein einziges Datum auf dem Beleg, ist das das',
    '  Belegdatum. Trag es in "kaufdatumText" ein.',
    '- "lieferdatumText" nur, wenn ein Liefer- oder Übergabetag',
    '  ausdrücklich getrennt genannt ist. Ein Leistungszeitraum, ein',
    '  Zahlungsziel oder ein Garantieende ist kein Lieferdatum.',
    '- Gib das Datum mit der Jahreszahl zurück, so wie es gedruckt ist.'
  ];
  if (herstellerBaustein) {
    zeilen.push('', 'Zu den Nummern:', herstellerBaustein);
  }
  return zeilen.join('\n');
}

/**
 * Die Nachrichten im OpenAI-Format – dasselbe, das der Server nach
 * Gemini übersetzt. `datenUrl` ist eine data:-URL der Datei.
 */
function anfrage(datenUrl, herstellerBaustein) {
  return {
    zweck: ZWECK,
    temperature: 0,
    messages: [
      { role: 'system', content: prompt(herstellerBaustein) },
      {
        role: 'user',
        content: [
          { type: 'text', text: 'Lies diese Rechnung.' },
          { type: 'image_url', image_url: { url: datenUrl } }
        ]
      }
    ]
  };
}

/* ================================================================
 * 2. Zahlen und Daten aus Text
 * ================================================================ */

/* Ein Betrag und sonst nichts: mit Tausendertrennung oder ohne,
   mit hoechstens vier Nachkommastellen. */
var BETRAG_RE = /^-?(?:\d{1,3}(?:[.,\s]\d{3})+(?:[.,]\d{1,4})?|\d+(?:[.,]\d{1,4})?)$/;

/**
 * Preis in Cent aus dem gedruckten Text.
 *
 * Schwierig ist das Trennzeichen: "1.899,00" ist deutsch,
 * "1,899.00" englisch, "1899" hat gar keins. Entschieden wird nach
 * dem letzten Trennzeichen – stehen danach genau zwei Ziffern, ist es
 * das Komma. Sonst ist es ein Tausenderpunkt.
 *
 * Was nach dem Abziehen der Währung nicht nur noch eine Zahl ist,
 * wird abgelehnt. Einfach alle anderen Zeichen wegzuwerfen wäre
 * bequem und falsch: aus "ca. 1.899,00 (UVP 2.199,00)" würde sonst
 * ein Betrag von 1.891.899,00 Euro, und aus einer Zeile, in die
 * jemand Text geschmuggelt hat, irgendeine Zahl. Beides sähe im
 * Formular aus wie ein gelesener Preis.
 *
 * Liefert null, wenn sich nichts Eindeutiges ergibt. Lieber ein
 * leeres Feld als ein falscher Betrag.
 */
function preisCent(text) {
  if (text === null || text === undefined) return null;
  var s = String(text).replace(/[\u00A0\u202F]/g, ' ').trim();
  s = s.replace(/\b(?:EUR|USD|CHF|GBP|eur|usd|chf|gbp)\b/g, '');
  s = s.replace(/[\u20AC$\u00A3]/g, '').trim();
  if (!BETRAG_RE.test(s)) return null;
  s = s.replace(/\s/g, '');
  if (!s || !/\d/.test(s)) return null;

  var negativ = /^-/.test(s);
  s = s.replace(/-/g, '');

  var letztesKomma = s.lastIndexOf(',');
  var letzterPunkt = s.lastIndexOf('.');
  var trenner = Math.max(letztesKomma, letzterPunkt);

  var ganz, bruch;
  if (trenner === -1) {
    ganz = s; bruch = '00';
  } else {
    var nach = s.slice(trenner + 1);
    if (/^\d{2}$/.test(nach)) {
      ganz = s.slice(0, trenner).replace(/[.,]/g, '');
      bruch = nach;
    } else if (/^\d{3}$/.test(nach) || /^\d{1}$/.test(nach)) {
      /* Drei Ziffern dahinter: Tausendertrennung, keine Nachkommastelle.
         Eine Ziffer: "1,9" – als 1,90 lesen wäre geraten. */
      if (/^\d{3}$/.test(nach)) { ganz = s.replace(/[.,]/g, ''); bruch = '00'; }
      else return null;
    } else {
      return null;
    }
  }

  if (!/^\d+$/.test(ganz)) return null;
  var cent = parseInt(ganz, 10) * 100 + parseInt(bruch, 10);
  if (!Number.isFinite(cent)) return null;
  return negativ ? -cent : cent;
}

var MONATE = {
  januar: 1, jan: 1, februar: 2, feb: 2, 'märz': 3, maerz: 3, mrz: 3, mar: 3,
  april: 4, apr: 4, mai: 5, juni: 6, jun: 6, juli: 7, jul: 7, august: 8, aug: 8,
  september: 9, sep: 9, sept: 9, oktober: 10, okt: 10, november: 11, nov: 11,
  dezember: 12, dez: 12
};

function zweistellig(n) { return String(n).padStart(2, '0'); }

/**
 * ISO-Datum aus dem gedruckten Text.
 *
 * Erkannt werden 15.08.2026, 2026-08-15 und "15. August 2026".
 * Nicht erkannt wird 08/15/2026 gegen 15/08/2026: die beiden sind
 * ohne Wissen über das Land nicht zu unterscheiden, und ein falsches
 * Kaufdatum verschiebt jede Frist am Gerät.
 */
function isoDatum(text) {
  if (text === null || text === undefined) return null;
  var s = String(text).trim();

  var m = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) return pruefeDatum(+m[1], +m[2], +m[3]);

  m = /(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/.exec(s);
  if (m) return pruefeDatum(+m[3], +m[2], +m[1]);

  m = /(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{2})(?!\d)/.exec(s);
  if (m) return pruefeDatum(2000 + (+m[3]), +m[2], +m[1]);

  m = /(\d{1,2})\.?\s+([A-Za-zÄÖÜäöü]+)\.?\s+(\d{4})/.exec(s);
  if (m) {
    var monat = MONATE[m[2].toLowerCase()];
    if (monat) return pruefeDatum(+m[3], monat, +m[1]);
  }
  return null;
}

function pruefeDatum(jahr, monat, tag) {
  if (!(jahr >= 1900 && jahr <= 2200)) return null;
  if (!(monat >= 1 && monat <= 12)) return null;
  if (!(tag >= 1 && tag <= 31)) return null;
  /* Der 31. Februar steht auf keiner Rechnung – wenn doch, ist etwas
     falsch gelesen worden. */
  var tageImMonat = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][monat - 1];
  if (monat === 2 && ((jahr % 4 === 0 && jahr % 100 !== 0) || jahr % 400 === 0)) tageImMonat = 29;
  if (tag > tageImMonat) return null;
  return jahr + '-' + zweistellig(monat) + '-' + zweistellig(tag);
}

/* ================================================================
 * 3. Die Antwort deuten
 * ================================================================ */

/* Was aus der Antwort kommt, landet im Formular und später im
   Speicher. Ein Feld von einem Megabyte ist kein Angriff auf die
   Seite, würde aber den lokalen Speicher zumüllen. 300 Zeichen sind
   mehr, als auf einer Rechnungszeile steht. */
var MAX_FELD = 300;

function text(x) {
  if (x === null || x === undefined) return '';
  var s = String(x).trim();
  if (s === 'null' || s === 'undefined') return '';
  return s.length > MAX_FELD ? s.slice(0, MAX_FELD) : s;
}

/** Schneidet JSON aus einer Antwort, die noch Text drumherum hat. */
function jsonAusText(roh) {
  var s = String(roh === null || roh === undefined ? '' : roh).trim();
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try { return JSON.parse(s); } catch (e) { /* weiter unten */ }

  var auf = s.indexOf('{');
  var zu = s.lastIndexOf('}');
  if (auf === -1 || zu <= auf) return null;
  try { return JSON.parse(s.slice(auf, zu + 1)); } catch (e2) { return null; }
}

function position(roh) {
  var p = roh || {};
  var nummern = Array.isArray(p.nummern) ? p.nummern : [];
  return {
    bezeichnung: text(p.bezeichnung),
    hersteller: text(p.hersteller),
    modell: text(p.modell),
    kategorie: GERAETE_KATEGORIEN.indexOf(text(p.kategorie)) !== -1 ? text(p.kategorie) : '',
    preisText: text(p.preisText),
    preisCent: preisCent(p.preisText),
    menge: Number.isFinite(p.menge) && p.menge > 0 ? Math.floor(p.menge) : 1,
    nummern: nummern
      .slice(0, 12)
      .map(function (n) { return { art: text(n && n.art) || 'seriennummer', wert: text(n && n.wert) }; })
      .filter(function (n) { return n.wert; })
  };
}

/**
 * Macht aus der Modellantwort eine geprüfte Struktur.
 *
 * Rückgabe:
 *   { ok, fehler, positionen, verkaeufer, kaufdatum, vertragsDatum,
 *     gesamtCent, kaufart, garantieMonate, garantieText, unsicher }
 *
 * `unsicher` sammelt beides: was das Modell selbst gemeldet hat und
 * was sich hier nicht in eine Zahl oder ein Datum umrechnen ließ.
 */
function deuteAntwort(roh) {
  var d = jsonAusText(roh);
  if (!d || typeof d !== 'object') {
    return { ok: false, fehler: 'Die Antwort war kein JSON.', positionen: [], unsicher: [] };
  }

  /* Zwei Quellen: was das Modell selbst gemeldet hat, und was sich
     hier nicht deuten ließ. Die eigenen Befunde stehen vorn – sie
     sind die verlässlicheren – und begrenzt wird erst am Ende,
     sonst sprengt ein später angehängter Hinweis die Grenze. */
  var vomModell = (Array.isArray(d.unsicher) ? d.unsicher : [])
    .map(text).filter(Boolean);
  var unsicher = [];

  var positionen = (Array.isArray(d.positionen) ? d.positionen : [])
    .slice(0, 40)
    .map(position)
    .filter(function (p) { return p.bezeichnung || p.hersteller || p.modell; });

  /* Ein Preistext, der sich nicht umrechnen ließ, ist eine Warnung
     und kein stiller Nullwert. */
  positionen.forEach(function (p) {
    if (p.preisText && p.preisCent === null) unsicher.push('Preis "' + p.preisText + '"');
  });

  var kaufdatum = isoDatum(d.lieferdatumText) || isoDatum(d.kaufdatumText);
  var vertrag = isoDatum(d.kaufdatumText);

  /* Ein Datumstext, der sich nicht deuten ließ, und ein Beleg ganz
     ohne Datum sind zwei verschiedene Lagen. Beide gehören gemeldet,
     denn ohne Übergabedatum rechnet die App keine einzige Frist. */
  if (text(d.kaufdatumText) && !vertrag) {
    unsicher.push('Datum "' + text(d.kaufdatumText) + '" nicht gedeutet');
  }
  if (text(d.lieferdatumText) && !isoDatum(d.lieferdatumText)) {
    unsicher.push('Lieferdatum "' + text(d.lieferdatumText) + '" nicht gedeutet');
  }
  if (!kaufdatum) {
    unsicher.push('Kein Datum auf dem Beleg erkannt – ohne Übergabedatum ' +
      'läuft keine Frist');
  }

  /* Liegen Vertrag und Übergabe am selben Tag, genügt das eine Feld.
     Der Vertragsschluss zählt nur dort, wo er von der Übergabe
     abweicht; sonst stünde zweimal dasselbe im Formular. */
  if (vertrag && vertrag === kaufdatum) vertrag = '';

  var gesamt = preisCent(d.gesamtText);
  if (text(d.gesamtText) && gesamt === null) unsicher.push('Gesamtbetrag "' + text(d.gesamtText) + '"');

  var monate = Number.isFinite(d.garantieMonate) && d.garantieMonate > 0
    ? Math.min(Math.floor(d.garantieMonate), 600) : null;

  return {
    ok: true,
    fehler: null,
    positionen: positionen,
    verkaeufer: text(d.verkaeufer),
    kaufdatum: kaufdatum || '',
    vertragsDatum: vertrag || '',
    gesamtCent: gesamt,
    kaufart: KAUFARTEN.indexOf(text(d.kaufart)) !== -1 ? text(d.kaufart) : '',
    garantieMonate: monate,
    garantieText: text(d.garantieText),
    unsicher: unsicher.concat(vomModell)
      .filter(function (x, i, a) { return a.indexOf(x) === i; })
      .slice(0, 20)
  };
}

/* ================================================================
 * 4. In die Felder des Formulars
 * ================================================================ */

/**
 * Baut aus einer gewählten Position und dem Rechnungskopf die Werte
 * für das Geräteformular. Leere Werte bleiben leer – ein Feld, das
 * der Mensch schon ausgefüllt hat, wird nicht überschrieben.
 */
function nachFormular(gelesen, index) {
  if (!gelesen || !gelesen.ok) return {};
  var p = gelesen.positionen[index || 0] || {};

  /* Steht nur ein Gerät auf der Rechnung und kein Einzelpreis, ist
     der Endbetrag der Preis dieses Geräts. Bei mehreren wäre das
     falsch. */
  var preis = p.preisCent;
  if (preis === null && gelesen.positionen.length === 1 && p.menge === 1) {
    preis = gelesen.gesamtCent;
  }

  var name = p.bezeichnung ||
    [p.hersteller, p.modell].filter(Boolean).join(' ');

  return {
    ge_name: name,
    ge_kategorie: p.kategorie,
    ge_hersteller: p.hersteller,
    ge_modell: p.modell,
    ge_kaufdatum: gelesen.kaufdatum,
    ge_vertrag: gelesen.vertragsDatum,
    ge_verkaeufer: gelesen.verkaeufer,
    ge_preis: preis === null || preis === undefined ? '' : centText(preis),
    ge_kaufart: gelesen.kaufart,
    nummern: p.nummern
  };
}

/** Cent als deutsches Preisfeld: 189900 → "1899,00". */
function centText(cent) {
  if (!Number.isFinite(cent)) return '';
  return (cent / 100).toFixed(2).replace('.', ',');
}

/**
 * Was ist aus der Rechnung gekommen und was nicht? Für den Satz über
 * dem Formular – wer zehn Felder vorgefüllt bekommt, will wissen,
 * welche davon nachzusehen sind.
 */
function bericht(gelesen, felder) {
  if (!gelesen || !gelesen.ok) return { gefunden: [], offen: [], unsicher: [] };
  var namen = {
    ge_name: 'Name', ge_hersteller: 'Hersteller', ge_modell: 'Modell',
    ge_kategorie: 'Kategorie', ge_kaufdatum: 'Übergabe', ge_vertrag: 'Vertragsschluss',
    ge_verkaeufer: 'Verkäufer', ge_preis: 'Preis', ge_kaufart: 'Gekauft als'
  };
  var gefunden = [], offen = [];
  Object.keys(namen).forEach(function (k) {
    if (felder && felder[k]) gefunden.push(namen[k]);
    else offen.push(namen[k]);
  });
  return { gefunden: gefunden, offen: offen, unsicher: gelesen.unsicher };
}

var Belegleser = {
  ZWECK: ZWECK,
  MAX_BYTES: MAX_BYTES,
  MAX_FELD: MAX_FELD,
  ERLAUBTE_TYPEN: ERLAUBTE_TYPEN,
  KATEGORIEN: GERAETE_KATEGORIEN,
  KAUFARTEN: KAUFARTEN,
  istUnterstuetzt: istUnterstuetzt,
  prompt: prompt,
  anfrage: anfrage,
  preisCent: preisCent,
  isoDatum: isoDatum,
  jsonAusText: jsonAusText,
  deuteAntwort: deuteAntwort,
  nachFormular: nachFormular,
  centText: centText,
  bericht: bericht
};

if (typeof module !== 'undefined' && module.exports) module.exports = Belegleser;
if (typeof window !== 'undefined') window.Belegleser = Belegleser;
