/**
 * HomeIQ – Drive-Adapter
 * ------------------------------------------------------------------
 * Erfüllt genau die Schnittstelle, die sync.js erwartet:
 *
 *   laden()        -> Promise<Objekt|null>
 *   sichern(obj)   -> Promise<void>
 *
 * Dazwischen liegt die Android-Brücke. Das Kernproblem dabei:
 * Ein @JavascriptInterface-Aufruf kehrt sofort zurück, ein Drive-
 * Zugriff dauert. Die Brücke kann das Ergebnis also nicht als
 * Rückgabewert liefern – sie meldet sich später zurück.
 *
 * Deshalb bekommt jeder Aufruf eine Kennung. Android ruft damit
 * `antwort(kennung, jsonText, fehlerText)` auf, und der Adapter löst
 * das passende Promise auf.
 *
 * Erwartete Brücke (Android, @JavascriptInterface):
 *
 *   driveLaden(kennung: String): void
 *   driveSichern(kennung: String, jsonText: String): void
 *   driveStatus(): String    // JSON, synchron
 *                            // { angemeldet: bool, konto: String|null,
 *                            //   fehler: String|null }
 *   driveAnmelden(kennung: String): void
 *   driveAbmelden(kennung: String): void       // optional
 *   driveJetztSichern(kennung: String): void   // optional
 *   driveAngemeldetAls(): String               // optional, synchron
 *   driveTokenHolen(kennung: String): void     // optional
 *   driveBelegListe(kennung: String): void     // optional
 *   driveBelegSichern(kennung, belegId, base64, mime, name): void
 *   driveBelegHolen(kennung: String, driveId: String): void
 *   driveBelegEntfernen(kennung: String, driveId: String): void
 *   startfrageOffen(): boolean                 // optional, synchron
 *   startfrageErledigt(): void                 // optional
 *   dateiTeil(base64: String, neu: boolean): boolean   // optional, synchron
 *   dateiSpeichern(kennung, name, groesse: int): void  // optional
 *   dateiWaehlen(kennung): void                        // optional
 *   dateiLesen(ab: int, laenge: int): String           // optional, synchron
 *
 * Alles außer den ersten fünf darf fehlen. Ältere Brücken kennen
 * es nicht, und der Adapter sagt dann, dass es dort nicht geht,
 * statt stillschweigend nichts zu tun.
 *
 * In VehicleIQ heißen die Entsprechungen:
 *
 *   driveAbmelden      -> AndroidDrive.kontoAbmelden
 *   driveJetztSichern  -> AndroidDrive.jetztSichern
 *   driveAngemeldetAls -> AndroidDrive.angemeldetAls
 *   driveTokenHolen    -> AndroidDrive.tokenAktualisieren
 *
 * driveTokenHolen ist der Zugriffsschlüssel für die KI-Anfragen.
 * VehicleIQ holt ihn nativ mit GoogleAuthUtil.getToken und schreibt
 * ihn per evaluateJavascript in den sessionStorage der WebView.
 * Drei Dinge sind dabei wesentlich:
 *
 *   - im Hintergrundfaden holen, getToken blockiert
 *   - auf JEDEM Ausgang zurückmelden, auch im Fehlerfall; sonst
 *     wartet die Webseite ihre volle Frist auf etwas, das nie kommt
 *   - den Wert maskieren, bevor er in evaluateJavascript geht
 *
 * Achtung beim Server: GoogleAuthUtil liefert ein Token der
 * Android-Client-ID. Wer `aud` gegen eine einzige Kennung prüft,
 * sperrt Android aus.
 *
 * Android antwortet über:
 *   webView.evaluateJavascript(
 *     "window.HomeIQ.driveAntwort(" + json(kennung) + "," +
 *     json(inhaltOderNull) + "," + json(fehlerOderNull) + ")", null)
 *
 * Alles Zeitabhängige wird hereingereicht, damit der Adapter ohne
 * Android und ohne echte Wartezeit testbar bleibt.
 */

'use strict';

var VORGABE_TIMEOUT_MS = 30000;
/* Bei der Anmeldung antwortet ein Mensch, kein Server: Konto
   aussuchen, Kennwort tippen, Zugriff erlauben. Nach dreißig
   Sekunden aufzugeben hieße, seine Antwort zu verpassen. */
var ANMELDE_TIMEOUT_MS = 120000;
/* Wohin mit der Datei? Auch das entscheidet ein Mensch, und der sucht
   vielleicht erst den richtigen Ordner. */
var ABLAGE_TIMEOUT_MS = 600000;
/* Eine Sicherung mit Handbüchern hat leicht 50 MB. Am Stück über die
   Brücke wären das drei Kopien im Speicher zugleich. */
var DATEI_STUECK = 768 * 1024;

/* Antworten, bei denen nur zählt, dass es geklappt hat. */
var JA_ODER_NEIN = {
  sichern: true, anmelden: true, abmelden: true,
  jetztSichern: true, belegEntfernen: true, belegOeffnen: true,
  belegAusDriveOeffnen: true, dateiSpeichern: true
};

/* Antworten, die Text sind und kein JSON. */
var ALS_TEXT = { belegSichern: true, tokenHolen: true };

/* Was auch geht, solange die Startfrage offen ist: die Antwort
   darauf, und eine Datei zeigen, die schon auf dem Gerät liegt. */
var OHNE_ANTWORT_ERLAUBT = { anmelden: true, abmelden: true, belegOeffnen: true,
  dateiSpeichern: true, dateiLaden: true };

/* Gründe, die mehr sind als ein Fehlertext. Android stellt sie dem
   Text voran: "neuer: In Drive liegt ein neuerer Stand." */
var GRUENDE = { neuer: true, berechtigung: true, netz: true, speicher: true,
  anmeldung: true, abgebrochen: true };

/**
 * Baut den Fehler, den sync.js auswerten kann.
 *
 * "In Drive liegt etwas Neueres, ich habe nicht überschrieben" ist
 * kein Fehler, sondern die Vorsicht, die wir wollen – sync.js zeigt
 * dafür "wartet" statt Rot, aber nur, wenn `grund` gesetzt ist. Über
 * die Brücke kam bisher nur Text, also wurde auf Android aus einer
 * verhinderten Überschreibung eine rote Meldung.
 */
function alsFehler(text) {
  var doppel = text.indexOf(':');
  var kopf = doppel > 0 ? text.slice(0, doppel) : '';
  var e = new Error(doppel > 0 && GRUENDE[kopf] ? text.slice(doppel + 1).trim() : text);
  if (GRUENDE[kopf]) e.grund = kopf;

  /* "Niemand ist angemeldet" ist kein Fehler, sondern ein
     Zustand – und einer, den ein Klick behebt. sync.js kennt dafür
     `nichtAngemeldet` und zeigt dann die Anmeldezeile statt eines
     roten Kastens. Der Webadapter setzt das seit jeher; über die
     Brücke kam es nicht an, und so begrüßte eine frisch
     installierte App ihren Besitzer mit "Drive beim Start nicht
     erreichbar". */
  if (kopf === 'anmeldung') e.nichtAngemeldet = true;
  return e;
}

/**
 * Macht aus dem, was Android schickt, wieder eine Datei.
 *
 * Über die Brücke geht nur Text, Belege sind aber Bilder und PDFs.
 * Android schickt sie darum als Daten-URI – die trägt den Typ gleich
 * mit, sodass hier nichts geraten werden muss. Ohne richtigen Typ
 * zeigt der Betrachter später ein leeres Blatt.
 */
function alsDatei(text) {
  var trenn = text.indexOf(',');
  var kopf = trenn >= 0 ? text.slice(0, trenn) : '';
  if (kopf.indexOf('base64') === -1) {
    throw new Error('Erwartet wurde eine Daten-URI mit base64.');
  }
  var mime = kopf.slice(5, kopf.indexOf(';'));
  var roh = atob(text.slice(trenn + 1));
  var bytes = new Uint8Array(roh.length);
  for (var i = 0; i < roh.length; i++) bytes[i] = roh.charCodeAt(i);
  return new Blob([bytes], { type: mime || 'application/octet-stream' });
}

/**
 * Und zurück: eine Datei als base64, ohne den Kopf.
 *
 * FileReader statt eigener Schleife, weil der die Umwandlung im
 * Browser selbst erledigt – bei einem 8-MB-Handbuch ist das der
 * Unterschied zwischen einem Augenblick und einer hängenden Seite.
 */
function alsBase64(inhalt) {
  return new Promise(function (aufloesen, ablehnen) {
    if (typeof inhalt === 'string') { aufloesen(btoa(inhalt)); return; }

    /* Ohne FileReader (Testlauf, alte Umgebung) der langsamere Weg.
       Er kommt zum selben Ergebnis und hält die Umwandlung prüfbar. */
    if (typeof FileReader === 'undefined') {
      inhalt.arrayBuffer().then(function (puffer) {
        var bytes = new Uint8Array(puffer), teile = '';
        for (var i = 0; i < bytes.length; i++) teile += String.fromCharCode(bytes[i]);
        aufloesen(btoa(teile));
      }, function () { ablehnen(new Error('Beleg ließ sich nicht lesen.')); });
      return;
    }

    var leser = new FileReader();
    leser.onerror = function () { ablehnen(new Error('Beleg ließ sich nicht lesen.')); };
    leser.onload = function () {
      var t = String(leser.result || '');
      aufloesen(t.slice(t.indexOf(',') + 1));
    };
    leser.readAsDataURL(inhalt);
  });
}

function erzeugeDrive(optionen) {
  var o = optionen || {};
  var bruecke = o.bruecke || null;
  var timeoutMs = Number.isInteger(o.timeoutMs) ? o.timeoutMs : VORGABE_TIMEOUT_MS;
  var setze = o.setTimeoutFn || (typeof setTimeout !== 'undefined' ? setTimeout : null);
  var loesche = o.clearTimeoutFn || (typeof clearTimeout !== 'undefined' ? clearTimeout : null);

  var zaehler = 0;
  var idGeber = o.idGeber || function () { zaehler += 1; return 'd' + zaehler; };

  var offen = {};   // kennung -> { aufloesen, ablehnen, timer, art }

  function vorhanden() {
    return !!(bruecke && typeof bruecke.driveLaden === 'function' &&
              typeof bruecke.driveSichern === 'function');
  }

  /**
   * Hat auf dieser Installation noch niemand geantwortet?
   *
   * Android spielt nach einer Neuinstallation die alten Daten samt
   * Konto zurück. Ob schon gefragt wurde, weiß deshalb nur die App:
   * Ihr Vermerk ist von der Android-Sicherung ausgenommen. Bis zur
   * Antwort verhält sich dieser Adapter, als wäre niemand angemeldet
   * – hier unten, weil jeder Weg nach Drive hier vorbeikommt.
   *
   * Ältere Apps kennen die Frage nicht; dort bleibt alles beim Alten.
   */
  function startfrageOffen() {
    if (!kann('startfrageOffen')) return false;
    try { return bruecke.startfrageOffen() === true; } catch (e) { return false; }
  }

  function startfrageErledigt() {
    if (!kann('startfrageErledigt')) return;
    try { bruecke.startfrageErledigt(); } catch (e) { /* dann wird eben noch einmal gefragt */ }
  }

  function anfrage(art, starten, frist) {
    if (!OHNE_ANTWORT_ERLAUBT[art] && startfrageOffen()) {
      return Promise.reject(alsFehler('anmeldung: Die Frage nach Google Drive ist noch offen.'));
    }
    var fristMs = Number.isInteger(o.timeoutMs) ? timeoutMs : (frist || timeoutMs);
    if (!vorhanden()) {
      return Promise.reject(new Error('Keine Drive-Brücke vorhanden. Läuft die App außerhalb des WebView?'));
    }

    var kennung = idGeber();

    return new Promise(function (aufloesen, ablehnen) {
      var eintrag = { aufloesen: aufloesen, ablehnen: ablehnen, art: art, timer: null };

      if (setze && fristMs > 0) {
        eintrag.timer = setze(function () {
          if (offen[kennung]) {
            delete offen[kennung];
            ablehnen(new Error('Zeitüberschreitung beim Drive-Zugriff (' + art + ').'));
          }
        }, fristMs);
      }

      offen[kennung] = eintrag;

      try {
        starten(kennung);
      } catch (e) {
        if (offen[kennung]) {
          if (eintrag.timer && loesche) loesche(eintrag.timer);
          delete offen[kennung];
        }
        ablehnen(new Error('Brücke hat den Aufruf abgelehnt: ' + e.message));
      }
    });
  }

  /**
   * Wird von Android aufgerufen.
   *   inhalt: JSON-Text, null oder "" (kein Stand vorhanden)
   *   fehler: Text oder null
   *
   * Unbekannte Kennungen werden still verworfen – eine verspätete
   * Antwort nach einer Zeitüberschreitung darf nichts umwerfen.
   */
  function antwort(kennung, inhalt, fehler) {
    var eintrag = offen[kennung];
    if (!eintrag) return false;

    if (eintrag.timer && loesche) loesche(eintrag.timer);
    delete offen[kennung];

    if (fehler) {
      var e = alsFehler(String(fehler));
      /* Fenster geschlossen oder Zugriff verweigert: eine Antwort des
         Menschen, keine Störung. app.js fragt daraufhin nach. */
      if (eintrag.art === 'anmelden' &&
          (e.grund === 'berechtigung' || /^Anmeldung abgebrochen/.test(e.message))) {
        e.abgebrochen = true;
      }
      eintrag.ablehnen(e);
      return true;
    }

    /* Nicht jede Antwort ist JSON. Ein Beleg kommt als Datei zurück,
       eine Kennung als nackte Zeichenkette, ein Token als Text – wer
       das alles durch JSON.parse schickt, scheitert an genau den
       Antworten, die in Ordnung sind. */
    if (JA_ODER_NEIN[eintrag.art]) {
      eintrag.aufloesen(true);
      return true;
    }

    if (ALS_TEXT[eintrag.art]) {
      eintrag.aufloesen(inhalt === null || inhalt === undefined || inhalt === ''
        ? null : String(inhalt));
      return true;
    }

    if (eintrag.art === 'belegHolen') {
      if (!inhalt) { eintrag.aufloesen(null); return true; }
      try {
        eintrag.aufloesen(alsDatei(String(inhalt)));
      } catch (e) {
        eintrag.ablehnen(new Error('Beleg aus Drive war unlesbar: ' + e.message));
      }
      return true;
    }

    if (inhalt === null || inhalt === undefined || inhalt === '') {
      eintrag.aufloesen(null);       // noch kein Stand in Drive
      return true;
    }

    try {
      var geparst = JSON.parse(inhalt);
      if (!geparst || typeof geparst !== 'object') {
        eintrag.ablehnen(new Error('Drive lieferte kein Objekt.'));
        return true;
      }
      eintrag.aufloesen(geparst);
    } catch (e) {
      /* Kein Rateversuch: eine kaputte Datei in Drive darf nicht als
         leerer Stand durchgehen, sonst überschreibt der nächste
         Upload sie endgültig. */
      eintrag.ablehnen(new Error('Inhalt aus Drive war kein gültiges JSON: ' + e.message));
    }
    return true;
  }

  function laden() {
    return anfrage('laden', function (kennung) { bruecke.driveLaden(kennung); });
  }

  function sichern(objekt) {
    var text;
    try {
      text = JSON.stringify(objekt);
    } catch (e) {
      return Promise.reject(new Error('Daten ließen sich nicht in JSON umwandeln: ' + e.message));
    }
    return anfrage('sichern', function (kennung) { bruecke.driveSichern(kennung, text); });
  }

  function anmelden() {
    if (!bruecke || typeof bruecke.driveAnmelden !== 'function') {
      return Promise.reject(new Error('Die Brücke bietet keine Anmeldung an.'));
    }
    /* Wer sich anmeldet, hat geantwortet – egal über welchen Knopf. */
    startfrageErledigt();
    return anfrage('anmelden', function (kennung) { bruecke.driveAnmelden(kennung); },
      ANMELDE_TIMEOUT_MS);
  }

  /** Synchron, weil Android das ohne Netzzugriff beantworten kann. */
  function status() {
    if (!bruecke || typeof bruecke.driveStatus !== 'function') {
      return { angemeldet: false, konto: null, fehler: 'Keine Brücke vorhanden.', bruecke: false };
    }
    if (startfrageOffen()) return { angemeldet: false, konto: null, fehler: null, bruecke: true };
    try {
      var roh = bruecke.driveStatus();
      var z = typeof roh === 'string' ? JSON.parse(roh) : roh;
      return {
        angemeldet: !!(z && z.angemeldet),
        konto: (z && z.konto) || null,
        fehler: (z && z.fehler) || null,
        bruecke: true
      };
    } catch (e) {
      return { angemeldet: false, konto: null, fehler: 'Status unlesbar: ' + e.message, bruecke: true };
    }
  }

  function offeneAnfragen() {
    return Object.keys(offen).length;
  }

  /** Bricht alles Offene ab, etwa beim Abmelden. */
  function abbrechen(grund) {
    Object.keys(offen).forEach(function (k) {
      var e = offen[k];
      if (e.timer && loesche) loesche(e.timer);
      delete offen[k];
      e.ablehnen(new Error(grund || 'Abgebrochen.'));
    });
  }

  /**
   * Meldet das Konto ab – sofern die Brücke das kann.
   *
   * Kann sie es nicht, scheitert der Aufruf mit einer Begründung,
   * die man anzeigen kann. Ein Abmelden, das aussieht, als hätte es
   * geklappt, wäre schlimmer: Man glaubt, man sei abgemeldet.
   */
  function abmelden() {
    if (!bruecke || typeof bruecke.driveAbmelden !== 'function') {
      return Promise.reject(new Error(
        'Diese App-Version kann das Konto nicht abmelden. Das geht in den ' +
        'Google-Einstellungen des Geräts.'));
    }
    return anfrage('abmelden', function (kennung) { bruecke.driveAbmelden(kennung); });
  }

  function kann(name) {
    return !!(bruecke && typeof bruecke[name] === 'function');
  }

  return {
    laden: laden,
    sichern: sichern,
    anmelden: anmelden,
    abmelden: abmelden,
    kannAbmelden: function () { return kann('driveAbmelden'); },
    startfrageOffen: startfrageOffen,
    startfrageErledigt: startfrageErledigt,

    /* Was diese Brücke beherrscht. Die Oberfläche fragt danach,
       statt zu raten – eine ältere App auf demselben Server darf
       nicht an einem Knopf scheitern, den sie nicht bedienen kann. */
    kann: kann,

    jetztSichern: function () {
      if (!kann('driveJetztSichern')) {
        return Promise.reject(new Error('Diese App-Version kann nicht auf Zuruf sichern.'));
      }
      return anfrage('jetztSichern', function (kennung) {
        bruecke.driveJetztSichern(kennung);
      });
    },

    angemeldetAls: function () {
      if (!kann('driveAngemeldetAls') || startfrageOffen()) return null;
      try { return bruecke.driveAngemeldetAls() || null; } catch (e) { return null; }
    },

    /* Das Token für die KI-Anfragen. Die native Seite schreibt es
       üblicherweise selbst in den sessionStorage; der Rückweg hier
       ist für Brücken, die es stattdessen zurückmelden. */
    tokenLesen: function () {
      if (!kann('driveTokenHolen')) return null;
      try {
        var w = (typeof window !== 'undefined') ? window : null;
        var s = w && w.sessionStorage;
        return (s && s.getItem('homeiq_token')) || null;
      } catch (e) { return null; }
    },

    /* Die Belege. Der Vertrag im Kopf dieser Datei nennt sie seit
       jeher, angeboten wurden sie bisher nicht – im WebView blieb
       `plattform().belege` damit falsch, und kein Beleg ging je nach
       Drive. Fehlen sie der Brücke, fehlen sie auch hier, und die
       Oberfläche sagt es, statt es zu versuchen. */
    belegListe: !kann('driveBelegListe') ? undefined : function () {
      return anfrage('belegListe', function (kennung) {
        bruecke.driveBelegListe(kennung);
      }).then(function (liste) { return liste || []; });
    },

    /* Umbenennen kann nur eine App-Fassung, deren Brücke es
       anbietet. Fehlt sie, gibt es die Funktion hier gar nicht -
       der Abgleich fragt danach und überspringt es dann still.
       Ein falscher Dateiname in Drive ist ein Schönheitsfehler,
       kein Grund, einen Abgleich scheitern zu lassen. */
    belegUmbenennen: !kann('driveBelegUmbenennen') ? undefined : function (driveId, name) {
      return anfrage('belegUmbenennen', function (kennung) {
        bruecke.driveBelegUmbenennen(kennung, String(driveId), String(name));
      }).then(function () { return true; });
    },

    belegSichern: function (belegId, inhalt, angaben) {
      if (!kann('driveBelegSichern')) {
        return Promise.reject(new Error('Diese App-Version kann keine Belege sichern.'));
      }
      var a = angaben || {};
      var mime = a.mime || (inhalt && inhalt.type) || 'application/octet-stream';
      var name = a.dateiname || String(belegId);
      return alsBase64(inhalt).then(function (base64) {
        return anfrage('belegSichern', function (kennung) {
          bruecke.driveBelegSichern(kennung, String(belegId), base64, mime, name);
        });
      });
    },

    belegHolen: function (driveId) {
      if (!kann('driveBelegHolen')) {
        return Promise.reject(new Error('Diese App-Version kann keine Belege holen.'));
      }
      return anfrage('belegHolen', function (kennung) {
        bruecke.driveBelegHolen(kennung, String(driveId));
      });
    },

    belegEntfernen: function (driveId) {
      if (!kann('driveBelegEntfernen')) {
        return Promise.reject(new Error('Diese App-Version kann keine Belege entfernen.'));
      }
      return anfrage('belegEntfernen', function (kennung) {
        bruecke.driveBelegEntfernen(kennung, String(driveId));
      });
    },

    /**
     * Zeigt einen Beleg im Betrachter des Geräts.
     *
     * Die WebView hat kein zweites Fenster und kann eine
     * blob:-Adresse an keine andere App weiterreichen. Also die
     * Datei hinüber, und Android macht den Rest.
     */
    belegOeffnen: !kann('belegOeffnen') ? undefined : function (inhalt, mime, name) {
      var art = mime || (inhalt && inhalt.type) || '';
      return alsBase64(inhalt).then(function (base64) {
        return anfrage('belegOeffnen', function (kennung) {
          bruecke.belegOeffnen(kennung, base64, art, String(name || ''));
        });
      });
    },

    /**
     * Zeigt einen Beleg aus Drive, ohne ihn durch die Seite zu
     * schicken.
     *
     * Der Umweg über `belegHolen` macht aus der Datei einen
     * Base64-Text, schiebt ihn in die Seite, dort wird er wieder zu
     * Bytes und geht als Blob zurück nach Java. Beim 8,6-MB-Handbuch
     * sind das 11,5 MB Text und mehrere Kopien im Speicher - für
     * etwas, das am Ende ohnehin nur beim Betrachter des Geräts
     * landet.
     *
     * Lokal abgelegt wird dabei nichts. Wer den Beleg auch ohne Netz
     * haben will, bekommt ihn beim Abgleich.
     */
    belegAusDriveOeffnen: !kann('belegAusDriveOeffnen') ? undefined
      : function (driveId, mime, name) {
        return anfrage('belegAusDriveOeffnen', function (kennung) {
          bruecke.belegAusDriveOeffnen(kennung, String(driveId || ''),
            String(mime || ''), String(name || ''));
        });
      },

    /**
     * Legt eine Datei dort ab, wo der Mensch sie haben will.
     *
     * Eine WebView kennt keine Downloads: Der Klick auf einen
     * Verweis mit `download` verpufft, ohne Fehler. Also bekommt die
     * App die Datei in Stücken und öffnet "Speichern unter".
     *
     * Braucht kein Konto und kein Pro. Fehlt es der Brücke, fehlt es
     * hier, und das Menü sagt es.
     */
    dateiSpeichern: !(kann('dateiTeil') && kann('dateiSpeichern')) ? undefined
      : function (bytes, name) {
        function teil(ab) {
          return alsBase64(new Blob([bytes.subarray(ab, ab + DATEI_STUECK)])).then(function (b64) {
            if (bruecke.dateiTeil(b64, ab === 0) !== true) {
              throw new Error('Auf dem Gerät ist nicht genug Platz für die Sicherung.');
            }
            var weiter = ab + DATEI_STUECK;
            return weiter < bytes.length ? teil(weiter) : null;
          });
        }
        return teil(0).then(function () {
          return anfrage('dateiSpeichern', function (kennung) {
            bruecke.dateiSpeichern(kennung, String(name), bytes.length);
          }, ABLAGE_TIMEOUT_MS);
        });
      },

    /**
     * Lässt eine Datei wählen und holt sie in Stücken: { name, bytes }.
     *
     * Nicht über das Dateifeld der WebView. Dort kam am 31.12.2026
     * eine einwandfreie Sicherung von 20 MB leer an, ohne Fehler. Hier
     * nennt die App die Größe, und fehlt ein Stück, fällt es auf.
     */
    dateiLaden: !(kann('dateiWaehlen') && kann('dateiLesen')) ? undefined : function () {
      return anfrage('dateiLaden', function (kennung) {
        bruecke.dateiWaehlen(kennung);
      }, ABLAGE_TIMEOUT_MS).then(function (d) {
        var groesse = Number(d && d.groesse) || 0;
        var bytes = new Uint8Array(groesse);
        for (var ab = 0; ab < groesse;) {
          var b64 = bruecke.dateiLesen(ab, DATEI_STUECK);
          var roh = b64 ? atob(b64) : '';
          if (!roh.length || ab + roh.length > groesse) {
            throw new Error('Die Datei kam unvollständig an.');
          }
          for (var i = 0; i < roh.length; i++) bytes[ab + i] = roh.charCodeAt(i);
          ab += roh.length;
        }
        return { name: String((d && d.name) || ''), bytes: bytes };
      });
    },

    /**
     * Gibt der App die Terminliste. Ohne Rückfrage und ohne
     * Antwort: Die App plant daraufhin ihre Weckzeiten, und ob das
     * geklappt hat, ändert für die Seite nichts – sie kann es
     * weder reparieren noch anzeigen.
     */
    erinnerungenSetzen: !kann('erinnerungenSetzen') ? undefined : function (liste) {
      try {
        bruecke.erinnerungenSetzen(JSON.stringify(liste || []));
      } catch (e) {
        if (typeof console !== 'undefined' && console.warn) {
          console.warn('Erinnerungen an die App:', e);
        }
      }
    },

    tokenHolen: function () {
      if (!kann('driveTokenHolen')) return Promise.resolve(null);
      return anfrage('tokenHolen', function (kennung) {
        bruecke.driveTokenHolen(kennung);
      });
    },
    status: status,
    antwort: antwort,
    vorhanden: vorhanden,
    offeneAnfragen: offeneAnfragen,
    abbrechen: abbrechen
  };
}

/** Hängt den Adapter dorthin, wo Android ihn erwartet. */
function registriereGlobal(adapter, ziel) {
  var w = ziel || (typeof window !== 'undefined' ? window : null);
  if (!w) return false;
  w.HomeIQ = w.HomeIQ || {};
  w.HomeIQ.driveAntwort = function (kennung, inhalt, fehler) {
    return adapter.antwort(kennung, inhalt, fehler);
  };
  return true;
}

var DriveAdapter = {
  VORGABE_TIMEOUT_MS: VORGABE_TIMEOUT_MS,
  erzeuge: erzeugeDrive,
  registriereGlobal: registriereGlobal
};

if (typeof module !== 'undefined' && module.exports) module.exports = DriveAdapter;
if (typeof window !== 'undefined') window.DriveAdapter = DriveAdapter;
