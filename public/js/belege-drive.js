'use strict';

/**
 * HomeIQ – Belege zwischen Gerät und Drive abgleichen
 * ==================================================================
 *
 * Die Gerätedaten liegen als eine JSON-Datei in Drive. Die Belege
 * nicht: Fotos und PDF-Dateien gehören nicht in ein JSON, das bei
 * jeder Änderung vollständig neu hochgeladen wird. Sie liegen
 * deshalb einzeln in HomeIQ/Belege.
 *
 * Die Verbindung zwischen beiden Welten ist die Kennung des
 * Dokuments. Sie steht
 *   - im Datensatz des Geräts  (dokumente[].id)
 *   - als Schlüssel in der IndexedDB
 *   - in Drive unter appProperties.beleg
 *
 * Darum kann jede Seite jederzeit sagen, was ihr fehlt, ohne eine
 * Liste mitzuführen, die veralten könnte.
 *
 * Was dieses Modul NICHT tut: es entscheidet nichts über den
 * Inhalt. Welche Datei gilt, steht nicht zur Debatte – ein Beleg
 * wird nie geändert, nur angelegt oder gelöscht. Deshalb gibt es
 * hier auch keinen Konflikt zweier Stände wie bei den Daten.
 */

/**
 * Sammelt alle Dokumente aus einem Datenstand.
 *
 * Rückgabe: [{ id, driveFileId, dateiname, mime }]
 *
 * Doppelte Kennungen kommen vor, wenn dasselbe Dokument an zwei
 * Geräten hängt. Es wird nur einmal zurückgegeben, sonst würde es
 * auch zweimal hochgeladen.
 */
function dokumenteAus(stand) {
  var gesehen = {};
  var raus = [];
  var objekte = (stand && stand.objekte) || [];

  objekte.forEach(function (o) {
    ((o && o.geraete) || []).forEach(function (g) {
      ((g && g.dokumente) || []).forEach(function (d) {
        if (!d || !d.id || gesehen[d.id]) return;
        gesehen[d.id] = true;
        raus.push(d);
      });
    });
  });
  return raus;
}

/**
 * Was zu tun ist.
 *
 * `dokumente`  die Dokumenteinträge aus dem Datenstand
 * `lokaleIds`  Kennungen der Dateien, die auf diesem Gerät liegen
 * `fern`       [{ driveId, beleg }] – was in HomeIQ/Belege liegt
 *
 * Rückgabe: { hoch, runter, weg, verwaist }
 *   hoch      Dokumente, deren Datei hier liegt und in Drive fehlt
 *   runter    Dokumente, deren Datei in Drive liegt und hier fehlt
 *   weg       Drive-Kennungen ohne Dokument – kommen in den Papierkorb
 *   verwaist  Dokumente, deren Datei nirgends liegt
 *
 * `verwaist` wird nicht behandelt, sondern nur benannt. Die Datei
 * ist weg; das stillschweigend zu verschlucken hieße, dem Menschen
 * ein Dokument anzuzeigen, hinter dem nichts steckt.
 */
function plan(dokumente, lokaleIds, fern) {
  var hier = {};
  (lokaleIds || []).forEach(function (id) { hier[id] = true; });

  var dort = {};
  (fern || []).forEach(function (f) {
    if (f && f.beleg) dort[f.beleg] = f.driveId;
  });

  var gebraucht = {};
  var hoch = [], runter = [], verwaist = [];

  (dokumente || []).forEach(function (d) {
    gebraucht[d.id] = true;
    var istHier = !!hier[d.id];
    var istDort = !!dort[d.id];

    if (istHier && !istDort) hoch.push(d);
    else if (!istHier && istDort) runter.push({ dokument: d, driveId: dort[d.id] });
    else if (!istHier && !istDort) verwaist.push(d);
  });

  var weg = (fern || []).filter(function (f) {
    return f && f.beleg && !gebraucht[f.beleg];
  }).map(function (f) { return f.driveId; });

  return { hoch: hoch, runter: runter, weg: weg, verwaist: verwaist };
}

/**
 * Führt den Plan aus.
 *
 * `o.belege`  der Belegspeicher (public/js/belege.js)
 * `o.drive`   der Drive-Adapter mit belegListe/belegSichern/
 *             belegHolen/belegEntfernen
 * `o.stand`   der Datenstand; wird bei Erfolg ergänzt (driveFileId)
 *
 * Rückgabe: { hochgeladen, geladen, entfernt, verwaist, fehler,
 *             standGeaendert }
 *
 * `standGeaendert` sagt dem Aufrufer, ob er speichern muss: die
 * Drive-Kennungen werden in den Datensatz geschrieben, damit ein
 * zweites Gerät die Datei zuordnen kann, ohne zu suchen.
 *
 * Ein einzelner Fehlschlag bricht nicht alles ab. Zehn Belege
 * hochzuladen und am dritten aufzugeben, hieße, die ersten beiden
 * ohne Not noch einmal zu machen.
 */
/**
 * Ein Ende für jede Übertragung.
 *
 * Hier gehen die großen Dateien durch - ein Handbuch mit acht
 * Megabyte, auf Android zusätzlich über die Brücke. Genau dort
 * bleibt am ehesten etwas hängen, und bis zum 26.12.2026 ohne
 * jedes Limit: Der Belegabgleich lief dann ewig weiter, und der
 * Ladebalken stand oben, ohne dass jemand sagen konnte, woran.
 *
 * Großzügig bemessen - eine Minute. Es soll nicht abbrechen, was
 * nur langsam ist; es soll enden, was nie zurückkommt.
 */
var LIMIT_DATEI_MS = 60000;

function mitLimit(versprechen, was, werkzeug) {
  var Z = (werkzeug && werkzeug.zeitlimit)
    || (typeof window !== 'undefined' ? window.Zeitlimit : null);
  if (!Z || !Z.um) return Promise.resolve(versprechen);
  return Z.um(versprechen, LIMIT_DATEI_MS, was, werkzeug || {});
}

function abgleichen(o) {
  var belege = o.belege;
  var drive = o.drive;
  var stand = o.stand;

  var ergebnis = {
    hochgeladen: 0, geladen: 0, entfernt: 0,
    verwaist: [], fehler: [], standGeaendert: false, nichtGeloescht: 0
  };

  if (!belege || !drive || !stand) {
    ergebnis.fehler.push('Abgleich ohne Speicher, Drive oder Daten angefordert.');
    return Promise.resolve(ergebnis);
  }

  var dokumente = dokumenteAus(stand);

  /* Die Bremse, die am 25.12.2026 gefehlt hat.
     ---------------------------------------------------------------
     Eine frisch installierte App hatte sich angemeldet, ihr Stand
     war noch leer – und dieser Abgleich fand in Drive acht Dateien,
     zu denen es kein Dokument gab. Also warf er sie weg, eine pro
     Sekunde. Alle Rechnungen und Handbücher, in sieben Sekunden,
     weil die Gegenseite noch nichts wusste.

     Kennt der Stand kein einziges Dokument, wird in Drive nichts
     gelöscht. Dann ist nämlich nicht zu unterscheiden, ob dort
     wirklich nichts mehr gebraucht wird oder ob der Stand nur noch
     nicht da ist – und von zwei möglichen Irrtümern ist "eine
     Datei zu viel behalten" der harmlose.

     Was wirklich überzählig ist, verschwindet beim nächsten
     Abgleich, sobald es wieder Dokumente gibt. */
  var nichtsLoeschen = dokumente.length === 0;

  return Promise.all([belege.liste(),
    mitLimit(drive.belegListe(), 'Die Belegliste', o)])
    .then(function (beides) {
      var lokaleIds = (beides[0] || []).map(function (e) { return e.id; });
      var p = plan(dokumente, lokaleIds, beides[1] || []);
      ergebnis.verwaist = p.verwaist.map(function (d) { return d.id; });

      var schritte = [];

      p.hoch.forEach(function (d) {
        schritte.push(function () {
          return belege.holen(d.id).then(function (eintrag) {
            /* Zwischen Liste und Zugriff kann die Datei verschwinden –
               etwa weil ein anderer Tab aufgeräumt hat. */
            if (!eintrag || !eintrag.inhalt) return;
            return mitLimit(drive.belegSichern(d.id, eintrag.inhalt, {
              dateiname: d.dateiname || eintrag.dateiname || d.id,
              mime: d.mime || eintrag.mime
            }), 'Das Sichern', o).then(function (driveId) {
              ergebnis.hochgeladen++;
              if (driveId && d.driveFileId !== driveId) {
                d.driveFileId = driveId;
                ergebnis.standGeaendert = true;
              }
            });
          });
        });
      });

      p.runter.forEach(function (x) {
        schritte.push(function () {
          return mitLimit(drive.belegHolen(x.driveId), 'Der Beleg', o)
            .then(function (inhalt) {
            if (!inhalt) return;
            return belege.ablegen(x.dokument.id, inhalt, {
              dateiname: x.dokument.dateiname,
              mime: x.dokument.mime,
              groesseBytes: x.dokument.groesseBytes
            }).then(function (a) {
              if (a && a.erfolg === false) {
                ergebnis.fehler.push('Beleg ' + x.dokument.id + ': ' + a.fehler);
                return;
              }
              ergebnis.geladen++;
              if (x.dokument.driveFileId !== x.driveId) {
                x.dokument.driveFileId = x.driveId;
                ergebnis.standGeaendert = true;
              }
            });
          });
        });
      });

      if (nichtsLoeschen && p.weg.length) {
        ergebnis.nichtGeloescht = p.weg.length;
      } else {
        p.weg.forEach(function (driveId) {
          schritte.push(function () {
            return mitLimit(drive.belegEntfernen(driveId), 'Das Entfernen', o)
              .then(function () {
              ergebnis.entfernt++;
            });
          });
        });
      }

      /* Nacheinander, nicht alles auf einmal: Ein Dutzend Fotos
         gleichzeitig hochzuladen bringt auf einer Mobilverbindung
         nichts und lässt Drive mit 429 antworten. */
      return schritte.reduce(function (kette, schritt) {
        return kette.then(function () {
          return schritt().catch(function (e) {
            ergebnis.fehler.push(e && e.message ? e.message : String(e));
          });
        });
      }, Promise.resolve());
    })
    .then(function () { return ergebnis; })
    .catch(function (e) {
      ergebnis.fehler.push(e && e.message ? e.message : String(e));
      return ergebnis;
    });
}

/**
 * Holt einen einzelnen Beleg bei Bedarf aus Drive nach.
 *
 * Der Abgleich zieht beim Start alles nach, was fehlt. Nur dauert
 * das: Ein Handbuch mit 8 MB geht nicht in einem Wimpernschlag über
 * die Brücke, und wer in dieser Zeit auf einen Beleg tippt, bekam
 * "Die Datei zu diesem Beleg ist nicht auffindbar. Sie wurde
 * eventuell auf einem anderen Gerät aufgenommen." Beides war falsch:
 * Die Datei liegt in Drive, und aufgenommen wurde sie hier.
 *
 * Auf einem frisch eingerichteten Gerät ist das der Normalfall, kein
 * Sonderfall - dort liegt zuerst gar kein Beleg lokal.
 *
 * Die Kennung der Drive-Datei steht im Datensatz (`driveFileId`), der
 * Abgleich schreibt sie bei jedem Hoch- und Runterladen hinein. Sie
 * ist damit die zweite, unabhängige Zuordnung neben der privaten
 * Eigenschaft an der Datei selbst.
 *
 * Rückgabe: { erfolg, eintrag, grund, fehler }
 * `grund` benennt, warum es nicht ging, damit die Oberfläche etwas
 * Wahres sagen kann statt etwas Beruhigendes.
 */
function nachladen(o) {
  var belege = o && o.belege;
  var drive = o && o.drive;
  var dok = o && o.dokument;

  function nein(grund, fehler) {
    return Promise.resolve({ erfolg: false, eintrag: null,
      grund: grund, fehler: fehler || null });
  }

  if (!belege || !drive || !dok || !dok.id) return nein('nichtsAnzufordern');
  if (typeof drive.belegHolen !== 'function') return nein('keinDrive');

  var st = drive.status ? drive.status() : null;
  if (!st || !st.angemeldet) return nein('nichtAngemeldet');
  if (!dok.driveFileId) return nein('keineKennung');

  return mitLimit(Promise.resolve(drive.belegHolen(dok.driveFileId)), 'Der Beleg', o)
    .then(function (inhalt) {
      if (!inhalt) return nein('nichtInDrive');
      return belege.ablegen(dok.id, inhalt, {
        dateiname: dok.dateiname, mime: dok.mime,
        groesseBytes: dok.groesseBytes
      }).then(function (a) {
        if (a && a.erfolg === false) return nein('speicher', a.fehler);
        return belege.holen(dok.id).then(function (e) {
          if (!e || !e.inhalt) return nein('speicher');
          return { erfolg: true, eintrag: e, grund: null, fehler: null };
        });
      });
    })
    .catch(function (e) {
      return { erfolg: false, eintrag: null, grund: 'fehler',
        fehler: (e && e.message) ? e.message : String(e) };
    });
}

var BelegeDrive = {
  dokumenteAus: dokumenteAus,
  plan: plan,
  abgleichen: abgleichen,
  nachladen: nachladen
};

if (typeof module !== 'undefined' && module.exports) module.exports = BelegeDrive;
if (typeof window !== 'undefined') window.BelegeDrive = BelegeDrive;
