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
function dokumenteMitGeraet(stand) {
  var gesehen = {};
  var raus = [];
  var objekte = (stand && stand.objekte) || [];

  objekte.forEach(function (o) {
    ((o && o.geraete) || []).forEach(function (g) {
      ((g && g.dokumente) || []).forEach(function (d) {
        if (!d || !d.id || gesehen[d.id]) return;
        gesehen[d.id] = true;
        raus.push({ dokument: d, geraet: (g && g.name) || '' });
      });
    });
  });
  return raus;
}

/* Nur die Dokumente - für alles, was den Gerätenamen nicht
   braucht. Eine eigene Schleife wäre dieselbe Schleife. */
function dokumenteAus(stand) {
  return dokumenteMitGeraet(stand).map(function (x) { return x.dokument; });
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
function plan(dokumente, lokaleIds, fern, namen) {
  var hier = {};
  (lokaleIds || []).forEach(function (id) { hier[id] = true; });

  var dort = {};
  var fernName = {};
  (fern || []).forEach(function (f) {
    if (f && f.beleg) { dort[f.beleg] = f.driveId; fernName[f.beleg] = f.name; }
  });

  /* `namen` ordnet jeder Dokumentkennung den gewünschten
     Dateinamen zu. Fehlt sie, wird nicht umbenannt: Ein Aufrufer,
     der keine Namen kennt, soll nicht versehentlich alles in
     Drive umtaufen. */
  var soll = namen || {};
  var umbenennen = [];

  var gebraucht = {};
  var hoch = [], runter = [], verwaist = [], merken = [];

  (dokumente || []).forEach(function (d) {
    gebraucht[d.id] = true;
    var istHier = !!hier[d.id];
    var istDort = !!dort[d.id];

    /* Der Name hängt am Gerät und an der Art - beides kann sich
       ändern, nachdem die Datei oben liegt. Dann heißt sie falsch,
       und in Drive findet sie niemand wieder. Meldet die App-
       Fassung keinen Namen (ältere Brücke), wird nichts
       angefasst. */
    if (istDort && soll[d.id] && fernName[d.id] && fernName[d.id] !== soll[d.id]) {
      umbenennen.push({ dokument: d, driveId: dort[d.id], name: soll[d.id] });
    }

    if (istHier && !istDort) hoch.push(d);
    else if (!istHier && istDort) runter.push({ dokument: d, driveId: dort[d.id] });
    else if (!istHier && !istDort) verwaist.push(d);
    else if (d.driveFileId !== dort[d.id]) {
      /* Liegt hier und dort - und bisher passierte dann gar nichts.
         --------------------------------------------------------
         Genau das war am 26.12.2026 die Falle: Zehn Fotos gingen
         nach Drive, die Kennungen dazu gingen unterwegs verloren,
         und von da an war der Fall "hier und dort" erreicht. Der
         hatte keinen Zweig. Also blieb driveFileId für immer leer,
         obwohl die Datei oben lag - und das zweite Gerät fand sie
         nicht, weil es die Kennung nicht kannte.

         Hier wird nichts übertragen, nur notiert. Das heilt einen
         verlorenen Stand beim nächsten Abgleich, ohne ein Byte zu
         bewegen. */
      merken.push({ dokument: d, driveId: dort[d.id] });
    }
  });

  var weg = (fern || []).filter(function (f) {
    return f && f.beleg && !gebraucht[f.beleg];
  }).map(function (f) { return f.driveId; });

  return { hoch: hoch, runter: runter, weg: weg, verwaist: verwaist,
    merken: merken, umbenennen: umbenennen };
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

/* Wie eine Datei in Drive heißt, steht in belegname.js - an genau
   einer Stelle, damit Hochladen und Umbenennen nicht
   auseinanderlaufen. */
var Namensgebung = (typeof require === 'function')
  ? require('./belegname.js')
  : (typeof window !== 'undefined' ? window.Belegname : null);

function mitLimit(versprechen, was, werkzeug) {
  var Z = (werkzeug && werkzeug.zeitlimit)
    || (typeof window !== 'undefined' ? window.Zeitlimit : null);
  if (!Z || !Z.um) return Promise.resolve(versprechen);
  return Z.um(versprechen, LIMIT_DATEI_MS, was, werkzeug || {});
}

/**
 * Eine Datei hinauf, unter dem Namen, der zu ihrem Gerät passt.
 *
 * Die einzige Stelle, die Belege nach Drive schickt: für "Jetzt
 * sichern" und für den sofortigen Weg nach dem Anlegen. Bis zum
 * 31.12.2026 waren es zwei, und nur eine kannte die Namensregel – ein
 * Foto aus der Galerie lag dann als "32586.jpg" in Drive.
 *
 * Gibt die Drive-Kennung, oder `undefined`, wenn die Datei auf diesem
 * Gerät nicht liegt.
 */
function dateiHinauf(belege, drive, dok, geraetName, werkzeug) {
  return Promise.resolve(belege.holen(dok.id)).then(function (eintrag) {
    /* Zwischen Liste und Zugriff kann die Datei verschwinden – etwa
       weil ein anderer Tab aufgeräumt hat. */
    if (!eintrag || !eintrag.inhalt) return undefined;
    return mitLimit(Promise.resolve(drive.belegSichern(dok.id, eintrag.inhalt, {
      dateiname: (Namensgebung && Namensgebung.dateinameFuer(dok, geraetName))
        || dok.dateiname || eintrag.dateiname || dok.id,
      mime: dok.mime || eintrag.mime
    })), 'Das Hochladen', werkzeug).then(function (driveId) { return driveId || null; });
  });
}

function abgleichen(o) {
  var belege = o.belege;
  var drive = o.drive;
  var stand = o.stand;

  var ergebnis = {
    hochgeladen: 0, geladen: 0, entfernt: 0, umbenannt: 0,
    verwaist: [], fehler: [], standGeaendert: false, nichtGeloescht: 0,
    /* Die Kennungen auch als Liste, nicht nur als Änderung am
       übergebenen Stand.
       ------------------------------------------------------------
       Ein Abgleich mit zehn Dateien dauert eine halbe Minute. In
       dieser Zeit kann der Datenabgleich den ganzen Stand gegen
       eine frisch aus Drive gelesene Fassung tauschen - dann
       zeigen die Dokumente hier ins Leere, und jedes
       `d.driveFileId = ...` schreibt in ein Objekt, das niemand
       mehr speichert. Genau so sind am 26.12.2026 zehn Kennungen
       verschwunden, während die Dateien oben ankamen.

       Deshalb nennt der Abgleich seine Ergebnisse beim Namen; wer
       speichert, trägt sie in den Stand ein, der dann gilt. */
    kennungen: []
  };

  function kennungMerken(dokument, driveId) {
    if (!driveId) return;
    ergebnis.kennungen.push({ id: dokument.id, driveFileId: driveId });
    if (dokument.driveFileId !== driveId) {
      dokument.driveFileId = driveId;
      ergebnis.standGeaendert = true;
    }
  }

  if (!belege || !drive || !stand) {
    ergebnis.fehler.push('Abgleich ohne Speicher, Drive oder Daten angefordert.');
    return Promise.resolve(ergebnis);
  }

  var paare = dokumenteMitGeraet(stand);
  var dokumente = paare.map(function (x) { return x.dokument; });

  /* Der gewünschte Name je Dokument, für das Umbenennen. Beim
     Hochladen gilt dieselbe Regel, siehe `dateiHinauf`. */
  var namen = {}, geraetVon = {};
  paare.forEach(function (x) { geraetVon[x.dokument.id] = x.geraet; });
  if (Namensgebung) {
    paare.forEach(function (x) {
      namen[x.dokument.id] = Namensgebung.dateinameFuer(x.dokument, x.geraet);
    });
  }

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
      var p = plan(dokumente, lokaleIds, beides[1] || [], namen);
      ergebnis.verwaist = p.verwaist.map(function (d) { return d.id; });

      var schritte = [];

      p.hoch.forEach(function (d) {
        schritte.push(function () {
          return dateiHinauf(belege, drive, d, geraetVon[d.id], o).then(function (driveId) {
            if (driveId === undefined) return;
            ergebnis.hochgeladen++;
            kennungMerken(d, driveId);
          });
        });
      });

      /* Liegt schon beidseits: nichts übertragen, nur die Kennung
         festhalten. Das heilt die Stände, in denen sie fehlt. */
      p.merken.forEach(function (x) { kennungMerken(x.dokument, x.driveId); });

      /* Falsch benannte Dateien richtigstellen.
         ----------------------------------------------------------
         Nur der Name ändert sich, kein Inhalt und keine Kennung -
         die Datei bleibt dieselbe, Verweise darauf gelten weiter.
         Kann die App-Fassung es nicht (ältere Brücke ohne
         belegUmbenennen), wird es stillschweigend übersprungen:
         Ein falscher Name ist ein Schönheitsfehler, kein
         Datenverlust. */
      if (typeof drive.belegUmbenennen === 'function') {
        p.umbenennen.forEach(function (x) {
          schritte.push(function () {
            return mitLimit(drive.belegUmbenennen(x.driveId, x.name),
              'Das Umbenennen', o).then(function () {
              ergebnis.umbenannt++;
            }, function (f) {
              ergebnis.fehler.push('Umbenennen ' + x.dokument.id + ': ' +
                ((f && f.message) || f));
            });
          });
        });
      }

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
              kennungMerken(x.dokument, x.driveId);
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

  /* Ohne Kennung ist noch nichts verloren.
     -------------------------------------------------------------
     Hier stand "keineKennung" und damit das Ende: "Die Datei zu
     diesem Beleg ist nicht auffindbar." Das stimmte nicht. Die
     Datei lag in Drive, nur kannte dieser Rechner ihre Kennung
     noch nicht - sie entsteht beim Hochladen auf dem anderen
     Gerät und kommt erst mit dem nächsten Datenabgleich herüber.
     Wer die Seite geöffnet hatte, bevor das passierte, bekam die
     Meldung, obwohl alles da war. Am Telefon ging dasselbe
     Dokument einwandfrei auf.

     Die Kennung ist aber gar nicht nötig: Jede Datei trägt in
     Drive die Belegkennung als eigene Eigenschaft (`appProperties`),
     eben damit ein umbenanntes "rechnung.pdf" auffindbar bleibt.
     Also wird danach gesucht - direkt, wo Drive das anbietet,
     sonst über die Liste. */
  function kennungBesorgen() {
    if (dok.driveFileId) return Promise.resolve(dok.driveFileId);
    if (typeof drive.belegSuchen === 'function') {
      return mitLimit(Promise.resolve(drive.belegSuchen(dok.id)),
        'Die Suche in Drive', o);
    }
    if (typeof drive.belegListe === 'function') {
      return mitLimit(Promise.resolve(drive.belegListe()), 'Die Liste aus Drive', o)
        .then(function (fern) {
        var treffer = (fern || []).filter(function (f) {
          return f && f.beleg === dok.id;
        })[0];
        return treffer ? treffer.driveId : null;
      });
    }
    return Promise.resolve(null);
  }

  return kennungBesorgen().then(function (driveId) {
    if (!driveId) return nein('keineKennung');
    /* Gefunden heißt auch: Der Datensatz darf es sich merken. */
    if (dok.driveFileId !== driveId) dok.driveFileId = driveId;

  return mitLimit(Promise.resolve(drive.belegHolen(driveId)), 'Der Beleg', o)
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
  }).catch(function (e) {
    return { erfolg: false, eintrag: null, grund: 'fehler',
      fehler: (e && e.message) ? e.message : String(e) };
  });
}

/**
 * Bringt einen einzelnen Beleg sofort nach Drive.
 *
 * Das Gegenstück zu `nachladen`, und der Grund dafür ist derselbe
 * wie dort, nur andersherum: Der volle Abgleich lief bisher nur,
 * wenn jemand in der Übersicht einen Knopf drückte. Wer ein Gerät
 * anlegte und vier Seiten Handbuch fotografierte, hatte die Bilder
 * danach auf genau einem Telefon. Auf dem zweiten Gerät standen
 * die vier Seiten in der Liste - die Daten gehen ja von selbst -
 * und beim Antippen kam "Die Datei zu diesem Beleg ist nicht
 * auffindbar". Ein Foto, das nur auf einem Telefon liegt, ist beim
 * nächsten Handywechsel weg.
 *
 * Hier wird deshalb nur eine Datei hochgeladen, nichts gelistet
 * und nichts gelöscht. Das ist Absicht: Aufräumen heißt
 * entscheiden, was niemand mehr braucht, und das kann niemand
 * mitten im Anlegen eines Geräts beurteilen - am 25.12.2026 hat
 * genau so eine Entscheidung acht Belege gekostet.
 *
 * Rückgabe: { erfolg, driveFileId, standGeaendert, grund, fehler }
 */
function hochladen(o) {
  var belege = o && o.belege;
  var drive = o && o.drive;
  var dok = o && o.dokument;

  function nein(grund, fehler) {
    return Promise.resolve({ erfolg: false, driveFileId: null,
      standGeaendert: false, grund: grund, fehler: fehler || null });
  }

  if (!belege || !drive || !dok || !dok.id) return nein('nichtsZuSenden');
  if (typeof drive.belegSichern !== 'function') return nein('keinDrive');

  var st = drive.status ? drive.status() : null;
  if (!st || !st.angemeldet) return nein('nichtAngemeldet');
  /* Liegt die Datei schon dort, ist hier nichts zu tun. Ein
     erneutes Senden legte in Drive eine zweite Fassung an. */
  if (dok.driveFileId) {
    return Promise.resolve({ erfolg: true, driveFileId: dok.driveFileId,
      standGeaendert: false, grund: 'schonDort', fehler: null });
  }

  /* Zu welchem Gerät der Beleg gehört, steht nur im Stand. */
  var geraet = '';
  dokumenteMitGeraet(o.stand).forEach(function (x) {
    if (x.dokument.id === dok.id) geraet = x.geraet;
  });

  return dateiHinauf(belege, drive, dok, geraet, o)
    .then(function (driveId) {
      if (driveId === undefined) return nein('nichtLokal');
      if (!driveId) return nein('keineKennung');
      /* Die Kennung gehört in den Datensatz, sonst sucht das
         nächste Gerät von vorn - und der nächste Abgleich lädt
         dieselbe Datei ein zweites Mal hoch. */
      var neu = dok.driveFileId !== driveId;
      dok.driveFileId = driveId;
      return { erfolg: true, driveFileId: driveId,
        standGeaendert: neu, grund: null, fehler: null };
    })
    .catch(function (e) {
      return { erfolg: false, driveFileId: null, standGeaendert: false,
        grund: 'fehler', fehler: (e && e.message) ? e.message : String(e) };
    });
}

/**
 * Räumt die Dateien gelöschter Dokumente sofort aus Drive.
 *
 * Das Gegenstück zu `hochladen`. Angelegt wurde immer sofort
 * hochgeladen, gelöscht aber nur lokal - die Datei in Drive blieb
 * bis zum nächsten vollen Abgleich liegen, und den musste jemand
 * von Hand anstoßen. Wer ein Gerät löschte und nicht daran dachte,
 * hatte seine Fotos auf Jahre in Drive stehen.
 *
 * Nur die Kennungen, die hier übergeben werden - kein Plan, kein
 * Vergleich mit dem ganzen Stand. Diese Funktion kann darum
 * nichts löschen, was nicht ausdrücklich genannt wurde; die
 * Massenlöschung vom 25.12.2026 ist hier nicht möglich.
 *
 * Zwei Wege zur Datei, weil einer oft fehlt: Steht die
 * driveFileId im Dokument, geht es ohne Umweg. Fehlt sie - was
 * nach einem unterbrochenen Abgleich vorkommt -, wird die
 * Belegliste einmal gelesen und über den Merker in Drive
 * zugeordnet. Ohne diesen zweiten Weg bliebe genau die Datei
 * liegen, deren Kennung verloren ging.
 *
 * `o.drive`      der Drive-Adapter
 * `o.dokumente`  die entfernten Dokumente (id, evtl. driveFileId)
 *
 * Rückgabe: { entfernt, fehler }. Wirft nie: Ein gelöschtes Gerät
 * ist gelöscht, auch wenn Drive gerade nicht erreichbar ist.
 */
function wegraeumen(o) {
  var ergebnis = { entfernt: 0, fehler: [] };
  var drive = o && o.drive;
  var dok = (o && o.dokumente) || [];
  if (!drive || !drive.belegEntfernen || !dok.length) {
    return Promise.resolve(ergebnis);
  }

  var gesucht = {};
  var direkt = [];
  var fehlende = 0;
  dok.forEach(function (d) {
    if (!d || !d.id) return;
    gesucht[d.id] = true;
    if (d.driveFileId) direkt.push(d.driveFileId);
    else fehlende++;
  });
  if (!direkt.length && !fehlende) return Promise.resolve(ergebnis);

  /* Die Liste nur holen, wenn wirklich eine Kennung fehlt. Sonst
     kostet jedes Löschen eine Abfrage mehr, ohne etwas zu
     finden. */
  var liste = (fehlende && drive.belegListe)
    ? mitLimit(drive.belegListe(), 'Die Belegliste', o)
        .catch(function (e) {
          ergebnis.fehler.push((e && e.message) ? e.message : String(e));
          return [];
        })
    : Promise.resolve([]);

  return liste.then(function (fern) {
    var alle = {};
    direkt.forEach(function (id) { alle[id] = true; });
    (fern || []).forEach(function (f) {
      if (f && f.beleg && gesucht[f.beleg] && f.driveId) alle[f.driveId] = true;
    });

    var ids = Object.keys(alle);
    /* Nacheinander, aus demselben Grund wie beim Abgleich: Ein
       Schwung gleichzeitiger Anfragen bringt Drive zu 429. */
    return ids.reduce(function (kette, id) {
      return kette.then(function () {
        return mitLimit(drive.belegEntfernen(id), 'Das Entfernen', o)
          .then(function () { ergebnis.entfernt++; },
            function (e) {
              ergebnis.fehler.push((e && e.message) ? e.message : String(e));
            });
      });
    }, Promise.resolve());
  }).then(function () { return ergebnis; },
    function (e) {
      ergebnis.fehler.push((e && e.message) ? e.message : String(e));
      return ergebnis;
    });
}

var BelegeDrive = {
  dokumenteAus: dokumenteAus,
  plan: plan,
  abgleichen: abgleichen,
  nachladen: nachladen,
  hochladen: hochladen,
  wegraeumen: wegraeumen
};

if (typeof module !== 'undefined' && module.exports) module.exports = BelegeDrive;
if (typeof window !== 'undefined') window.BelegeDrive = BelegeDrive;
