'use strict';

/**
 * Das Handbuch zu einem Gerät suchen lassen.
 *
 * Der heikle Punkt ist nicht das Finden, sondern das Unterscheiden
 * zwischen "Link" und "Link, den es gibt". Ein Sprachmodell ohne
 * Netzzugriff tippt überzeugende Adressen, die nicht existieren –
 * eine Ziffer im Modellnamen daneben, und die Seite ist weg. Darum
 * gilt hier durchgehend:
 *
 *   Adressen kommen ausschließlich aus den Belegen der Suche
 *   (groundingChunks), nie aus dem Fließtext der Antwort.
 *
 * Was der Server daraus macht – auflösen, abrufen, messen – steht in
 * ki.js. Hier steht, wonach gefragt wird und wie die Funde geordnet
 * und benannt werden.
 */

function hbText(wert) {
  return String(wert === null || wert === undefined ? '' : wert).trim();
}

/**
 * Die Frage an die Suche.
 *
 * Bewusst ohne Bitte um einen Link: Das Modell soll suchen, nicht
 * dichten. Die Adressen holen wir uns aus den Belegen.
 */
function hbPrompt(geraet) {
  var g = geraet || {};
  var ich = [
    hbText(g.hersteller),
    hbText(g.modell),
    hbText(g.name)
  ].filter(Boolean).join(' ');
  var nummern = (g.nummern || [])
    .map(function (n) { return hbText(n && n.wert); })
    .filter(Boolean).slice(0, 4).join(' ');

  return [
    'Suche die Bedienungsanleitung beziehungsweise das Handbuch zu',
    'diesem Gerät:',
    '',
    ich + (nummern ? ' (' + nummern + ')' : ''),
    '',
    'Bevorzuge die Internetseite des Herstellers und die',
    'deutschsprachige Fassung. Eine PDF-Datei ist besser als eine',
    'Übersichtsseite, von der aus man erst weitersuchen muss.',
    '',
    'Antworte in zwei bis drei Sätzen: um welches Gerät es sich',
    'handelt und wo die Anleitung liegt. Schreibe keine',
    'Internetadressen in den Text – die Adressen werden den',
    'Suchbelegen entnommen. Findest du nichts Passendes, sage das.'
  ].join('\n');
}

/**
 * Holt die Adressen aus den Belegen der Suche.
 *
 * Nur von dort. Steht im Antworttext eine Adresse, ist sie vom
 * Modell getippt und damit ungeprüft.
 */
function kandidatenAus(antwort) {
  var a = antwort || {};
  var kandidat = (a.candidates && a.candidates[0]) || {};
  var meta = kandidat.groundingMetadata || {};
  var stuecke = meta.groundingChunks || [];
  var raus = [];
  var gesehen = {};

  stuecke.forEach(function (st) {
    var w = st && st.web;
    var adresse = hbText(w && w.uri);
    if (!adresse || gesehen[adresse]) return;
    gesehen[adresse] = true;
    raus.push({ adresse: adresse, titel: hbText(w && w.title) });
  });
  return raus;
}

/** Der Hostname, ohne führendes www. – das, was ein Mensch liest. */
function domain(adresse) {
  var t = /^https?:\/\/([^/?#]+)/i.exec(hbText(adresse));
  if (!t) return '';
  return t[1].toLowerCase().replace(/^www\./, '').replace(/:\d+$/, '');
}

/** PDF oder Seite – gemessen am Inhaltstyp, nicht an der Endung. */
function art(inhaltstyp, adresse) {
  var t = hbText(inhaltstyp).toLowerCase();
  if (t.indexOf('application/pdf') !== -1) return 'pdf';
  if (t.indexOf('text/html') !== -1 || t.indexOf('application/xhtml') !== -1) return 'seite';
  /* Kein brauchbarer Typ: Die Endung ist ein schwacher Hinweis,
     aber besser als "unbekannt" an einer Stelle, wo der Mensch
     entscheiden soll. */
  if (/\.pdf($|[?#])/i.test(hbText(adresse))) return 'pdf';
  return '';
}

function groesseText(bytes) {
  var b = Number(bytes);
  if (!isFinite(b) || b <= 0) return '';
  if (b < 1024) return b + ' B';
  if (b < 1024 * 1024) return Math.round(b / 1024) + ' kB';
  return (Math.round(b / (1024 * 1024) * 10) / 10).toString().replace('.', ',') + ' MB';
}

/* Sammelseiten, die zu allem etwas haben und zu nichts verlässlich.
   Sie werden nicht ausgeschlossen – manchmal sind sie das Einzige,
   was es gibt –, stehen aber hinter dem Hersteller. */
var SAMMLER = ['manualslib', 'manua.ls', 'manualzz', 'manualsbase', 'manualowl',
  'bedienungsanleitu', 'libble', 'manualsdir', 'scribd', 'yumpu'];

/**
 * Wie gut passt ein Fund?
 *
 * Die Reihenfolge der Gründe ist die Reihenfolge ihrer Verlässlichkeit:
 * Die Seite des Herstellers schlägt alles, eine PDF schlägt eine
 * Übersichtsseite, und ein Pfad, in dem "handbuch" vorkommt, schlägt
 * einen, in dem es nicht vorkommt.
 */
function bewerte(fund, marke) {
  var f = fund || {};
  var d = domain(f.adresse);
  var pfad = hbText(f.adresse).toLowerCase();
  var punkte = 0;

  var m = hbText(marke).toLowerCase().replace(/[^a-z0-9]/g, '');
  if (m.length >= 3 && d.replace(/[^a-z0-9]/g, '').indexOf(m) !== -1) punkte += 100;

  if (art(f.typ, f.adresse) === 'pdf') punkte += 40;
  if (/handbuch|bedienungsanleitung|manual|anleitung|gebrauchsanweisung/.test(pfad)) punkte += 20;
  if (/support|service|download/.test(pfad)) punkte += 10;
  if (/\/de[-_/.]|lang=de|\/de$/.test(pfad)) punkte += 10;

  if (SAMMLER.some(function (x) { return d.indexOf(x) !== -1; })) punkte -= 30;
  return punkte;
}

/**
 * Ordnet die geprüften Funde und wirft weg, was nicht taugt.
 *
 * Nur Erreichbares bleibt übrig: Ein Fund, der nicht antwortet, ist
 * für den Menschen, der gleich darauf klickt, kein Fund. Doppelte
 * Ziele – verschiedene Wege zur selben Datei – zählen einmal.
 */
function ordne(funde, marke, wieviele) {
  var gesehen = {};
  var gut = (funde || []).filter(function (f) {
    if (!f || !f.ok || !f.adresse) return false;
    var schluessel = hbText(f.adresse).replace(/[?#].*$/, '').toLowerCase();
    if (gesehen[schluessel]) return false;
    gesehen[schluessel] = true;
    return true;
  });

  gut.forEach(function (f) { f.punkte = bewerte(f, marke); });
  gut.sort(function (a, b) { return b.punkte - a.punkte; });
  return gut.slice(0, Number(wieviele) > 0 ? Number(wieviele) : 3);
}

/**
 * Nimmt Adressen aus dem Antworttext heraus.
 *
 * Der Auftrag sagt dem Modell, es solle keine schreiben – aber ein
 * Auftrag ist keine Garantie. Eine getippte Adresse ist nicht
 * nachgeprüft, und sie neben geprüften Funden stehen zu lassen,
 * lädt zum Abschreiben ein. Sie ist dort auch entbehrlich: Wofür
 * der Text da ist, ist der Satz, um welches Gerät es geht.
 */
function textOhneAdressen(text) {
  return hbText(text)
    .replace(/\bhttps?:\/\/\S+/gi, '')
    .replace(/\bwww\.\S+/gi, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s+([.,;:])/g, '$1')
    .replace(/(^|[.!?])\s*(?:Siehe|Vgl\.|Quelle:)\s*(?=$|[.!?])/gi, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Eine Zeile, die der Mensch lesen kann, bevor er klickt. */
function beschreibe(fund) {
  var a = art(fund && fund.typ, fund && fund.adresse);
  var teile = [domain(fund && fund.adresse)];
  if (a === 'pdf') teile.push('PDF');
  else if (a === 'seite') teile.push('Seite');
  var g = groesseText(fund && fund.bytes);
  if (g && a === 'pdf') teile.push(g);
  return teile.filter(Boolean).join(' · ');
}

var Handbuch = {
  prompt: hbPrompt,
  kandidatenAus: kandidatenAus,
  domain: domain,
  art: art,
  groesseText: groesseText,
  bewerte: bewerte,
  ordne: ordne,
  beschreibe: beschreibe,
  textOhneAdressen: textOhneAdressen,
  SAMMLER: SAMMLER
};

if (typeof module !== 'undefined' && module.exports) module.exports = Handbuch;
if (typeof window !== 'undefined') window.Handbuch = Handbuch;
