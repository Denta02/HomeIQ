/**
 * Das Bild eines Geräts.
 * ===========================================================
 * Ein Foto sagt in einer Liste mehr als jeder Name: Wer fünf
 * Geräte hat, erkennt die Heizung am Bild, bevor er den Namen
 * gelesen hat.
 *
 * Abgelegt wird es wie ein Beleg - als Blob im Belegspeicher, mit
 * einem Eintrag in `geraet.dokumente` vom Typ `bild`, und
 * `geraet.bildId` zeigt darauf. Das ist keine Sparsamkeit, sondern
 * der Grund, warum es funktioniert: Der Belegabgleich trägt es
 * ohne eine Zeile Zusatz nach Drive, das Aufräumen beim Löschen
 * eines Geräts nimmt es mit, die Sicherung packt es in die ZIP,
 * und ein Gerät auf einem zweiten Telefon holt es sich von selbst.
 * Ein eigener Bildspeicher daneben hätte jede dieser vier Stellen
 * ein zweites Mal gebraucht.
 *
 * Dieses Modul kümmert sich nur ums Anzeigen: Aus einer Kennung
 * eine Adresse machen, die ein `<img>` versteht, und die wieder
 * freigeben, wenn sie niemand mehr braucht.
 */

function erzeugeGeraetebild(einst) {
  var o = einst || {};
  var belege = o.belege || null;
  var URLKlasse = o.URL || (typeof URL !== 'undefined' ? URL : null);

  /* Kennung -> Adresse. Ein Browser gibt eine mit
     `createObjectURL` erzeugte Adresse nicht von selbst wieder
     frei; ohne diese Buchführung wächst der Speicher mit jedem
     Neuzeichnen der Übersicht. */
  var adressen = {};
  var fehlt = {};

  /* Wer ein Bild aus Drive nachreichen kann, gibt hier eine
     Funktion herein: Kennung -> Versprechen auf den Inhalt oder
     null. Das Modul selbst kennt Drive nicht und soll es nicht
     kennen - es setzt Bilder ein, mehr nicht. */
  var nachliefern = typeof o.nachliefern === 'function' ? o.nachliefern : null;
  var versucht = {};

  /* Nacheinander, nicht alles auf einmal: In der Übersicht hängen
     zwanzig Bilder an derselben Liste. Zwanzig gleichzeitige
     Anfragen an Drive bringen auf einer Mobilverbindung nichts
     und werden mit 429 beantwortet. */
  var reihe = Promise.resolve();
  function angereiht(tun) {
    var naechster = reihe.then(tun, tun);
    /* Die Reihe darf an einem Fehler nicht zerbrechen. */
    reihe = naechster.then(function () { }, function () { });
    return naechster;
  }

  /**
   * Die Adresse zu einer Bildkennung, oder null.
   *
   * Einmal geholt, bleibt sie - dieselbe Liste wird beim Tippen im
   * Suchfeld viele Male neu gezeichnet, und jedes Mal neu aus der
   * Datenbank zu lesen wäre Verschwendung.
   */
  function adresse(id) {
    if (!id) return Promise.resolve(null);
    if (adressen[id]) return Promise.resolve(adressen[id]);
    if (fehlt[id]) return Promise.resolve(null);
    if (!belege || !belege.holen || !URLKlasse) return Promise.resolve(null);

    return Promise.resolve(belege.holen(id)).then(function (e) {
      if (e && e.inhalt) {
        adressen[id] = URLKlasse.createObjectURL(e.inhalt);
        return adressen[id];
      }
      /* Nicht hier heißt nicht nirgends.
         ---------------------------------------------------------
         Hier stand `fehlt[id] = true` und damit das Ende: Ein
         Gerätebild, das auf dem Telefon aufgenommen wurde, blieb
         im Browser für immer unsichtbar - die Datei lag in Drive,
         nur hat sie nie jemand geholt. Belege haben diesen Weg
         seit je (`nachladen`), Bilder nicht; dabei ist ein Bild
         nichts anderes als ein Dokument mit der Art "bild".

         Erst wenn auch Drive nichts hat, gilt es als fehlend. */
      if (!nachliefern || versucht[id]) { fehlt[id] = true; return null; }
      versucht[id] = true;

      return angereiht(function () { return nachliefern(id); })
        .then(function (inhalt) {
          if (!inhalt) { fehlt[id] = true; return null; }
          adressen[id] = URLKlasse.createObjectURL(inhalt);
          return adressen[id];
        }, function () { fehlt[id] = true; return null; });
    }, function () { return null; });
  }

  /**
   * Setzt die Bilder in einem Stück Seite ein.
   *
   * Erwartet Knoten mit `data-bild="<kennung>"`. Die Seite wird
   * ohne Bilder gezeichnet und bekommt sie nachgereicht - sonst
   * wartete die ganze Liste auf die langsamste Datei.
   *
   * `vergessen` räumt die Adressen weg, die niemand mehr zeigt.
   */
  function einsetzen(wurzel) {
    var w = wurzel || o.dokument;
    if (!w || !w.querySelectorAll) return Promise.resolve(0);

    var knoten = [].slice.call(w.querySelectorAll('[data-bild]'));
    var gesetzt = 0;

    return Promise.all(knoten.map(function (k) {
      var id = k.getAttribute('data-bild');
      if (!id || k.getAttribute('src')) return null;
      return adresse(id).then(function (a) {
        if (!a) {
          /* Kein Bild da - dann auch kein leerer Rahmen, der
             aussieht, als wäre etwas kaputt. */
          if (k.setAttribute) k.setAttribute('hidden', 'hidden');
          return;
        }
        /* Ein Format, das der Browser nicht entschlüsseln kann -
           HEIC aus einer Sicherung, die auf dem Telefon vor der
           Umwandlung entstanden ist -, lädt nicht. Dann bleibt der
           Platz leer statt mit einem kaputten Rahmen besetzt. In
           der App gibt es das nicht mehr: Dort wandelt die
           Dateiauswahl HEIC in JPEG, bevor die Seite es sieht. */
        if ('onerror' in k) {
          k.onerror = function () {
            if (k.setAttribute) k.setAttribute('hidden', 'hidden');
          };
        }
        k.setAttribute('src', a);
        if (k.removeAttribute) k.removeAttribute('hidden');
        gesetzt++;
      });
    })).then(function () { return gesetzt; });
  }

  /** Nach dem Löschen eines Bildes: Adresse freigeben. */
  function vergessen(id) {
    if (!id || !adressen[id]) { delete fehlt[id]; return false; }
    if (URLKlasse && URLKlasse.revokeObjectURL) URLKlasse.revokeObjectURL(adressen[id]);
    delete adressen[id];
    delete fehlt[id];
    return true;
  }

  function alleVergessen() {
    Object.keys(adressen).forEach(vergessen);
  }

  return { adresse: adresse, einsetzen: einsetzen,
    vergessen: vergessen, alleVergessen: alleVergessen,
    bekannt: function () { return Object.keys(adressen).length; } };
}

/**
 * Das Dokument zu einem Bild - so, wie es in `geraet.dokumente`
 * steht. Eine Stelle, damit Aufnehmen und Abgleich dasselbe
 * meinen.
 */
function bildDokument(id, datei, fassung) {
  return {
    id: id,
    titel: 'Gerätebild',
    typ: 'bild',
    dateiname: (fassung && fassung.name) || (datei && datei.name) || 'bild.jpg',
    mime: (fassung && fassung.mime) || (datei && datei.type) || 'image/jpeg',
    groesseBytes: (fassung && fassung.groesse) || (datei && datei.size) || 0,
    driveFileId: null,
    ocrText: '',
    bezug: { art: 'geraet', id: null },
    erstellt: ''
  };
}

var Geraetebild = { erzeuge: erzeugeGeraetebild, dokument: bildDokument };

if (typeof module !== 'undefined' && module.exports) module.exports = Geraetebild;
if (typeof window !== 'undefined') window.Geraetebild = Geraetebild;
