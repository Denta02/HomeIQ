/**
 * HomeIQ – Drive-Adapter für den Browser
 * ------------------------------------------------------------------
 * Erfüllt dieselbe Schnittstelle wie `drive.js` (Android):
 *
 *   laden()        -> Promise<Objekt|null>
 *   sichern(obj)   -> Promise<void>
 *
 * Dazu zwei freiwillige Erweiterungen, die `sync.js` nutzt, wenn es
 * sie vorfindet:
 *
 *   stand()        -> Promise<Zahl|null>   Stand ohne Herunterladen
 *   status()       -> { angemeldet, konto }
 *
 * `stand()` ist der Grund, warum der Stand zusätzlich in
 * `appProperties` der Drive-Datei liegt und nicht nur im Inhalt: So
 * lässt sich vergleichen, ohne die Datei zu holen. Bei einem Gerät
 * mit mobilem Datentarif ist das der Unterschied zwischen einem
 * Kilobyte und dem vollen Bestand.
 *
 * Alles von außen Kommende wird hereingereicht – Google Identity
 * Services, fetch, der Sitzungsspeicher –, damit sich der Adapter
 * ohne Browser und ohne Netz testen lässt.
 */

'use strict';

/**
 * Rechte, die beim Anmelden erfragt werden.
 *
 * `drive.file` ist das, wofür die Anmeldung da ist: die eigene Datei
 * im Drive des Nutzers. `openid email` kommt hinzu, damit der Server
 * das Token einem Konto zuordnen kann – ohne das nennt Google beim
 * Prüfen keine Adresse, und eine Anmeldepflicht am KI-Endpunkt wäre
 * nicht umsetzbar.
 *
 * Geprüft wird nach dem Dialog nur `drive.file`: das ist das Recht
 * mit eigenem Häkchen, das man abwählen kann. Die beiden anderen
 * gehören zur Anmeldung selbst.
 */
var PFLICHT_SCOPE = 'https://www.googleapis.com/auth/drive.file';
var SCOPE = 'openid email ' + PFLICHT_SCOPE;
var DATEINAME = 'homeiq_daten.json';

/* Wie lange der stille Anmeldeversuch bekommt. Google meldet sich
   nicht immer – weder mit Erfolg noch mit Fehler. Ohne diese Grenze
   haengt der Start daran, und der Mensch sieht eine Seite, die nicht
   fertig wird. Drei Sekunden, wie in VehicleIQ. */
var STILL_FRIST_MS = 3000;

/* Ordner wie in VehicleIQ: ein Ordner für die App, darunter die
   Daten und die Belege getrennt. Eine lose Datei in der Wurzel des
   Drive geht zwischen allem anderen unter, und beim Löschen weiß
   niemand, was dazugehört. */
var ORDNER = 'HomeIQ';
var ORDNER_DATEN = 'Daten';
var ORDNER_BELEGE = 'Belege';
var ORDNER_MIME = 'application/vnd.google-apps.folder';

function erzeugeDriveWeb(optionen) {
  var o = optionen || {};
  var clientId = o.clientId || '';
  var scope = o.scope || SCOPE;
  var dateiname = o.dateiname || DATEINAME;
  /* Einstellbar, damit der Zeitablauf prüfbar ist, ohne dass ein
     Test drei Sekunden wartet. */
  var stillFristMs = o.stillFristMs || STILL_FRIST_MS;

  /**
   * Google Identity Services wird mit `async` geladen und ist beim
   * Start der App oft noch nicht da. Deshalb wird `window.google`
   * bei jedem Zugriff frisch gelesen statt einmal festgehalten –
   * sonst bliebe der Adapter für die ganze Sitzung "nicht
   * verfügbar", nur weil das Skript ein paar Millisekunden später
   * fertig war.
   *
   * Ein hereingereichtes `google` gewinnt, auch wenn es null ist:
   * so lässt sich im Test das Fehlen nachstellen.
   */
  var gisFest = o.google;
  function gisHolen() {
    if (gisFest !== undefined) return gisFest;
    return (typeof window !== 'undefined') ? window.google : null;
  }
  var hole = o.fetchFn || (typeof fetch !== 'undefined' ? fetch : null);
  var jetzt = o.jetzt || function () { return Date.now(); };

  var sitzung = o.sitzung || (typeof sessionStorage !== 'undefined' ? sessionStorage : null);
  /* Zwei Ablagen mit verschiedener Lebensdauer.
     Das Token gehört in die Sitzung: Es ist ein Schlüssel, lebt
     eine Stunde und hat nichts im dauerhaften Speicher zu suchen.
     Dass jemand angemeldet WAR und mit welchem Konto, muss dagegen
     den Neustart überleben – sonst weiß die App beim Öffnen nicht
     mehr, dass sie die Anmeldung nachholen soll, und tut gar
     nichts. Genau daran lag es. */
  var dauer = o.dauerhaft ||
    (typeof localStorage !== 'undefined' ? localStorage : null);
  var merker = {};
  var dauerMerker = {};

  function dauerSetzen(k, v) {
    if (dauer) { try { dauer.setItem(k, v); return; } catch (e) { /* gesperrt */ } }
    dauerMerker[k] = v;
  }
  function dauerLesen(k) {
    if (dauer) { try { return dauer.getItem(k); } catch (e) { /* gesperrt */ } }
    return Object.prototype.hasOwnProperty.call(dauerMerker, k) ? dauerMerker[k] : null;
  }
  function dauerLoeschen(k) {
    if (dauer) { try { dauer.removeItem(k); } catch (e) { /* gesperrt */ } }
    delete dauerMerker[k];
  }
  function merkeSetzen(k, v) {
    if (sitzung) { try { sitzung.setItem(k, v); return; } catch (e) { /* gesperrt */ } }
    merker[k] = v;
  }
  function merkeLesen(k) {
    if (sitzung) { try { return sitzung.getItem(k); } catch (e) { /* gesperrt */ } }
    return Object.prototype.hasOwnProperty.call(merker, k) ? merker[k] : null;
  }
  function merkeLoeschen(k) {
    if (sitzung) { try { sitzung.removeItem(k); } catch (e) { /* gesperrt */ } }
    delete merker[k];
  }

  var token = null;
  var konto = null;
  /* null = noch nicht nachgesehen, 0 = keine Grenze bekannt. */
  var gueltigBis = null;

  function vorhanden() {
    var g = gisHolen();
    return !!(clientId && g && g.accounts && g.accounts.oauth2 && hole);
  }

  /* ---------- Anmeldung ---------- */

  /**
   * Holt ein Zugriffstoken.
   * `still` versucht es ohne Dialog – das klappt nur, wenn die
   * Berechtigung schon erteilt wurde.
   * `erzwingeAuswahl` zeigt die Kontoauswahl auch dann, wenn Google
   * längst ein Konto kennt. Ohne das führt "Konto wechseln" wortlos
   * zurück auf dasselbe Konto.
   */
  function tokenHolen(still, erzwingeAuswahl) {
    if (!vorhanden()) {
      return Promise.reject(new Error('Google Identity Services ist nicht geladen oder die Client-ID fehlt.'));
    }

    return new Promise(function (aufloesen, ablehnen) {
      /* Der stille Versuch kennt keinen Fehlschlag, nur ein Nein.
         Er laeuft beim Start ohne Zutun des Menschen; dass Google
         ohne Dialog kein Token hergibt, ist der Normalfall fuer
         jeden, der sich nie angemeldet hat. Das als Fehler zu
         behandeln hiesse, beim Oeffnen der Seite einen roten
         Kasten zu zeigen, an dem nichts kaputt ist. */
      var erledigt = false;
      function nein() {
        if (erledigt) return;
        erledigt = true;
        aufloesen(null);
      }
      function ja(wert) {
        if (erledigt) return;
        erledigt = true;
        aufloesen(wert);
      }
      function schiefgegangen(e) {
        if (erledigt) return;
        erledigt = true;
        if (still) { aufloesen(null); return; }
        ablehnen(e);
      }

      /* Der Mensch hat abgelehnt. Ein Fenster, das der Browser
         blockiert hat, zählt nicht dazu: Das hat er nie gesehen. */
      function abgelehnt(text) {
        var e = new Error(text);
        e.abgebrochen = true;
        schiefgegangen(e);
      }

      if (still) setTimeout(nein, stillFristMs);

      var klient = gisHolen().accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: scope,
        prompt: still ? 'none' : (erzwingeAuswahl ? 'select_account' : ''),
        callback: function (antwort) {
          if (antwort.error === 'access_denied') { abgelehnt('Anmeldung abgebrochen.'); return; }
          if (antwort.error) { schiefgegangen(new Error(String(antwort.error))); return; }

          /* Der Nutzer kann im Google-Dialog das Häkchen für Drive
             weglassen. Dann ist das Token gültig, aber wertlos –
             und ohne diese Prüfung scheitert erst der nächste
             Aufruf, mit einer Fehlermeldung, die niemand versteht. */
          var alleErteilt = gisHolen().accounts.oauth2.hasGrantedAllScopes
            ? gisHolen().accounts.oauth2.hasGrantedAllScopes(antwort, PFLICHT_SCOPE)
            : true;
          if (!alleErteilt) {
            abgelehnt('Im Google-Dialog wurde der Zugriff auf Drive nicht erlaubt.');
            return;
          }

          token = antwort.access_token;
          merkeSetzen('homeiq_token', token);
          /* Google nennt die Laufzeit (meist 3600 Sekunden). Ohne
             sie halten wir ein totes Token fuer eine gueltige
             Anmeldung, zeigen "Angemeldet als ..." und laufen bei
             jedem Zugriff in ein 401. Eine Minute Abzug, damit
             nicht genau an der Grenze gescheitert wird. */
          var dauer = Number(antwort.expires_in) || 3600;
          gueltigBis = jetzt() + Math.max(0, dauer - 60) * 1000;
          merkeSetzen('homeiq_token_bis', String(gueltigBis));
          ja(token);
        },
        error_callback: function (fehler) {
          var art = (fehler && fehler.type) || 'unbekannt';
          if (art === 'popup_closed') { abgelehnt('Anmeldung abgebrochen.'); return; }
          schiefgegangen(new Error('Anmeldung abgebrochen: ' + art));
        }
      });
      klient.requestAccessToken();
    });
  }

  function anmelden(erzwingeAuswahl) {
    /* Beim Kontowechsel muss das alte Token weg, bevor das neue kommt.
       Sonst bleibt bei einem Abbruch das alte Konto scheinbar neu
       angemeldet. */
    if (erzwingeAuswahl) { token = null; konto = null; }
    return tokenHolen(false, !!erzwingeAuswahl)
      .then(function () {
        /* Sofort vermerken, vor dem Abruf der Adresse. Das Konto
           wird ueber einen zweiten Aufruf geholt, und der kann
           scheitern – dann bliebe ohne diese Zeile nichts zurueck,
           was beim naechsten Start sagt, dass hier jemand mit
           Drive arbeitet. Die App faenge jedes Mal bei null an. */
        dauerSetzen('homeiq_verbunden', '1');
        return kontoLaden();
      })
      .then(function () { return true; });
  }

  function kontoLaden() {
    if (!token) return Promise.resolve(null);
    return hole('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: 'Bearer ' + token }
    }).then(function (a) {
      if (!a.ok) return null;
      return a.json();
    }).then(function (info) {
      konto = (info && info.email) ? String(info.email).toLowerCase() : null;
      if (konto) dauerSetzen('homeiq_konto', konto);
      return konto;
    }).catch(function () { return null; });
  }

  function abmelden() {
    var alt = token;
    token = null;
    konto = null;
    merkeLoeschen('homeiq_token');
    merkeLoeschen('homeiq_token_bis');
    dauerLoeschen('homeiq_konto');
    dauerLoeschen('homeiq_verbunden');
    gueltigBis = 0;
    var g = gisHolen();
    if (alt && g && g.accounts && g.accounts.oauth2 && g.accounts.oauth2.revoke) {
      try { g.accounts.oauth2.revoke(alt, function () {}); } catch (e) { /* egal */ }
    }
    return Promise.resolve(true);
  }

  /**
   * Das Zugriffstoken für Aufrufe an den eigenen Server.
   *
   * Es verlässt die App nur in Richtung `/api/ki`, wo der Server es
   * bei Google prüft und daraus die Kontoadresse erfährt. An fremde
   * Adressen geht es nie.
   */
  function tokenLesen() {
    return tokenGueltig() ? token : null;
  }

  /**
   * Das gespeicherte Token, sofern es noch leben kann.
   *
   * Ein abgelaufenes Token wird gleich vergessen. Es mitzuschicken
   * kostet einen Aufruf, bringt ein 401 und loest den stillen
   * Nachholversuch aus – samt dem kurz aufblitzenden Fenster, das
   * niemand zuordnen kann.
   */
  function tokenGueltig() {
    if (!token) token = merkeLesen('homeiq_token');
    if (!token) return false;
    if (gueltigBis === null) {
      var g = Number(merkeLesen('homeiq_token_bis'));
      gueltigBis = g > 0 ? g : 0;
    }
    /* Ohne vermerkte Grenze gilt es als abgelaufen.
       Vorher bekam ein solches Token eine Chance - das war falsch
       gedacht. Zugriffstoken leben eine Stunde; eines ohne Grenze
       stammt aus einer Sitzung vor dieser Zaehlung und ist mit
       grosser Wahrscheinlichkeit tot. Es durchzulassen heisst:
       "angemeldet" anzeigen, bei jeder Anfrage ein 401 kassieren
       und den Abgleich stillschweigend aufgeben - ohne dass
       jemand erfaehrt, dass eine Anmeldung fehlt.
       Der Preis ist eine einmalige Anmeldung. Das ist weniger
       schlimm als eine Anzeige, die nicht stimmt. */
    if (!gueltigBis) { tokenVergessen(); return false; }
    if (jetzt() < gueltigBis) return true;
    tokenVergessen();
    return false;
  }

  /** Token weg, Konto bleibt – der Mensch war ja angemeldet. */
  function tokenVergessen() {
    token = null;
    gueltigBis = 0;
    merkeLoeschen('homeiq_token');
    merkeLoeschen('homeiq_token_bis');
  }

  function status() {
    var lebt = tokenGueltig();
    /* Auch aus der Sitzung lesen: Wer sich vor dieser Änderung
       angemeldet hat, hat das Konto noch dort liegen. */
    if (!konto) konto = dauerLesen('homeiq_konto') || merkeLesen('homeiq_konto');
    if (konto && !dauerLesen('homeiq_konto')) dauerSetzen('homeiq_konto', konto);
    return {
      angemeldet: lebt,
      /* War hier schon einmal jemand mit Drive zugange? Beantwortet
         die Frage, ob der Start eine Anmeldung nachholen soll.
         Getrennt von `konto`, weil die Adresse an einem zweiten
         Aufruf haengt, der scheitern darf. */
      verbunden: !!(dauerLesen('homeiq_verbunden') || dauerLesen('homeiq_konto')),
      konto: konto,
      fehler: vorhanden() ? null : 'Google Identity Services nicht verfügbar.',
      bruecke: vorhanden()
    };
  }

  /* ---------- Zugriff ---------- */

  /**
   * Ruft Drive auf. Bei 401 wird genau einmal still ein neues Token
   * geholt und wiederholt – Zugriffstoken laufen nach etwa einer
   * Stunde ab, und das soll den Nutzer nichts angehen.
   */
  /**
   * Kein Fehler im eigentlichen Sinn, sondern eine Lage: Es liegt
   * keine gueltige Anmeldung vor. Der Aufrufer erkennt sie am
   * Merkmal, nicht am Wortlaut – Texte aendern sich.
   */
  function nichtAngemeldet() {
    var e = new Error('Nicht bei Google angemeldet.');
    e.nichtAngemeldet = true;
    return e;
  }

  /**
   * Markiert einen Fehler als Verbindungsproblem.
   *
   * fetch wirft bei fehlender Verbindung einen TypeError – und
   * genauso, wenn der Browser die Anfrage abbricht, weil die Seite
   * verlassen wird. Beides kommt hier an; auseinanderhalten kann
   * das nur, wer weiß, ob gerade jemand die Seite verlässt. Darum
   * wird hier nur benannt, nicht geurteilt.
   */
  function alsNetz(e) {
    if (e && !e.status) e.netz = true;
    return e;
  }

  function driveHole(url, einstellungen) {
    if (!token) token = merkeLesen('homeiq_token');

    var senden = function () {
      var e = einstellungen || {};
      var kopf = {};
      Object.keys(e.headers || {}).forEach(function (k) { kopf[k] = e.headers[k]; });
      kopf.Authorization = 'Bearer ' + token;
      var neu = {};
      Object.keys(e).forEach(function (k) { neu[k] = e[k]; });
      neu.headers = kopf;
      return hole(url, neu).catch(function (f) { throw alsNetz(f); });
    };

    /* Ohne Token wird still eines geholt. Gibt Google keines her,
       ist das kein Ausfall, sondern schlicht: nicht angemeldet.
       Der Unterschied entscheidet, was der Mensch zu sehen
       bekommt – ein roter Kasten oder ein Knopf zum Anmelden. */
    var zuerst = tokenGueltig()
      ? senden()
      : tokenHolen(true).then(function (t) {
          if (!t) throw nichtAngemeldet();
          return senden();
        });

    return zuerst.then(function (antwort) {
      if (antwort.status !== 401) return antwort;
      /* Das gespeicherte Token taugt nicht mehr. Es wegzuwerfen ist
         wichtiger als der Nachholversuch: Bleibt es liegen, meldet
         die Oberflaeche weiter "angemeldet", und jeder Zugriff
         laeuft erneut in ein 401 samt aufblitzendem Fenster. */
      tokenVergessen();
      return tokenHolen(true).then(function (t) {
        if (!t) throw nichtAngemeldet();
        return senden();
      });
    }).then(function (antwort) {
      if (antwort.ok) return antwort;
      return antwort.json().catch(function () { return null; }).then(function (koerper) {
        var grund = (koerper && koerper.error && koerper.error.errors &&
                     koerper.error.errors[0] && koerper.error.errors[0].reason) || '';
        var fehler = new Error('Drive antwortete mit ' + antwort.status +
          (grund ? ' (' + grund + ')' : ''));
        fehler.status = antwort.status;
        fehler.grund = grund;
        throw fehler;
      });
    });
  }

  /**
   * Fehlerart für die Anzeige. Aus VehicleIQ übernommen: ein voller
   * Drive und eine fehlende Berechtigung verlangen völlig
   * verschiedene Reaktionen des Nutzers.
   */
  function fehlerArt(e) {
    if (!e) return 'unbekannt';
    if (e.nichtAngemeldet) return 'anmeldung';
    if (e.netz) return 'netz';
    if (/ratelimit/i.test(e.grund || '')) return 'unbekannt';   // kurze Drosselung, kein Rechteproblem
    if (/quota|storage/i.test(e.grund || '')) return 'speicher';
    if (e.status === 401 || e.status === 403) return 'berechtigung';
    if (e instanceof TypeError) return 'netz';                  // fetch selbst gescheitert
    return 'unbekannt';
  }

  /** Neueste Datendatei oder null. Bei Dubletten gewinnt die jüngste. */
  /* Gefundene Ordner werden für die Sitzung behalten. Jeder Abgleich
     bräuchte sonst zwei zusätzliche Suchanfragen, nur um an dieselbe
     Kennung zu kommen. */
  var ordnerMerk = {};

  function ordnerSuchen(name, elternId) {
    var q = "mimeType='" + ORDNER_MIME + "' and name='" + name + "' and trashed=false" +
      (elternId ? " and '" + elternId + "' in parents" : '');
    return driveHole('https://www.googleapis.com/drive/v3/files?q=' + encodeURIComponent(q) +
      '&spaces=drive&fields=' + encodeURIComponent('files(id,name)'))
      .then(function (a) { return a.json(); })
      .then(function (r) { return (r && r.files && r.files[0] && r.files[0].id) || null; });
  }

  function ordnerAnlegen(name, elternId) {
    var beschreibung = { name: name, mimeType: ORDNER_MIME };
    if (elternId) beschreibung.parents = [elternId];
    return driveHole('https://www.googleapis.com/drive/v3/files?fields=id', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(beschreibung)
    }).then(function (a) { return a.json(); }).then(function (r) { return r && r.id; });
  }

  /**
   * Kennung eines Ordners, notfalls neu angelegt.
   *
   * Mit `drive.file` sieht die App nur, was sie selbst erstellt hat.
   * Ein von Hand angelegter Ordner "HomeIQ" ist für sie unsichtbar –
   * sie legt dann einen zweiten daneben. Das ist unschön, aber die
   * Alternative wäre ein Recht auf das ganze Drive, und das ist es
   * nicht wert.
   */
  function ordner(name, elternId) {
    var schluessel = (elternId || '-') + '/' + name;
    if (ordnerMerk[schluessel]) return Promise.resolve(ordnerMerk[schluessel]);
    return ordnerSuchen(name, elternId)
      .then(function (id) { return id || ordnerAnlegen(name, elternId); })
      .then(function (id) { if (id) ordnerMerk[schluessel] = id; return id; });
  }

  /** HomeIQ/<unter>, beide Ebenen angelegt, falls nötig. */
  function unterOrdner(unter) {
    return ordner(ORDNER, null).then(function (heim) {
      if (!heim) throw new Error('Ordner "' + ORDNER + '" ließ sich nicht anlegen.');
      return ordner(unter, heim);
    });
  }

  /**
   * Schiebt eine Datei in den Zielordner, falls sie noch woanders
   * liegt. Verschoben wird, nicht kopiert: Eine zweite Datei mit
   * demselben Namen wäre schlimmer als eine am falschen Platz, weil
   * dann niemand mehr weiß, welche gilt.
   */
  function einordnen(datei, zielId) {
    if (!datei || !zielId) return Promise.resolve(false);
    var eltern = datei.parents || [];
    if (eltern.indexOf(zielId) !== -1) return Promise.resolve(false);
    var weg = eltern.length ? '&removeParents=' + encodeURIComponent(eltern.join(',')) : '';
    return driveHole('https://www.googleapis.com/drive/v3/files/' + datei.id +
      '?addParents=' + encodeURIComponent(zielId) + weg + '&fields=id',
      { method: 'PATCH' })
      .then(function () { datei.parents = [zielId]; return true; });
  }

  /* ---------------- Belege ----------------
     Einzelne Dateien in HomeIQ/Belege. Zugeordnet werden sie ueber
     appProperties.beleg – der Dateiname taugt nicht dafuer: Zwei
     Rechnungen heissen schnell beide "rechnung.pdf", und der Mensch
     darf sie in Drive auch umbenennen, ohne dass die Zuordnung
     verlorengeht. */

  function belegListe() {
    return unterOrdner(ORDNER_BELEGE).then(function (ordnerId) {
      var q = "'" + ordnerId + "' in parents and trashed=false";
      return driveHole('https://www.googleapis.com/drive/v3/files?q=' + encodeURIComponent(q) +
        '&spaces=drive&pageSize=1000&fields=' +
        encodeURIComponent('files(id,name,appProperties,size)'))
        .then(function (a) { return a.json(); })
        .then(function (r) {
          return ((r && r.files) || []).map(function (f) {
            return {
              driveId: f.id,
              beleg: (f.appProperties && f.appProperties.beleg) || null,
              name: f.name,
              groesseBytes: Number(f.size) || 0
            };
          });
        });
    });
  }

  function belegSuchen(belegId) {
    var q = "appProperties has { key='beleg' and value='" + belegId + "' } and trashed=false";
    return driveHole('https://www.googleapis.com/drive/v3/files?q=' + encodeURIComponent(q) +
      '&spaces=drive&fields=' + encodeURIComponent('files(id)'))
      .then(function (a) { return a.json(); })
      .then(function (r) { return (r && r.files && r.files[0] && r.files[0].id) || null; });
  }

  /** Legt einen Beleg ab oder ersetzt ihn. Gibt die Drive-Kennung. */
  function belegSichern(belegId, inhalt, angaben) {
    var a = angaben || {};
    var mime = a.mime || (inhalt && inhalt.type) || 'application/octet-stream';

    return Promise.all([belegSuchen(belegId), unterOrdner(ORDNER_BELEGE)])
      .then(function (beides) {
        var vorhanden = beides[0];
        var ordnerId = beides[1];

        var beschreibung = { appProperties: { beleg: String(belegId) } };
        if (!vorhanden) {
          beschreibung.name = a.dateiname || String(belegId);
          beschreibung.mimeType = mime;
          if (ordnerId) beschreibung.parents = [ordnerId];
        }

        var form = new FormData();
        form.append('metadata',
          new Blob([JSON.stringify(beschreibung)], { type: 'application/json' }));
        form.append('file', inhalt instanceof Blob ? inhalt : new Blob([inhalt], { type: mime }));

        var url = vorhanden
          ? 'https://www.googleapis.com/upload/drive/v3/files/' + vorhanden +
            '?uploadType=multipart&fields=id'
          : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id';

        return driveHole(url, { method: vorhanden ? 'PATCH' : 'POST', body: form })
          .then(function (antwort) { return antwort.json(); })
          .then(function (r) { return (r && r.id) || vorhanden; });
      });
  }

  /**
   * Nur den Namen ändern, sonst nichts.
   *
   * Die Datei bleibt dieselbe - gleiche Kennung, gleicher Inhalt,
   * gleiche Zuordnung. Wer schon einen Verweis darauf hat,
   * behält ihn. Deshalb ein PATCH auf das Feld `name` und nicht
   * etwa neu hochladen.
   */
  function belegUmbenennen(driveId, name) {
    if (!driveId || !name) return Promise.resolve(false);
    return driveHole('https://www.googleapis.com/drive/v3/files/' + driveId +
      '?fields=id', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: String(name) })
      }).then(function () { return true; });
  }

  function belegHolen(driveId) {
    return driveHole('https://www.googleapis.com/drive/v3/files/' + driveId + '?alt=media')
      .then(function (a) { return a.blob ? a.blob() : a.text(); });
  }

  /**
   * In den Papierkorb, nicht endgueltig loeschen. Loescht jemand ein
   * Geraet versehentlich, sind die Rechnungen dreissig Tage lang in
   * Drive zurueckholbar. Endgueltig waere endgueltig.
   */
  function belegEntfernen(driveId) {
    return driveHole('https://www.googleapis.com/drive/v3/files/' + driveId + '?fields=id', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trashed: true })
    }).then(function () { return true; });
  }

  /**
   * Alles entfernen, was diese App in Drive angelegt hat.
   *
   * Für die Konto-Löschen-Seite. Mit `drive.file` sieht die App nur
   * ihre eigenen Dateien – was hier verschwindet, hat sie selbst
   * erstellt, und an alles andere kommt sie gar nicht heran.
   *
   * In den Papierkorb, nicht endgültig. Dreißig Tage lang
   * zurückholbar; wer es sofort und für immer weghaben will, leert
   * den Papierkorb in Drive. Das steht so auf der Seite.
   *
   * Rückgabe: { ordner, dateien, fehler } – gezählt, nicht geraten.
   */
  function alleEntfernen() {
    var ergebnis = { ordner: 0, dateien: 0, fehler: [] };

    function wegDamit(id) {
      return driveHole('https://www.googleapis.com/drive/v3/files/' + id + '?fields=id', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trashed: true })
      }).catch(function (e) {
        ergebnis.fehler.push((e && e.message) || String(e));
        return null;
      });
    }

    /* Erst die Dateien, dann der Ordner. Andersherum wären die
       Dateien schon im Papierkorb und ließen sich nicht mehr
       einzeln zählen – und bei einem Fehlschlag wüsste niemand,
       was weg ist und was nicht. */
    return dateiSuchen()
      .then(function (datei) {
        if (!datei) return null;
        return wegDamit(datei.id).then(function () { ergebnis.dateien++; });
      })
      .then(function () { return ordnerSuchen(ORDNER_BELEGE, null); })
      .then(function () { return belegListe().catch(function () { return []; }); })
      .then(function (belege) {
        return belege.reduce(function (kette, b) {
          return kette.then(function () {
            return wegDamit(b.driveId).then(function () { ergebnis.dateien++; });
          });
        }, Promise.resolve());
      })
      .then(function () { return ordnerSuchen(ORDNER, null); })
      .then(function (heim) {
        if (!heim) return null;
        return wegDamit(heim).then(function () { ergebnis.ordner++; });
      })
      .then(function () {
        ordnerMerk = {};
        return ergebnis;
      });
  }

  function dateiSuchen() {
    var q = encodeURIComponent("name='" + dateiname + "' and trashed=false");
    var felder = encodeURIComponent('files(id,modifiedTime,appProperties,parents)');
    return driveHole('https://www.googleapis.com/drive/v3/files?q=' + q +
      '&spaces=drive&orderBy=' + encodeURIComponent('modifiedTime desc') +
      '&fields=' + felder)
      .then(function (a) { return a.json(); })
      .then(function (r) { return (r && r.files && r.files[0]) || null; });
  }

  /** Stand einer Datei: appProperties, sonst die Änderungszeit. */
  function dateiStand(datei) {
    if (!datei) return null;
    var s = datei.appProperties && Number(datei.appProperties.stand);
    if (s > 0) return s;
    return datei.modifiedTime ? Date.parse(datei.modifiedTime) : null;
  }

  /** Stand in Drive, ohne die Datei zu holen. */
  function stand() {
    return dateiSuchen().then(dateiStand);
  }

  function laden() {
    return dateiSuchen().then(function (datei) {
      if (!datei) return null;      // noch nichts in Drive
      return driveHole('https://www.googleapis.com/drive/v3/files/' + datei.id + '?alt=media')
        .then(function (a) { return a.text(); })
        .then(function (text) {
          if (!text) return null;
          var geparst;
          try {
            geparst = JSON.parse(text);
          } catch (e) {
            /* Kein Rateversuch: eine beschädigte Datei darf nicht als
               "noch nichts da" durchgehen, sonst überschreibt der
               nächste Upload sie endgültig. */
            throw new Error('Inhalt aus Drive war kein gültiges JSON: ' + e.message);
          }
          if (!geparst || typeof geparst !== 'object') {
            throw new Error('Drive lieferte kein Objekt.');
          }
          return geparst;
        });
    });
  }

  function sichern(objekt) {
    var text;
    try {
      text = JSON.stringify(objekt);
    } catch (e) {
      return Promise.reject(new Error('Daten ließen sich nicht in JSON umwandeln: ' + e.message));
    }

    var meinStand = (objekt && objekt.geaendert) ? Date.parse(objekt.geaendert) : NaN;
    if (!Number.isFinite(meinStand)) meinStand = jetzt();

    /* Der Ordner ist Ordnung, nicht Inhalt. Laesst er sich nicht
       anlegen, wird trotzdem gesichert – notfalls dort, wo die Datei
       bisher lag. Ein verlorener Stand waere der groessere Schaden
       als eine Datei am falschen Platz. */
    var ordnerOderNichts = unterOrdner(ORDNER_DATEN)
      .catch(function () { return null; });

    return Promise.all([dateiSuchen(), ordnerOderNichts])
      .then(function (beides) {
      var datei = beides[0];
      var datenId = beides[1];
      /* Ist Drive neuer, wird nicht überschrieben. sync.js sorgt
         normalerweise dafür, dass das nicht vorkommt – aber ein
         zweites Gerät kann dazwischengefunkt haben. */
      var dort = dateiStand(datei);

      /* Schon oben. Denselben Stand noch einmal hochzuladen kostet
         eine Übertragung und ändert nichts – auf dem Telefon ist
         das Datenvolumen für nichts. */
      if (dort !== null && dort === meinStand) return false;

      if (dort !== null && dort > meinStand) {
        var fehler = new Error('In Drive liegt ein neuerer Stand. Nicht überschrieben.');
        fehler.grund = 'neuer';
        throw fehler;
      }

      var beschreibung = { appProperties: { stand: String(meinStand) } };
      if (!datei) {
        beschreibung.name = dateiname;
        beschreibung.mimeType = 'application/json';
        if (datenId) beschreibung.parents = [datenId];
      }

      var form = new FormData();
      form.append('metadata', new Blob([JSON.stringify(beschreibung)], { type: 'application/json' }));
      form.append('file', new Blob([text], { type: 'application/json' }));

      var url = datei
        ? 'https://www.googleapis.com/upload/drive/v3/files/' + datei.id + '?uploadType=multipart'
        : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';

      /* Erst der Inhalt, dann der Platz. Andersherum stünde die Datei
         nach einem Fehlschlag im neuen Ordner mit altem Inhalt – und
         der Abgleich sähe aus, als wäre er durchgelaufen. */
      return driveHole(url, { method: datei ? 'PATCH' : 'POST', body: form })
        .then(function () { return datei ? einordnen(datei, datenId) : false; });
    }).then(function () { return true; });
  }

  return {
    laden: laden,
    sichern: sichern,
    stand: stand,
    status: status,
    tokenLesen: tokenLesen,
    /* Der stille Versuch, von aussen anstossbar: beim Start soll
       erst leise probiert werden, bevor jemand ein Fenster sieht. */
    stillAnmelden: function () {
      return tokenHolen(true).then(function (t) { return !!t; });
    },
    anmelden: anmelden,
    abmelden: abmelden,
    vorhanden: vorhanden,
    fehlerArt: fehlerArt,
    ordner: ordner,
    unterOrdner: unterOrdner,
    einordnen: einordnen,
    belegListe: belegListe,
    belegSuchen: belegSuchen,
    belegSichern: belegSichern,
    belegUmbenennen: belegUmbenennen,
    belegHolen: belegHolen,
    belegEntfernen: belegEntfernen,
    alleEntfernen: alleEntfernen,
    dateiStand: dateiStand
  };
}

var DriveWeb = {
  SCOPE: SCOPE, PFLICHT_SCOPE: PFLICHT_SCOPE, DATEINAME: DATEINAME,
  ORDNER: ORDNER, ORDNER_DATEN: ORDNER_DATEN, ORDNER_BELEGE: ORDNER_BELEGE,
  erzeuge: erzeugeDriveWeb
};

if (typeof module !== 'undefined' && module.exports) module.exports = DriveWeb;
if (typeof window !== 'undefined') window.DriveWeb = DriveWeb;
