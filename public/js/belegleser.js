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
    '  "kaufdatumText": "Rechnungs- oder Belegdatum, genau wie gedruckt, oder null",',
    '  "kaufdatumIso": "dasselbe Datum als YYYY-MM-DD, oder null",',
    '  "bestelldatumText": "Bestelldatum, genau wie gedruckt, oder null",',
    '  "bestelldatumIso": "dasselbe Datum als YYYY-MM-DD, oder null",',
    '  "lieferdatumText": "Liefer- oder Versanddatum, genau wie gedruckt, oder null",',
    '  "lieferdatumIso": "dasselbe Datum als YYYY-MM-DD, oder null",',
    '  "gesamtText": "Rechnungsendbetrag brutto, genau wie gedruckt, oder null",',
    '  "kaufart": "neu, gebraucht_haendler, gebraucht_privat oder null",',
    '  "garantieMonate": 24,',
    '  "garantieText": "Satz zur Garantie, falls auf der Rechnung, sonst null",',
    '  "garantieverlaengerungen": [',
    '    {',
    '      "bezeichnung": "Name des Produkts, zum Beispiel PlusGarantie",',
    '      "fuerPosition": 1,',
    '      "laufzeitText": "Laufzeit, genau wie gedruckt, oder null",',
    '      "anbieter": "Firma, mit der dieser Vertrag besteht, oder null",',
    '      "vertragsnummer": "Nummer dieses Vertrags oder null"',
    '    }',
    '  ],',
    '  "versand": "true bei Versand, false bei Mitnahme im Laden, sonst null",',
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
    '- "garantieverlaengerungen": jede dazugekaufte Garantieverlängerung,',
    '  Anschlussgarantie oder Geräteversicherung. Gibt es keine, eine',
    '  leere Liste. Kürzel ausschreiben: "PGARANTIE 3J" ist eine',
    '  PlusGarantie mit "laufzeitText" "3J".',
    '- "fuerPosition" ist die Nummer des versicherten Geräts in deiner',
    '  Liste "positionen", die erste ist 1. Sagt die Rechnung nicht, zu',
    '  welchem Gerät der Vertrag gehört, null.',
    '- "anbieter": Steht dort "im Namen und für Rechnung der ...", ist',
    '  das der Anbieter, nicht der Laden.',
    '- Ist die Rechnung an einer Stelle unleserlich, lass das Feld null',
    '  und nenne es in "unsicher".',
    '',
    'Welches Datum wohin:',
    '',
    '  Beschriftung auf dem Beleg              Feld',
    '  --------------------------------------  -----------------',
    '  Rechnungsdatum, Belegdatum, Datum,      kaufdatumText',
    '  Kaufdatum, Bon vom, Rechnung vom',
    '  Bestelldatum, Bestellung vom,           bestelldatumText',
    '  Auftragsdatum, Order date',
    '  Lieferdatum, Liefertermin, geliefert    lieferdatumText',
    '  am, Versanddatum, Übergabe',
    '',
    '- Zahlungsdatum, Zahlungsziel, Fälligkeit, Leistungszeitraum,',
    '  Garantieende und Druckdatum gehören in KEINES dieser Felder.',
    '  Lass sie weg.',
    '- Ein Satz, der das Lieferdatum nur mit dem Rechnungsdatum',
    '  gleichsetzt, ist KEIN Lieferdatum. Beispiele: "Liefer- und',
    '  Leistungsdatum gleich Rechnungsdatum", "Leistungsdatum',
    '  entspricht dem Rechnungsdatum", "sofern nicht anders',
    '  angegeben". Das ist eine Pflichtangabe aus dem Steuerrecht',
    '  und sagt nichts darüber, wann das Paket ankam. In solchen',
    '  Fällen bleibt "lieferdatumText" null.',
    '- "lieferdatumText" nur bei einem Datum, das ausdrücklich für',
    '  die Lieferung oder die Abholung genannt wird.',
    '',
    '"versand": Wurde die Ware verschickt oder im Laden mitgenommen?',
    '- true bei allem, was auf Versand deutet: Lieferadresse,',
    '  Versandkosten (auch "versandkostenfrei"), Paketdienst,',
    '  Sendungsnummer, "wird geliefert", Online-Bestellung.',
    '- false bei einem Kassenbon oder einem Beleg, der die Abholung',
    '  oder den Kauf im Laden nennt.',
    '- null, wenn nichts davon dasteht.',
    '- Steht nur ein einziges Datum auf dem Beleg, ist es das',
    '  Belegdatum: "kaufdatumText".',
    '- Auf einem Kassenbon steht es oft unten, neben der Uhrzeit.',
    '',
    'Zur Schreibweise der Daten:',
    '- Gib jedes Datum zweimal zurück: einmal als Text, genau wie',
    '  gedruckt, und einmal als YYYY-MM-DD im zugehörigen Iso-Feld.',
    '- Steht dort etwas wie 06/12/2026, entscheide anhand des Belegs,',
    '  welche Zahl der Tag ist: Sprache, Währung, Anschrift und',
    '  Absender sagen es. Ein deutscher oder europäischer Beleg',
    '  schreibt Tag/Monat/Jahr, ein US-Beleg Monat/Tag/Jahr. Trag das',
    '  Ergebnis ins Iso-Feld ein.',
    '- Bist du dir bei der Reihenfolge nicht sicher, lass das',
    '  Iso-Feld null und nenne das Datum in "unsicher".'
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

  /* Schrägstriche: 15/08/2026 ist eindeutig, weil 15 kein Monat sein
     kann. 06/12/2026 ist es nicht – das kann der 6. Dezember oder
     der 12. Juni sein, und das entscheidet nicht die Zahl, sondern
     das Land des Absenders. Dafür gibt es `mehrdeutig()`. */
  m = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
  if (m) {
    var a = +m[1], b = +m[2];
    if (a > 12 && b <= 12) return pruefeDatum(+m[3], b, a);
    if (b > 12 && a <= 12) return pruefeDatum(+m[3], a, b);
  }
  return null;
}

/**
 * Steht da ein Datum, das sich nicht aus sich heraus deuten lässt?
 *
 * Nur bei Schrägstrichen und nur, wenn beide Zahlen als Monat
 * durchgingen. Punkte sind deutsche Schreibweise und damit
 * tagesführend; ein ISO-Datum ist ohnehin eindeutig.
 */
function mehrdeutig(text) {
  var s = String(text === null || text === undefined ? '' : text);
  var m = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
  return !!(m && +m[1] <= 12 && +m[2] <= 12);
}

/**
 * Nimmt das Datum, das das Modell gedeutet hat, und prüft es gegen
 * das, was gedruckt steht.
 *
 * Die Aufteilung ist Absicht: Ob "06/12/2026" der 6. Dezember ist,
 * entscheidet die Sprache und die Herkunft des Belegs – das sieht
 * das Modell, der Parser hier nicht. Ob daraus ein gültiges Datum
 * wird und ob die Zahlen überhaupt auf dem Beleg stehen, entscheidet
 * der Parser – das kann das Modell nicht zuverlässig.
 *
 * Rückgabe: { wert, gedeutet } – `gedeutet` heißt: ohne das Modell
 * wäre hier nichts herausgekommen, bitte nachsehen.
 */
function datumAus(roherText, modellIso) {
  var ausText = isoDatum(roherText);
  var ausModell = isoDatum(modellIso);
  var text = String(roherText === null || roherText === undefined ? '' : roherText);

  if (ausText) return { wert: ausText, gedeutet: false };
  if (!ausModell) return { wert: '', gedeutet: false };

  /* Das Modell darf deuten, aber nicht erfinden: Tag, Monat und Jahr
     müssen als Zahlen auf dem Beleg vorkommen. */
  if (text) {
    var teile = ausModell.split('-');
    var zahlen = (text.match(/\d+/g) || []).map(function (z) { return String(Number(z)); });
    var dabei = [String(Number(teile[0])), String(Number(teile[1])), String(Number(teile[2]))]
      .every(function (z) { return zahlen.indexOf(z) !== -1; });
    if (!dabei) return { wert: '', gedeutet: false };
  }
  return { wert: ausModell, gedeutet: true };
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
 * "3J", "36 Monate", "3 Jahre" → Monate, sonst null.
 *
 * Gerechnet wird hier und nicht im Modell. Über zehn Jahre laufen
 * solche Verträge nicht; was darüber liegt, ist verlesen.
 */
function laufzeitMonate(x) {
  var m = /(?:^|[^\d.,])(\d{1,3})\s*[- ]?\s*(jahr(?:e|en|es)?|years?|j|monat(?:e|en|s)?|months?|mon|m)(?![a-zäöü])/i
    .exec(' ' + text(x));
  if (!m) return null;
  var n = Number(m[1]) * (/^[jy]/i.test(m[2]) ? 12 : 1);
  return n > 0 && n <= 120 ? n : null;
}

/** Eine dazugekaufte Garantieverlängerung. `position` zählt ab 0. */
function verlaengerung(roh) {
  var v = roh || {};
  var nr = Number(v.fuerPosition);
  return {
    bezeichnung: text(v.bezeichnung),
    position: Number.isInteger(nr) && nr > 0 ? nr - 1 : null,
    laufzeitText: text(v.laufzeitText),
    monate: laufzeitMonate(v.laufzeitText) || laufzeitMonate(v.bezeichnung),
    anbieter: text(v.anbieter),
    vertragsnummer: text(v.vertragsnummer)
  };
}

/**
 * Welche Verlängerungen gehören zur gewählten Position?
 *
 * Steht es nicht auf der Rechnung, ist es nur bei einem einzigen
 * Gerät eindeutig. Bei mehreren wird nicht geraten.
 */
function verlaengerungenFuer(gelesen, index) {
  var g = gelesen || {};
  var viele = (g.positionen || []).length > 1;
  return (g.verlaengerungen || []).filter(function (v) {
    return v.position === null ? !viele : v.position === (index || 0);
  });
}

/** Der Anspruch dazu, ohne Kennung. Ohne Laufzeit oder Beginn null. */
function alsAnspruch(v, beginn, belegId) {
  if (!v || !v.monate || !beginn) return null;
  return {
    art: 'garantieverlaengerung', bezug: 'geraet', bauteil: '',
    gegenueber: { rolle: 'garantiegeber', name: v.anbieter },
    beginn: beginn, beginnKey: 'uebergabe', beginnBezeichnung: 'Übergabe',
    dauerMonate: v.monate, endeManuell: null,
    grundlage: (v.bezeichnung || 'Garantieverlängerung') +
      (v.vertragsnummer ? ', Vertrag ' + v.vertragsnummer : ''),
    verlaengerungen: [], belegDokumentId: belegId || null, aktiv: true
  };
}

/**
 * Macht aus der Modellantwort eine geprüfte Struktur.
 *
 * Rückgabe:
 *   { ok, fehler, positionen, verkaeufer, kaufdatum, vertragsDatum,
 *     gesamtCent, kaufart, garantieMonate, garantieText,
 *     verlaengerungen, unsicher }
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

  var alle = (Array.isArray(d.positionen) ? d.positionen : []).slice(0, 40).map(position);
  var positionen = alle.filter(function (p) { return p.bezeichnung || p.hersteller || p.modell; });

  /* Leere Posten fallen weg, dann verrutschen die Nummern. Zeigt
     eine Verlängerung auf keinen brauchbaren Posten, gilt sie als
     nicht zugeordnet. */
  var verlaengerungen = (Array.isArray(d.garantieverlaengerungen) ? d.garantieverlaengerungen : [])
    .slice(0, 10).map(verlaengerung)
    .filter(function (v) { return v.bezeichnung || v.monate; });
  verlaengerungen.forEach(function (v) {
    var nr = v.position === null ? -1 : positionen.indexOf(alle[v.position]);
    v.position = nr === -1 ? null : nr;
  });

  /* Ein Preistext, der sich nicht umrechnen ließ, ist eine Warnung
     und kein stiller Nullwert. */
  positionen.forEach(function (p) {
    if (p.preisText && p.preisCent === null) unsicher.push('Preis "' + p.preisText + '"');
  });

  /* Drei Daten vom Beleg, zwei Felder im Formular:
       Übergabe        die Lieferung, sonst das Belegdatum
       Vertragsschluss die Bestellung, sonst das Belegdatum
     Die Gewährleistung läuft ab Übergabe (§ 438 Abs. 2 BGB), die
     Zwölf-Monats-Verlängerung hängt dagegen am Vertragsdatum
     (§ 475e Abs. 5 BGB). Deshalb sind es zwei Felder und nicht eines. */
  var liefer = datumAus(d.lieferdatumText, d.lieferdatumIso);
  var beleg = datumAus(d.kaufdatumText, d.kaufdatumIso);
  var bestell = datumAus(d.bestelldatumText, d.bestelldatumIso);

  /* Das Bestelldatum springt zuletzt ein. Rechtlich beginnt die
     Gewährleistung mit der Ablieferung, und die kann Wochen nach
     der Bestellung liegen – dann endet die Frist in Wirklichkeit
     später als gerechnet. Gar kein Datum ist aber schlechter: Dann
     läuft überhaupt keine Frist, und das Gerät steht ohne
     Gewährleistung da. Deshalb einsetzen und darunter sagen, woher
     es kommt. */
  var ausBestellung = !liefer.wert && !beleg.wert && !!bestell.wert;
  var kaufdatum = liefer.wert || beleg.wert || bestell.wert;
  var vertrag = bestell.wert || beleg.wert;

  /* Eine Reihenfolge, die nur das Modell entscheiden konnte, wird
     benannt. Das Feld ist gefüllt, aber es war eine Auslegung. */
  [[liefer, d.lieferdatumText, 'Lieferdatum'],
   [beleg, d.kaufdatumText, 'Belegdatum'],
   [bestell, d.bestelldatumText, 'Bestelldatum']].forEach(function (x) {
    var roh = text(x[1]);
    if (x[0].gedeutet && mehrdeutig(roh)) {
      /* Ohne Feldnamen: steht dasselbe Datum zweimal auf dem Beleg,
         soll der Hinweis einmal erscheinen und nicht dreimal. Die
         doppelten fallen unten durch die Eindeutigkeitsprüfung. */
      unsicher.push('"' + roh + '" als ' + deutschesDatum(x[0].wert) +
        ' gelesen – bitte prüfen');
    } else if (roh && !x[0].wert) {
      unsicher.push(x[2] + ' "' + roh + '" nicht gedeutet');
    }
  });

  if (ausBestellung) {
    unsicher.push('Übergabe aus dem Bestelldatum übernommen – kam das Gerät ' +
      'später an, beginnt die Frist später');
  }
  /* Versand ohne Lieferdatum: Die Übergabe steht jetzt auf dem
     Belegdatum, aber das Paket kam Tage später. Das Datum bleibt
     trotzdem stehen - ohne Datum läuft gar keine Frist, und zu
     früh gerechnet ist die sichere Seite. Gesagt werden muss es
     aber: Die Rechnung kann nicht wissen, wann jemand die Tür
     geöffnet hat. */
  var versandOhneDatum = d.versand === true && !liefer.wert && !!kaufdatum;
  if (versandOhneDatum) {
    unsicher.push('Versandkauf: Übergabe steht auf dem Belegdatum. Kam das ' +
      'Paket später, trag den Tag ein, an dem du es hattest – ab dann ' +
      'läuft die Gewährleistung');
  }
  if (!kaufdatum) {
    unsicher.push('Kein Datum auf dem Beleg erkannt – ohne Übergabedatum ' +
      'läuft keine Frist');
  }

  /* Beide Felder füllen, auch wenn dasselbe Datum darin steht.
     ------------------------------------------------------------
     Vorher blieb der Vertragsschluss leer, sobald er mit der
     Übergabe zusammenfiel - zweimal dasselbe im Formular sah nach
     Verdopplung aus. In der Benutzung las es sich anders: Ein
     leeres Feld sieht aus wie etwas, das nicht erkannt wurde, und
     wer es übersieht, hat am Ende kein Vertragsdatum. Das ist
     nicht gleichgültig - die Verlängerung der Beweislastumkehr
     hängt am Vertragsdatum (§ 475e Abs. 5 BGB), nicht an der
     Übergabe.

     Steht nur ein Datum auf dem Beleg, ist es für beide das beste,
     was der Beleg hergibt. Wer es besser weiß, ändert eines der
     Felder. */
  if (!vertrag && kaufdatum) vertrag = kaufdatum;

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
    verlaengerungen: verlaengerungen,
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

/** 2026-12-06 → "6. Dezember 2026", für Rückfragen an den Menschen. */
var MONATSNAMEN = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli',
  'August', 'September', 'Oktober', 'November', 'Dezember'];

function deutschesDatum(iso) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return String(iso || '');
  return Number(m[3]) + '. ' + MONATSNAMEN[Number(m[2]) - 1] + ' ' + m[1];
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
  mehrdeutig: mehrdeutig,
  datumAus: datumAus,
  deutschesDatum: deutschesDatum,
  jsonAusText: jsonAusText,
  deuteAntwort: deuteAntwort,
  nachFormular: nachFormular,
  laufzeitMonate: laufzeitMonate,
  verlaengerungenFuer: verlaengerungenFuer,
  alsAnspruch: alsAnspruch,
  centText: centText,
  bericht: bericht
};

if (typeof module !== 'undefined' && module.exports) module.exports = Belegleser;
if (typeof window !== 'undefined') window.Belegleser = Belegleser;
