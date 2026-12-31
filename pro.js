/**
 * HomeIQ – Pro-Zugang, Server-Seite
 * ------------------------------------------------------------------
 * Wer hat Pro, wie viel vom Monatskontingent ist verbraucht, und wer
 * darf das ändern. Vorbild ist VehicleIQ (server.js in kfz-backend):
 * dieselbe Sammlung `proUsers`, dieselben Feldnamen, dieselben
 * Pfade. Wo HomeIQ abweicht, steht der Grund dabei und in
 * docs/entscheidungen/pro-server.md.
 *
 * Ohne Fremdbibliothek: Firestore hat eine gewöhnliche
 * HTTPS-Schnittstelle, und das Zugriffstoken kommt vom
 * Metadatenserver von Cloud Run – derselbe Weg, den ki.js für
 * Vertex schon geht. Es gibt also keinen Schlüssel, der irgendwo
 * liegen und verlorengehen könnte.
 *
 * Gesteuert über Umgebungsvariablen in Cloud Run:
 *
 *   PRO_AN           "an" schaltet alles hier frei. Vorgabe: aus.
 *                    Solange es aus ist, verhält sich der Server
 *                    genau wie vorher.
 *   PRO_SCHRANKEN    "an" macht auch Drive und mehrere Haushalte zu
 *                    Pro-Funktionen. Vorgabe: aus. Erst einschalten,
 *                    wenn man Pro kaufen kann – sonst verlieren
 *                    Nutzer ihre Sicherung, ohne etwas tun zu können.
 *   PRO_KONTINGENT   KI-Aktionen je Konto und Monat. Vorgabe 200.
 *   ADMIN_SECRET     Kennwort für /api/pro/add und /api/pro/list.
 *                    Fehlt es oder ist es kürzer als 20 Zeichen,
 *                    bleibt der Admin-Zugang zu.
 *   KI_KONTEN        Ist Pro an, sind das Freikonten: Sie haben Pro
 *                    ohne Eintrag und ohne Kontingent. Leer heißt
 *                    dann: niemand ist frei.
 */

'use strict';

const crypto = require('crypto');
const KI = require('./ki.js');

var SAMMLUNG = 'proUsers';
var PRODUKT = 'homeiq_pro';
var VORGABE_KONTINGENT = 200;
var MIN_SECRET = 20;
var FRIST_MS = 8000;

/* Wie oft eine Buchung neu ansetzt, wenn jemand dazwischenkam. */
var MAX_VERSUCHE = 5;
/* Seiten zu je 300 Einträgen. Nur ein Riegel gegen eine Schleife
   ohne Ende, keine Grenze, an die jemand stoßen soll. */
var MAX_SEITEN = 50;
/* Abgelaufene Einträge: wie oft gesucht und wie viele je Durchgang. */
var AUFRAEUMEN_MS = 24 * 60 * 60 * 1000;
var MAX_AUFRAEUMEN = 50;

/* ================================================================
 * 1. Einstellungen
 * ================================================================ */

function einstellungen(umgebung) {
  var u = umgebung || process.env;
  var kontingent = parseInt(u.PRO_KONTINGENT, 10);
  return {
    an: String(u.PRO_AN || '').trim().toLowerCase() === 'an',
    schranken: String(u.PRO_SCHRANKEN || '').trim().toLowerCase() === 'an',
    kontingent: Number.isFinite(kontingent) && kontingent > 0
      ? kontingent : VORGABE_KONTINGENT,
    adminSecret: String(u.ADMIN_SECRET || '').trim(),
    freikonten: String(u.KI_KONTEN || '').split(',')
      .map(kontoKennung).filter(Boolean)
  };
}

/* ================================================================
 * 2. Kleine Helfer
 * ================================================================ */

/**
 * E-Mail als Kennung des Eintrags – oder null.
 *
 * Die Adresse wird Teil eines Pfades in der Datenbank. Ein
 * Schrägstrich darin zeigte auf einen anderen Ort, deshalb wird
 * geprüft und nicht nur kleingeschrieben.
 */
function kontoKennung(email) {
  var e = String(email || '').trim().toLowerCase();
  if (e.length > 254) return null;
  return /^[^\s\/@]+@[^\s\/@]+\.[^\s\/@]+$/.test(e) ? e : null;
}

/** "2026-12", in UTC wie bei VehicleIQ. */
function monatVon(ms) {
  return new Date(ms).toISOString().slice(0, 7);
}

/**
 * Stimmt das Kennwort?
 *
 * Fehlt die Variable, ist die Antwort Nein. Das klingt
 * selbstverständlich, ist es aber nicht: Ein schlichtes
 * `kopf !== process.env.ADMIN_SECRET` vergleicht ohne Variable und
 * ohne Kopf `undefined` mit `undefined` – und lässt jeden herein.
 *
 * Verglichen werden Prüfsummen, weil `timingSafeEqual` gleiche
 * Längen verlangt und ein gewöhnlicher Vergleich über die Dauer
 * verrät, wie viele Zeichen schon stimmen.
 */
function secretStimmt(gegeben, erwartet) {
  if (typeof erwartet !== 'string' || erwartet.length < MIN_SECRET) return false;
  if (typeof gegeben !== 'string' || !gegeben) return false;
  var a = crypto.createHash('sha256').update(gegeben, 'utf8').digest();
  var b = crypto.createHash('sha256').update(erwartet, 'utf8').digest();
  return crypto.timingSafeEqual(a, b);
}

/** Gehört diese Client-ID zu unserem Google-Projekt? */
function eigeneClientId(aud, projektNummer) {
  return typeof aud === 'string' && /^\d+$/.test(String(projektNummer || '')) &&
    aud.indexOf(projektNummer + '-') === 0 &&
    /\.apps\.googleusercontent\.com$/.test(aud);
}

/* Firestore verpackt jeden Wert mit seinem Typ. Es werden nur die
   Typen gelesen, die in `proUsers` vorkommen; alles andere bleibt
   als unbekannt erkennbar, statt still zu null zu werden. */
function ausFirestore(felder) {
  var r = {};
  Object.keys(felder || {}).forEach(function (k) {
    var w = felder[k] || {};
    if ('nullValue' in w) r[k] = null;
    else if ('booleanValue' in w) r[k] = w.booleanValue;
    else if ('integerValue' in w) r[k] = Number(w.integerValue);
    else if ('doubleValue' in w) r[k] = Number(w.doubleValue);
    else if ('stringValue' in w) r[k] = w.stringValue;
    else if ('timestampValue' in w) r[k] = { zeit: w.timestampValue };
    else r[k] = { unbekannt: true };
  });
  return r;
}

/**
 * Hat dieser Eintrag gerade Pro?
 *
 * `gueltigBis: null` heißt unbefristet, wie bei VehicleIQ. Steht
 * dort etwas, das kein Zeitpunkt ist – in der Konsole von Hand als
 * Text eingetragen –, gilt es nicht als unbefristet.
 */
function eintragIstPro(eintrag, jetztMs) {
  if (!eintrag || eintrag.aktiv !== true) return false;
  var bis = eintrag.gueltigBis;
  if (bis === null || bis === undefined) return true;
  var ms = bis && bis.zeit ? Date.parse(bis.zeit) : NaN;
  return Number.isFinite(ms) && ms > jetztMs;
}

/** Was im laufenden Monat verbraucht ist. Ein neuer Monat beginnt bei null. */
function verbrauchtIm(eintrag, monat) {
  if (!eintrag || eintrag.kontingentMonat !== monat) return 0;
  var n = Number(eintrag.kontingentVerbraucht);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/* ================================================================
 * 3. Firestore
 * ================================================================ */

/**
 * Das Nötigste an Firestore: einen Eintrag lesen, schreiben, alle
 * auflisten.
 *
 * Geschrieben wird mit Vorbedingung: "nur, wenn der Eintrag noch der
 * ist, den ich gelesen habe". Das leistet dasselbe wie die
 * Transaktion bei VehicleIQ – zwei gleichzeitige Anfragen können
 * nicht dasselbe Kontingent zweimal ausgeben –, kommt aber ohne
 * Sperre aus, die liegenbliebe, wenn der Server mittendrin endet.
 */
function datenbank(hole, meta) {
  function rufe(pfad, einst) {
    return Promise.all([meta.projektId(), meta.zugriffToken()]).then(function (m) {
      var url = 'https://firestore.googleapis.com/v1/projects/' + m[0] +
        '/databases/(default)/documents' + pfad;
      var steuer = new AbortController();
      var uhr = setTimeout(function () { steuer.abort(); }, FRIST_MS);
      return hole(url, {
        method: (einst && einst.body) ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + m[1] },
        body: einst && einst.body ? JSON.stringify(einst.body) : undefined,
        signal: steuer.signal
      }).then(function (a) {
        return a.json().catch(function () { return null; }).then(function (d) {
          return { ok: a.ok, status: a.status, daten: d };
        });
      }).then(function (r) { clearTimeout(uhr); return r; },
              function (e) { clearTimeout(uhr); throw e; });
    });
  }

  function fehlerAus(r, was) {
    var f = (r.daten && r.daten.error) || {};
    var e = new Error('Firestore ' + was + ': HTTP ' + r.status + ' ' +
      (f.status || '') + ' ' + (f.message || ''));
    e.zustand = f.status || '';
    return e;
  }

  /** Hat sich der Eintrag geändert, seit wir ihn gelesen haben? */
  function ueberholt(e) {
    return ['FAILED_PRECONDITION', 'ABORTED', 'NOT_FOUND'].indexOf(e.zustand) !== -1 &&
      !/database .*not exist/i.test(e.message);
  }

  function nameVon(email) {
    return meta.projektId().then(function (id) {
      return 'projects/' + id + '/databases/(default)/documents/' + SAMMLUNG + '/' + email;
    });
  }

  /** Ein Eintrag oder null. Wirft, wenn es nicht zu sagen ist. */
  function lesen(email) {
    return rufe('/' + SAMMLUNG + '/' + encodeURIComponent(email)).then(function (r) {
      if (r.ok && r.daten) {
        return { felder: ausFirestore(r.daten.fields), stand: r.daten.updateTime };
      }
      /* 404 heißt zweierlei: Diesen Eintrag gibt es nicht - oder die
         ganze Datenbank nicht. Das zweite als "kein Pro" zu melden
         würde nach einer falschen Einrichtung jeden aussperren, ohne
         dass jemand den Grund erfährt. */
      var text = (r.daten && r.daten.error && r.daten.error.message) || '';
      if (r.status === 404 && !/database/i.test(text.replace(/"[^"]*"/g, ''))) return null;
      throw fehlerAus(r, 'lesen');
    });
  }

  /**
   * Schreibt einzelne Felder, der Rest des Eintrags bleibt.
   * `o.stand`   nur, wenn der Eintrag noch diesen Stand hat
   * `o.seit`    setzt `seit` auf die Uhr der Datenbank
   * Gibt false zurück, wenn jemand dazwischenkam.
   */
  function schreiben(email, felder, o) {
    var opt = o || {};
    return nameVon(email).then(function (name) {
      var satz = {
        update: { name: name, fields: felder },
        updateMask: { fieldPaths: Object.keys(felder) }
      };
      if (opt.stand) satz.currentDocument = { updateTime: opt.stand };
      if (opt.seit) {
        satz.updateTransforms = [{ fieldPath: 'seit', setToServerValue: 'REQUEST_TIME' }];
      }
      return rufe(':commit', { body: { writes: [satz] } });
    }).then(function (r) {
      if (r.ok) return true;
      var e = fehlerAus(r, 'schreiben');
      if (opt.stand && ueberholt(e)) return false;
      throw e;
    });
  }

  /**
   * Entfernt den Eintrag, aber nur in dem Stand, den der Aufrufer
   * gelesen hat. Gibt false zurück, wenn jemand dazwischenkam.
   */
  function entfernen(email, stand) {
    return nameVon(email).then(function (name) {
      return rufe(':commit', { body: { writes: [
        { delete: name, currentDocument: { updateTime: stand } }] } });
    }).then(function (r) {
      if (r.ok) return true;
      var e = fehlerAus(r, 'entfernen');
      if (ueberholt(e)) return false;
      throw e;
    });
  }

  /**
   * Einträge, deren `gueltigBis` vorbei ist. "Unbefristet" (null) ist
   * kein Zeitpunkt und wird von Firestore bei diesem Vergleich nicht
   * gefunden. Gelesen und bezahlt wird nur, was wirklich abgelaufen ist.
   */
  function abgelaufene(jetztMs) {
    return rufe(':runQuery', { body: { structuredQuery: {
      from: [{ collectionId: SAMMLUNG }],
      where: { fieldFilter: { field: { fieldPath: 'gueltigBis' }, op: 'LESS_THAN',
        value: { timestampValue: new Date(jetztMs).toISOString() } } },
      limit: MAX_AUFRAEUMEN
    } } }).then(function (r) {
      if (!r.ok || !Array.isArray(r.daten)) throw fehlerAus(r, 'suchen');
      return r.daten.filter(function (z) { return z && z.document; }).map(function (z) {
        return { email: String(z.document.name).split('/').pop(),
          felder: ausFirestore(z.document.fields), stand: z.document.updateTime };
      });
    });
  }

  function alle() {
    var liste = [];
    function seite(marke, n) {
      return rufe('/' + SAMMLUNG + '?pageSize=300' +
        (marke ? '&pageToken=' + encodeURIComponent(marke) : '')).then(function (r) {
        if (!r.ok) throw fehlerAus(r, 'auflisten');
        ((r.daten && r.daten.documents) || []).forEach(function (d) {
          liste.push({ email: String(d.name).split('/').pop(), felder: ausFirestore(d.fields) });
        });
        var weiter = r.daten && r.daten.nextPageToken;
        return weiter && n < MAX_SEITEN ? seite(weiter, n + 1) : liste;
      });
    }
    return seite(null, 1);
  }

  return { lesen: lesen, schreiben: schreiben, entfernen: entfernen,
    abgelaufene: abgelaufene, alle: alle };
}

/* ================================================================
 * 4. Der Pro-Zugang
 * ================================================================ */

function erzeuge(optionen) {
  var o = optionen || {};
  var einst = o.einstellungen || einstellungen();
  var hole = o.hole || (typeof fetch === 'function' ? fetch : null);
  var uhr = o.jetzt || function () { return Date.now(); };
  var meta = o.metadaten || KI.metadaten(hole, uhr);
  var db = o.datenbank || datenbank(hole, meta);
  var bremse = KI.zaehler(uhr);
  var antworte = o.antworte;

  function melde(wo, e) { console.error('Pro ' + wo + ':', (e && e.message) || e); }

  function istFrei(email) { return einst.freikonten.indexOf(email) !== -1; }

  /**
   * Wer fragt da?
   *
   * Strenger als KI.pruefeAnmeldung allein: Das Token muss für eine
   * Client-ID aus unserem eigenen Google-Projekt ausgestellt sein.
   * Sonst könnte jede fremde App, bei der sich ein Pro-Kunde
   * anmeldet, mit dessen Token hier sein Kontingent verbrauchen.
   * Die Projektnummer nennt der Metadatenserver; Web und Android
   * tragen beide sie vorn in ihrer Client-ID.
   */
  function anmeldung(token) {
    if (!token) {
      return Promise.resolve({ ok: false, status: 401, code: 'ANMELDUNG', fehler: 'Keine Anmeldung.' });
    }
    return meta.projektNummer().then(function (nummer) {
      return KI.pruefeAnmeldung(token, { clientIds: [], konten: [] }, hole).then(function (a) {
        var email = a.ok ? kontoKennung(a.email) : null;
        if (a.ok && !eigeneClientId(a.aud, nummer)) {
          return { ok: false, status: 401, code: 'ANMELDUNG', fehler: 'Die Anmeldung gilt nicht für diese App.' };
        }
        if (!email) {
          return { ok: false, status: 401, code: 'ANMELDUNG',
            fehler: a.fehler || 'Die Anmeldung ist unvollständig.' };
        }
        return { ok: true, email: email };
      });
    }).catch(function (e) {
      melde('Anmeldung', e);
      return nichtPruefbar();
    });
  }

  /**
   * "Weiß ich gerade nicht" ist etwas anderes als "kein Pro".
   * Die App soll daran erkennen, dass sie bei ihrem letzten
   * bekannten Stand bleiben darf.
   */
  function nichtPruefbar() {
    return { ok: false, erlaubt: false, status: 503, code: 'NICHT_PRUEFBAR',
      fehler: 'Dein Pro-Status lässt sich gerade nicht prüfen. Bitte gleich noch einmal versuchen.' };
  }

  /**
   * Stand eines Kontos für die Anzeige. Wirft bei Datenbankfehlern.
   * `gespeichert` sagt, ob zu diesem Konto etwas bei uns liegt – das
   * will die Konto-löschen-Seite wissen, auch wenn Pro abgelaufen
   * ist oder das Konto den Eintrag gar nicht braucht.
   */
  function status(email) {
    var monat = monatVon(uhr());
    return Promise.all([db.lesen(email), aufraeumen()]).then(function (r) {
      var d = r[0];
      if (istFrei(email)) {
        return { pro: true, frei: true, gespeichert: !!d, gueltigBis: null, kontingent: null };
      }
      var f = d ? d.felder : null;
      var pro = eintragIstPro(f, uhr());
      var weg = verbrauchtIm(f, monat);
      return {
        pro: pro,
        frei: false,
        gespeichert: !!d,
        gueltigBis: pro && f.gueltigBis ? f.gueltigBis.zeit : null,
        kontingent: pro ? {
          monat: monat, gesamt: einst.kontingent, verbraucht: weg,
          rest: Math.max(0, einst.kontingent - weg)
        } : null
      };
    });
  }

  /**
   * Prüft Pro und bucht eine Aktion, in einem Zug.
   *
   * Gelingt das Lesen oder Schreiben nicht, wird abgelehnt und
   * nichts gebucht. Prüfen und Buchen stecken in einem Schritt -
   * durchlassen hieße, dass bei einer Störung jeder Angemeldete die
   * KI bekommt.
   */
  function buchen(email) {
    if (istFrei(email)) return Promise.resolve({ erlaubt: true, gebucht: false });
    var monat = monatVon(uhr());

    function versuch(n) {
      return db.lesen(email).then(function (d) {
        if (!d || !eintragIstPro(d.felder, uhr())) {
          return { erlaubt: false, status: 403, code: 'PRO_NOETIG',
            fehler: 'Diese Funktion gehört zu HomeIQ Pro.' };
        }
        var weg = verbrauchtIm(d.felder, monat);
        if (weg + 1 > einst.kontingent) {
          return { erlaubt: false, status: 429, code: 'KONTINGENT',
            fehler: 'Dein KI-Kontingent für diesen Monat ist aufgebraucht. Nächsten Monat geht es weiter.' };
        }
        return db.schreiben(email, {
          kontingentMonat: { stringValue: monat },
          kontingentVerbraucht: { integerValue: String(weg + 1) }
        }, { stand: d.stand }).then(function (geklappt) {
          if (geklappt) {
            return { erlaubt: true, gebucht: true, monat: monat,
              rest: einst.kontingent - weg - 1 };
          }
          if (n >= MAX_VERSUCHE) throw new Error('Buchung kam nicht zum Zug.');
          return versuch(n + 1);
        });
      });
    }

    return versuch(1).catch(function (e) { melde('Buchung', e); return nichtPruefbar(); });
  }

  /**
   * Gibt eine Aktion zurück, wenn die KI nichts geliefert hat.
   * Scheitert das, ist es kein Grund, die Antwort aufzuhalten – es
   * wird nur vermerkt.
   */
  function erstatten(email, buchung) {
    if (!buchung || !buchung.gebucht) return Promise.resolve(false);

    function versuch(n) {
      return db.lesen(email).then(function (d) {
        /* Null auch dann, wenn der Monat inzwischen gewechselt hat:
           Der neue Monat gibt nichts zurück, was der alte kostete. */
        var weg = d ? verbrauchtIm(d.felder, buchung.monat) : 0;
        if (weg < 1) return false;
        return db.schreiben(email, {
          kontingentVerbraucht: { integerValue: String(weg - 1) }
        }, { stand: d.stand }).then(function (geklappt) {
          return geklappt || (n < MAX_VERSUCHE ? versuch(n + 1) : false);
        });
      });
    }

    return versuch(1).catch(function (e) { melde('Erstattung', e); return false; });
  }

  /**
   * Entfernt Einträge, deren Pro beendet ist.
   *
   * Höchstens einmal am Tag, angestoßen von einer gewöhnlichen
   * Statusabfrage: Cloud Run rechnet nur, solange eine Anfrage läuft,
   * ein eigener Zeitgeber liefe also nicht. Scheitert es, ist das
   * kein Grund, jemandem die Auskunft zu verweigern.
   *
   * Käufe bleiben vorerst stehen. Unser Datum kann veraltet sein,
   * weil sich das Abo gerade verlängert hat; ob es beendet ist, weiß
   * nur Google. Die Nachfrage dort kommt mit dem Kauf (Schritt 3).
   */
  var aufgeraeumtUm = null;
  function aufraeumen() {
    var jetzt = uhr();
    if (aufgeraeumtUm !== null && jetzt - aufgeraeumtUm < AUFRAEUMEN_MS) return Promise.resolve();
    aufgeraeumtUm = jetzt;
    return db.abgelaufene(jetzt).then(function (liste) {
      return Promise.all(liste.filter(function (d) {
        return !d.felder.purchaseToken;
      }).map(function (d) { return db.entfernen(d.email, d.stand); }));
    }).then(null, function (e) { melde('Aufraeumen', e); });
  }

  /* ---------- Endpunkte ---------- */

  /** Nur POST, nur eingeschaltet, nur von uns, nicht zu oft. */
  function eingang(antwort, anfrage, topf, proMinute) {
    if (String((anfrage && anfrage.method) || '').toUpperCase() !== 'POST') {
      antworte(antwort, 405, { fehler: 'Nur POST.' }, anfrage);
      return false;
    }
    if (!einst.an) {
      antworte(antwort, 503, { fehler: 'Pro ist auf diesem Server nicht eingeschaltet.', code: 'AUS' }, anfrage);
      return false;
    }
    if (!KI.eigenerUrsprung(anfrage)) {
      antworte(antwort, 403, { fehler: 'Diese Anfrage kommt nicht von der App.', code: 'FREMD' }, anfrage);
      return false;
    }
    if (!bremse.pruefe(topf + KI.absenderVon(anfrage), proMinute, Infinity).erlaubt) {
      antworte(antwort, 429, {
        fehler: 'Zu viele Anfragen hintereinander. Bitte eine Minute warten.', code: 'ZU_SCHNELL'
      }, anfrage);
      return false;
    }
    return true;
  }

  function stoerung(antwort, anfrage, wo, e) {
    melde(wo, e);
    var n = nichtPruefbar();
    antworte(antwort, n.status, { fehler: n.fehler, code: n.code }, anfrage);
  }

  /** /api/pro/check – der eigene Stand, für den Angemeldeten. */
  function check(antwort, anfrage) {
    if (!eingang(antwort, anfrage, 'check ', 30)) return Promise.resolve();
    return anmeldung(anfrage.headers['x-id-token']).then(function (a) {
      if (!a.ok) {
        antworte(antwort, a.status, { fehler: a.fehler, code: a.code }, anfrage);
        return;
      }
      return status(a.email).then(function (s) {
        if (einst.schranken) s.schranken = true;
        antworte(antwort, 200, s, anfrage);
      });
    }).catch(function (e) { stoerung(antwort, anfrage, 'check', e); });
  }

  /**
   * /api/konto/loeschen – entfernt, was zu einem Konto bei uns liegt.
   *
   * Welches Konto, sagt allein das geprüfte Token. Eine Adresse aus
   * der Anfrage wird nicht einmal gelesen: Sonst könnte jeder
   * Angemeldete fremde Einträge löschen.
   *
   * Läuft Pro noch, wird nicht gelöscht: Dahinter steht ein Vertrag,
   * und ein Klick auf einer Aufräumseite kündigt keinen. Entschieden
   * wird das hier und nicht auf der Seite. Gelöscht wird nur genau
   * der Stand, der geprüft wurde – ein Kauf, der in diesem
   * Augenblick eintrifft, geht also nicht mit verloren.
   */
  function kontoLoeschen(antwort, anfrage) {
    if (!eingang(antwort, anfrage, 'loeschen ', 5)) return Promise.resolve();
    return anmeldung(anfrage.headers['x-id-token']).then(function (a) {
      if (!a.ok) {
        antworte(antwort, a.status, { fehler: a.fehler, code: a.code }, anfrage);
        return;
      }
      function versuch(n) {
        return db.lesen(a.email).then(function (d) {
          if (!d) return 'weg';
          if (eintragIstPro(d.felder, uhr())) return 'aktiv';
          return db.entfernen(a.email, d.stand).then(function (geklappt) {
            if (geklappt) return 'weg';
            if (n >= MAX_VERSUCHE) throw new Error('Löschen kam nicht zum Zug.');
            return versuch(n + 1);
          });
        });
      }
      return versuch(1).then(function (r) {
        if (r === 'aktiv') {
          antworte(antwort, 409, { code: 'PRO_AKTIV',
            fehler: 'Dein HomeIQ Pro läuft noch. Solange bleibt der Eintrag bestehen.' }, anfrage);
          return;
        }
        antworte(antwort, 200, { geloescht: true }, anfrage);
      });
    }).catch(function (e) {
      melde('Konto loeschen', e);
      antworte(antwort, 503, { code: 'NICHT_GELOESCHT',
        fehler: 'Der Eintrag ließ sich gerade nicht löschen. Bitte gleich noch einmal versuchen.' }, anfrage);
    });
  }

  function adminDarf(antwort, anfrage) {
    if (!eingang(antwort, anfrage, 'admin ', 5)) return false;
    if (secretStimmt(anfrage.headers['x-secret'], einst.adminSecret)) return true;
    antworte(antwort, 401, { fehler: 'Nicht autorisiert.', code: 'ADMIN' }, anfrage);
    return false;
  }

  /** /api/pro/add – schaltet ein Konto von Hand und unbefristet frei. */
  function add(antwort, anfrage) {
    if (!adminDarf(antwort, anfrage)) return Promise.resolve();
    return KI.leseKoerper(anfrage, 4096).then(function (roh) {
      var koerper = null;
      try { koerper = JSON.parse(roh); } catch (e) { /* bleibt null */ }
      var email = kontoKennung(koerper && koerper.email);
      if (!email) {
        antworte(antwort, 400, { fehler: 'E-Mail fehlt oder ist ungültig.' }, anfrage);
        return;
      }
      return db.lesen(email).then(function (d) {
        if (d && eintragIstPro(d.felder, uhr())) {
          antworte(antwort, 200, { meldung: 'Bereits Pro', email: email }, anfrage);
          return;
        }
        return db.schreiben(email, {
          aktiv: { booleanValue: true },
          gueltigBis: { nullValue: null },
          quelle: { stringValue: 'manuell' },
          produkt: { stringValue: PRODUKT }
        }, { seit: true }).then(function () {
          antworte(antwort, 200, { meldung: 'Pro-Status gesetzt', email: email }, anfrage);
        });
      });
    }).catch(function (e) {
      if (e && e.status === 413) {
        antworte(antwort, 413, { fehler: 'Die Anfrage ist zu groß.' }, anfrage);
        return;
      }
      stoerung(antwort, anfrage, 'add', e);
    });
  }

  /**
   * /api/pro/list – alle Einträge.
   * Ohne den Kaufbeleg von Google: Der wird zum Prüfen gebraucht,
   * nicht zum Ansehen, und gehört in keine Antwort.
   */
  function list(antwort, anfrage) {
    if (!adminDarf(antwort, anfrage)) return Promise.resolve();
    return db.alle().then(function (alle) {
      antworte(antwort, 200, { proUsers: alle.map(function (x) {
        var f = x.felder;
        return {
          email: x.email,
          pro: eintragIstPro(f, uhr()),
          aktiv: f.aktiv === true,
          gueltigBis: f.gueltigBis && f.gueltigBis.zeit ? f.gueltigBis.zeit : null,
          seit: f.seit && f.seit.zeit ? f.seit.zeit : null,
          quelle: f.quelle || null,
          produkt: f.produkt || null,
          kontingentMonat: f.kontingentMonat || null,
          kontingentVerbraucht: f.kontingentVerbraucht || 0
        };
      }) }, anfrage);
    }).catch(function (e) { stoerung(antwort, anfrage, 'list', e); });
  }

  return {
    an: einst.an,
    schranken: einst.an && einst.schranken,
    anmeldung: anmeldung,
    status: status,
    buchen: buchen,
    erstatten: erstatten,
    check: check,
    kontoLoeschen: kontoLoeschen,
    add: add,
    list: list
  };
}

module.exports = {
  VORGABE_KONTINGENT: VORGABE_KONTINGENT,
  MIN_SECRET: MIN_SECRET,
  einstellungen: einstellungen,
  kontoKennung: kontoKennung,
  monatVon: monatVon,
  secretStimmt: secretStimmt,
  eigeneClientId: eigeneClientId,
  ausFirestore: ausFirestore,
  eintragIstPro: eintragIstPro,
  verbrauchtIm: verbrauchtIm,
  datenbank: datenbank,
  erzeuge: erzeuge
};
