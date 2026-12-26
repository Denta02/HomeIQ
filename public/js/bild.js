'use strict';

/**
 * HomeIQ – Bilder verkleinern
 * ==================================================================
 *
 * Ein Handyfoto vom Typenschild sind vier bis acht Megabyte. Zum
 * Lesen der Seriennummer braucht es davon einen Bruchteil, und der
 * Rest kostet Platz in Google Drive, Datenvolumen bei jedem
 * Abgleich und Wartezeit auf jedem zweiten Gerät.
 *
 * Verkleinert wird einmal, beim Anhängen, und das Ergebnis ist die
 * einzige Fassung. Zwei Fassungen nebeneinander – Original hier,
 * Verkleinertes dort – wären schlimmer als beide Nachteile
 * zusammen: Niemand wüsste mehr, welche gilt.
 *
 * Nicht angefasst werden PDF-Dateien. Sie lassen sich ohne eine
 * schwere Bibliothek nicht sinnvoll verkleinern, und HomeIQ kommt
 * bisher ohne eine einzige aus.
 */

/* 2000 Pixel an der langen Kante. Ein Typenschild bleibt damit
   lesbar – auch das Kleingedruckte –, und eine Rechnung auf A4
   liegt bei rund 170 Punkten pro Zoll, also über dem, was ein
   Faxgerät je hatte. */
var MAX_KANTE = 2000;

/* 0.82 ist die Stelle, an der Artefakte bei Fotos noch nicht
   auffallen. Darunter beginnt Text zu verwaschen, und genau Text
   wollen wir ja behalten. */
var GUETE = 0.82;

/**
 * Zielgröße für ein Bild.
 *
 * Reine Rechnung, ohne Browser – darum prüfbar. Kleinere Bilder
 * werden nicht vergrößert: Ein Scan mit 800 Pixel bleibt, wie er
 * ist.
 */
function zielGroesse(breite, hoehe, max) {
  var grenze = max || MAX_KANTE;
  var b = Math.max(0, Math.round(breite || 0));
  var h = Math.max(0, Math.round(hoehe || 0));
  if (!b || !h) return { breite: b, hoehe: h, nötig: false };
  var lang = Math.max(b, h);
  if (lang <= grenze) return { breite: b, hoehe: h, nötig: false };
  var faktor = grenze / lang;
  return {
    breite: Math.max(1, Math.round(b * faktor)),
    hoehe: Math.max(1, Math.round(h * faktor)),
    nötig: true
  };
}

/**
 * Lohnt sich das Ergebnis?
 *
 * Ein kleines PNG – ein Bildschirmfoto etwa – wird als JPEG
 * größer, nicht kleiner. Dann bleibt das Original. Unter einem
 * Zehntel Ersparnis lohnt der Tausch ebenfalls nicht: Man verliert
 * die Originaldatei und gewinnt nichts.
 */
function lohnt(vorher, nachher) {
  if (!vorher || !nachher) return false;
  return nachher < vorher * 0.9;
}

/** Ist das überhaupt ein Bild, das sich verkleinern lässt? */
function istBild(mime) {
  var m = String(mime || '').toLowerCase();
  if (m.indexOf('image/') !== 0) return false;
  /* SVG ist Text und wird durch Rastern größer, nicht kleiner. */
  if (m.indexOf('svg') !== -1) return false;
  return true;
}

/**
 * Verkleinert eine Datei, wenn es ein Bild ist und sich lohnt.
 *
 * Gibt immer etwas zurück – im Zweifel die Originaldatei. Ein
 * Beleg, der sich nicht verkleinern lässt, ist kein Fehler; er
 * bleibt eben groß. Deshalb wird hier nie abgelehnt.
 *
 * Rückgabe: { datei, name, mime, groesse, verkleinert, vorher }
 */
/**
 * Leinwand → Blob, mit zwei Netzen.
 *
 * `toBlob` liefert in manchen Android-WebViews nichts: Der Rückruf
 * kommt null zurück - oder gar nicht. Das Zweite ist das
 * Schlimmere, denn dann bleibt das Versprechen für immer offen,
 * und in der Oberfläche steht ewig "wird gespeichert". VehicleIQ
 * hat an derselben Stelle denselben Kommentar.
 *
 * Erst `toBlob`, bei leerem Ergebnis `toDataURL`, und nach
 * zweieinhalb Sekunden ohne Antwort ebenfalls `toDataURL`. Kommt
 * auch dabei nichts heraus, kommt `null` zurück und der Aufrufer
 * behält, was er hatte.
 *
 * Eine Funktion für beide - Verkleinern und Zuschneiden. Diesen
 * Umweg zweimal zu schreiben hieße, ihn einmal zu vergessen.
 */
function leinwandAlsBlob(leinwand, guete, fenster) {
  var f = fenster || (typeof window !== 'undefined' ? window : null);
  return new Promise(function (fertig) {
    var beantwortet = false;
    function melde(b) { if (!beantwortet) { beantwortet = true; fertig(b || null); } }

    function ueberDatenUrl() {
      if (beantwortet) return;
      try {
        var url = leinwand.toDataURL('image/jpeg', guete);
        var typ = url.slice(5, url.indexOf(';'));
        var roh = f.atob(url.slice(url.indexOf(',') + 1));
        var bytes = new f.Uint8Array(roh.length);
        for (var i = 0; i < roh.length; i++) bytes[i] = roh.charCodeAt(i);
        melde(bytes.length ? new f.Blob([bytes], { type: typ }) : null);
      } catch (e) {
        melde(null);
      }
    }

    try {
      leinwand.toBlob(function (b) {
        if (b && b.size > 0) melde(b); else ueberDatenUrl();
      }, 'image/jpeg', guete);
    } catch (e) {
      ueberDatenUrl();
    }
    if (f && f.setTimeout) f.setTimeout(ueberDatenUrl, 2500);
  });
}

function verkleinern(datei, o) {
  o = o || {};
  var max = o.maxKante || MAX_KANTE;
  var guete = o.guete || GUETE;
  var fenster = o.fenster || (typeof window !== 'undefined' ? window : null);

  var unveraendert = {
    datei: datei,
    name: datei && datei.name,
    mime: datei && datei.type,
    groesse: datei && datei.size,
    verkleinert: false,
    vorher: datei && datei.size
  };

  if (!datei || !istBild(datei.type)) return Promise.resolve(unveraendert);
  if (!fenster || !fenster.document || !fenster.URL) return Promise.resolve(unveraendert);

  return new Promise(function (fertig) {
    var adresse = fenster.URL.createObjectURL(datei);
    var bild = new fenster.Image();
    var raus = false;

    /* Genau einmal antworten. Mit Zeitlimit und Notlösung gibt es
       jetzt drei Wege hier heraus, und zwei davon können sich
       kreuzen. */
    function fertigEinmal(w) {
      if (raus) return;
      raus = true;
      try { fenster.URL.revokeObjectURL(adresse); } catch (e) { /* egal */ }
      fertig(w);
    }

    function aufgeben() { fertigEinmal(unveraendert); }

    function alsBlob(leinwand, fn) {
      leinwandAlsBlob(leinwand, guete, fenster).then(fn);
    }

    /* Ein Format, das der Browser nicht entschlüsseln kann – HEIC
       auf manchen Geräten –, landet hier. Dann bleibt das Original,
       und der Mensch merkt nichts davon. */
    bild.onerror = aufgeben;

    bild.onload = function () {
      try {
        var ziel = zielGroesse(bild.naturalWidth, bild.naturalHeight, max);
        if (!ziel.nötig) { aufgeben(); return; }

        var leinwand = fenster.document.createElement('canvas');
        leinwand.width = ziel.breite;
        leinwand.height = ziel.hoehe;
        var stift = leinwand.getContext('2d');
        if (!stift) { aufgeben(); return; }

        /* Weiß hinterlegen: Ein PNG mit durchsichtigem Grund würde
           als JPEG sonst schwarz. */
        stift.fillStyle = '#ffffff';
        stift.fillRect(0, 0, ziel.breite, ziel.hoehe);
        stift.drawImage(bild, 0, 0, ziel.breite, ziel.hoehe);

        alsBlob(leinwand, function (klein) {
          if (!klein || !lohnt(datei.size, klein.size)) { aufgeben(); return; }

          var name = String(datei.name || 'bild')
            .replace(/\.(jpe?g|png|webp|gif|bmp|tiff?|heic|heif)$/i, '') + '.jpg';

          fertigEinmal({
            datei: klein,
            name: name,
            mime: 'image/jpeg',
            groesse: klein.size,
            verkleinert: true,
            vorher: datei.size
          });
        });
      } catch (e) {
        aufgeben();
      }
    };

    bild.src = adresse;
  });
}

/** "6,2 MB → 310 KB" – für die Meldung nach dem Anhängen. */
function ersparnisText(e) {
  if (!e || !e.verkleinert) return '';
  return groesse(e.vorher) + ' → ' + groesse(e.groesse);
}

function groesse(bytes) {
  var b = Number(bytes) || 0;
  if (b >= 1024 * 1024) return (b / (1024 * 1024)).toFixed(1).replace('.', ',') + ' MB';
  if (b >= 1024) return Math.round(b / 1024) + ' KB';
  return b + ' B';
}

var Bild = {
  leinwandAlsBlob: leinwandAlsBlob,
  MAX_KANTE: MAX_KANTE,
  GUETE: GUETE,
  zielGroesse: zielGroesse,
  lohnt: lohnt,
  istBild: istBild,
  verkleinern: verkleinern,
  ersparnisText: ersparnisText,
  groesse: groesse
};

if (typeof module !== 'undefined' && module.exports) module.exports = Bild;
if (typeof window !== 'undefined') window.Bild = Bild;
