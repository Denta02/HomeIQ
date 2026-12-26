/**
 * Bildzuschnitt.
 * ===========================================================
 * Ein Fenster über der Seite: Das gewählte Bild liegt hinter
 * einem festen Rahmen, schieben und zoomen bestimmt den
 * Ausschnitt, heraus kommt immer dieselbe Größe.
 *
 * Warum fest: Ein Gerätebild erscheint an zwei Stellen - klein in
 * der Liste, größer in der Akte. Ohne Zuschnitt entscheidet die
 * Darstellung, was zu sehen ist, und bei einem Hochformat ist das
 * die Mitte statt dessen, was gemeint war. VehicleIQ macht es für
 * Fahrzeuge seit Langem so; dort sind es 960×480, weil die Karte
 * dort ein breites Band zeigt.
 *
 * Hier ist es ein Quadrat. In der Liste steht ein quadratisches
 * Bildchen, in der Akte dasselbe größer - was man zuschneidet,
 * sieht man überall wieder. Ein breiter Ausschnitt müsste in der
 * Liste noch einmal beschnitten werden, und dann bestimmte doch
 * wieder die Darstellung.
 *
 * Die Rechnung steckt in reinen Funktionen, das Fenster drumherum
 * nicht: Was sich prüfen lässt, soll sich prüfen lassen.
 */

var ZUSCHNITT_KANTE = 1024;
var ZUSCHNITT_GUETE = 0.82;

/**
 * Der kleinste Zoom, bei dem das Bild den Rahmen noch füllt.
 * Darunter blitzte der Hintergrund durch, und niemand will einen
 * weißen Streifen im Bild.
 */
function kleinsterZoom(quelleB, quelleH, zielB, zielH) {
  if (!quelleB || !quelleH) return 1;
  return Math.max(zielB / quelleB, zielH / quelleH);
}

/**
 * Hält den Ausschnitt im Bild.
 *
 * x und y sind die Ecke des Bildes im Rahmen, also negativ oder
 * null: Bei 0 liegt die linke Kante am Rahmen, weiter rechts
 * entstünde links eine Lücke. Umgekehrt darf das Bild nicht so
 * weit nach links, dass rechts eine entsteht.
 */
function begrenzen(x, y, z, quelleB, quelleH, zielB, zielH) {
  var b = quelleB * z;
  var h = quelleH * z;
  var minX = Math.min(0, zielB - b);
  var minY = Math.min(0, zielH - h);
  return {
    x: Math.max(minX, Math.min(0, x)),
    y: Math.max(minY, Math.min(0, y))
  };
}

/**
 * Zoomen um einen Punkt herum - den Finger oder den Mauszeiger.
 *
 * Ohne das wandert beim Zoomen der Bildpunkt unter dem Finger
 * weg, und man schiebt hinterher. Die Stelle unter dem Zeiger
 * bleibt, wo sie ist.
 */
function zoomenUm(lage, neuerZ, punktX, punktY, quelleB, quelleH, zielB, zielH) {
  var zMin = kleinsterZoom(quelleB, quelleH, zielB, zielH);
  var z = Math.max(zMin, Math.min(neuerZ, zMin * 6));
  var anteilX = (punktX - lage.x) / lage.z;
  var anteilY = (punktY - lage.y) / lage.z;
  var roh = { x: punktX - anteilX * z, y: punktY - anteilY * z };
  var fest = begrenzen(roh.x, roh.y, z, quelleB, quelleH, zielB, zielH);
  return { x: fest.x, y: fest.y, z: z };
}

/** Die Anfangslage: kleinster Zoom, mittig. */
function anfangsLage(quelleB, quelleH, zielB, zielH) {
  var z = kleinsterZoom(quelleB, quelleH, zielB, zielH);
  return {
    z: z,
    x: (zielB - quelleB * z) / 2,
    y: (zielH - quelleH * z) / 2
  };
}

/** Abstand zweier Finger - für das Aufziehen. */
function fingerAbstand(a, b) {
  var dx = a.x - b.x, dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function erzeugeZuschnitt(einst) {
  var o = einst || {};
  var fenster = o.fenster || (typeof window !== 'undefined' ? window : null);
  var dok = o.dokument || (fenster && fenster.document) || null;
  var kante = o.kante || ZUSCHNITT_KANTE;
  var guete = o.guete || ZUSCHNITT_GUETE;

  /**
   * Öffnet das Fenster und liefert den fertigen JPEG-Blob - oder
   * null, wenn abgebrochen wurde oder etwas nicht ging. `null`
   * heißt für den Aufrufer: nimm das Bild, wie es war.
   */
  function oeffnen(datei) {
    if (!dok || !fenster || !datei) return Promise.resolve(null);

    var adresse = null;
    try { adresse = fenster.URL.createObjectURL(datei); } catch (e) { return Promise.resolve(null); }

    return new Promise(function (fertig) {
      var bild = new fenster.Image();
      var lage = null;
      var zeiger = {};      /* laufende Berührungen */
      var letzteMitte = null;
      var letzterAbstand = 0;

      var huelle = dok.createElement('div');
      huelle.className = 'zuschnitt';
      huelle.setAttribute('role', 'dialog');
      huelle.setAttribute('aria-modal', 'true');
      huelle.setAttribute('aria-label', 'Bildausschnitt wählen');
      huelle.innerHTML =
        '<div class="zuschnitt-kasten">' +
          '<p class="zuschnitt-titel">Ausschnitt wählen</p>' +
          '<div class="zuschnitt-feld"><canvas class="zuschnitt-leinwand"></canvas></div>' +
          '<p class="zuschnitt-hinweis">Schieben zum Verschieben, zwei Finger zum Zoomen.</p>' +
          '<div class="zuschnitt-knoepfe">' +
            '<button type="button" class="knopf" data-zu="ja">Übernehmen</button> ' +
            '<button type="button" class="knopf zart" data-zu="nein">Abbrechen</button>' +
          '</div>' +
        '</div>';

      var leinwand = huelle.querySelector('.zuschnitt-leinwand');
      leinwand.width = kante;
      leinwand.height = kante;

      function zeichnen() {
        var stift = leinwand.getContext('2d');
        if (!stift || !lage) return;
        stift.fillStyle = '#ffffff';
        stift.fillRect(0, 0, kante, kante);
        stift.drawImage(bild, lage.x, lage.y,
          bild.naturalWidth * lage.z, bild.naturalHeight * lage.z);
      }

      function schliessen(wert) {
        try { fenster.URL.revokeObjectURL(adresse); } catch (e) { /* egal */ }
        if (huelle.parentNode) huelle.parentNode.removeChild(huelle);
        fertig(wert);
      }

      /* Bildpunkte des Zeigers in Leinwandpunkte: Das Feld ist auf
         dem Bildschirm kleiner als die 1024 der Leinwand. */
      function aufLeinwand(e) {
        var feld = leinwand.getBoundingClientRect
          ? leinwand.getBoundingClientRect() : { left: 0, top: 0, width: kante, height: kante };
        var f = feld.width ? kante / feld.width : 1;
        return { x: (e.clientX - feld.left) * f, y: (e.clientY - feld.top) * f };
      }

      function punkte() {
        return Object.keys(zeiger).map(function (k) { return zeiger[k]; });
      }

      huelle.addEventListener('pointerdown', function (e) {
        if (!e.target.closest || e.target.closest('.zuschnitt-feld') === null) return;
        zeiger[e.pointerId] = aufLeinwand(e);
        var p = punkte();
        letzteMitte = p.length === 1 ? p[0]
          : { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 };
        letzterAbstand = p.length > 1 ? fingerAbstand(p[0], p[1]) : 0;
        if (leinwand.setPointerCapture) {
          try { leinwand.setPointerCapture(e.pointerId); } catch (f) { /* egal */ }
        }
        e.preventDefault();
      });

      huelle.addEventListener('pointermove', function (e) {
        if (!(e.pointerId in zeiger) || !lage) return;
        zeiger[e.pointerId] = aufLeinwand(e);
        var p = punkte();
        var mitte = p.length === 1 ? p[0]
          : { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 };

        if (p.length > 1) {
          var abstand = fingerAbstand(p[0], p[1]);
          if (letzterAbstand > 0 && abstand > 0) {
            lage = zoomenUm(lage, lage.z * (abstand / letzterAbstand), mitte.x, mitte.y,
              bild.naturalWidth, bild.naturalHeight, kante, kante);
          }
          letzterAbstand = abstand;
        }

        if (letzteMitte) {
          var fest = begrenzen(lage.x + (mitte.x - letzteMitte.x),
            lage.y + (mitte.y - letzteMitte.y), lage.z,
            bild.naturalWidth, bild.naturalHeight, kante, kante);
          lage.x = fest.x; lage.y = fest.y;
        }
        letzteMitte = mitte;
        zeichnen();
        e.preventDefault();
      });

      function loslassen(e) {
        delete zeiger[e.pointerId];
        var p = punkte();
        letzteMitte = p.length ? p[0] : null;
        letzterAbstand = p.length > 1 ? fingerAbstand(p[0], p[1]) : 0;
      }
      huelle.addEventListener('pointerup', loslassen);
      huelle.addEventListener('pointercancel', loslassen);

      huelle.addEventListener('wheel', function (e) {
        if (!lage) return;
        var p = aufLeinwand(e);
        lage = zoomenUm(lage, lage.z * (e.deltaY < 0 ? 1.12 : 1 / 1.12), p.x, p.y,
          bild.naturalWidth, bild.naturalHeight, kante, kante);
        zeichnen();
        e.preventDefault();
      });

      huelle.addEventListener('click', function (e) {
        var k = e.target.closest ? e.target.closest('[data-zu]') : null;
        if (!k) return;
        if (k.getAttribute('data-zu') === 'nein') { schliessen(null); return; }
        /* Übernehmen: Die Leinwand steht schon so da, wie sie
           soll - es wird nicht neu gerechnet, sondern abgezogen. */
        k.disabled = true;
        var B = o.bild || fenster.Bild;
        if (!B || !B.leinwandAlsBlob) { schliessen(null); return; }
        B.leinwandAlsBlob(leinwand, guete, fenster).then(schliessen);
      });

      /* Esc bricht ab. Ein Fenster über allem, das sich nicht mit
         der Tastatur schließen lässt, ist eine Falle. */
      function taste(e) {
        if (e.key !== 'Escape') return;
        dok.removeEventListener('keydown', taste);
        schliessen(null);
      }
      dok.addEventListener('keydown', taste);

      bild.onload = function () {
        lage = anfangsLage(bild.naturalWidth, bild.naturalHeight, kante, kante);
        dok.body.appendChild(huelle);
        zeichnen();
      };
      /* Was der Browser nicht lesen kann, wird auch nicht
         zugeschnitten. Der Aufrufer nimmt dann das Original. */
      bild.onerror = function () { schliessen(null); };
      bild.src = adresse;
    });
  }

  return { oeffnen: oeffnen };
}

var Zuschnitt = {
  erzeuge: erzeugeZuschnitt,
  kleinsterZoom: kleinsterZoom,
  begrenzen: begrenzen,
  zoomenUm: zoomenUm,
  anfangsLage: anfangsLage,
  fingerAbstand: fingerAbstand,
  KANTE: ZUSCHNITT_KANTE
};

if (typeof module !== 'undefined' && module.exports) module.exports = Zuschnitt;
if (typeof window !== 'undefined') window.Zuschnitt = Zuschnitt;
