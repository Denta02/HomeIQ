/**
 * betrachter.js - Bilder in der App ansehen, mit Zoom.
 *
 * Warum überhaupt?
 * ----------------------------------------------------------------
 * Ein Beleg wurde bisher an das Betriebssystem weitergereicht
 * (unter Android `ACTION_VIEW`), und damit an Google Fotos, den
 * Dateibetrachter oder was sonst installiert ist. Das hat zwei
 * Nachteile: Man ist aus der App heraus, und was man dort tun
 * kann, bestimmt eine fremde App. Wer ein abfotografiertes
 * Handbuch lesen wollte, kam am Telefon nicht nah genug heran -
 * und fotografierte die Seite ein zweites Mal in vier Teilen,
 * statt einmal zu zoomen.
 *
 * Dieses Modul rechnet nur. Es kennt weder das Fenster noch
 * Ereignisse: Es bekommt Maße und Finger und gibt eine Lage
 * zurück. Dadurch lässt es sich ohne Browser prüfen, und die
 * Seite bleibt die einzige Stelle, die Knoten anfasst.
 *
 * Der Unterschied zu zuschnitt.js
 * ----------------------------------------------------------------
 * Dort muss das Bild den Rahmen *füllen* - ein Zuschnitt mit
 * weißem Streifen wäre keiner. Hier gilt das Gegenteil: Zuerst
 * soll die ganze Seite zu sehen sein, auch wenn links und rechts
 * Luft bleibt. Deshalb der kleinste gemeinsame Maßstab statt des
 * größten, und deshalb darf das Bild mittig stehen, statt an den
 * Rand gezwungen zu werden.
 */

/* Acht Mal so groß wie eingepasst. Bei einem Foto mit 3000 Punkten
   langer Kante liegt damit auch Kleingedrucktes über der Grenze,
   ab der ein Telefon nur noch Pixelbrei zeigt. Mehr zu erlauben
   hiesse, Schärfe zu versprechen, die nicht da ist. */
var MAX_FAKTOR = 8;

/* Den Fingerabstand rechnet zuschnitt.js schon aus, und zweimal
   dieselbe Funktion oben in einer Datei wäre hier kein
   Schönheitsfehler, sondern ein Fehler: Alle Seitenskripte laufen
   im selben Gültigkeitsbereich, die zweite überschriebe die
   erste. test/umgebung.test.js wacht darüber. */
var ZuschnittRechnung = (typeof module !== 'undefined' && module.exports)
  ? require('./zuschnitt.js')
  : (typeof window !== 'undefined' ? window.Zuschnitt : null);

function abstand(a, b) {
  return ZuschnittRechnung
    ? ZuschnittRechnung.fingerAbstand(a, b)
    : Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y));
}

/**
 * Die Anfangslage: alles sichtbar, mittig im Rahmen.
 *
 * Ist das Bild kleiner als der Rahmen, wird es nicht aufgeblasen
 * (Maßstab höchstens 1) - ein winziges Typenschild auf Vollbild
 * gezogen ist unschärfer, nicht lesbarer.
 */
function einpassen(quelleB, quelleH, zielB, zielH) {
  if (!quelleB || !quelleH || !zielB || !zielH) return { x: 0, y: 0, z: 1 };
  var z = Math.min(zielB / quelleB, zielH / quelleH, 1);
  return {
    z: z,
    x: (zielB - quelleB * z) / 2,
    y: (zielH - quelleH * z) / 2
  };
}

/**
 * Hält das Bild im Rahmen - oder mittig, solange es hineinpasst.
 *
 * Passt eine Richtung ganz in den Rahmen, gibt es nichts zu
 * schieben: Dann steht das Bild dort mittig, egal was der Finger
 * versucht. Ragt es hinaus, darf man schieben, aber nur bis zur
 * Kante; sonst zöge man das Bild ins Leere und wüsste nicht mehr,
 * wo man ist.
 */
function grenzen(x, y, z, quelleB, quelleH, zielB, zielH) {
  var b = quelleB * z;
  var h = quelleH * z;
  return {
    x: b <= zielB ? (zielB - b) / 2 : Math.max(zielB - b, Math.min(0, x)),
    y: h <= zielH ? (zielH - h) / 2 : Math.max(zielH - h, Math.min(0, y))
  };
}

/**
 * Zoomen um einen Punkt - den Finger, den Zeiger, die Mitte.
 *
 * Ohne das wandert der Bildpunkt unter dem Finger weg und man
 * schiebt hinterher. Die Stelle unter dem Zeiger bleibt stehen.
 */
function zoomUm(lage, neuerZ, punktX, punktY, quelleB, quelleH, zielB, zielH) {
  var ein = einpassen(quelleB, quelleH, zielB, zielH);
  var z = Math.max(ein.z, Math.min(neuerZ, ein.z * MAX_FAKTOR));
  var anteilX = (punktX - lage.x) / lage.z;
  var anteilY = (punktY - lage.y) / lage.z;
  var fest = grenzen(punktX - anteilX * z, punktY - anteilY * z, z,
    quelleB, quelleH, zielB, zielH);
  return { x: fest.x, y: fest.y, z: z };
}

/** Mitte zwischen zwei Fingern - dort wird gezoomt. */
function fingerMitte(a, b) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/**
 * Der Zustand eines offenen Bildes.
 *
 * Alles, was die Seite braucht, ohne dass dieses Modul ein
 * Fenster kennt: Maße hinein, Lage heraus.
 */
function erzeugeBetrachter() {
  var quelleB = 0, quelleH = 0, zielB = 0, zielH = 0;
  var lage = { x: 0, y: 0, z: 1 };
  var zieht = null;      // { x, y, vonX, vonY }
  var kneift = null;     // { abstand, z }

  function neuEinpassen() {
    lage = einpassen(quelleB, quelleH, zielB, zielH);
    return lage;
  }

  return {
    /** Maße des Bildes. Danach steht die Anfangslage. */
    bild: function (b, h) { quelleB = b; quelleH = h; return neuEinpassen(); },
    /** Maße des Rahmens, etwa nach dem Drehen des Telefons. */
    rahmen: function (b, h) {
      zielB = b; zielH = h;
      /* Beim Drehen die Lage nicht retten: Was vorher hochkant in
         der Mitte stand, liegt quer woanders, und das Bild
         springt an eine Stelle, die niemand gewählt hat. Lieber
         wieder alles zeigen. */
      return neuEinpassen();
    },
    lage: function () { return { x: lage.x, y: lage.y, z: lage.z }; },
    /** Ist überhaupt gezoomt? Entscheidet, ob Schieben Sinn hat. */
    gezoomt: function () {
      var ein = einpassen(quelleB, quelleH, zielB, zielH);
      return lage.z > ein.z + 0.0001;
    },

    /**
     * Doppeltipp: hinein auf das Dreifache, oder wieder heraus.
     *
     * Zwei Stufen genügen. Ein Doppeltipp, der durch fünf
     * Zoomstufen wandert, lässt den Menschen raten, wo er landet.
     */
    doppelTipp: function (x, y) {
      var ein = einpassen(quelleB, quelleH, zielB, zielH);
      var ziel = lage.z > ein.z + 0.0001 ? ein.z : ein.z * 3;
      lage = zoomUm(lage, ziel, x, y, quelleB, quelleH, zielB, zielH);
      return this.lage();
    },

    schiebenStart: function (x, y) {
      zieht = { x: x, y: y, vonX: lage.x, vonY: lage.y };
    },
    schieben: function (x, y) {
      if (!zieht) return this.lage();
      var fest = grenzen(zieht.vonX + (x - zieht.x), zieht.vonY + (y - zieht.y),
        lage.z, quelleB, quelleH, zielB, zielH);
      lage = { x: fest.x, y: fest.y, z: lage.z };
      return this.lage();
    },
    schiebenEnde: function () { zieht = null; },

    kneifenStart: function (a, b) {
      kneift = { abstand: abstand(a, b) || 1, z: lage.z };
      zieht = null;
    },
    kneifen: function (a, b) {
      if (!kneift) return this.lage();
      var jetzt = abstand(a, b);
      var m = fingerMitte(a, b);
      lage = zoomUm(lage, kneift.z * (jetzt / kneift.abstand), m.x, m.y,
        quelleB, quelleH, zielB, zielH);
      return this.lage();
    },
    kneifenEnde: function () { kneift = null; }
  };
}

var Betrachter = {
  erzeuge: erzeugeBetrachter,
  einpassen: einpassen,
  grenzen: grenzen,
  zoomUm: zoomUm,
  fingerAbstand: abstand,
  fingerMitte: fingerMitte,
  MAX_FAKTOR: MAX_FAKTOR
};

if (typeof module !== 'undefined' && module.exports) module.exports = Betrachter;
if (typeof window !== 'undefined') window.Betrachter = Betrachter;
