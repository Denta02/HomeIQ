/**
 * belegname.js - wie eine Belegdatei in Drive heißt.
 *
 * Bis zum 29.12.2026 hieß sie so, wie sie beim Anhängen hieß.
 * Dadurch lagen in Drive zwei Dateien namens "Rechnung Xiaomi
 * TV.pdf" - eine für den Fernseher, eine für den Lautsprecher -,
 * und welche zu welchem Gerät gehörte, sah man nur, indem man
 * sie öffnete. Dateien sollen sich selbst erklären: Wer in Drive
 * steht, hat die App nicht daneben.
 *
 * Aufbau: Gerät – Art Datum.jpg
 *
 *   Xiaomi Sound Play 18W (Purple) – Kaufbeleg 27.12.2026.pdf
 *   BEKO Backofenset – Handbuch Seite 2 27.12.2026.jpg
 *
 * Das Gerät zuerst, weil Drive alphabetisch sortiert: So stehen
 * die Belege eines Geräts beieinander.
 *
 * Dieses Modul rechnet nur mit Zeichenketten - kein Drive, kein
 * Fenster. Deshalb ist es ohne Browser prüfbar, und die
 * Namensregel steht an genau einer Stelle.
 */

/* Die vollen Bezeichnungen. In der Oberfläche stehen kürzere
   ("Kauf"), die auf ein Abzeichen passen müssen; in einem
   Dateinamen ist Platz, und dort hilft das ganze Wort. */
var ART_WORT = {
  kaufbeleg: 'Kaufbeleg',
  reparaturrechnung: 'Reparaturrechnung',
  uebergabeprotokoll: 'Übergabeprotokoll',
  garantiebedingungen: 'Garantiebedingungen',
  kostenvoranschlag: 'Kostenvoranschlag',
  handbuch: 'Handbuch',
  anleitung: 'Anleitung',
  typenschild: 'Typenschild',
  bild: 'Gerätebild',
  sonstiges: 'Beleg'
};

/* Was in keinem Dateinamen stehen darf.
   -----------------------------------------------------------
   Der Schrägstrich trennt in jedem Dateisystem Verzeichnisse,
   der umgekehrte unter Windows; Doppelpunkt, Stern, Fragezeichen,
   Anführungszeichen, spitze Klammern und der senkrechte Strich
   sind unter Windows verboten. Drive selbst nähme sie, aber eine
   Datei, die sich nicht herunterladen lässt, nützt niemandem.
   Steuerzeichen fliegen ebenfalls raus. */
var VERBOTEN = /[\/\\:*?"<>|\u0000-\u001f]/g;

function sauber(text) {
  return String(text == null ? '' : text)
    .replace(VERBOTEN, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Die Endung - aus dem alten Namen, sonst aus dem Dateityp. */
function endungVon(dateiname, mime) {
  /* Mindestens ein Buchstabe am Anfang: "Rechnung 12.2026" endet
     nicht auf eine Endung, sondern auf eine Jahreszahl. */
  var m = /\.([A-Za-z][A-Za-z0-9]{0,7})$/.exec(String(dateiname || ''));
  if (m) return '.' + m[1].toLowerCase();
  var t = String(mime || '').toLowerCase();
  if (t === 'image/jpeg' || t === 'image/jpg') return '.jpg';
  if (t === 'image/png') return '.png';
  if (t === 'image/webp') return '.webp';
  if (t === 'image/heic' || t === 'image/heif') return '.heic';
  if (t === 'application/pdf') return '.pdf';
  return '';
}

/**
 * Die Seitenzahl - aus dem Feld, sonst aus dem Titel.
 *
 * Seiten, die vor der Serien-Funktion entstanden sind, haben kein
 * Feld dafür; dort steht die Zahl im Titel, den der Mensch selbst
 * getippt hat ("SEITE 1", "Seite4"). Ohne diesen Rückgriff hießen
 * vier Aufnahmen desselben Handbuchs in Drive alle gleich - und
 * genau das sollte der neue Name ja abstellen.
 *
 * Gesucht wird nur nach dem Wort "Seite" mit einer Zahl. Jede
 * Zahl im Titel zu nehmen wäre zu gierig: "Rechnung 2026" ist
 * keine Seite 2026.
 */
function seiteVon(dokument) {
  var d = dokument || {};
  if (d.seite) return d.seite;
  var m = /seite\s*(\d{1,3})\b/i.exec(String(d.titel || ''));
  return m ? Number(m[1]) : 0;
}

/** Aus "2026-12-27" wird "27.12.2026". Unbrauchbares entfällt. */
function datumVon(roh) {
  var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(roh || ''));
  return m ? m[3] + '.' + m[2] + '.' + m[1] : '';
}

/**
 * Der Name für ein Dokument.
 *
 * `geraetName` darf fehlen - dann bleibt der Beleg eben ohne
 * Gerät im Namen, was immer noch besser ist als gar kein Name.
 *
 * Die Länge wird am Gerätenamen begrenzt, nicht am Ganzen: Art
 * und Datum sind das, was unterscheidet, und wer "BEKO
 * BBSM12340X, Einbaubackofenset (Induktion, A, 72 l)" ins Gerät
 * schreibt, will nicht, dass dahinter das Datum abgeschnitten
 * wird.
 */
function dateinameFuer(dokument, geraetName) {
  var d = dokument || {};
  var teile = [];

  var geraet = sauber(geraetName);
  if (geraet.length > 60) geraet = geraet.slice(0, 60).trim();
  if (geraet) teile.push(geraet + ' –');

  teile.push(ART_WORT[d.typ] || 'Beleg');
  var seite = seiteVon(d);
  if (seite) teile.push('Seite ' + seite);

  var datum = datumVon(d.erstellt);
  if (datum) teile.push(datum);

  return sauber(teile.join(' ')) + endungVon(d.dateiname, d.mime);
}

/**
 * Heißt die Datei schon richtig?
 *
 * Verglichen wird genau, nicht ungefähr: Ein "ungefähr gleich"
 * müsste raten, welche Unterschiede gewollt sind - und benennt
 * dann entweder ewig um oder nie.
 */
function nameStimmt(vorhanden, gewuenscht) {
  return String(vorhanden || '') === String(gewuenscht || '');
}

var Belegname = {
  dateinameFuer: dateinameFuer,
  seiteVon: seiteVon,
  nameStimmt: nameStimmt,
  endungVon: endungVon,
  datumVon: datumVon,
  ART_WORT: ART_WORT
};

if (typeof module !== 'undefined' && module.exports) module.exports = Belegname;
if (typeof window !== 'undefined') window.Belegname = Belegname;
