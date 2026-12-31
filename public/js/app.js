/**
 * HomeIQ – Startschicht
 * ------------------------------------------------------------------
 * Verbindet Speicher, Abgleich und die Android-Brücke und liefert den
 * Screens einen fertigen Datenstand. Die Screens sollen sich nicht
 * damit befassen, woher die Daten kommen.
 *
 * Ablauf beim Start:
 *   1. Speicher aufbauen
 *   2. Brücke suchen. Ist keine da (Browser), läuft alles ohne Drive.
 *   3. Laden. Ist noch nichts gespeichert, entsteht ein leeres
 *      Zuhause, das sofort gesichert wird.
 *
 * Jede Änderung geht durch `speichern()`. Das schreibt lokal sofort
 * und stößt den Drive-Abgleich an, sofern eine Brücke da ist.
 */

(function () {
  'use strict';

  var NAME = 'objekt';

  /* Wird in der Seite gesetzt, bevor app.js lädt:
       <script>window.HOMEIQ_CLIENT_ID = '....apps.googleusercontent.com';</script>
     Die Client-ID ist bei Web-OAuth kein Geheimnis und darf sichtbar
     im Quelltext stehen. Ein Client-Secret gibt es für diesen Typ
     nicht und gehört auch nie nach public/. */
  function clientId() {
    return (typeof window !== 'undefined' && window.HOMEIQ_CLIENT_ID) || '';
  }

  var zustand = {
    /* `bestand` ist alles, was gespeichert und abgeglichen wird:
       eine Liste von Haushalten. `objekt` zeigt auf den gerade
       gewählten davon – als Verweis, nicht als Kopie, damit die
       Seiten weiterhin einfach `objekt.geraete` ändern können. */
    bestand: null,
    objekt: null,
    speicher: null,
    belege: null,
    driveArt: null,     // 'android', 'web' oder null
    sync: null,
    drive: null,
    quelle: null,
    konflikte: [],
    defekt: false,
    ersteinrichtung: false
  };

  function tiefeKopie(x) {
    return JSON.parse(JSON.stringify(x));
  }

  /** Ein leerer Haushalt. */
  function leererHaushalt(name) {
    return {
      id: 'obj_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      name: name || 'Mein Zuhause',
      typ: 'haus',
      adresse: '',
      baujahr: null,
      gebaeude: { nutzung: 'privat', einheiten: 1 },
      geaendert: new Date().toISOString(),
      geraete: []
    };
  }

  function liste() {
    if (!zustand.bestand || !Array.isArray(zustand.bestand.objekte)) return [];
    return zustand.bestand.objekte;
  }

  /**
   * Setzt `zustand.objekt` auf den Haushalt mit dieser id.
   * Gibt es ihn nicht, gilt der erste – ein gelöschter Haushalt in
   * den Einstellungen darf die App nicht leer starten lassen.
   */
  function waehle(id) {
    var l = liste();
    if (!l.length) {
      l.push(leererHaushalt());
    }
    var treffer = null;
    for (var i = 0; i < l.length; i++) { if (l[i].id === id) { treffer = l[i]; break; } }
    zustand.objekt = treffer || l[0];
    return zustand.objekt;
  }

  function bruecke() {
    return (typeof window !== 'undefined' && window.HomeIQBruecke) ? window.HomeIQBruecke : null;
  }

  /**
   * Die Adresse eines eigenen Endpunkts.
   *
   * In der App absolut, sonst relativ. `pfad` ohne führenden
   * Schrägstrich, so wie er bisher im `fetch` stand: 'api/ki'.
   *
   * Warum überhaupt: In der App liegt die Oberfläche unter
   * `appassets.androidplatform.net`, nicht beim Server. 'api/ki'
   * zeigt dort ins Leere - dieselbe Zeile, zwei Orte, zwei
   * Bedeutungen. Darum fragt diese Funktion, wo sie steht.
   */
  function serverUrl(pfad) {
    var rein = String(pfad || '').replace(/^\/+/, '');
    var basis = (typeof window !== 'undefined' && window.HOMEIQ_SERVER) || '';
    if (!bruecke() || !basis) return rein;
    return basis.replace(/\/+$/, '') + '/' + rein;
  }

  /**
   * Der Pro-Stand für die Anzeige, siehe prostatus.js.
   *
   * Hier wird nur aufgebaut, nichts gefragt: Der Start wartet auf
   * keinen Server. Gefragt wird, wenn jemand das Menü öffnet oder
   * die Geräteakte schon steht.
   */
  function proAufbauen() {
    if (!window.ProStatus) return;
    function lage() {
      try { return (zustand.drive && zustand.drive.status && zustand.drive.status()) || {}; }
      catch (e) { return {}; }
    }
    zustand.pro = window.ProStatus.erzeuge({
      angemeldet: function () { return !!lage().angemeldet; },
      konto: function () { return lage().konto; },
      token: tokenBesorgen,
      lesen: function () { return einstellungLesen('pro', null); },
      setzen: function (m) { return einstellungSetzen('pro', m); },
      hole: !window.fetch ? null : function (token) {
        var ruf = window.fetch(serverUrl('api/pro/check'),
          { method: 'POST', headers: { 'x-id-token': token } });
        return window.Zeitlimit ? window.Zeitlimit.um(ruf, 10000, 'Der Pro-Stand') : ruf;
      }
    });
  }

  /**
   * Das Zugangstoken für den eigenen Server, frisch geholt.
   *
   * Android legt es nur beim Anmelden in die Seite, und es lebt eine
   * Stunde. Das Konto bleibt dagegen angemeldet: Im Menü stand
   * "Angemeldet", und der Scan verlangte trotzdem eine Anmeldung.
   * Google gibt dem Gerät jederzeit ein neues Token, ohne Fenster –
   * man muss nur fragen. Im Browser geht das nicht, dort zählt das
   * gemerkte. Wirft nie; ohne Token kommt null.
   */
  function tokenBesorgen() {
    var dr = zustand.drive;
    function gemerkt() { return dr && dr.tokenLesen ? dr.tokenLesen() : null; }
    if (!dr || !dr.tokenHolen) return Promise.resolve(gemerkt());
    var ruf = Promise.resolve().then(function () { return dr.tokenHolen(); });
    tokenFehler = '';
    return (window.Zeitlimit ? window.Zeitlimit.um(ruf, 8000, 'Die Anmeldung') : ruf)
      .then(function (t) { return t || gemerkt(); }, function (e) {
        tokenFehler = (e && e.message) || String(e);
        return gemerkt();
      });
  }

  /** Warum es zuletzt kein frisches Token gab. Leer, wenn es klappte. */
  var tokenFehler = '';
  function tokenGrund() { return tokenFehler; }

  function proStand() { return zustand.pro ? zustand.pro.stand() : { lage: 'aus' }; }

  function proVorbereiten() {
    return zustand.pro ? zustand.pro.vorbereiten() : Promise.resolve(proStand());
  }

  function proLaden(frischReicht) {
    return zustand.pro ? zustand.pro.laden(frischReicht) : Promise.resolve(proStand());
  }

  function proKeinMerken() {
    return zustand.pro ? zustand.pro.keinMerken() : Promise.resolve();
  }

  /** Ist Drive hier gesperrt, soweit bekannt? Siehe prostatus.js. */
  function proDriveGesperrt() { return !!zustand.pro && zustand.pro.gesperrt(); }

  var PRO_TAG_MS = 24 * 60 * 60 * 1000;

  /**
   * Dasselbe, aber mit Nachfragen, wo es etwas ändern kann:
   *
   *   noch nie gefragt  → warten, sonst lüde die allererste Anmeldung
   *                       hoch, bevor die Antwort da ist
   *   gesperrt          → warten, vielleicht wurde inzwischen gekauft
   *   sonst             → das Gemerkte gilt, aufgefrischt wird
   *                       nebenher, höchstens einmal am Tag
   */
  function proDriveFragen() {
    if (!zustand.pro) return Promise.resolve(true);
    return proVorbereiten().then(function (s) {
      if (s.lage === 'unbekannt' || proDriveGesperrt()) return proLaden();
      if (s.lage !== 'abgemeldet' && zustand.pro.alter() > PRO_TAG_MS) proLaden();
      return s;
    }).then(function () { return !proDriveGesperrt(); });
  }

  /**
   * Darf noch ein Haushalt dazu?
   *
   * Einer ist immer frei. Was schon da ist, bleibt benutzbar, auch
   * wenn Pro endet – gefragt wird nur beim Anlegen.
   *
   * Meist reicht das Gemerkte, dann kostet die Frage keine Zeit. Nur
   * wer nicht angemeldet ist, hat nichts Gemerktes; ob die Schranke
   * gilt, sagt dann der Server. Antwortet er nicht, ist sie offen.
   */
  function haushaltErlaubt() {
    if (!zustand.pro || !liste().length) return Promise.resolve(true);
    return proVorbereiten().then(function (s) {
      if (proDriveGesperrt()) {
        return proLaden().then(function () { return !proDriveGesperrt(); });
      }
      if (s.lage !== 'abgemeldet' || !window.fetch) return true;
      var frage = window.fetch(serverUrl('api/faehigkeiten')).then(function (a) { return a.json(); });
      return (window.Zeitlimit ? window.Zeitlimit.um(frage, 3000, 'Der Server') : frage)
        .then(function (f) { return !(f && f.proSchranken); }, function () { return true; });
    });
  }

  /**
   * Startet die App. Liefert ein Promise auf den Zustand.
   * Wirft nicht – Fehler stehen im Zustand und werden angezeigt.
   */
  /**
   * Was auf dieser Plattform wer macht – an einer Stelle.
   *
   * VehicleIQ beantwortet die Frage in jeder Drive-Funktion neu
   * (`if (window.AndroidDrive) return;`). Das ist verlässlich, aber
   * man muss daran denken, und beim Belegabgleich hat HomeIQ es
   * schon einmal nur zufällig richtig gemacht.
   *
   * Die Regel dahinter ist einfach und gilt überall: Im WebView
   * besitzt die native Seite den Abgleich. Zwei Seiten, die beide
   * synchronisieren, überschreiben sich gegenseitig, und hinterher
   * kann niemand sagen, welche gewonnen hat.
   */
  function plattform() {
    var dr = zustand.drive;
    var android = zustand.driveArt === 'android';
    return {
      art: zustand.driveArt,
      android: android,
      web: zustand.driveArt === 'web',
      /* Darf die Webschicht selbst mit Drive reden? */
      webAbgleich: zustand.driveArt === 'web',
      /* Kann die Oberfläche ein Konto an- und abmelden? */
      kontoSteuerbar: zustand.driveArt === 'web' ||
        !!(dr && dr.kannAbmelden && dr.kannAbmelden()),
      /* Beherrscht die Gegenseite die Belege? */
      belege: !!(dr && dr.belegListe)
    };
  }

  /**
   * Hängt den Abgleich an den Lebenszyklus der Seite.
   *
   * Drei Momente, die VehicleIQ seit jeher nutzt und HomeIQ bisher
   * verschlafen hat:
   *
   * Beim Verlassen: sichern, was offen ist – und dem Abgleich
   * sagen, dass ein abgebrochener Upload von jetzt an kein Fehler
   * mehr ist, sondern nur eine unterbrochene Anfrage.
   *
   * Beim Wegschalten des Tabs: sichern. Auf dem Telefon ist das
   * oft der letzte Moment, in dem die Seite noch Rechenzeit
   * bekommt; danach friert das System sie ein.
   *
   * Wenn die Verbindung zurückkommt: nachholen. Sonst liegt ein
   * fertig getippter Stand da, bis jemand die App neu startet.
   */
  function lebenszyklusVerdrahten() {
    if (typeof window === 'undefined' || !window.addEventListener) return;
    var sy = function () { return zustand.sync; };

    function weg() {
      var s = sy();
      if (!s) return;
      if (s.seiteVerlassen) s.seiteVerlassen();
      if (s.sofortSchreiben) { try { s.sofortSchreiben(); } catch (e) { /* zu spät */ } }
    }

    window.addEventListener('beforeunload', weg);
    window.addEventListener('pagehide', weg);

    window.addEventListener('online', function () {
      var s = sy();
      if (s && s.nachholen) s.nachholen();
    });

    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', function () {
        var s = sy();
        if (!s) return;
        if (document.hidden) { weg(); return; }
        /* Zurück im Tab: Der vorige Versuch kann an der Verbindung
           gescheitert sein, die es jetzt wieder gibt. */
        if (s.nachholen) s.nachholen();
      });
    }
  }

  /**
   * Nach einer Wahl zwischen zwei Ständen: muss die Seite neu?
   *
   * Sind andere Daten in den Speicher gekommen, hält die
   * Oberfläche noch die alten in der Hand – Haushalt, Geräteliste,
   * Fristen, Belege. Dann steht in der Meldung "Übernommen" und
   * auf dem Bildschirm das Gegenteil.
   *
   * Neu laden ist ehrlicher, als an zwanzig Stellen nachzuziehen
   * und eine davon zu vergessen. Bei "diesen Stand behalten"
   * ändert sich nichts – da wäre es nur ein Flackern ohne Grund.
   *
   * An einer Stelle, weil es drei Wege gibt, die dieselbe Wahl
   * stellen: der Dialog in der Übersicht, der in der Geräteakte
   * und "Laden" im Menü. Zwei davon haben es richtig gemacht.
   */
  function nachUebernahme(wahl, ergebnis) {
    if (!ergebnis || ergebnis.fehler) return false;
    if (wahl !== 'fern' && wahl !== 'zusammen') return false;
    if (typeof window !== 'undefined' && window.location && window.location.reload) {
      window.location.reload();
    }
    return true;
  }

  function starten() {
    zustand.speicher = window.Speicher.erzeuge();

    /* Reihenfolge mit Absicht: Läuft die App im WebView, gewinnt die
       Android-Brücke – dort ist das Konto schon angemeldet. Sonst der
       Browser-Adapter, sofern eine Client-ID hinterlegt ist. Sonst
       gar kein Drive, und die App arbeitet rein lokal weiter. */
    var b = bruecke();
    if (b && window.DriveAdapter) {
      zustand.drive = window.DriveAdapter.erzeuge({ bruecke: b });
      window.DriveAdapter.registriereGlobal(zustand.drive);
      zustand.driveArt = 'android';
    } else if (window.DriveWeb && clientId()) {
      var web = window.DriveWeb.erzeuge({ clientId: clientId() });
      if (web.vorhanden()) {
        zustand.drive = web;
        zustand.driveArt = 'web';
      }
    }

    proAufbauen();

    zustand.sync = window.Sync.erzeuge({
      speicher: zustand.speicher,
      drive: zustand.drive,
      name: NAME,
      darf: proDriveFragen,
      gesperrt: proDriveGesperrt,
      zusammenfuehren: window.Speicher.zusammenfuehren
    });

    /* Ein Bestand mit einem leeren Zuhause. Wer die App öffnet, legt
       seine eigenen Geräte an – die App bringt keinen Beispielbestand
       mit. */
    var vorgabe = {
      geaendert: new Date().toISOString(),
      objekte: [leererHaushalt()]
    };

    /* Der Belegspeicher wird nebenher geöffnet. Scheitert er, läuft
       die App trotzdem – dann eben ohne dauerhafte Dateien. */
    var belegeFertig = window.Belege
      ? window.Belege.erzeuge().then(function (b) { zustand.belege = b; })
      : Promise.resolve();

    lebenszyklusVerdrahten();

    /* Lokal zuerst, Drive hinterher.
       -------------------------------------------------------------
       Vorher wartete der Start der Reihe nach auf: Belegspeicher,
       Anmeldung (auf Android bis zu fünf Sekunden Zeitlimit) und
       den Download aus Drive. Erst danach bekam die Seite ihre
       Daten. Bei zwei Seiten heißt das: Jeder Weg von der Übersicht
       in ein Gerät wartet auf das Netz, bevor das erste Pixel steht.

       Die Daten liegen aber lokal, in Millisekunden erreichbar. Der
       Abgleich entscheidet nur, ob woanders etwas Neueres liegt –
       und das darf man erfahren, während man schon liest.

       Kommt aus Drive etwas anderes, wird die Seite neu geladen,
       wie nach jeder Übernahme. Kommt dasselbe, merkt niemand
       etwas. */
    return belegeFertig.then(function () {
      return zustand.speicher.laden(NAME, vorgabe);
    }).then(function (geladen) {
      zustand.bestand = geladen.daten || vorgabe;
      zustand.defekt = !!geladen.defekt;
      zustand.quelle = 'lokal';
      zustand.geaendertSeitStart = false;

      /* Welcher Haushalt zuletzt offen war, gehört auf dieses Gerät
         und nicht in den Abgleich: auf dem Telefon im Keller ist
         ein anderer gemeint als am Rechner im Büro. */
      return einstellungLesen('haushalt', null).then(function (id) {
        waehle(id);
        /* Auch beim Start, nicht nur nach Änderungen: Nach einer
           Neuinstallation oder nachdem der Stand aus Drive kam,
           weiß die App sonst von keinem einzigen Termin. */
        erinnerungenPflegen();

        /* Beim allerersten Start liegt nichts im Speicher, und die
           App erfindet ein leeres "Mein Zuhause". Dieses Zuhause
           wird lokal festgeschrieben - und auf keinen Fall nach
           Drive geschickt.
           -------------------------------------------------------
           Hier hing am 25.12.2026 die dritte Überschreibung des
           Abends. `sync.aenderung` schreibt lokal und plant den
           Upload; die Anmeldung beim ersten Start klappte seit
           kurzem, also hatte der Upload ein Konto, lief los und
           setzte das erfundene leere Zuhause über sieben Geräte -
           Sekunden bevor der Abgleich überhaupt dazu kam, in Drive
           nachzusehen.

           Ein Stand, den kein Mensch angelegt hat, darf nichts
           überschreiben. VehicleIQ hält es genauso: Dort lädt ein
           Gerät nur hoch, wenn es selbst schon etwas gespeichert
           hat (`lokal > 0`). Es muss sich das Überschreiben erst
           verdienen.

           Nach Drive geht dieses Zuhause erst, wenn der Abgleich
           durch ist und dort nichts Besseres liegt - oder, viel
           wahrscheinlicher, wenn der Mensch sein erstes Gerät
           anlegt. */
        var erst = Promise.resolve();
        if (!geladen.gefunden && zustand.bestand) {
          zustand.ersteinrichtung = true;
          /* Und dem Abgleich sagen, dass das hier ein Platzhalter
             ist. Sonst schickt ihn der nächste Wechsel in den
             Hintergrund nach Drive - und der kommt sofort, denn
             die Kontoauswahl ist eine eigene Activity. */
          if (zustand.sync.platzhalterSetzen) zustand.sync.platzhalterSetzen(true);
          erst = zustand.speicher.sichern(NAME, zustand.bestand);
        }

        return erst.then(function () {
          imHintergrundAbgleichen(vorgabe);
          return zustand;
        });
      });
    });
  }

  /**
   * Der Abgleich, nachdem die Seite schon steht.
   *
   * Was hier passiert, hat niemand angefordert und niemand wartet
   * darauf. Entsprechend still läuft es ab: Fehler landen in der
   * Lage, die ohnehin angezeigt wird, und nicht in einem Kasten vor
   * dem Gesicht.
   *
   * Neu geladen wird nur, wenn der Inhalt ein anderer ist. Nach
   * einem gewöhnlichen Start ist er das nicht – dann wäre ein
   * Neuladen ein Flackern ohne Grund.
   */
  /** "2026-12-25T…" als Zahl; was sich nicht lesen lässt, ist 0. */
  function alsZeit(iso) {
    var t = Date.parse(iso || '');
    return isNaN(t) ? 0 : t;
  }

  /**
   * Der Ladebalken, wenn es ihn auf dieser Seite gibt.
   *
   * Über das Fenster und nicht als Abhängigkeit: `app.js` ist die
   * Startschicht und soll ohne Oberfläche laufen können - die
   * Tests reichen ihr ein Fenster ohne Balken herein, und das muss
   * gehen.
   */
  function ladebalken() {
    return (typeof window !== 'undefined' && window.Laden)
      ? window.Laden.gemeinsam() : null;
  }

  var startVorgabe = null;

  function imHintergrundAbgleichen(vorgabe) {
    startVorgabe = vorgabe;
    /* Der Schalter steht, solange hier etwas läuft – unabhängig
       davon, ob es ein Drive gibt. Auch ohne eines wird gelesen,
       geprüft und womöglich geschrieben, und wer in dieser Zeit am
       Zustand dreht, soll es wissen können. */
    zustand.abgleichLaeuft = true;

    /* Und sichtbar: Bis heute war ein Abgleich, der hängt, von
       einem, bei dem nichts Neues war, nicht zu unterscheiden -
       für niemanden, uns eingeschlossen. */
    var lb = ladebalken();
    var marke = lb ? lb.an('abgleich') : null;

    return anmeldungNachholen()
      .then(function () { return zustand.sync.beimStart(vorgabe); })
      .then(function (r) {
        zustand.quelle = r.quelle;
        zustand.konflikte = r.konflikte || [];
        zustand.defekt = !!r.defekt;
        if (!r.daten || !zustand.drive) return;

        /* Hier wird es heikel, und zwar still.

           Zwischen dem Start und diesem Augenblick hat jemand die
           Seite in der Hand gehabt. Wer in dieser Sekunde einen
           Haushalt anlegt, arbeitet am Objekt in `zustand.bestand`
           – und ein `zustand.bestand = r.daten` an dieser Stelle
           tauscht es unter ihm aus. Der Haushalt ist dann nicht
           kaputt, er ist einfach verschwunden.

           Also: Ist der Inhalt derselbe, bleibt das Objekt, das
           die Oberfläche hält. Ist er ein anderer, kam aus Drive
           wirklich etwas Neues – dann wird neu geladen, und zwar
           mit allem, was inzwischen im Speicher steht.

           Verglichen wird gegen den Stand von JETZT, nicht gegen
           eine beim Start gemerkte Fassung. Die wäre dasselbe
           Objekt, das die Oberfläche inzwischen verändert hat –
           ein Vergleich damit vergliche etwas mit sich selbst.

           Am Sync-Gebilde, nicht am Modul: `gleicherInhalt` gehört
           zu dieser einen Instanz. */
        var jetzt = zustand.bestand;
        var sy = zustand.sync;
        var anders = sy && sy.gleicherInhalt
          ? !sy.gleicherInhalt(jetzt, r.daten)
          : JSON.stringify(jetzt) !== JSON.stringify(r.daten);
        if (!anders) return;

        /* Hat seit dem Start niemand etwas angefasst, gibt es hier
           nichts zu schützen - und dann gilt, was der Abgleich
           entschieden hat.
           -------------------------------------------------------
           Der Zeitstempelvergleich unten ist für den Fall gedacht,
           dass jemand tippt, während Drive antwortet. Beim ersten
           Start nach einer Neuinstallation richtet er Schaden an:
           Dort hält die Oberfläche ein leeres Zuhause, das die App
           sich selbst gerade ausgedacht hat, mit dem Zeitstempel
           von eben. Gegen sieben Geräte von vor einer Stunde
           gewinnt dieses Nichts jeden Vergleich - und der Mensch
           sieht nach erfolgreicher Anmeldung eine leere App.

           Der Abgleich hat da längst richtig entschieden ("eine
           Seite ist leer, die volle gewinnt"). Diese Stelle darf
           ihn nicht überstimmen, solange sie nichts zu verteidigen
           hat. */
        if (!zustand.geaendertSeitStart) {
          zustand.bestand = r.daten;
          nachUebernahme('fern', r);
          return;
        }

        /* Nur der echt jüngere gewinnt, und "gleich alt" heißt
           verlieren.

           Hat jemand getippt, während Drive antwortete, ist der
           Stand hier der jüngere – ihn gegen einen älteren zu
           tauschen hieße, die Eingabe zu löschen, die gerade
           gemacht wurde.

           Das `=` ist dabei kein Schönheitsfehler, sondern der
           Kern: Beide Zeitstempel können auf dieselbe Millisekunde
           fallen, wenn das Anlegen und der Abgleich sich kreuzen.
           Genau dort ging in der Erprobung ein frisch angelegter
           Haushalt verloren. Bei Gleichstand gilt, was die
           Oberfläche in der Hand hat; was wirklich aus Drive kommt,
           trägt einen späteren Zeitstempel, und `aenderung` hat das
           Lokale ohnehin längst vorgemerkt. */
        if (alsZeit(r.daten.geaendert) <= alsZeit(jetzt && jetzt.geaendert)) return;

        zustand.bestand = r.daten;
        nachUebernahme('fern', r);
      })
      .catch(function (e) {
        if (window.console) console.warn('Abgleich im Hintergrund:', e);
      })
      /* Erst ganz am Ende, nicht beim Eintreffen der Antwort: Der
         Schalter sagt "der Abgleich ist durch", und das gilt erst,
         wenn auch die Übernahme entschieden ist. Wer ihn früher
         umlegt, lädt andere ein, auf einen Zustand zu bauen, der
         sich gleich noch ändert. */
      .then(function () {
        zustand.abgleichLaeuft = false;
        if (lb && marke) lb.aus(marke);
      });
  }

  /**
   * Nach jeder Änderung aufrufen.
   *
   * Der gewählte Haushalt bekommt einen eigenen Zeitstempel, bevor
   * der ganze Bestand weggeschrieben wird. Ohne den könnte der
   * Abgleich nicht entscheiden, welcher von zwei Ständen desselben
   * Haushalts der neuere ist.
   */
  function schreibeStand(technisch) {
    if (!zustand.sync || !zustand.bestand) return Promise.resolve({ erfolg: false });
    if (!technisch && zustand.objekt) {
      zustand.objekt.geaendert = new Date().toISOString();
    }
    var fertig = zustand.sync.aenderung(zustand.bestand,
      technisch ? { zeitBehalten: true } : null);
    erinnerungenPflegen();
    return fertig;
  }

  /** Ein Mensch hat etwas geändert. */
  function speichern() {
    /* Ab jetzt hält die Oberfläche etwas, das jemand gemacht hat.
       Der Hintergrundabgleich liest das und wird vorsichtig. */
    zustand.geaendertSeitStart = true;
    return schreibeStand();
  }

  /**
   * Buchhaltung, keine Änderung.
   *
   * Der Belegabgleich schreibt Drive-Kennungen in den Datensatz.
   * Das hat kein Mensch getan, und es darf den Hintergrundabgleich
   * nicht vorsichtig machen: Täte es das, verteidigte er einen
   * Stand, den niemand angefasst hat, gegen den aus Drive.
   *
   * Eine eigene Funktion und kein Parameter an `speichern`. Der
   * erste Versuch war `speichern(technisch)` - und fiel sofort über
   * die beiden `.then(speichern)` weiter unten, die den Wert des
   * Vorgängers durchreichen. Ein Schalter, den ein vergessenes
   * `.then` umlegen kann, ist keiner; der Testlauf hat es in der
   * ersten Runde gezeigt.
   */
  function speichernTechnisch() {
    return schreibeStand(true);
  }

  /* Die zuletzt übergebene Liste. Ein Vergleich spart der App das
     Neuplanen der Alarme bei jedem Tastendruck. */
  var letzteErinnerungen = null;

  /**
   * Gibt der App weiter, woran sie erinnern soll.
   *
   * Nur auf Android, und nur wenn die Brücke es anbietet: Im
   * Browser gibt es keine Benachrichtigung, die Tage später noch
   * kommt – eine Seite, die niemand offen hat, kann nicht
   * erinnern.
   *
   * Entschieden wird hier, nicht dort. Die Java-Seite muss nicht
   * wissen, was eine Gewährleistung ist; sie bekommt Titel, Text
   * und Datum und weckt das Telefon zur rechten Zeit.
   */
  function erinnerungenPflegen() {
    var dr = zustand.drive;
    if (!dr || typeof dr.erinnerungenSetzen !== 'function') return;
    if (!window.Erinnerungen || !window.Objekt || !window.Fristen) return;
    if (!zustand.bestand || zustand.defekt) return;

    try {
      var liste = window.Erinnerungen.ausBestand(
        zustand.bestand, window.Fristen.heute(), window.Fristen, window.Objekt);
      if (window.Erinnerungen.gleich(letzteErinnerungen, liste)) return;
      letzteErinnerungen = liste;
      dr.erinnerungenSetzen(liste);
    } catch (e) {
      /* Eine Erinnerung, die nicht gestellt werden kann, darf das
         Speichern nicht aufhalten. */
      if (window.console) console.warn('Erinnerungen:', e);
    }
  }

  /* ---------- Haushalte ---------- */

  /** Kurzfassung für die Auswahl: id, Name, Zahl der Geräte. */
  function haushalte() {
    return liste().map(function (h) {
      return {
        id: h.id,
        name: h.name || 'Ohne Namen',
        geraete: (h.geraete || []).length,
        aktiv: !!(zustand.objekt && h.id === zustand.objekt.id)
      };
    });
  }

  function haushaltWechseln(id) {
    var vorher = zustand.objekt;
    var jetzt = waehle(id);
    if (vorher === jetzt) return Promise.resolve(jetzt);
    return einstellungSetzen('haushalt', jetzt.id).then(function () { return jetzt; });
  }

  function haushaltAnlegen(name) {
    if (!zustand.bestand) return Promise.resolve(null);
    if (!Array.isArray(zustand.bestand.objekte)) zustand.bestand.objekte = [];
    var neu = leererHaushalt(String(name == null ? '' : name).trim() || null);
    zustand.bestand.objekte.push(neu);
    zustand.objekt = neu;
    return einstellungSetzen('haushalt', neu.id)
      .then(speichern)
      .then(function () { return neu; });
  }

  function haushaltUmbenennen(id, name) {
    var l = liste();
    for (var i = 0; i < l.length; i++) {
      if (l[i].id === id) {
        l[i].name = String(name == null ? '' : name).trim() || 'Mein Zuhause';
        l[i].geaendert = new Date().toISOString();
        return speichern().then(function () { return l[i]; });
      }
    }
    return Promise.resolve(null);
  }

  /**
   * Löscht einen Haushalt mit allem darin.
   *
   * War es der letzte, tritt ein leerer an seine Stelle: eine App
   * ganz ohne Haushalt hätte keinen Ort für das erste Gerät.
   */
  function haushaltLoeschen(id) {
    if (!zustand.bestand) return Promise.resolve(false);
    var l = liste();
    var rest = l.filter(function (h) { return h.id !== id; });
    if (rest.length === l.length) return Promise.resolve(false);

    zustand.bestand.objekte = rest.length ? rest : [leererHaushalt()];
    var weiter = zustand.bestand.objekte[0];
    zustand.objekt = weiter;
    return einstellungSetzen('haushalt', weiter.id)
      .then(speichern)
      .then(belegeAufraeumen)
      .then(function () { return true; });
  }

  /**
   * Sucht ein Gerät in allen Haushalten. Ein Verweis auf ein Gerät
   * darf nicht ins Leere laufen, nur weil gerade ein anderer
   * Haushalt gewählt ist.
   */
  function haushaltFuerGeraet(geraetId) {
    var l = liste();
    for (var i = 0; i < l.length; i++) {
      var g = l[i].geraete || [];
      for (var j = 0; j < g.length; j++) {
        if (g[j].id === geraetId) return l[i];
      }
    }
    return null;
  }

  /* Einstellungen der Oberfläche. Absichtlich getrennt vom Objekt:
     welche Ansicht jemand bevorzugt, gehört auf dieses Gerät und
     nicht in den Abgleich mit Drive. */
  function einstellungLesen(feld, vorgabe) {
    if (!zustand.speicher) return Promise.resolve(vorgabe);
    return zustand.speicher.laden('einstellungen', {}).then(function (r) {
      var d = r.daten || {};
      return (d[feld] === undefined || d[feld] === null) ? vorgabe : d[feld];
    });
  }

  function einstellungSetzen(feld, wert) {
    if (!zustand.speicher) return Promise.resolve();
    return zustand.speicher.laden('einstellungen', {}).then(function (r) {
      var d = r.daten || {};
      d[feld] = wert;
      return zustand.speicher.sichern('einstellungen', d);
    });
  }

  /**
   * Leert alles und beginnt von vorn.
   *
   * Die Einstellungen gehen mit: Sprache, Ansicht und der zuletzt
   * geöffnete Haushalt sind Daten dieses Geräts, und "alles löschen"
   * soll nicht die Hälfte stehen lassen.
   */
  /**
   * Ersetzt den ganzen Datenstand – für das Zurücklesen einer
   * gesicherten Datei.
   *
   * Nicht zusammenführen, sondern ersetzen: Wer eine Sicherung
   * einspielt, will den Stand von damals und nicht eine Mischung
   * aus damals und heute. Die Entscheidung trifft der Mensch beim
   * Bestätigen; dort stehen die Zahlen.
   *
   * Der alte Stand ist danach weg. Das ist der Grund, warum die
   * Oberfläche vorher fragt und dabei nennt, was kommt.
   */
  function ersetzen(neuerStand) {
    if (!neuerStand || !Array.isArray(neuerStand.objekte)) {
      return Promise.reject(new Error('Die Daten sind unbrauchbar.'));
    }
    zustand.bestand = neuerStand;
    return speichern().then(function () {
      /* Hoch damit, sonst gewinnt beim nächsten Start der Stand in
         Drive – der ja älter ist, aber nicht älter aussieht, wenn
         niemand den neuen hochlädt. */
      var s = zustand.sync;
      if (s && s.sofortSchreiben) return s.sofortSchreiben();
      return null;
    }).then(function () { return true; });
  }

  function zuruecksetzen() {
    if (!zustand.speicher) return Promise.resolve();

    /* Zuerst die Verbindung kappen, erst dann löschen.
       "Alle Daten auf diesem Gerät entfernen" steht so in der
       Datenschutzerklärung, und Google verlangt es für den Play
       Store – aber ein Gerät, das weiter abgleicht, holt sich
       alles beim nächsten Start aus Drive zurück: Der Schalter
       stand weiter auf "an", das Konto war noch hinterlegt, und
       bei leerem lokalem Stand gewinnt Drive ohne Rückfrage. Dann
       hat der Mensch gelöscht und sieht Sekunden später alles
       wieder.

       In dieser Reihenfolge, weil ein Abbruch dazwischen sonst
       genau diesen Zustand hinterlässt: gelöscht und trotzdem
       verbunden. Abgeschaltet und nicht gelöscht ist der
       harmlosere Halbzustand.

       Was in Drive liegt, bleibt liegen. Das ist kein Versehen:
       Dort löscht die Konto-Löschen-Seite, und genau so steht es
       in der Datenschutzerklärung. */
    var trennen = Promise.resolve();
    if (zustand.sync && zustand.sync.abschalten) {
      trennen = trennen
        .then(function () { return zustand.sync.abschalten(); })
        .catch(function (e) { if (window.console) console.warn('Abgleich aus:', e); });
    }
    if (zustand.drive && zustand.drive.abmelden) {
      trennen = trennen
        .then(function () { return zustand.drive.abmelden(); })
        .catch(function (e) { if (window.console) console.warn('Abmelden:', e); });
    }

    /* Erst die Belege, dann der Datenstand. Andersherum wäre nach
       einem Abbruch dazwischen der Stand weg und die Dateien da –
       und ohne Stand weiß niemand mehr, zu wem sie gehörten.
       `aufraeumen([])` nimmt alles: Hier soll auch alles weg.
       "Alle Daten auf diesem Gerät entfernen" steht so in der
       Datenschutzerklärung, und Google verlangt es für den Play
       Store. Bisher blieb jedes Foto und jede Rechnung liegen. */
    var belege = trennen.then(function () {
      return zustand.belege
        ? zustand.belege.aufraeumen([]).catch(function (e) {
            if (window.console) console.warn('Belege löschen:', e);
            return null;
          })
        : null;
    });

    return belege
      .then(function () { return zustand.speicher.loeschen(NAME); })
      .then(function () { return zustand.speicher.loeschen(NAME + ':vermerk'); })
      .then(function () { return zustand.speicher.loeschen('einstellungen'); });
  }

  /**
   * Kurzer Text über den Speicherzustand, für die Kopfzeile.
   * Sagt ausdrücklich, wenn nichts dauerhaft gespeichert wird.
   */
  function lageText() {
    if (!zustand.speicher) return 'nicht gestartet';
    var sp = zustand.speicher.zustand();
    var teile = [];

    teile.push(sp.dauerhaft ? 'lokal gespeichert' : 'nur im Arbeitsspeicher');

    /* Der Drive-Zustand stand hier einmal mit. Jetzt steht er in der
       Zeile mit dem Punkt und dem Schalter – ein Zustand an zwei
       Orten läuft auseinander, und genau das tat er: "Drive wartet"
       neben "Drive aktuell", weil diese Zeile nur beim Neuzeichnen
       entsteht und jene am Abgleich hängt. */

    if (zustand.belege && !zustand.belege.zustand().dauerhaft) {
      teile.push('Belege nur im Arbeitsspeicher');
    }

    if (zustand.defekt) teile.push('gespeicherte Daten waren beschädigt');

    return teile.join(' · ');
  }

  /**
   * Holt beim Start die Anmeldung nach, wenn der Mensch schon
   * einmal angemeldet war und den Abgleich eingeschaltet hat.
   *
   * Erst leise. Zugriffstoken leben eine Stunde, der Abgleich soll
   * aber über Tage hinweg einfach laufen – wer die App öffnet, will
   * nicht jedes Mal etwas anklicken.
   *
   * Klappt es leise nicht, wird gefragt. Das ist der Punkt, an dem
   * VehicleIQ es genauso hält. Ein Fenster ohne Zutun kann der
   * Browser blockieren; dann bleibt es eben aus, und der Mensch
   * meldet sich über den Schalter an. Schaden entsteht keiner.
   *
   * Nur mit beiden Bedingungen: Wer nie angemeldet war oder "nur
   * auf diesem Gerät" gewählt hat, bekommt beim Öffnen der App
   * nichts vorgesetzt.
   */
  function anmeldungNachholen() {
    var dr = zustand.drive;
    if (!dr || !dr.status) return Promise.resolve(false);

    var st = dr.status();
    if (st.angemeldet) { abbruchMerken(false); return Promise.resolve(true); }
    /* Neu installiert: Erst fragt die Seite. Was früher geantwortet
       wurde, kam mit der Android-Sicherung zurück und zählt nicht. */
    if (startfrageOffen()) return Promise.resolve(false);
    /* `verbunden` statt `konto`: Die Adresse wird ueber einen
       zweiten Aufruf geholt und fehlt, wenn der scheitert. Dass
       hier jemand mit Drive arbeitet, steht dagegen fest, sobald
       er sich einmal angemeldet hat.

       Beim allerersten Start nach einer Neuinstallation steht hier
       aber nichts: kein Konto, nie verbunden. Diese Zeile hat damit
       genau den Fall ausgeschlossen, in dem ein Anmeldefenster am
       nötigsten ist – die App startete, zeigte ein leeres Zuhause,
       und wer nicht von selbst ins Menü ging, hatte stillschweigend
       eine zweite, leere Datenhaltung.

       In der App wird deshalb gefragt, und zwar erst die Seite und
       dann Google – so macht es VehicleIQ. Ein Google-Fenster aus dem
       Nichts erklärt niemandem, wofür es gut ist. Solange die Frage
       offen ist, geht hier keines auf. Im Browser wäre es ein
       Pop-up, das kein Mensch angefordert hat; dort meldet man sich
       nur über einen Klick an. */
    if (!st.verbunden && !st.konto) {
      if (!bruecke()) return Promise.resolve(false);
      return einstellungLesen('driveGefragt', null).then(function (schon) {
        return schon ? wennEingeschaltet(dr) : false;
      });
    }
    return wennEingeschaltet(dr);
  }

  function wennEingeschaltet(dr) {
    /* Den gespeicherten Schalter lesen, nicht istAktiv(): Diese
       Funktion läuft vor beimStart, und bis dahin steht dort nur
       die Vorgabe "an". Wer "nur auf diesem Gerät" gewählt hat,
       bekäme sonst doch ein Anmeldefenster. */
    var schalter = zustand.sync && zustand.sync.schalterLesen
      ? Promise.resolve(zustand.sync.schalterLesen()).catch(function () { return true; })
      : Promise.resolve(true);

    return schalter.then(function (an) {
      if (!an) return false;
      return nachholen(dr);
    });
  }

  function nachholen(dr) {
    var leise = dr.stillAnmelden
      ? dr.stillAnmelden().catch(function () { return false; })
      : Promise.resolve(false);

    return leise.then(function (geschafft) {
      if (geschafft || !dr.anmelden) return geschafft;
      /* Einmal geschlossen ist eine Antwort. Jeder Seitenwechsel
         startet die App neu – ohne diese Zeile stünde das Fenster bei
         jedem geöffneten Gerät wieder da. */
      if (abbruchGemerkt()) return false;
      return Promise.resolve(dr.anmelden())
        .then(function () { return true; })
        .catch(function (e) {
          if (e && e.abgebrochen) anmeldungAbgebrochen();
          return false;
        });
    });
  }

  /* ---------- Anmeldefenster geschlossen ----------
     Dann wird gefragt, ob offline weitergearbeitet werden soll. Die
     Frage stellt die Seite, denn nur sie hat Fenster. Hier steht,
     wann sie dran ist und was die Antwort bewirkt. */

  var ABBRUCH = 'homeiq_anmeldung_geschlossen';
  var abbruchOffen = false, abbruchRuf = null;

  /** Gilt nur für diese Sitzung. Für immer gilt erst "offline". */
  function abbruchMerken(an) {
    try {
      if (an) window.sessionStorage.setItem(ABBRUCH, '1');
      else window.sessionStorage.removeItem(ABBRUCH);
    } catch (e) { /* ohne Sitzungsspeicher wird eben öfter gefragt */ }
  }

  function abbruchGemerkt() {
    try { return window.sessionStorage.getItem(ABBRUCH) === '1'; }
    catch (e) { return false; }
  }

  function anmeldungAbgebrochen() {
    abbruchMerken(true);
    if (abbruchRuf) abbruchRuf();
    else abbruchOffen = true;
  }

  /** Die Seite meldet sich an; kam der Abbruch früher, sofort. */
  function beiAnmeldeAbbruch(fn) {
    abbruchRuf = fn;
    if (abbruchOffen) { abbruchOffen = false; fn(); }
  }

  /**
   * "Offline weiterarbeiten": Der Abgleich wird abgeschaltet, dann
   * fragt auch der nächste Start nicht mehr. Anmelden im Menü oder
   * der Schalter hinter der Wolke stoßen es wieder um.
   */
  function offlineArbeiten() {
    if (!zustand.sync) return Promise.resolve();
    return Promise.all([zustand.sync.abschalten(),
      einstellungSetzen('driveGefragt', 'nurLokal')]).then(function () {
      if (!startfrageOffen()) return null;
      /* "Nein" nach einer Neuinstallation: Android hat das alte Konto
         womöglich zurückgespielt. Bliebe es, gingen neue Belege doch
         nach Drive. Erst abmelden, dann gilt die Frage als
         beantwortet – scheitert es, bleibt Drive zu und der nächste
         Start fragt wieder. */
      var d = zustand.drive;
      return Promise.resolve().then(function () { return d.abmelden(); })
        .then(function () { d.startfrageErledigt(); },
          function (e) { if (window.console) console.warn('Abmelden:', e); });
    });
  }

  /** Neu installiert und noch nicht geantwortet? Nur in der App. */
  function startfrageOffen() {
    var d = zustand.drive;
    return !!(d && d.startfrageOffen && d.startfrageOffen());
  }

  /** "Doch anmelden": dasselbe wie beim Start, noch einmal. */
  function anmeldungWiederholen() {
    var dr = zustand.drive;
    if (!dr || !dr.anmelden) return Promise.resolve(false);
    return Promise.resolve().then(function () { return dr.anmelden(); }).then(function () {
      return imHintergrundAbgleichen(startVorgabe).then(function () { return true; });
    }, function (e) {
      if (e && e.abgebrochen) anmeldungAbgebrochen();
      return false;
    });
  }

  /**
   * Gleicht die Belege mit Drive ab.
   *
   * Die Gerätedaten gehen als eine JSON-Datei nach Drive, die
   * Belege einzeln in HomeIQ/Belege. Dieser Abgleich holt, was
   * fehlt, und räumt weg, was zu keinem Dokument mehr gehört.
   *
   * Nicht Teil von sync.js: Dort geht es um zwei Stände derselben
   * Datei und um die Frage, welcher gilt. Ein Beleg wird nie
   * geändert, nur angelegt oder gelöscht – da gibt es nichts zu
   * entscheiden, nur abzugleichen.
   *
   * Wird nichts verändert, kostet der Aufruf eine Abfrage und
   * sonst nichts. Darum ist er gefahrlos mehrfach aufrufbar.
   */
  /**
   * Räumt die Dateien ab, zu denen es keine Beschreibung mehr gibt.
   *
   * `Belege.aufraeumen` gab es von Anfang an, mit genau diesem
   * Kommentar darüber – aufgerufen hat es niemand. Die Folge: Wer
   * ein Gerät löschte, löschte seinen Eintrag; die Fotos und
   * Rechnungen blieben in der IndexedDB liegen, unsichtbar und für
   * immer. Der Abfragedialog verspricht ausdrücklich, dass die
   * Belege mit verschwinden, und die Datenschutzerklärung verspricht
   * bei "Konto löschen" sogar, dass gar nichts zurückbleibt.
   *
   * In Drive heilt sich das von selbst: Der nächste Abgleich wirft
   * Dateien ohne Dokumenteintrag in den Papierkorb (`weg` im Plan).
   * Hier nicht.
   *
   * Scharf ist diese Funktion: Eine leere Liste bekannter Kennungen
   * räumt alles ab. Darum läuft sie nur auf einem Datenstand, der
   * wirklich geladen wurde – auf einem beschädigten wäre sie ein
   * Datenverlust statt einer Aufräumaktion.
   */
  /**
   * Erreicht eine Löschung jetzt auch Drive?
   *
   * Sie muss es, sonst hält sie nicht. Beim nächsten Abgleich
   * führt sync.js beide Seiten zusammen, und ein Gerät, das nur
   * noch in Drive steht, bleibt dabei erhalten – es kommt also
   * zurück. Einen Vermerk "das war Absicht" gibt es nicht.
   *
   * Besonders still ist der Fall, in dem hier gar kein Gerät mehr
   * steht: Dann gewinnt Drive ohne Rückfrage. Das ist Absicht und
   * hat einen Preis gehabt – die Frage mit der leeren Seite als
   * Wahl kostete am 21.12.2026 sieben erfasste Geräte. Richtig
   * bleibt sie trotzdem, also muss die Warnung vor dem Löschen
   * stehen und nicht die Frage danach.
   *
   * Rückgabe: null, wenn die Löschung ankommt oder Drive hier
   * keine Rolle spielt, sonst 'abgeschaltet' | 'anmeldung' |
   * 'fehler'.
   */
  function loeschHindernis() {
    var dr = zustand.drive, sy = zustand.sync;
    if (!dr || !sy || !sy.zustand) return null;

    /* Wer nie verbunden war, hat dort auch nichts liegen. Eine
       Warnung über Drive wäre dann nur Lärm. */
    var st = dr.status ? dr.status() : null;
    if (!st || (!st.verbunden && !st.konto)) return null;

    var l = sy.zustand();
    if (l.drive === 'pro') return 'pro';
    if (l.anmeldungFehlt) return 'anmeldung';
    if (l.drive === 'fehler') return 'fehler';
    if (l.drive === 'abgeschaltet') return 'abgeschaltet';
    return null;
  }

  function belegeAufraeumen() {
    var nichts = { entfernt: 0, bytes: 0 };
    if (!zustand.belege || !window.BelegeDrive) return Promise.resolve(nichts);
    if (zustand.defekt) return Promise.resolve(nichts);
    if (!zustand.bestand || !Array.isArray(zustand.bestand.objekte)) {
      return Promise.resolve(nichts);
    }

    var bekannt = window.BelegeDrive.dokumenteAus(zustand.bestand)
      .map(function (d) { return d.id; });

    return zustand.belege.aufraeumen(bekannt).catch(function (e) {
      /* Nicht aufräumen zu können ist ärgerlich, aber kein Grund,
         das Löschen scheitern zu lassen – das Gerät ist weg, und
         der nächste Versuch räumt nach. */
      if (window.console) console.warn('Belege aufräumen:', e);
      return nichts;
    });
  }

  /**
   * Räumt die Dateien gelöschter Dokumente sofort aus Drive.
   *
   * Das Gegenstück zu `belegHochladen`. Angelegt wurde immer
   * sofort hochgeladen, gelöscht aber nur lokal: Die Datei in
   * Drive blieb bis zum nächsten vollen Abgleich liegen, und den
   * musste jemand von Hand anstoßen. Wer ein Gerät löschte und
   * nicht daran dachte, hatte seine Fotos auf Jahre dort stehen.
   *
   * Dieselben Schranken wie beim Hochladen: ohne Plattform, ohne
   * Anmeldung oder bei beschädigtem Stand passiert nichts. Wirft
   * nie - das Gerät ist gelöscht, auch wenn Drive gerade nicht
   * erreichbar ist, und der nächste Abgleich räumt nach.
   */
  function belegeEntfernen(dokumente) {
    var nichts = { entfernt: 0, fehler: [] };
    if (!window.BelegeDrive || !window.BelegeDrive.wegraeumen) {
      return Promise.resolve(nichts);
    }
    if (!zustand.drive || !dokumente || !dokumente.length) {
      return Promise.resolve(nichts);
    }
    if (!plattform().belege) return Promise.resolve(nichts);
    if (zustand.defekt) return Promise.resolve(nichts);
    /* Ohne Pro ändert sich in Drive nichts, auch nicht zum Löschen.
       Die Warnung davor steht vor der Frage (loeschHindernis). */
    if (proDriveGesperrt()) return Promise.resolve(nichts);

    var st = zustand.drive.status && zustand.drive.status();
    if (!st || !st.angemeldet) return Promise.resolve(nichts);

    return window.BelegeDrive.wegraeumen({
      drive: zustand.drive,
      dokumente: dokumente
    }).catch(function (e) {
      if (window.console) console.warn('Belege entfernen:', e);
      return nichts;
    });
  }

  /**
   * Bringt einen frisch angelegten Beleg sofort nach Drive.
   *
   * Der volle Abgleich lief bisher nur auf Knopfdruck in der
   * Übersicht. Wer ein Gerät anlegte und vier Seiten Handbuch
   * fotografierte, hatte die Bilder danach auf genau einem
   * Telefon - und beim nächsten Handywechsel gar nicht mehr.
   *
   * Hier geht nur diese eine Datei hinauf: kein Listen, kein
   * Aufräumen. Scheitert es, ist nichts verloren - der Beleg liegt
   * lokal, und der nächste Abgleich nimmt ihn mit. Deshalb wirft
   * diese Funktion auch nie; sie meldet nur, was war.
   */
  function belegHochladen(dokument) {
    var leer = { erfolg: false, grund: 'nichtMoeglich' };
    if (!window.BelegeDrive || !window.BelegeDrive.hochladen) return Promise.resolve(leer);
    if (!zustand.belege || !zustand.drive || !dokument) return Promise.resolve(leer);
    if (!plattform().belege) return Promise.resolve(leer);
    if (zustand.defekt) return Promise.resolve(leer);
    /* Ohne Pro bleibt der Beleg hier, aber mit Vermerk: Kommt Pro,
       steht in der Übersicht, was noch hinauf muss. */
    if (proDriveGesperrt()) {
      var zu = { erfolg: false, grund: 'pro' };
      return Promise.resolve(vermerkSetzen(dokument.id, zu) ? speichernTechnisch() : null)
        .then(function () { return zu; });
    }

    var st = zustand.drive.status && zustand.drive.status();
    if (!st || !st.angemeldet) return Promise.resolve(leer);

    /* Erst der Beleg, dann die Daten – sonst steht er in Drive als
       "noch nicht oben", obwohl er dort liegt. */
    var weiter = zustand.sync && zustand.sync.anhalten
      ? zustand.sync.anhalten() : function () { };

    return window.BelegeDrive.hochladen({
      belege: zustand.belege,
      drive: zustand.drive,
      dokument: dokument,
      stand: zustand.bestand
    }).then(function (r) {
      /* Auch hier über die Kennung, nicht über den Verweis: Das
         Hochladen einer großen Seite dauert, und der Datenabgleich
         wartet nicht. */
      var geaendert = r && r.erfolg
        ? kennungenEintragen([{ id: dokument.id, driveFileId: r.driveFileId }])
        : false;
      if (vermerkSetzen(dokument.id, r)) geaendert = true;
      if (geaendert || (r && r.standGeaendert)) {
        return speichernTechnisch().then(function () { return r; });
      }
      return r;
    }).catch(function (e) {
      var r = { erfolg: false, grund: 'fehler',
        fehler: (e && e.message) ? e.message : String(e) };
      if (vermerkSetzen(dokument.id, r)) {
        return speichernTechnisch().then(function () { return r; });
      }
      return r;
    }).then(function (r) { weiter(); return r; },
      function (e) { weiter(); throw e; });
  }

  /**
   * Hält fest, dass ein Beleg noch nicht oben ist - oder dass er es
   * jetzt ist.
   *
   * Ohne diesen Vermerk versuchte es niemand ein zweites Mal. Wer
   * im Heizungskeller ohne Netz eine Rechnung fotografiert, hat
   * sie danach auf genau einem Gerät, und die App zeigt sie an,
   * als wäre alles in Ordnung. Gemerkt hat man es erst, wenn das
   * Telefon weg war.
   *
   * Der Vermerk steht am Dokument und geht damit auch zum zweiten
   * Gerät. Das ist Absicht: Dort kann man wenigstens sehen, dass
   * etwas fehlt - versuchen wird es nur das Gerät, auf dem die
   * Datei liegt.
   *
   * Gibt zurück, ob sich etwas geändert hat.
   */
  function vermerkSetzen(id, r) {
    if (!window.BelegeDrive || !id) return false;
    /* "Nicht möglich" und "nicht lokal" sind keine Fehlschläge,
       sondern Zustände: ohne Drive-Anbindung oder ohne Datei gibt
       es nichts nachzuholen. */
    var ruhig = { nichtMoeglich: true, nichtLokal: true, keinDrive: true, schonDort: true };
    var offen = !!(r && !r.erfolg && !ruhig[r.grund]);

    var geaendert = false;
    window.BelegeDrive.dokumenteAus(zustand.bestand || {}).forEach(function (d) {
      if (d.id !== id) return;
      if (offen && !d.hochOffen) { d.hochOffen = true; geaendert = true; }
      if (!offen && r && r.erfolg && d.hochOffen) { delete d.hochOffen; geaendert = true; }
    });
    return geaendert;
  }

  /**
   * Welche Belege noch auf ihren Weg nach Drive warten.
   *
   * Ohne Pro keine: Der Hinweis böte sonst einen Knopf an, der
   * nichts tut. Die Vermerke bleiben und zählen wieder mit Pro.
   */
  function offeneBelege() {
    if (!window.BelegeDrive || proDriveGesperrt()) return [];
    return window.BelegeDrive.dokumenteAus(zustand.bestand || {})
      .filter(function (d) { return d.hochOffen; });
  }

  /**
   * Holt nach, was liegen geblieben ist.
   *
   * Läuft nicht beim Start - das würde jeden Start um eine
   * Drive-Abfrage verlängern, für einen Fall, der selten eintritt.
   * Stattdessen bei Gelegenheiten, die ohnehin stattfinden: nach
   * der nächsten Aufnahme und beim Sichern von Hand.
   *
   * Nacheinander, nicht alles auf einmal: Wer mit dem Telefon aus
   * dem Funkloch kommt, soll nicht zehn gleichzeitige
   * Übertragungen starten.
   */
  function offeneNachholen() {
    var offen = offeneBelege();
    var bericht = { versucht: 0, geschafft: 0, geholt: 0, fehlt: 0 };
    if (!offen.length) return Promise.resolve(bericht);

    var kette = Promise.resolve();
    offen.forEach(function (d) {
      kette = kette.then(function () {
        bericht.versucht++;
        return belegHochladen(d).then(function (r) {
          if (r && r.erfolg) { bericht.geschafft++; return null; }
          if (!r || r.grund !== 'nichtLokal') return null;
          /* Hier liegt die Datei nicht, also gibt es nichts
             hochzuladen. Meist ist sie längst oben, und nur der
             Vermerk ist alt – etwa nach einer Neuinstallation. */
          return ausDriveHolen(d).then(function (lage) {
            if (lage) bericht[lage]++;
          });
        });
      });
    });
    return kette.then(function () { return bericht; });
  }

  /**
   * Holt eine Datei, die hier fehlt. Gibt 'geholt', 'fehlt' (auch in
   * Drive nicht) oder null, wenn es sich gerade nicht sagen lässt.
   */
  function ausDriveHolen(d) {
    return window.BelegeDrive.nachladen({
      belege: zustand.belege, drive: zustand.drive, dokument: d
    }).then(function (r) {
      if (!r || !r.erfolg) {
        return r && (r.grund === 'keineKennung' || r.grund === 'nichtInDrive') ? 'fehlt' : null;
      }
      kennungenEintragen([{ id: d.id, driveFileId: d.driveFileId }]);
      return speichernTechnisch().then(function () { return 'geholt'; });
    }).catch(function () { return null; });
  }

  /**
   * Liegen die offenen Belege hier, oder fehlen sie hier?
   *
   * Der Vermerk allein sagt es nicht: Er reist mit den Daten mit, auch
   * auf Geräte, die die Datei nie hatten.
   */
  function offeneLage() {
    var lage = { hier: 0, fehlt: 0 };
    if (!zustand.belege) return Promise.resolve(lage);
    return Promise.all(offeneBelege().map(function (d) {
      return Promise.resolve(zustand.belege.holen(d.id)).then(function (e) {
        lage[e && e.inhalt ? 'hier' : 'fehlt']++;
      });
    })).then(function () { return lage; });
  }

  /**
   * Holt die Datei zu einer Dokumentkennung - notfalls aus Drive.
   *
   * Gedacht für das Gerätebild: Die Liste und die Akte zeigen es
   * aus dem Belegspeicher, und was dort nicht liegt, blieb bisher
   * unsichtbar. Auf dem zweiten Gerät war das der Normalfall -
   * das Foto entsteht auf dem Telefon, der Browser kennt nur den
   * Datensatz. Ein Beleg kennt diesen Weg seit je; ein Bild ist
   * nichts anderes als ein Dokument mit der Art "bild".
   *
   * Gibt den Inhalt zurück oder null. Wirft nie: Ein Bild, das
   * nicht kommt, ist kein Grund, eine Liste nicht zu zeichnen.
   */
  function belegBesorgen(id) {
    if (!id || !zustand.belege) return Promise.resolve(null);

    return Promise.resolve(zustand.belege.holen(id)).then(function (e) {
      if (e && e.inhalt) return e.inhalt;
      if (!window.BelegeDrive || !zustand.drive || !plattform().belege) return null;

      var st = zustand.drive.status && zustand.drive.status();
      if (!st || !st.angemeldet) return null;

      var dok = window.BelegeDrive.dokumenteAus(zustand.bestand || {})
        .filter(function (d) { return d.id === id; })[0];
      if (!dok) return null;

      return window.BelegeDrive.nachladen({
        belege: zustand.belege, drive: zustand.drive, dokument: dok
      }).then(function (r) {
        if (!r || !r.erfolg || !r.eintrag) return null;
        /* Beim Holen kann eine Drive-Kennung dazugekommen sein.
           Die gehört in den gespeicherten Stand, sonst sucht das
           nächste Mal wieder von vorn. */
        if (dok.driveFileId && r.eintrag) {
          Promise.resolve(speichernTechnisch()).catch(function () { });
        }
        return r.eintrag.inhalt || null;
      });
    }).catch(function () { return null; });
  }

  /**
   * Trägt Drive-Kennungen in den Stand ein, der gerade gilt.
   *
   * Gesucht wird über die Kennung des Dokuments, nicht über eine
   * gemerkte Objektverweisung: Ein Verweis überlebt das
   * Austauschen des Standes nicht, eine Kennung schon.
   *
   * Gibt zurück, ob sich etwas geändert hat.
   */
  function kennungenEintragen(kennungen) {
    if (!kennungen || !kennungen.length || !window.BelegeDrive) return false;
    var nach = {};
    kennungen.forEach(function (k) { if (k && k.id) nach[k.id] = k.driveFileId; });

    var geaendert = false;
    window.BelegeDrive.dokumenteAus(zustand.bestand || {}).forEach(function (d) {
      var neu = nach[d.id];
      if (!neu) return;
      if (d.driveFileId !== neu) { d.driveFileId = neu; geaendert = true; }
      /* Oben angekommen heißt: nichts mehr nachzuholen. Auch wenn
         es der große Abgleich war und nicht das sofortige
         Hochladen - sonst bliebe der Vermerk ewig stehen und die
         Übersicht meldete einen Rückstand, den es nicht gibt. */
      if (d.hochOffen) { delete d.hochOffen; geaendert = true; }
    });
    return geaendert;
  }

  function belegeAbgleichen() {
    var leer = { hochgeladen: 0, geladen: 0, entfernt: 0, verwaist: [],
      fehler: [], nichtGeloescht: 0 };
    if (!window.BelegeDrive) return Promise.resolve(leer);
    if (!zustand.belege || !zustand.drive || !zustand.bestand) return Promise.resolve(leer);
    if (!plattform().belege) return Promise.resolve(leer);
    /* Ansehen bleibt: `belegBesorgen` holt einzelne Dateien weiter
       aus Drive. Eine Rechnung, die nur dort liegt, darf nicht
       verschwinden, weil ein Abo endet. */
    if (proDriveGesperrt()) return Promise.resolve(leer);

    var st = zustand.drive.status && zustand.drive.status();
    if (!st || !st.angemeldet) return Promise.resolve(leer);

    /* Nicht auf einem Stand arbeiten, der nicht gilt.
       -------------------------------------------------------------
       Der Belegabgleich räumt in Drive auf, und wer aufräumt, muss
       wissen, was gebraucht wird. Ein beschädigter Stand weiß das
       nicht, und ein Stand ohne ein einziges Gerät auch nicht – auf
       einem frisch eingerichteten Telefon steht er nur noch nicht
       zur Verfügung.

       Genau daran sind am 25.12.2026 acht Belege in den Papierkorb
       gewandert: angemeldet, Abgleich gestartet, lokaler Stand noch
       leer. Die zweite Bremse sitzt in belege-drive.js; diese hier
       spart den Weg dorthin. */
    if (zustand.defekt) return Promise.resolve(leer);
    if (!window.Sync || !window.Sync.erzeuge) return Promise.resolve(leer);
    if (zustand.sync && zustand.sync.istLeer
        && zustand.sync.istLeer(zustand.bestand)) {
      return Promise.resolve(leer);
    }

    var lb = ladebalken();
    var marke = lb ? lb.an('belege') : null;
    function fertig(w) { if (lb && marke) lb.aus(marke); return w; }

    return window.BelegeDrive.abgleichen({
      belege: zustand.belege,
      drive: zustand.drive,
      stand: zustand.bestand
    }).then(function (e) {
      /* Die Kennungen in den Stand eintragen, der jetzt gilt.
         -------------------------------------------------------
         Nicht in den, der beim Start des Abgleichs galt: Zehn
         Dateien dauern eine halbe Minute, und in dieser Zeit kann
         der Datenabgleich `zustand.bestand` gegen eine frisch aus
         Drive gelesene Fassung getauscht haben. Dann zeigen die
         Dokumente, die der Belegabgleich in der Hand hält, ins
         Leere - und die Kennungen wären still verloren. Genau so
         sind am 26.12.2026 zehn Stück verschwunden, während die
         Dateien oben ankamen. */
      var geaendert = kennungenEintragen(e.kennungen);
      if (geaendert || e.standGeaendert) {
        return speichernTechnisch().then(function () { return e; });
      }
      return e;
    }).then(function (e) {
      if (e.fehler.length) return e;
      /* Eine geladene Sicherung ist jetzt auch in Drive. */
      return einstellungLesen('geladen', null).then(function (da) {
        return da ? einstellungSetzen('geladen', null) : null;
      }).then(function () { return e; });
    }).then(fertig, function (f) { fertig(); throw f; });
  }

  window.App = {
    starten: starten,
    serverUrl: serverUrl,
    belegeAbgleichen: belegeAbgleichen,
    belegHochladen: belegHochladen,
    belegBesorgen: belegBesorgen,
    offeneBelege: offeneBelege,
    offeneNachholen: offeneNachholen,
    offeneLage: offeneLage,
    belegeAufraeumen: belegeAufraeumen,
    belegeEntfernen: belegeEntfernen,
    erinnerungenPflegen: erinnerungenPflegen,
    loeschHindernis: loeschHindernis,
    plattform: plattform,
    nachUebernahme: nachUebernahme,
    ersetzen: ersetzen,
    anmeldungNachholen: anmeldungNachholen,
    haushalte: haushalte,
    haushaltWechseln: haushaltWechseln,
    haushaltAnlegen: haushaltAnlegen,
    haushaltUmbenennen: haushaltUmbenennen,
    haushaltLoeschen: haushaltLoeschen,
    haushaltFuerGeraet: haushaltFuerGeraet,
    einstellungLesen: einstellungLesen,
    einstellungSetzen: einstellungSetzen,
    speichern: speichern,
    proStand: proStand,
    proVorbereiten: proVorbereiten,
    proLaden: proLaden,
    proDriveGesperrt: proDriveGesperrt,
    proKeinMerken: proKeinMerken,
    haushaltErlaubt: haushaltErlaubt,
    tokenBesorgen: tokenBesorgen,
    tokenGrund: tokenGrund,
    abbruchMerken: abbruchMerken,
    abbruchGemerkt: abbruchGemerkt,
    beiAnmeldeAbbruch: beiAnmeldeAbbruch,
    offlineArbeiten: offlineArbeiten,
    startfrageOffen: startfrageOffen,
    anmeldungWiederholen: anmeldungWiederholen,
    zuruecksetzen: zuruecksetzen,
    lageText: lageText,
    zustand: zustand
  };
})();
