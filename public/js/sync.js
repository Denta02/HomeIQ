/**
 * HomeIQ – Abgleich mit Drive
 * ------------------------------------------------------------------
 * Regel: Beim Start wird geladen, bei jeder Änderung wird geschrieben –
 * lokal UND in Drive.
 *
 * Reihenfolge ist dabei nicht beliebig:
 *
 *   1. localStorage zuerst. Das geht sofort und kann nicht am Netz
 *      scheitern. Der lokale Stand darf nie hinter dem Drive-Stand
 *      liegen.
 *   2. Drive danach, gebündelt. Zehn Tastendrücke sind eine Änderung,
 *      nicht zehn Uploads. Da immer das ganze Objekt geschrieben wird,
 *      ist nur der letzte Stand interessant – die Warteschlange fällt
 *      auf genau einen Eintrag zusammen.
 *
 * Schlägt Drive fehl, bleibt ein Vermerk "offen" im localStorage
 * stehen. Der überlebt einen Neustart und sorgt dafür, dass beim
 * nächsten Start der lokale Stand NICHT vom älteren Drive-Stand
 * überschrieben wird.
 *
 * Der Speicher arbeitet mit Promises. Wichtig dabei: Der Drive-Upload
 * wird eingeplant, BEVOR auf den lokalen Schreibvorgang gewartet wird.
 * Sonst hinge die Bündelung an einer Mikrotask-Reihenfolge, und eine
 * Änderung kurz vor dem Schließen der App käme nicht mehr durch.
 * Die Reihenfolge „lokal führt" bleibt davon unberührt: der lokale
 * Schreibvorgang ist angestoßen, bevor Drive überhaupt geplant wird.
 *
 * Beim Umschalten wird der überschriebene Stand als Sicherung
 * aufbewahrt und lässt sich zurückholen. Eine Entscheidung zwischen
 * zwei Ständen trifft man selten in voller Kenntnis – ohne
 * Rückholmöglichkeit ist ein Fehlgriff endgültig.
 *
 * Der Abgleich lässt sich abschalten. Dann wird nur noch lokal
 * geschrieben. Beim Wiedereinschalten wird NICHT automatisch
 * zusammengeführt: während der Pause können beide Seiten auseinander
 * gelaufen sein, und welche gelten soll, kann nur der Mensch wissen.
 * `einschalten()` liefert deshalb beide Stände zur Auswahl, und erst
 * `entscheidung()` schreibt.
 *
 * Der Schalter wird lokal gemerkt und nicht nach Drive übertragen –
 * er gehört zu diesem Gerät.
 *
 * Alles Zeitabhängige wird hereingereicht, damit sich das Modul ohne
 * echte Uhr und ohne Netz testen lässt.
 */

'use strict';

var VORGABE = {
  verzoegerungMs: 1500,   // Bündelung schneller Änderungen
  maxWarteMs: 10000,      // spätestens danach wird geschrieben
  versuche: 3,            // Wiederholungen je Schreibvorgang
  backoffMs: 2000         // Wartezeit vor der Wiederholung, verdoppelt sich
};

/**
 * drive muss zwei Funktionen anbieten, beide mit Promise:
 *   laden()        -> Objekt oder null
 *   sichern(obj)   -> beliebig, wirft bei Fehler
 */
function erzeugeSync(optionen) {
  var o = optionen || {};
  var speicher = o.speicher;
  var drive = o.drive || null;
  var name = o.name || 'objekt';
  var zusammenfuehren = o.zusammenfuehren;

  var verzoegerungMs = Number.isInteger(o.verzoegerungMs) ? o.verzoegerungMs : VORGABE.verzoegerungMs;
  var maxWarteMs = Number.isInteger(o.maxWarteMs) ? o.maxWarteMs : VORGABE.maxWarteMs;
  var maxVersuche = Number.isInteger(o.versuche) ? o.versuche : VORGABE.versuche;
  var backoffMs = Number.isInteger(o.backoffMs) ? o.backoffMs : VORGABE.backoffMs;

  var setze = o.setTimeoutFn || (typeof setTimeout !== 'undefined' ? setTimeout : null);
  var loesche = o.clearTimeoutFn || (typeof clearTimeout !== 'undefined' ? clearTimeout : null);
  var jetzt = o.jetzt || function () { return Date.now(); };

  var aktiv = o.aktiv === false ? false : true;   // Abgleich eingeschaltet?
  var offenerStand = null;      // wartet auf Drive
  var timer = null;
  var ersteAenderungUm = 0;
  var laeuft = false;
  var horcher = [];

  var lage = {
    lokal: 'unbekannt',         // gespeichert | fehler
    drive: drive ? 'aktuell' : 'aus',  // aktuell | wartet | laeuft | fehler |
                                       // aus (keine Verbindung möglich) |
                                       // abgeschaltet (vom Nutzer)
    offenSeit: null,
    letzterFehler: null,
    letzterErfolg: null,
    letzteQuelle: null,
    /* Es fehlt die Anmeldung – kein Fehler, aber auch keine
       Einstellung. Ohne eigenes Merkmal sieht das aus wie
       "abgeschaltet", und niemand erfährt, dass ein Klick genügt. */
    anmeldungFehlt: false,
    /* Ein anderes Gerät war schneller. Kein Fehler, sondern
       Vorsicht: Es wurde nicht überschrieben. */
    fremderStand: false,
    versuch: 0
  };

  /**
   * Gehört der Abgleich zu Pro, und fehlt es?
   *
   * `darf` fragt nach und darf dafür warten, `gesperrt` sagt, was
   * schon bekannt ist. Beide kommen von app.js; fehlen sie, ist
   * alles offen und dieser Weg kostet nichts.
   *
   * Gesperrt heißt: Es geht nichts hinauf und nichts herunter. Es
   * wird nichts gelöscht, weder hier noch dort, und der Vermerk über
   * Ungesichertes bleibt stehen – kommt Pro zurück, führt der hiesige
   * Stand und wird zusammengeführt statt überschrieben.
   */
  function durchlass(ruf) {
    if (typeof o.darf !== 'function') return ruf();
    return Promise.resolve(o.darf()).then(function (ja) {
      if (ja) return ruf();
      var e = new Error('Die Drive-Sicherung gehört zu HomeIQ Pro.');
      e.proNoetig = true;
      throw e;
    });
  }

  function gesperrt() { return typeof o.gesperrt === 'function' && !!o.gesperrt(); }

  function melden() {
    var kopie = JSON.parse(JSON.stringify(lage));
    horcher.forEach(function (fn) {
      try { fn(kopie); } catch (e) { /* ein kaputter Horcher darf den Abgleich nicht stoppen */ }
    });
  }

  function abonnieren(fn) {
    if (typeof fn === 'function') horcher.push(fn);
    return function () { horcher = horcher.filter(function (h) { return h !== fn; }); };
  }

  /* ---------- Vermerk über offene Drive-Schreibvorgänge ---------- */

  function vermerkSetzen(offen) {
    return speicher.sichern(name + ':vermerk',
      { offen: !!offen, seit: offen ? new Date(jetzt()).toISOString() : null });
  }

  /* ---------- Sicherung des überschriebenen Standes ---------- */

  function sicherungAnlegen(quelle, objekt) {
    if (!objekt) return Promise.resolve();
    return speicher.sichern(name + ':sicherung', {
      zeit: new Date(jetzt()).toISOString(),
      quelle: quelle,                 // 'lokal' oder 'fern'
      stand: objekt.geaendert || null,
      daten: objekt
    });
  }

  function sicherungLesen() {
    return speicher.laden(name + ':sicherung', null).then(function (r) {
      var s = r.daten;
      return (s && s.daten) ? s : null;
    });
  }

  /**
   * Holt den gesicherten Stand zurück. Der jetzige wird dabei zur
   * neuen Sicherung – das Zurückholen lässt sich also umkehren.
   */
  function sicherungWiederherstellen() {
    return Promise.all([sicherungLesen(), speicher.laden(name, null)])
      .then(function (beides) {
        var sicherung = beides[0];
        var jetziger = beides[1].daten;
        if (!sicherung) return { erfolg: false, fehler: 'Es liegt keine Sicherung vor.' };

        var zurueck = sicherung.daten;
        /* Neuer Zeitstempel, sonst verliert der zurückgeholte Stand
           beim nächsten Abgleich gegen Drive. */
        zurueck.geaendert = new Date(jetzt()).toISOString();

        return sicherungAnlegen(jetziger ? 'lokal' : 'fern', jetziger)
          .then(function () { return speicher.sichern(name, zurueck); })
          .then(function () {
            if (drive && aktiv) {
              offenerStand = zurueck;
              vermerkSetzen(true);
              lage.drive = 'wartet';
              planen(true);
              melden();
            }
            return { erfolg: true, daten: zurueck, quelle: sicherung.quelle, zeit: sicherung.zeit };
          });
      });
  }

  function schalterSetzen(wert) {
    return speicher.sichern(name + ':abgleich', { aktiv: !!wert });
  }

  function schalterLesen() {
    return speicher.laden(name + ':abgleich', { aktiv: true })
      .then(function (r) { return !(r.daten && r.daten.aktiv === false); });
  }

  function vermerkLesen() {
    return speicher.laden(name + ':vermerk', { offen: false, seit: null })
      .then(function (r) { return r.daten || { offen: false, seit: null }; });
  }

  /* ---------- Start ---------- */

  /**
   * Lädt lokal und aus Drive und führt zusammen.
   *
   * Der entscheidende Fall: Steht ein offener Vermerk, war der lokale
   * Stand beim letzten Beenden noch nicht in Drive. Dann darf Drive
   * nicht führen, auch wenn es dort einen Zeitstempel gibt.
   */
  function beimStart(vorgabeDaten) {
    return Promise.all([
      speicher.laden(name, vorgabeDaten || null),
      vermerkLesen(),
      schalterLesen()
    ]).then(function (alles) {
      aktiv = alles[2];
      return starten(alles[0], alles[1]);
    });
  }

  function starten(lokalErgebnis, vermerk) {
    var lokal = lokalErgebnis.daten;

    lage.lokal = lokalErgebnis.fehler ? 'fehler' : 'gespeichert';
    if (lokalErgebnis.fehler) lage.letzterFehler = lokalErgebnis.fehler;

    /* Abgeschaltet: gar nicht erst nach Drive greifen. */
    if (drive && !aktiv) {
      lage.drive = 'abgeschaltet';
      lage.offenSeit = vermerk.offen ? vermerk.seit : null;
      melden();
      return {
        daten: lokal, quelle: 'nur lokal (Abgleich abgeschaltet)', konflikte: [],
        defekt: lokalErgebnis.defekt, offenerVermerk: vermerk.offen, aktuell: null
      };
    }

    if (!drive) {
      lage.drive = 'aus';
      melden();
      return {
        daten: lokal, quelle: 'nur lokal', konflikte: [],
        defekt: lokalErgebnis.defekt, offenerVermerk: vermerk.offen
      };
    }

    /* Nur der Drive-Zugriff darf hier als "nicht erreichbar" gelten.
       Ein Fehler beim lokalen Speichern ist etwas anderes und wird
       deshalb ausdrücklich außerhalb dieses Fangnetzes behandelt. */
    return Promise.resolve()
      .then(function () {
        return durchlass(function () { return mitLimit(drive.laden(), LIMIT_LESEN_MS, 'Drive'); });
      })
      .then(
        function (fern) { return { fern: fern, fehler: null }; },
        function (e) { return { fern: null, fehler: e }; }
      )
      .then(function (ergebnis) {
        if (ergebnis.fehler && ergebnis.fehler.proNoetig) {
          lage.drive = 'pro';
          lage.letzterFehler = null;
          lage.offenSeit = vermerk.offen ? vermerk.seit : null;
          melden();
          return {
            daten: lokal, quelle: 'nur lokal (Abgleich gehört zu Pro)', konflikte: [],
            defekt: lokalErgebnis.defekt, offenerVermerk: vermerk.offen
          };
        }

        if (ergebnis.fehler) {
          /* Nicht angemeldet ist kein Ausfall. Beim Start versucht
             die App still ein Token zu bekommen; dass Google ohne
             Dialog keines hergibt, ist für jeden der Normalfall,
             der sich hier nie angemeldet hat. Ein roter Kasten
             beim Öffnen der Seite wäre dafür die falsche Antwort –
             es ist nichts kaputt, es fehlt nur die Anmeldung. */
          if (ergebnis.fehler.nichtAngemeldet) {
            lage.drive = 'abgeschaltet';
            lage.letzterFehler = null;
            /* Nicht stumm bleiben. "abgeschaltet" sieht aus wie eine
               Einstellung; hier ist es aber ein Hindernis, das sich
               mit einem Klick beheben lässt. Wer das nicht erfährt,
               wartet auf einen Abgleich, der nie kommt. */
            lage.anmeldungFehlt = true;
            melden();
            return {
              daten: lokal, quelle: 'nur lokal (nicht angemeldet)', konflikte: [],
              defekt: lokalErgebnis.defekt, offenerVermerk: vermerk.offen
            };
          }

          lage.drive = 'fehler';
          lage.letzterFehler = 'Drive beim Start nicht erreichbar: ' + ergebnis.fehler.message;
          melden();
          return {
            daten: lokal, quelle: 'nur lokal (Drive nicht erreichbar)', konflikte: [],
            defekt: lokalErgebnis.defekt, offenerVermerk: vermerk.offen
          };
        }

        var fern = ergebnis.fern;

        /* Derselbe Schutz beim Start. Ohne ihn führt die nächste
           Änderung den unlesbaren Stand mit dem hiesigen zusammen
           und lädt das Ergebnis hoch – die fremde Datei wäre dann
           endgültig weg. */
        if (fern && !brauchbarerFern(fern)) {
          lage.drive = 'fehler';
          lage.letzterFehler = FERN_UNLESBAR;
          melden();
          return {
            daten: lokal, quelle: 'nur lokal (Drive unlesbar)', konflikte: [],
            defekt: lokalErgebnis.defekt, offenerVermerk: vermerk.offen
          };
        }

        var z = zusammenfuehren(lokal, fern);

        /* Ein leeres Gerät führt nie.
           -------------------------------------------------------
           `zusammenfuehren` entscheidet nach Zeitstempel, und darin
           liegt eine Falle, die am 25.12.2026 dreimal zugeschnappt
           hat: Eine frisch installierte App denkt sich beim Start
           ein leeres "Mein Zuhause" aus - mit dem Zeitstempel von
           eben. Gegen sieben Geräte von vor einer Stunde gewinnt
           dieses Nichts jeden Vergleich. Der Mensch meldet sich an,
           alles klappt, und er sieht eine leere App; beim nächsten
           Schreiben ist auch Drive leer.

           Beim Einschalten gilt die Regel längst ("eine Seite ist
           leer, die volle gewinnt"), beim Start fehlte sie.
           VehicleIQ hält es ebenso: Dort gewinnt ein Gerät nur mit
           `lokal > 0`, also wenn es selbst schon etwas gespeichert
           hat. Ein Gerät muss sich das Überschreiben verdienen.

           Wer absichtlich alles löscht, ist davon nicht betroffen:
           Diese Änderung geht sofort nach Drive, dann sind beide
           Seiten leer. Leer gegen voll heißt immer: Hier fehlt
           etwas, dort nicht. */
        if (fern && istLeer(lokal) && !istLeer(fern)) {
          z = { objekt: fern, quelle: 'fern (hier war nichts)', konflikte: [] };
        }

        /* Wer nichts Eigenes offen hat, bekommt die neuere Seite
           ganz - auch das, was dort fehlt.
           -------------------------------------------------------
           `zusammenfuehren` vereinigt Haushalte und Geräte nach
           Kennung. Das ist richtig, wenn zwei Geräte unabhängig
           gearbeitet haben: Niemand verliert etwas. Es ist falsch,
           wenn nur eine Seite gearbeitet hat - denn eine
           Vereinigung kann nichts löschen. Was auf dem anderen
           Gerät gelöscht wurde, kommt von hier zurück, und zwar
           für immer.

           Am 26.12.2026 war das der Haushalt "Test": in der
           Webfassung um 18:43 gelöscht, auf dem Telefon um 18:44
           abgeglichen, und er stand weiter da. Der Abgleich hatte
           sogar "fern führend" gemeldet - er hat die richtige
           Seite gewählt und trotzdem das Falsche getan.

           `vermerk.offen` sagt, ob dieses Gerät etwas hat, das
           Drive noch nie gesehen hat. Steht dort nichts, ist der
           lokale Stand nichts weiter als eine ältere Abschrift von
           Drive - und eine ältere Abschrift hat nichts zu
           verteidigen.

           Nur in diese Richtung. Umgekehrt - lokal neuer, nichts
           offen - wird nicht ganz übernommen: Dass die Uhr hier
           vorgeht, heißt nicht, dass Drive nichts zu sagen hätte.
           Dann bleibt es bei der Vereinigung, die nichts wegwirft. */
        if (fern && lokal && !vermerk.offen
            && zeit(fern.geaendert) > zeit(lokal.geaendert)) {
          z = { objekt: fern, quelle: 'fern (ganz übernommen)', konflikte: [] };
        }

        if (vermerk.offen && lokal) {
          /* Lokale Änderungen haben Drive nie erreicht. Die
             Zusammenführung bleibt, aber lokal gibt bei Gleichstand
             den Ausschlag, und es wird sofort nachgeschrieben. */
          z.quelle = 'lokal führend (offener Stand)';
          offenerStand = z.objekt;
          planen(true);
        }

        lage.drive = vermerk.offen ? 'wartet' : 'aktuell';
        lage.offenSeit = vermerk.offen ? vermerk.seit : null;

        /* Ein gelungener Abgleich ist ein gelungener Abgleich, auch
           wenn dabei nichts hochzuladen war.
           -------------------------------------------------------
           `letzterErfolg` wurde bisher nur in `schreiben()` gesetzt.
           Ein Gerät, das immer nur liest, stand deshalb für immer
           auf "Noch nicht abgeglichen" - obwohl es jedes Mal
           sauber mit Drive gesprochen hatte. Am 26.12.2026 hat
           dieser Satz eine Stunde Fehlersuche an der falschen
           Stelle gekostet: Er sagte, es sei nie etwas gelaufen, und
           gemeint war, es sei nie etwas geschrieben worden.

           `letzteQuelle` hält fest, was dabei herauskam - damit die
           Oberfläche nicht nur "wann", sondern auch "was" sagen
           kann. */
        lage.letzterErfolg = new Date(jetzt()).toISOString();
        lage.letzteQuelle = z.quelle || null;
        lage.letzterFehler = null;
        melden();

        /* Zwischen dem Lesen am Anfang und diesem Schreiben liegt
           der Weg zu Drive und zurück – Sekunden, in denen jemand
           etwas eingetippt haben kann. Steht lokal inzwischen ein
           anderer Stand, wird noch einmal zusammengeführt, statt
           ihn zu überschreiben. VehicleIQ prüft an derselben
           Stelle; dort heißt es "Gerät gewinnt". */
        return (z.objekt ? nochEinmalPruefen(z, lokal) : Promise.resolve(z))
          .then(function (zz) {
            z = zz;
            return z.objekt ? speicher.sichern(name, z.objekt)
                            : Promise.resolve({ erfolg: true });
          })
          .then(function (r) {
            if (r && r.erfolg === false) {
              lage.lokal = 'fehler';
              lage.letzterFehler = r.fehler;
              melden();
            }
            return antwortAufbauen(z, lokalErgebnis, vermerk);
          });
      });
  }

  /**
   * Hat sich lokal etwas geändert, während Drive geantwortet hat?
   *
   * Dann noch einmal zusammenführen. Der frisch getippte Stand ist
   * der jüngste und darf nicht verlorengehen, nur weil der Weg zu
   * Drive ein paar Sekunden gedauert hat.
   */
  function nochEinmalPruefen(z, vorher) {
    return speicher.laden(name, null).then(function (r) {
      var jetztLokal = r && r.daten;
      if (!jetztLokal || !vorher) return z;
      if (zeit(jetztLokal.geaendert) <= zeit(vorher.geaendert)) return z;

      var neu = zusammenfuehren(jetztLokal, z.objekt);
      neu.quelle = z.quelle + ' (inzwischen lokal geändert)';
      neu.konflikte = (z.konflikte || []).concat(neu.konflikte || []);
      /* Was eben zusammengeführt wurde, ist in Drive noch nicht
         vollständig. Also nachschreiben. */
      offenerStand = neu.objekt;
      planen(true);
      return neu;
    }, function () { return z; });
  }

  function antwortAufbauen(z, lokalErgebnis, vermerk) {
    return {
      daten: z.objekt, quelle: z.quelle, konflikte: z.konflikte,
      defekt: lokalErgebnis.defekt, offenerVermerk: vermerk.offen,
      /* true, wenn beide Seiten übereinstimmten; false, wenn eine Seite
         nachgezogen werden musste. */
      aktuell: z.konflikte.length === 0 && z.quelle !== 'nur fern'
    };
  }

  /* ---------- Änderung ---------- */

  /**
   * Jede Änderung geht hier durch. Lokal wird sofort geschrieben,
   * Drive gebündelt.
   */
  /**
   * `o.zeitBehalten`: Buchhaltung, die die Uhr nicht vorstellt.
   *
   * Der Belegabgleich trägt Drive-Kennungen in den Datensatz ein.
   * Das ist eine Änderung an der Datei, aber keine am Inhalt - und
   * bisher setzte sie trotzdem `geaendert` auf jetzt.
   *
   * Die Folge war, dass ein Telefon nach jedem Start neuer aussah
   * als alle anderen. Am 26.12.2026 hieß es deshalb um 18:44
   * "lokal führend", obwohl eine Stunde zuvor in der Webfassung
   * gearbeitet worden war. Ein Gerät, das nur nachträgt, darf
   * nicht gewinnen.
   *
   * Und ein Platzhalter bleibt einer: Wer nur Kennungen nachträgt,
   * hat noch keinen Haushalt angelegt.
   */
  function aenderung(daten, o) {
    if (!daten) {
      return Promise.resolve({ erfolg: false, fehler: 'Keine Daten übergeben.' });
    }

    var technisch = !!(o && o.zeitBehalten);

    if (!technisch) {
      daten.geaendert = new Date(jetzt()).toISOString();
      /* Hier war ein Mensch am Werk: Ab jetzt ist es ein Datenstand
         und kein Platzhalter mehr. */
      platzhalter = false;
    } else if (!daten.geaendert) {
      /* Ohne jeden Zeitstempel wäre der Stand nirgends einzuordnen. */
      daten.geaendert = new Date(jetzt()).toISOString();
    }

    /* Der lokale Schreibvorgang ist hiermit angestoßen. Auf sein
       Ergebnis wird erst unten gewartet – die Drive-Planung darf
       nicht an einer Mikrotask hängen. */
    var versprechen = speicher.sichern(name, daten);

    if (drive && aktiv) {
      offenerStand = daten;
      vermerkSetzen(true);
      if (!ersteAenderungUm) ersteAenderungUm = jetzt();
      if (!lage.offenSeit) lage.offenSeit = daten.geaendert;
      if (gesperrt()) {
        lage.drive = 'pro';
      } else {
        lage.drive = 'wartet';
        planen(false);
      }
    } else if (drive && !aktiv) {
      lage.drive = 'abgeschaltet';
    }

    melden();

    return versprechen.then(function (r) {
      lage.lokal = r.erfolg ? 'gespeichert' : 'fehler';
      if (!r.erfolg) lage.letzterFehler = r.fehler;
      melden();
      return r;
    });
  }

  function planen(sofort) {
    if (!setze) return;
    if (timer) { loesche(timer); timer = null; }

    var wartetSchon = ersteAenderungUm ? jetzt() - ersteAenderungUm : 0;
    var verzoegerung = sofort || wartetSchon >= maxWarteMs ? 0 : verzoegerungMs;

    timer = setze(function faellig() {
      timer = null;
      /* Ein Beleg ist unterwegs: Die Daten warten auf ihn, damit seine
         Kennung gleich mitgeht. Aber nicht endlos. */
      var rest = gehalten ? MAX_HALTEN_MS - (jetzt() - gehaltenSeit) : 0;
      if (rest > 0) { timer = setze(faellig, rest); return; }
      schreiben(1);
    }, verzoegerung);
  }

  /**
   * Hält den geplanten Upload an, solange ein Beleg hochgeht.
   *
   * Sonst gehen die Daten zuerst hinauf, noch mit dem Vermerk "Beleg
   * liegt nur auf diesem Gerät" und ohne seine Kennung. Beides wird
   * danach nur technisch nachgetragen, also ohne neuen Zeitstempel, und
   * einen gleich alten Stand schickt niemand ein zweites Mal.
   *
   * Lokal gespeichert ist längst. Wer die Seite verlässt oder "Jetzt
   * sichern" drückt, wartet hier nicht (`sofortSchreiben`).
   *
   * Gibt die Funktion zurück, die wieder freigibt.
   */
  var MAX_HALTEN_MS = 30000;
  var gehalten = 0, gehaltenSeit = 0;

  function anhalten() {
    if (!gehalten) gehaltenSeit = jetzt();
    gehalten++;
    var frei = false;
    return function () {
      if (frei) return;
      frei = true;
      gehalten--;
      if (!gehalten && offenerStand && aktiv) planen(false);
    };
  }

  /**
   * Ein Stand, den kein Mensch angelegt hat, geht nirgendwohin.
   *
   * Beim ersten Start denkt sich die App ein leeres "Mein Zuhause"
   * aus, damit es etwas gibt, woran man anlegen kann. Das ist ein
   * Platzhalter und kein Datenstand - er darf lokal liegen, aber
   * nie nach Drive.
   *
   * Am 25.12.2026 ist genau das trotzdem passiert, über einen Weg,
   * an den niemand gedacht hatte: Die Kontoauswahl von Google ist
   * eine eigene Activity. Sie zu öffnen heißt, dass die App in den
   * Hintergrund geht, und das ruft `sofortSchreiben()` auf. Der
   * Platzhalter ging also in dem Augenblick nach Drive, in dem die
   * Anmeldung das Konto dafür besorgte - Sekunden bevor der
   * Abgleich dort nachgesehen hätte. Danach war Drive leer, und
   * der Abgleich fand nichts mehr, was er hätte übernehmen können.
   *
   * Deshalb hängt die Sperre hier unten am Schreiben und nicht bei
   * den Aufrufern: `aenderung`, `sofortSchreiben`, `nachholen`, der
   * Zeitgeber und der Wechsel in den Hintergrund führen alle
   * hierher. Eine Regel an fünf Stellen ist keine Regel.
   */
  var platzhalter = false;

  function platzhalterSetzen(an) {
    platzhalter = !!an;
    return platzhalter;
  }

  function schreiben(versuch) {
    if (laeuft || !offenerStand || !drive) return Promise.resolve();

    if (platzhalter) {
      offenerStand = null;
      return Promise.resolve();
    }

    /* Das zweite Netz unter derselben Stelle. Was hier hochgeht,
       ersetzt den Stand aller anderen Geräte – also wird vorher
       geprüft, dass es überhaupt einer ist. Der offene Stand wird
       dabei verworfen, nicht aufgehoben: Ein Wert, der die Prüfung
       nicht besteht, besteht sie auch beim nächsten Versuch nicht,
       und eine Warteschlange, die sich nie leert, blockiert jede
       spätere echte Änderung. */
    if (istHuelle(offenerStand)) {
      if (typeof console !== 'undefined' && console.warn) {
        console.warn('Sync: Die Hülle von laden() sollte nach Drive – verworfen.');
      }
      offenerStand = null;
      return Promise.resolve();
    }

    /* Vermerk und Stand bleiben, es geht nur nichts hinaus. */
    if (gesperrt()) {
      lage.drive = 'pro';
      melden();
      return Promise.resolve();
    }

    laeuft = true;
    lage.drive = 'laeuft';
    lage.versuch = versuch;
    melden();

    var stand = offenerStand;

    return Promise.resolve()
      .then(function () {
        return durchlass(function () {
          return mitLimit(drive.sichern(stand), LIMIT_SCHREIBEN_MS, 'Drive');
        });
      })
      .then(function () {
        laeuft = false;
        lage.versuch = 0;
        if (offenerStand === stand) {
          /* Zwischenzeitlich kam nichts Neues: alles ist draußen. */
          offenerStand = null;
          ersteAenderungUm = 0;
          vermerkSetzen(false);
          lage.drive = 'aktuell';
          lage.fremderStand = false;
          lage.anmeldungFehlt = false;
          lage.offenSeit = null;
          lage.letzterErfolg = new Date(jetzt()).toISOString();
          lage.letzterFehler = null;
        } else {
          /* Während des Uploads wurde weiter geändert. */
          lage.drive = 'wartet';
          planen(false);
        }
        melden();
      })
      .catch(function (e) {
        laeuft = false;

        if (e.proNoetig) {
          lage.drive = 'pro';
          lage.letzterFehler = null;
          lage.versuch = 0;
          melden();
          return;
        }

        /* Fehlt die Anmeldung, hilft kein Wiederholen: Dreimal mit
           wachsender Pause zu scheitern ändert nichts daran, dass
           niemand angemeldet ist. Der Vermerk bleibt stehen, der
           Stand ist also nicht verloren – er geht hoch, sobald
           sich jemand anmeldet. */
        if (e.nichtAngemeldet) {
          lage.drive = 'abgeschaltet';
          lage.letzterFehler = null;
          lage.anmeldungFehlt = true;
          lage.versuch = 0;
          melden();
          return;
        }

        /* Verlässt der Mensch gerade die Seite, hat der Browser die
           Anfrage abgebrochen. Das als Fehler zu vermerken hieße,
           ihn beim nächsten Start mit einem roten Kasten zu
           empfangen, obwohl nichts kaputt ist. Der Vermerk bleibt
           offen, der Stand geht beim nächsten Mal hoch. */
        if (e.netz && seiteGehtWeg) {
          lage.drive = 'wartet';
          lage.versuch = 0;
          melden();
          return;
        }

        /* "In Drive liegt etwas Neueres, ich habe nicht
           überschrieben" ist kein Fehler, sondern genau die
           Vorsicht, die wir wollen. Rot wäre das falsche Signal:
           Es ist nichts kaputt, es ist etwas verhindert worden.
           Der Vermerk bleibt offen; beim nächsten Abgleich
           entscheidet sich, welcher Stand gilt. */
        if (e.grund === 'neuer') {
          lage.drive = 'wartet';
          lage.letzterFehler = null;
          lage.fremderStand = true;
          lage.versuch = 0;
          melden();
          return;
        }

        lage.letzterFehler = 'Drive: ' + e.message;
        if (versuch < maxVersuche && setze) {
          lage.drive = 'wartet';
          melden();
          timer = setze(function () {
            timer = null;
            schreiben(versuch + 1);
          }, backoffMs * Math.pow(2, versuch - 1));
        } else {
          /* Aufgegeben. Der Vermerk bleibt stehen, damit der nächste
             Start den lokalen Stand nicht verliert. */
          lage.drive = 'fehler';
          lage.versuch = 0;
          melden();
        }
      });
  }

  /* ---------- Abgleich ein- und ausschalten ---------- */

  function istAktiv() { return aktiv; }

  /* ---------- Lebenszyklus der Seite ----------
     Ein Upload, den der Browser beim Neuladen abbricht, sieht
     genauso aus wie ein Verbindungsabbruch: fetch wirft, ohne
     Statuscode. Ob es ein Fehler war, weiß nur, wer weiß, ob
     gerade jemand die Seite verlässt. */

  var seiteGehtWeg = false;

  /** Die Seite wird verlassen. Ab jetzt ist ein Abbruch keiner. */
  function seiteVerlassen() { seiteGehtWeg = true; }

  /**
   * Offenen Stand nachholen.
   *
   * Gedacht für den Moment, in dem die Verbindung zurückkommt oder
   * der Mensch zum Tab zurückkehrt. Ohne offenen Vermerk passiert
   * nichts – der Aufruf ist also gefahrlos.
   */
  function nachholen() {
    if (!drive || !aktiv) return Promise.resolve(false);
    if (!offenerStand) return Promise.resolve(false);
    seiteGehtWeg = false;
    planen(true);
    return Promise.resolve(true);
  }

  /* Eigene kleine Hilfe statt Zugriff auf speicher.js – sonst hinge
     sync.js an dessen innerem Aufbau. */
  function zeit(wert) {
    if (typeof wert !== 'string' || !wert) return 0;
    var t = Date.parse(wert);
    return Number.isFinite(t) ? t : 0;
  }

  /**
   * Schaltet den Abgleich ab. Alles Wartende wird verworfen – es wäre
   * sonst ein Upload, den niemand mehr erwartet.
   *
   * Der Aufrufer muss vorher warnen; die Warnung steht in
   * `warnungAbschalten()`, damit Android und Web denselben Text zeigen.
   */
  function abschalten() {
    aktiv = false;
    if (timer) { loesche(timer); timer = null; }
    offenerStand = null;
    ersteAenderungUm = 0;
    lage.drive = 'abgeschaltet';
    /* Wer abschaltet, vermisst die Anmeldung nicht. */
    lage.anmeldungFehlt = false;
    lage.versuch = 0;
    melden();
    return schalterSetzen(false);
  }

  function warnungAbschalten() {
    return 'Ohne Abgleich bleiben Änderungen nur auf diesem Gerät. ' +
      'Sie sind dann nicht gesichert: Geht das Gerät verloren oder werden ' +
      'die App-Daten gelöscht, sind sie weg. Andere Geräte sehen sie nicht.';
  }

  /**
   * Bereitet das Wiedereinschalten vor. Schreibt noch nichts.
   *
   * Rückgabe:
   *   { entscheidungNoetig, lokal, fern, empfehlung, fehler }
   *
   * `lokal` und `fern` beschreiben den jeweiligen Stand, damit die
   * Oberfläche eine sinnvolle Frage stellen kann statt "A oder B?".
   */
  function einschalten() {
    if (!drive) {
      aktiv = true;
      return schalterSetzen(true).then(function () {
        lage.drive = 'aus';
        melden();
        return { entscheidungNoetig: false, fehler: null, quelle: 'keine Verbindung möglich' };
      });
    }

    return Promise.all([
      speicher.laden(name, null),
      Promise.resolve().then(function () {
        return durchlass(function () { return mitLimit(drive.laden(), LIMIT_LESEN_MS, 'Drive'); });
      })
        .then(function (f) { return { wert: f, fehler: null }; },
              function (e) { return { wert: null, fehler: e }; })
    ]).then(function (beides) {
      var lokal = beides[0].daten;
      var fern = beides[1].wert;

      if (beides[1].fehler && beides[1].fehler.proNoetig) {
        lage.drive = 'pro';
        melden();
        return { entscheidungNoetig: false, proNoetig: true, fehler: beides[1].fehler.message };
      }

      if (beides[1].fehler) {
        return { entscheidungNoetig: false, fehler:
          'Drive ist nicht erreichbar: ' + beides[1].fehler.message +
          ' Der Abgleich bleibt abgeschaltet.' };
      }

      /* Unlesbares aus Drive ist kein leeres Drive. Hier wird
         angehalten, nicht geraten: Weder wird übernommen noch
         überschrieben, und der Mensch erfährt, wo er nachsehen
         muss. */
      if (fern && !brauchbarerFern(fern)) {
        lage.drive = 'fehler';
        lage.letzterFehler = FERN_UNLESBAR;
        melden();
        return { entscheidungNoetig: false, fehler: FERN_UNLESBAR };
      }

      offeneWahl = { lokal: lokal, fern: fern };

      /* Kein Konflikt, wenn eine Seite leer ist oder beide gleich alt. */
      if (!fern) return anwenden('lokal', 'In Drive liegt noch nichts.');
      if (!lokal) return anwenden('fern', 'Lokal liegt noch nichts.');

      /* Enthält eine Seite kein einziges Gerät, gibt es nichts zu
         entscheiden: Die volle Seite gewinnt. Vorher wurde auch
         dann gefragt, und die leere Seite stand als Wahl daneben –
         das hat am 21.12.2026 sieben erfasste Geräte gekostet.
         Eine Frage, die man falsch beantworten kann, stellt man
         nur, wenn es wirklich etwas zu entscheiden gibt. */
      if (istLeer(fern) && !istLeer(lokal)) {
        return anwenden('lokal', 'In Drive steht kein Gerät.');
      }
      if (istLeer(lokal) && !istLeer(fern)) {
        return anwenden('fern', 'Auf diesem Gerät steht noch nichts.');
      }

      /* Auf beiden Seiten kein einziges Gerät. Dann ist die Frage
         "welcher Stand gilt?" eine Frage nach dem Unterschied
         zwischen zwei leeren Händen. Trotzdem wurde sie gestellt,
         weil die beiden Haushalte verschiedene Kennungen haben –
         zwei frische Installationen legen jede ihr eigenes
         "Mein Zuhause" an. Der Mensch sieht dann zweimal
         "0 Geräte" und soll wählen.

         Der neuere gewinnt, wie sonst auch. Zu verlieren ist
         nichts.

         Beide Seiten müssen dafür als Stand erkennbar sein. Ohne
         `objekte` weiß dieses Modul nicht, ob dort nichts steht
         oder ob es nur anders aussieht – und "ich kenne es nicht"
         ist kein Grund, eine Frage zu unterdrücken. */
      if (Array.isArray(lokal.objekte) && Array.isArray(fern.objekte)
          && istLeer(lokal) && istLeer(fern)) {
        return anwenden(zeit(fern.geaendert) > zeit(lokal.geaendert) ? 'fern' : 'lokal',
          'Auf beiden Seiten steht kein Gerät.');
      }

      /* Inhaltlich gleich: Dann ist die Frage, welcher Stand gilt,
         ohne Bedeutung. */
      if (gleicherInhalt(lokal, fern)) {
        return anwenden('fern', 'Beide Seiten sind inhaltlich gleich.');
      }

      if (zeit(lokal.geaendert) === zeit(fern.geaendert)) {
        return anwenden('lokal', 'Beide Stände sind gleich alt.');
      }

      var neuer = zeit(fern.geaendert) > zeit(lokal.geaendert) ? 'fern' : 'lokal';
      return {
        entscheidungNoetig: true,
        fehler: null,
        lokal: beschreibe(lokal),
        fern: beschreibe(fern),
        empfehlung: neuer
      };
    });
  }

  var offeneWahl = null;

  /**
   * Steht in diesem Stand überhaupt etwas?
   *
   * Nicht "ist das Objekt vorhanden", sondern "enthält es etwas,
   * das jemand vermissen würde". Ein Stand mit Haushalten, aber
   * ohne ein einziges Gerät zählt als leer: So sieht der aus, den
   * die App beim ersten Start anlegt, und ihn gegen sieben
   * erfasste Geräte einzutauschen kann niemand gemeint haben.
   */
  function istLeer(bestand) {
    if (!bestand) return true;
    var haushalte = Array.isArray(bestand.objekte) ? bestand.objekte : [];
    for (var i = 0; i < haushalte.length; i++) {
      if (((haushalte[i] && haushalte[i].geraete) || []).length > 0) return false;
    }
    return true;
  }

  /**
   * Sind beide Seiten inhaltlich dasselbe?
   *
   * Verglichen werden die Objekte ohne ihre Zeitstempel: Zwei
   * Geräte sind nicht verschieden, nur weil auf einem Gerät
   * gespeichert und auf dem anderen geladen wurde.
   */
  function gleicherInhalt(a, b) {
    var x = ohneZeiten(a), y = ohneZeiten(b);
    /* Ohne vergleichbaren Inhalt wird nicht behauptet, es sei
       derselbe. Lieber fragen als raten. */
    if (!x || !y) return false;
    return JSON.stringify(x) === JSON.stringify(y);
  }

  /* Verglichen werden nur die Objekte, und auch die ohne ihre
     Zeitstempel: Zwei Bestände sind nicht verschieden, nur weil auf
     einem Gerät gespeichert und auf dem anderen geladen wurde.
     Felder außerhalb von `objekte` – etwa schemaVersion – gehören
     nicht zum Inhalt. */
  function ohneZeiten(bestand) {
    if (!bestand || !Array.isArray(bestand.objekte)) return null;
    var kopie = JSON.parse(JSON.stringify(bestand.objekte));
    kopie.forEach(function (o) {
      if (!o) return;
      delete o.geaendert;
      (o.geraete || []).forEach(function (g) { if (g) delete g.geaendert; });
    });
    return kopie;
  }

  function beschreibe(bestand) {
    if (!bestand) return null;
    var haushalte = Array.isArray(bestand.objekte) ? bestand.objekte : [];
    var geraete = 0, eintraege = 0;
    haushalte.forEach(function (h) {
      (h.geraete || []).forEach(function (g) {
        geraete += 1;
        eintraege += (g.ansprueche || []).length + (g.aufgaben || []).length +
                     (g.stoerungen || []).length + (g.lieferungen || []).length;
      });
    });
    /* Bei einem Haushalt steht sein Name da, bei mehreren ihre Zahl –
       "Haus Musterstraße 5" hilft bei der Wahl zwischen zwei Ständen,
       eine Liste von sechs Namen nicht mehr. */
    return {
      geaendert: bestand.geaendert || null,
      haushalte: haushalte.length,
      geraete: geraete,
      eintraege: eintraege,
      name: haushalte.length === 1
        ? (haushalte[0].name || '')
        : haushalte.length + ' Haushalte'
    };
  }

  /**
   * Übernimmt die Entscheidung.
   *   'lokal'     – der lokale Stand gilt und wird nach Drive geschrieben
   *   'fern'      – der Drive-Stand gilt und ersetzt den lokalen
   *   'zusammen'  – beide werden nach Zeitstempel je Gerät zusammengeführt
   *
   * Die dritte Möglichkeit ist nicht verlangt, aber oft die richtige:
   * wer auf dem Telefon eine Lieferung und am Rechner eine Wartung
   * eingetragen hat, verliert sonst eines von beidem.
   */
  function entscheidung(wahl) {
    return anwenden(wahl, null);
  }

  function anwenden(wahl, begruendung) {
    if (!offeneWahl) return Promise.resolve({ fehler: 'Es steht keine Wahl offen.' });

    var lokal = offeneWahl.lokal;
    var fern = offeneWahl.fern;
    var ergebnis, quelle, konflikte = [], ueberschrieben = null, ueberschriebenQuelle = null;

    if (wahl === 'fern') {
      /* Niemals den lokalen Stand gegen nichts eintauschen. "Von
         Drive laden" ist dann keine Wahl, sondern ein Datenverlust
         mit Zustimmung – und die Zustimmung beruht auf der Annahme,
         dass dort etwas liegt.

         Geprüft wird der Inhalt, nicht das Vorhandensein. Ein Stand
         mit null Geräten ist genauso nichts wie gar kein Stand; er
         sieht nur nicht danach aus, weil ein Objekt existiert. An
         dieser Unterscheidung sind schon einmal sieben erfasste
         Geräte verlorengegangen. */
      if (!fern || (istLeer(fern) && !istLeer(lokal))) {
        return Promise.resolve({
          fehler: 'In Drive steht kein einziges Gerät. Das zu laden würde ' +
            'deinen Stand von hier löschen, ohne etwas dafür zu bekommen. ' +
            'Dein Stand bleibt unangetastet.',
          entscheidungNoetig: true, lokal: beschreibe(lokal),
          fern: beschreibe(fern), empfehlung: 'lokal'
        });
      }
      ergebnis = fern; quelle = 'Drive übernommen';
      ueberschrieben = lokal; ueberschriebenQuelle = 'lokal';
    } else if (wahl === 'zusammen') {
      var z = zusammenfuehren(lokal, fern);
      ergebnis = z.objekt; quelle = 'zusammengeführt'; konflikte = z.konflikte;
      ueberschrieben = fern; ueberschriebenQuelle = 'fern';
    } else {
      ergebnis = lokal; quelle = 'lokal behalten';
      ueberschrieben = fern; ueberschriebenQuelle = 'fern';
    }

    offeneWahl = null;
    aktiv = true;

    /* Nur sichern, wenn wirklich etwas verloren ginge. */
    var vorbereiten = (ueberschrieben && begruendung === null)
      ? sicherungAnlegen(ueberschriebenQuelle, ueberschrieben)
      : Promise.resolve();

    return vorbereiten.then(function () { return schalterSetzen(true); })
      .then(function () { return ergebnis ? speicher.sichern(name, ergebnis) : null; })
      .then(function () {
        lage.drive = 'aktuell';
        lage.anmeldungFehlt = false;
        lage.offenSeit = null;
        melden();
        /* Nach "lokal" und "zusammen" muss Drive nachgezogen werden. */
        if (ergebnis && wahl !== 'fern') {
          offenerStand = ergebnis;
          vermerkSetzen(true);
          lage.drive = 'wartet';
          planen(true);
        } else {
          vermerkSetzen(false);
        }
        melden();
        return {
          entscheidungNoetig: false, fehler: null, daten: ergebnis,
          quelle: quelle, konflikte: konflikte, begruendung: begruendung || null,
          sicherung: (ueberschrieben && begruendung === null) ? ueberschriebenQuelle : null
        };
      });
  }

  /** Erzwingt den Upload, etwa wenn die App in den Hintergrund geht. */
  /**
   * Schreibt sofort – auch wenn nichts offen ist.
   *
   * Der geplante Abgleich schreibt nur, was sich geändert hat; das
   * ist richtig, solange er von allein läuft. Wer aber auf „Jetzt
   * sichern" drückt, will eine Sicherung und keine Auskunft, dass
   * es gerade nichts zu tun gibt. Also wird der aktuelle Stand
   * genommen, wenn kein offener vorliegt.
   */
  function sofortSchreiben() {
    if (timer) { loesche(timer); timer = null; }
    if (!offenerStand && speicher && typeof speicher.laden === 'function') {
      return Promise.resolve(speicher.laden(name)).then(function (ergebnis) {
        /* `laden` gibt eine Hülle zurück – { daten, gefunden,
           migriert, defekt, fehler } –, nicht den Stand. Hier stand
           die ganze Hülle als `offenerStand`, und genau die ging
           dann nach Drive: eine Datei, in der `objekte` eine Ebene
           zu tief liegt. Wer sie liest, findet kein einziges Gerät.

           Aufgefallen ist es auf Android, weil dort jeder Wechsel in
           den Hintergrund sofortSchreiben() aufruft – meist ohne
           offene Änderung, also genau in diesem Zweig. Im Browser
           passiert dasselbe beim Schließen einer Seite, an der
           nichts geändert wurde.

           Ein defekter Stand wird nicht hochgeladen: Lieber nichts
           schreiben als etwas, das den guten Stand in Drive
           verdrängt. */
        var stand = ergebnis && ergebnis.daten;
        if (stand && !istHuelle(stand)) offenerStand = stand;
        return schreiben(1);
      });
    }
    return schreiben(1);
  }

  /**
   * Ist das die Hülle von `laden` und nicht der Stand darin?
   *
   * Geprüft wird auf die Hülle und nicht auf die Form eines
   * gültigen Standes: Welche Felder ein Stand hat, entscheidet die
   * Anwendung, nicht dieses Modul. Dass `{ daten, gefunden,
   * migriert, defekt, fehler }` kein Stand ist, steht dagegen fest
   * – diese Hülle kommt aus `speicher.laden`, und sie hat hier
   * nichts zu suchen.
   */
  /**
   * Ist das, was aus Drive kam, überhaupt ein Datenstand?
   *
   * Hier hing am 25.12.2026 ein Datenverlust. In Drive lag eine
   * Datei, die HomeIQ nicht lesen konnte – gültiges JSON, aber ohne
   * `objekte`, weil eine ältere Fassung die Hülle von `laden`
   * hochgeladen hatte. Für `istLeer` sah das aus wie "null Geräte".
   * Eine frisch installierte App fand also zwei leere Seiten, nahm
   * die neuere – ihre eigene – und lud sie hoch. Sieben Geräte
   * waren damit in Drive überschrieben.
   *
   * "Ich kann es nicht lesen" ist nicht dasselbe wie "da ist
   * nichts". Das Erste verlangt Vorsicht, das Zweite erlaubt
   * Überschreiben. Diese Unterscheidung hat gefehlt.
   */
  /**
   * Jeder Weg nach Drive bekommt ein Ende.
   *
   * Bis zum 26.12.2026 hatte keiner eines. Antwortete Drive nicht -
   * oder, in der App, die Brücke nach Java -, blieb das Versprechen
   * offen: Der Abgleich lief ewig, der Ladebalken stand oben, und
   * niemand konnte sagen, ob gerade gearbeitet wird oder etwas
   * hängt. VehicleIQ begrenzt seine empfindlichste Stelle seit
   * Langem auf drei Sekunden.
   *
   * Ein überschrittenes Limit ist ein gewöhnlicher Fehler: Er wird
   * gemeldet, der offene Stand bleibt stehen und wird beim nächsten
   * Mal nachgeholt. Nichts geht verloren.
   *
   * Das Lesen darf länger brauchen als das Schreiben: Beim Lesen
   * kommt eine ganze Datei herüber, beim Schreiben ist die Antwort
   * nur eine Bestätigung.
   */
  var LIMIT_LESEN_MS = Number.isInteger(o.limitLesenMs) ? o.limitLesenMs : 25000;
  var LIMIT_SCHREIBEN_MS = Number.isInteger(o.limitSchreibenMs) ? o.limitSchreibenMs : 20000;

  function mitLimit(versprechen, ms, was) {
    var Z = o.zeitlimit || (typeof window !== 'undefined' ? window.Zeitlimit : null);
    if (!Z || !Z.um) return Promise.resolve(versprechen);
    return Z.um(versprechen, ms, was, { setTimeout: setze, clearTimeout: loesche });
  }

  function brauchbarerFern(x) {
    if (!x || typeof x !== 'object' || Array.isArray(x)) return false;
    /* `objekte` ist Schema 2, `geraete` war Schema 1 – ein alter
       Stand aus Drive ist lesbar, nur eben alt; dafür gibt es die
       Migration. Unlesbar ist, was weder das eine noch das andere
       hat: Dann hat jemand etwas anderes in diese Datei geschrieben
       als einen Datenstand. */
    return Array.isArray(x.objekte) || Array.isArray(x.geraete);
  }

  var FERN_UNLESBAR = 'In Drive liegt eine Datei, die HomeIQ nicht lesen kann. '
    + 'Zum Schutz deiner Daten wird von hier nichts hochgeladen und nichts '
    + 'übernommen. Sieh in Drive unter HomeIQ/Daten nach – über "Versionen '
    + 'verwalten" lässt sich eine frühere Fassung zurückholen.';

  function istHuelle(x) {
    return !!x && typeof x === 'object' && !Array.isArray(x)
      && Object.prototype.hasOwnProperty.call(x, 'daten')
      && (Object.prototype.hasOwnProperty.call(x, 'gefunden')
       || Object.prototype.hasOwnProperty.call(x, 'migriert')
       || Object.prototype.hasOwnProperty.call(x, 'defekt'));
  }

  function zustand() {
    return JSON.parse(JSON.stringify(lage));
  }

  function offen() {
    return offenerStand !== null;
  }

  return {
    beimStart: beimStart,
    aenderung: aenderung,
    anhalten: anhalten,
    istAktiv: istAktiv,
    seiteVerlassen: seiteVerlassen,
    nachholen: nachholen,
    /* Der gespeicherte Stand des Schalters, noch bevor beimStart
       gelaufen ist. Wer vorher nach istAktiv() fragt, bekommt nur
       die Vorgabe und damit eine falsche Antwort. */
    schalterLesen: schalterLesen,
    abschalten: abschalten,
    einschalten: einschalten,
    entscheidung: entscheidung,
    warnungAbschalten: warnungAbschalten,
    istLeer: istLeer,
    platzhalterSetzen: platzhalterSetzen,
    /* Für app.js: Nach einem Abgleich im Hintergrund muss die Seite
       nur dann neu geladen werden, wenn wirklich etwas anderes
       dasteht. Zeitstempel allein zählen nicht. */
    gleicherInhalt: gleicherInhalt,
    sicherungLesen: sicherungLesen,
    sicherungWiederherstellen: sicherungWiederherstellen,
    sofortSchreiben: sofortSchreiben,
    zustand: zustand,
    offen: offen,
    abonnieren: abonnieren,
    vermerkLesen: vermerkLesen
  };
}

var Sync = { VORGABE: VORGABE, erzeuge: erzeugeSync };

if (typeof module !== 'undefined' && module.exports) module.exports = Sync;
if (typeof window !== 'undefined') window.Sync = Sync;
