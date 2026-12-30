/**
 * HomeIQ – Gemini über Vertex AI
 * ------------------------------------------------------------------
 * Der Endpunkt, über den die App Rechnungen lesen lässt. Er läuft auf
 * dem Server, weil die Berechtigung dafür nicht in den Browser gehört.
 *
 * Wie in VehicleIQ, mit einem Unterschied: hier gibt es keinen
 * Schlüssel. Auf Cloud Run holt sich der Dienst sein Zugriffstoken
 * beim Metadatenserver und spricht als sein eigenes Dienstkonto mit
 * Vertex. Dadurch braucht der Server keine Abhängigkeit und es gibt
 * kein Geheimnis, das irgendwo liegen und auslaufen könnte.
 *
 * Alles wird über Umgebungsvariablen gesteuert, damit sich etwas
 * abschalten lässt, ohne die App neu auszurollen:
 *
 *   KI_AN            "an" schaltet den Endpunkt frei. Vorgabe: aus.
 *   KI_MODELL        z. B. "gemini-3.1-flash-lite"
 *   KI_REGION        "eu" (EU-Multiregion, Vorgabe), "global" oder
 *                    eine Einzelregion wie "europe-west1". Achtung:
 *                    die flash-lite-Modelle gibt es nur in "eu",
 *                    "us" und "global".
 *   KI_THINKING      leer, "low" oder "high"
 *   KI_LOGIN         "an" verlangt ein angemeldetes Google-Konto
 *   KI_KONTEN        Komma-getrennte E-Mails; leer = jedes Konto
 *                    Mit PRO_AN=an ändert sich die Bedeutung: Dann
 *                    sind es Freikonten, siehe pro.js
 *   KI_TAGESLIMIT    Anfragen pro Tag über alle Nutzer zusammen.
 *                    Vorgabe 200, mit PRO_AN=an 3000: Dann zählt
 *                    jedes Konto für sich, und das hier ist nur noch
 *                    die Notbremse
 *   HOMEIQ_CLIENT_ID Eine oder mehrere OAuth-Client-IDs, durch
 *                    Komma getrennt. Leer heißt: nicht prüfen,
 *                    wessen App das Token ausgestellt hat
 *
 * Ohne Anmeldepflicht ist das Tageslimit das Einzige, was zwischen
 * einer öffentlichen Adresse und einer überraschenden Rechnung steht.
 * Es begrenzt den Schaden, es verhindert ihn nicht.
 */

'use strict';

/* ================================================================
 * 1. Einstellungen
 * ================================================================ */

function einstellungen(umgebung) {
  var u = umgebung || process.env;
  var denken = ['low', 'high'].indexOf(String(u.KI_THINKING || '')) !== -1
    ? String(u.KI_THINKING) : '';
  var limit = parseInt(u.KI_TAGESLIMIT, 10);
  /* 200 am Tag für alle zusammen reichen, solange nur einer die KI
     benutzt. Mit zahlenden Konten wäre es eine Falle: 300 Leute mit
     je einer Rechnung, und ab dem 201. bekäme jemand für sein Geld
     "Für heute aufgebraucht". Mit Pro begrenzt das eigene
     Monatskontingent; diese Zahl fängt nur noch Ausreißer ab. */
  var vorgabeLimit = String(u.PRO_AN || '').trim().toLowerCase() === 'an' ? 3000 : 200;
  return {
    an: String(u.KI_AN || '').toLowerCase() === 'an',
    modell: u.KI_MODELL || 'gemini-3.1-flash-lite',
    /* "eu" ist die EU-Multiregion, nicht irgendeine Einzelregion.
       Die flash-lite-Modelle werden nur global und in den
       Multiregionen us/eu ausgeliefert – in europe-west1 antwortet
       Vertex mit 404 "Publisher model not found". "eu" hält die
       Verarbeitung dabei in der EU, was zur Datenschutzseite passt;
       "global" ginge auch, verteilt aber weltweit. */
    region: u.KI_REGION || 'eu',
    denken: denken,
    loginNoetig: String(u.KI_LOGIN || '').toLowerCase() === 'an',
    konten: String(u.KI_KONTEN || '').split(',')
      .map(function (s) { return s.trim().toLowerCase(); })
      .filter(Boolean),
    /* Mehrere, durch Komma getrennt. Web und Android bekommen bei
       Google verschiedene Client-IDs, und ein Token aus der App
       trägt die der App. Eine einzige hinterlegte Kennung würde
       also genau eine der beiden Plattformen aussperren. */
    clientIds: String(u.HOMEIQ_CLIENT_ID || '').split(',')
      .map(function (x) { return x.trim(); })
      .filter(Boolean),
    tagesLimit: Number.isFinite(limit) && limit > 0 ? limit : vorgabeLimit
  };
}

var MAX_KOERPER_BYTES = 14 * 1024 * 1024;   /* 8 MB Datei werden als base64 rund 11 MB */
var MAX_WARTEN_MS = 45000;
var MAX_TOKENS = 8192;
/* Oben geladen, nicht beim ersten Aufruf: Fehlt die Datei im
   Abbild, soll der Dienst gar nicht erst starten. Ein Fehler, der
   sich bis zur ersten Suche versteckt, fällt dem Menschen auf und
   nicht dem Bau. */
var HANDBUCH = require('./public/js/handbuch.js');

var ERLAUBTE_ZWECKE = ['rechnung', 'typenschild', 'handbuch', 'hilfe'];

/* Zwecke, die keine Datei mitschicken, sondern eine Frage stellen. */
var TEXT_ZWECKE = ['handbuch', 'hilfe'];

/**
 * Zwecke, die eine Frage stellen UND eine Datei mitschicken dürfen.
 *
 * `hilfe` ist beides: Die Frage kommt vom Menschen, und dabei liegt
 * oft die Bedienungsanleitung - abfotografiert oder als PDF. Ohne
 * sie bliebe nur die Websuche, und die kennt das Gerät nicht so
 * genau wie sein eigenes Heft.
 *
 * Für die anderen Textzwecke bleibt es beim Verbot: Dort wäre eine
 * mitgeschickte Datei ein Weg, die Dateiprüfung zu umgehen.
 */
var ZWECKE_MIT_BEIDEM = ['hilfe'];

/* Wie viele Dateien höchstens - eine Anleitung hat Vorder- und
   Rückseite, mehr braucht es für eine Frage nicht. */
/* Sechs, nicht drei: Eine Buchseite wird auf einem Handyfoto
   nicht lesbar, also fotografiert man sie in Teilen. Bei drei
   fiel die vierte Aufnahme wortlos heraus - und ausgerechnet am
   Ende eines Handbuchs steht die Störungstabelle. Mehr als sechs
   Bilder sind auch für das Modell eher Last als Hilfe. */
var MAX_HILFE_DATEIEN = 6;
var ERLAUBTE_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'];

/* ================================================================
 * 2. Begrenzung
 * ================================================================ */

/**
 * Zählt Anfragen je Absender und für den ganzen Tag.
 *
 * Bewusst im Arbeitsspeicher: Cloud Run kann mehrere Instanzen
 * starten, dann zählt jede für sich und das Tageslimit wirkt
 * entsprechend lockerer. Eine gemeinsame Zählung bräuchte Firestore –
 * dafür ist es zu früh. Das Limit ist eine Bremse, keine Kasse.
 */
function zaehler(jetzt) {
  var uhr = jetzt || function () { return Date.now(); };
  var proAbsender = new Map();
  var tag = { stand: '', anzahl: 0 };

  function tagesSchluessel() {
    return new Date(uhr()).toISOString().slice(0, 10);
  }

  function pruefe(absender, proMinute, tagesLimit) {
    var heute = tagesSchluessel();
    if (tag.stand !== heute) { tag.stand = heute; tag.anzahl = 0; }
    if (tag.anzahl >= tagesLimit) {
      return { erlaubt: false, grund: 'tag', rest: 0 };
    }

    var zeiten = (proAbsender.get(absender) || [])
      .filter(function (t) { return uhr() - t < 60000; });
    if (zeiten.length >= proMinute) {
      proAbsender.set(absender, zeiten);
      return { erlaubt: false, grund: 'minute', rest: tagesLimit - tag.anzahl };
    }

    zeiten.push(uhr());
    proAbsender.set(absender, zeiten);
    tag.anzahl += 1;

    /* Damit die Map nicht unbegrenzt wächst, wenn viele verschiedene
       Absender je einmal anfragen. */
    if (proAbsender.size > 5000) {
      proAbsender.forEach(function (v, k) {
        if (!v.length || uhr() - v[v.length - 1] > 60000) proAbsender.delete(k);
      });
    }

    return { erlaubt: true, grund: null, rest: tagesLimit - tag.anzahl };
  }

  function erstatten() {
    if (tag.anzahl > 0) tag.anzahl -= 1;
  }

  function stand() { return { tag: tag.stand, anzahl: tag.anzahl, absender: proAbsender.size }; }

  return { pruefe: pruefe, erstatten: erstatten, stand: stand };
}

/** Unter dieser Adresse liefert die Android-App ihre Oberfläche aus. */
var APP_URSPRUNG = 'https://appassets.androidplatform.net';

/**
 * Kommt die Anfrage von der eigenen Seite?
 *
 * Ein Browser schickt bei einer Anfrage von einer fremden Seite den
 * Origin-Kopf mit. Steht dort etwas anderes als der eigene Host,
 * will jemand anderes dieses Kontingent verbrauchen. Ohne
 * Origin-Kopf – etwa von curl oder aus dem WebView – wird
 * durchgelassen: dort gibt es keinen fremden Absender, den man
 * aussperren könnte.
 */
function eigenerUrsprung(anfrage) {
  var kopf = (anfrage && anfrage.headers) || {};
  var ursprung = kopf.origin;
  if (!ursprung || ursprung === 'null') return true;
  /* Die eigene Android-App. Ihre Oberfläche kommt aus der APK und
     wird vom WebViewAssetLoader unter dieser festen Adresse
     ausgeliefert - für den Browser also eine fremde Seite, obwohl
     es dieselbe App ist. Der Kommentar oben gilt weiter, nur die
     Annahme war falsch: Eine WebView schickt sehr wohl einen
     Origin-Kopf, sobald die Seite unter https: läuft. */
  if (ursprung === APP_URSPRUNG) return true;
  var host = kopf['x-forwarded-host'] || kopf.host;
  if (!host) return true;
  var ohneSchema = String(ursprung).replace(/^https?:\/\//i, '');
  return ohneSchema.toLowerCase() === String(host).toLowerCase();
}

/**
 * Absenderkennung - die echte Adresse steht hinten.
 *
 * Hier stand der *erste* Eintrag aus x-forwarded-for, und das war
 * falsch herum. Der Kopf ist eine Kette: Jeder Vermittler hängt
 * hinten an, wen er gesehen hat. Schickt der Anrufer selbst schon
 * einen solchen Kopf mit, bleibt dessen Inhalt vorn stehen -
 * Cloud Run hängt die tatsächliche Adresse nur dahinter. Vorn
 * steht also genau das, was sich frei erfinden lässt.
 *
 * Damit hatte jede Anfrage eine neue Kennung, sobald jemand den
 * Kopf mitschickte, und die Sperre "sechs pro Minute" war keine.
 * Das Tageslimit zählt global und hat gehalten - aber es war
 * dann in Minuten leer statt in Stunden.
 *
 * VehicleIQ nimmt an derselben Stelle den letzten Eintrag. Beide
 * Dienste laufen auf Cloud Run, also gilt hier dasselbe.
 *
 * Ohne Vermittler (lokal) gibt es den Kopf nicht, dann zählt die
 * Adresse der Verbindung.
 */
function absenderVon(anfrage) {
  var kopf = (anfrage && anfrage.headers) || {};
  var weiter = kopf['x-forwarded-for'];
  if (weiter) {
    var kette = String(weiter).split(',')
      .map(function (t) { return t.trim(); })
      .filter(Boolean);
    if (kette.length) return kette[kette.length - 1];
  }
  return (anfrage && anfrage.socket && anfrage.socket.remoteAddress) || 'unbekannt';
}

/* ================================================================
 * 3. Die Anfrage prüfen
 * ================================================================ */

/** Liest den Körper, bricht aber ab, bevor der Speicher vollläuft. */
function leseKoerper(anfrage, maxBytes) {
  var grenze = maxBytes || MAX_KOERPER_BYTES;
  return new Promise(function (aufloesen, ablehnen) {
    var stuecke = [];
    var summe = 0;
    var fertig = false;

    anfrage.on('data', function (stueck) {
      if (fertig) return;
      summe += stueck.length;
      if (summe > grenze) {
        fertig = true;
        ablehnen(Object.assign(new Error('Die Datei ist zu groß.'), { status: 413 }));
        if (anfrage.destroy) anfrage.destroy();
        return;
      }
      stuecke.push(stueck);
    });
    anfrage.on('end', function () {
      if (fertig) return;
      fertig = true;
      aufloesen(Buffer.concat(stuecke).toString('utf8'));
    });
    anfrage.on('error', function (e) {
      if (fertig) return;
      fertig = true;
      ablehnen(e);
    });
  });
}

/**
 * Prüft, was die App geschickt hat.
 *
 * Streng, weil der Endpunkt öffentlich erreichbar ist: nur bekannte
 * Zwecke, nur erlaubte Dateiarten, nur data:-URLs. Alles andere wäre
 * eine Einladung, fremde Adressen über diesen Server abzurufen.
 */
function pruefeKoerper(roh) {
  var body;
  try { body = JSON.parse(roh); }
  catch (e) { return { ok: false, status: 400, fehler: 'Die Anfrage war kein JSON.' }; }

  if (!body || typeof body !== 'object') {
    return { ok: false, status: 400, fehler: 'Die Anfrage war leer.' };
  }
  if (ERLAUBTE_ZWECKE.indexOf(String(body.zweck || '')) === -1) {
    return { ok: false, status: 400, fehler: 'Unbekannter Zweck.' };
  }
  if (!Array.isArray(body.messages) || !body.messages.length) {
    return { ok: false, status: 400, fehler: 'Es wurde nichts zum Lesen geschickt.' };
  }

  /* Die Handbuchsuche schickt eine Frage, keine Datei. Für sie gilt
     die Dateiprüfung nicht – aber auch nichts Mitgeschicktes: Ein
     Bild an dieser Stelle wäre ein Weg, die Prüfung zu umgehen. */
  if (TEXT_ZWECKE.indexOf(String(body.zweck)) !== -1) {
    var mitBeidem = ZWECKE_MIT_BEIDEM.indexOf(String(body.zweck)) !== -1;
    var anhaenge = [];
    body.messages.forEach(function (m) {
      if (!Array.isArray(m.content)) return;
      m.content.forEach(function (t) {
        if (t && t.type === 'image_url') anhaenge.push(t);
      });
    });

    if (!mitBeidem) {
      if (anhaenge.length) {
        return { ok: false, status: 400, fehler: 'Zu diesem Zweck gehört keine Datei.' };
      }
      return { ok: true, body: body };
    }

    /* Dieselbe Prüfung wie bei den Dateizwecken - nur die Anzahl
       ist eine andere. Ein zweiter, laxerer Weg herein wäre genau
       die Lücke, gegen die die erste Prüfung gebaut wurde. */
    if (anhaenge.length > MAX_HILFE_DATEIEN) {
      return { ok: false, status: 400,
        fehler: 'Höchstens ' + MAX_HILFE_DATEIEN + ' Seiten auf einmal.' };
    }
    for (var h = 0; h < anhaenge.length; h++) {
      var adr = String((anhaenge[h].image_url && anhaenge[h].image_url.url) || '');
      var tr = /^data:([\w.+-]+\/[\w.+-]+);base64,/.exec(adr);
      if (!tr) return { ok: false, status: 400, fehler: 'Dateien nur als data:-URL.' };
      if (ERLAUBTE_MIMES.indexOf(tr[1].toLowerCase()) === -1) {
        return { ok: false, status: 415, fehler: 'Dieses Dateiformat wird nicht gelesen.' };
      }
    }
    return { ok: true, body: body };
  }

  var bilder = 0;
  for (var i = 0; i < body.messages.length; i++) {
    var inhalt = body.messages[i].content;
    if (!Array.isArray(inhalt)) continue;
    for (var j = 0; j < inhalt.length; j++) {
      var t = inhalt[j];
      if (!t || t.type !== 'image_url') continue;
      bilder += 1;
      var url = String((t.image_url && t.image_url.url) || '');
      var treffer = /^data:([\w.+-]+\/[\w.+-]+);base64,/.exec(url);
      if (!treffer) {
        return { ok: false, status: 400, fehler: 'Dateien nur als data:-URL.' };
      }
      if (ERLAUBTE_MIMES.indexOf(treffer[1].toLowerCase()) === -1) {
        return { ok: false, status: 415, fehler: 'Dieses Dateiformat wird nicht gelesen.' };
      }
    }
  }
  if (bilder !== 1) {
    return { ok: false, status: 400, fehler: 'Genau eine Datei je Anfrage.' };
  }

  return { ok: true, body: body };
}

/* ================================================================
 * 3b. Fremde Adressen
 * ================================================================ */

/**
 * Darf der Server diese Adresse abrufen?
 *
 * Diese Funktion ist der Grund, warum das Handbuch-Suchen überhaupt
 * vertretbar ist. Der Dienst läuft auf Cloud Run, und dort liegt
 * unter 169.254.169.254 der Metadatendienst, der auf Zuruf ein
 * Zugriffstoken für das ganze Projekt herausgibt – genau das Token,
 * mit dem wir Vertex aufrufen. Eine Adresse, die ein Modell
 * vorschlägt oder auf die eine Weiterleitung zeigt, ist eine
 * Adresse von außen. Sie darf nirgendwohin zeigen, wo etwas steht,
 * das niemand von außen sehen soll.
 *
 * Darum eine Erlaubnisliste statt einer Verbotsliste: nur https,
 * nur ein Name mit Punkt, keine Adresse aus einem der privaten
 * Bereiche. Was nicht eindeutig draußen ist, gilt als drinnen.
 */
var VERBOTENE_NAMEN = [
  'metadata.google.internal', 'metadata', 'localhost', 'localhost.localdomain'
];

function istPrivateAdresse(wirt) {
  var h = String(wirt || '').toLowerCase().replace(/^\[|\]$/g, '');

  /* IPv6: alles außer global routbar ist uns zu nah. */
  if (h.indexOf(':') !== -1) {
    if (h === '::1' || h === '::') return true;
    if (/^f[cd]/.test(h)) return true;        // fc00::/7, eindeutig lokal
    if (/^fe[89ab]/.test(h)) return true;     // fe80::/10, link-local
    if (/^::ffff:/.test(h)) return istPrivateAdresse(h.replace(/^::ffff:/, ''));
    return false;
  }

  var t = h.split('.');
  if (t.length !== 4 || !t.every(function (x) { return /^\d{1,3}$/.test(x); })) return false;
  var z = t.map(Number);
  if (z.some(function (x) { return x > 255; })) return true;   // Unsinn: lieber nein

  if (z[0] === 0 || z[0] === 10 || z[0] === 127) return true;
  if (z[0] === 169 && z[1] === 254) return true;               // der Metadatendienst
  if (z[0] === 172 && z[1] >= 16 && z[1] <= 31) return true;
  if (z[0] === 192 && z[1] === 168) return true;
  if (z[0] === 100 && z[1] >= 64 && z[1] <= 127) return true;  // Carrier-NAT
  if (z[0] >= 224) return true;                                // Multicast, reserviert
  return false;
}

function sichereZieladresse(roh) {
  var adr;
  try { adr = new URL(String(roh || '')); }
  catch (e) { return null; }

  if (adr.protocol !== 'https:') return null;
  if (adr.username || adr.password) return null;
  if (adr.port && adr.port !== '443') return null;

  var wirt = adr.hostname.toLowerCase();
  if (!wirt) return null;
  if (VERBOTENE_NAMEN.indexOf(wirt) !== -1) return null;
  /* Ein Name ohne Punkt ist ein Name aus dem eigenen Netz. */
  if (wirt.indexOf('.') === -1 && wirt.indexOf(':') === -1) return null;
  if (/\.(internal|local|localdomain|home|lan)$/.test(wirt)) return null;
  if (istPrivateAdresse(wirt)) return null;

  return adr.toString();
}

/* Wie oft einer Weiterleitung gefolgt wird, und wie lange insgesamt
   auf eine fremde Seite gewartet wird. Beides knapp: Ein Handbuch,
   das nach acht Sekunden noch nicht antwortet, hilft niemandem. */
var MAX_SPRUENGE = 4;
var ZIEL_FRIST_MS = 8000;

/**
 * Löst den Namen auf und prüft, wo er wirklich hinzeigt.
 *
 * Der Namensfilter allein genügt nicht: `handbuecher.example` darf
 * laut Name, kann aber auf 169.254.169.254 zeigen. Zwischen dieser
 * Prüfung und dem Verbindungsaufbau liegt ein Zeitfenster, in dem
 * sich die Antwort des Namensdienstes ändern könnte – das lässt
 * sich ohne eigenen Verbindungsaufbau nicht schließen. Was bleibt,
 * trägt der Umstand, dass an diese Adressen nichts Vertrauliches
 * geht: keine Anmeldedaten, keine Kekse, kein Metadaten-Kopf. Googles
 * Metadatendienst antwortet ohne diesen Kopf grundsätzlich nicht.
 */
function zeigtNachDraussen(wirt, aufloesen) {
  var dns = aufloesen || function (name) {
    return require('dns').promises.lookup(name, { all: true });
  };
  return Promise.resolve()
    .then(function () { return dns(wirt); })
    .then(function (treffer) {
      var liste = Array.isArray(treffer) ? treffer : [treffer];
      if (!liste.length) return false;
      return liste.every(function (t) {
        return !istPrivateAdresse(t && t.address ? t.address : t);
      });
    })
    .catch(function () { return false; });
}

/**
 * Folgt einer Adresse und sagt, was dort liegt.
 *
 * Weiterleitungen werden Schritt für Schritt geprüft, nicht blind
 * verfolgt: Die erste Adresse mag harmlos sein und die zweite nicht.
 * Erst HEAD, weil das nichts herunterlädt; wer HEAD nicht kann,
 * bekommt ein GET über das erste Byte.
 */
function verfolge(start, hole, aufloesen) {
  var ruf = hole || function (u, o) { return fetch(u, o); };
  var adresse = sichereZieladresse(start);
  var gesprungen = 0;

  function schritt(wie) {
    if (!adresse) return Promise.resolve({ ok: false, grund: 'adresse' });
    var wirt = new URL(adresse).hostname;
    return zeigtNachDraussen(wirt, aufloesen).then(function (draussen) {
      if (!draussen) return { ok: false, grund: 'intern' };
      var abbruch = typeof AbortSignal !== 'undefined' && AbortSignal.timeout
        ? AbortSignal.timeout(ZIEL_FRIST_MS) : undefined;
      return ruf(adresse, {
        method: wie,
        redirect: 'manual',
        signal: abbruch,
        headers: wie === 'GET' ? { Range: 'bytes=0-0' } : {}
      }).then(function (a) {
        var ort = a.headers && a.headers.get ? a.headers.get('location') : null;
        if (a.status >= 300 && a.status < 400 && ort) {
          if (gesprungen >= MAX_SPRUENGE) return { ok: false, grund: 'zu viele Weiterleitungen' };
          gesprungen += 1;
          adresse = sichereZieladresse(new URL(ort, adresse).toString());
          return schritt('HEAD');
        }
        if ((a.status === 405 || a.status === 501) && wie === 'HEAD') return schritt('GET');
        return {
          ok: a.status >= 200 && a.status < 300,
          status: a.status,
          adresse: adresse,
          typ: (a.headers && a.headers.get ? a.headers.get('content-type') : '') || '',
          bytes: Number((a.headers && a.headers.get ? a.headers.get('content-length') : 0) || 0)
        };
      });
    }).catch(function (e) {
      return { ok: false, grund: e && e.name === 'TimeoutError' ? 'zeit' : 'nicht erreichbar' };
    });
  }

  return schritt('HEAD');
}

/* ================================================================
 * 4. Anmeldung
 * ================================================================ */

/**
 * Prüft ein Google-Anmeldetoken über Googles eigenen Endpunkt.
 *
 * Die Signatur selbst nachzurechnen wäre schneller, aber es wäre
 * selbstgeschriebene Kryptographie an der Stelle, an der ein Fehler
 * die Tür öffnet. Ein Netzaufruf mehr fällt neben dem Lesen einer
 * Rechnung nicht ins Gewicht.
 */
/**
 * Wem gehört dieses Token?
 *
 * Nach VehicleIQs Vorbild: Die Frage, die beantwortet werden soll,
 * ist "wer bist du", nicht "welche App hat dich angemeldet". Google
 * beantwortet die erste, und zwar unabhängig davon, welcher Client
 * das Token ausgestellt hat. Damit verschwindet das Problem, dass
 * Web und Android verschiedene Client-IDs haben, statt gelöst zu
 * werden.
 *
 * Die Prüfung von `aud` bleibt möglich, ist aber nicht mehr
 * Bedingung: Sind Client-IDs hinterlegt, muss das Token von einer
 * davon stammen. Ist keine hinterlegt, wird nicht geprüft.
 *
 * Was dabei wegfällt, gehört gesagt: Ohne `aud`-Prüfung ist jedes
 * Google-Token mit E-Mail-Berechtigung gültig, auch eines aus einer
 * fremden App. Wer verhindern will, dass Fremde auf fremde Rechnung
 * scannen lassen, setzt KI_KONTEN. Das schützt besser als `aud`,
 * weil es auch dann greift, wenn jemand ein Token dieser App in die
 * Finger bekommt.
 */
function pruefeAnmeldung(token, einst, hole) {
  if (!token) return Promise.resolve({ ok: false, fehler: 'Keine Anmeldung.' });
  /* Die App kann beides schicken. Ein Anmeldetoken (JWT) hat genau
     zwei Punkte und beginnt mit "ey"; ein Zugriffstoken nicht.
     Beide beantwortet derselbe Endpunkt, nur unter anderem Namen.

     Achtung beim Einschalten von KI_LOGIN: ein Zugriffstoken nennt
     nur dann eine E-Mail, wenn die Anmeldung auch die Rechte
     "openid email" umfasst. Der Drive-Zugriff allein tut das nicht. */
  var istJwt = /^ey[\w-]*\.[\w-]+\.[\w-]+$/.test(String(token));
  var url = 'https://oauth2.googleapis.com/tokeninfo?' +
    (istJwt ? 'id_token=' : 'access_token=') + encodeURIComponent(token);
  return hole(url)
    .then(function (a) { return a.ok ? a.json() : null; })
    .then(function (d) {
      if (!d) return { ok: false, fehler: 'Die Anmeldung ließ sich nicht prüfen.' };
      var erlaubte = einst.clientIds || [];
      if (erlaubte.length && erlaubte.indexOf(d.aud) === -1) {
        return { ok: false, fehler: 'Die Anmeldung gilt nicht für diese App.' };
      }
      var email = String(d.email || '').toLowerCase();
      if (!email || d.email_verified === false || d.email_verified === 'false') {
        return { ok: false, fehler: 'Die Anmeldung ist unvollständig.' };
      }
      if (einst.konten.length && einst.konten.indexOf(email) === -1) {
        return { ok: false, fehler: 'Dieses Konto ist nicht freigeschaltet.' };
      }
      /* `aud` reist mit: pro.js prüft damit, ob das Token aus unserem
         Google-Projekt stammt. */
      return { ok: true, email: email, aud: d.aud };
    })
    .catch(function () { return { ok: false, fehler: 'Die Anmeldung ließ sich nicht prüfen.' }; });
}

/* ================================================================
 * 5. Vertex
 * ================================================================ */

/** OpenAI-Nachrichtenformat → Gemini. Wie in VehicleIQ. */
function nachGemini(messages) {
  var system = [];
  var contents = [];
  messages.forEach(function (m) {
    var teile = [];
    var inhalt = Array.isArray(m.content)
      ? m.content
      : [{ type: 'text', text: String(m.content === null || m.content === undefined ? '' : m.content) }];

    inhalt.forEach(function (t) {
      if (t && t.type === 'text') {
        teile.push({ text: String(t.text === null || t.text === undefined ? '' : t.text) });
      } else if (t && t.type === 'image_url') {
        var url = String((t.image_url && t.image_url.url) || '');
        var treffer = /^data:([\w.+-]+\/[\w.+-]+);base64,([\s\S]+)$/.exec(url);
        if (!treffer) throw new Error('Datei ist keine data:-URL');
        teile.push({ inlineData: { mimeType: treffer[1], data: treffer[2] } });
      }
    });

    if (m.role === 'system') {
      system.push.apply(system, teile.filter(function (x) { return x.text !== undefined; }));
    } else {
      contents.push({ role: m.role === 'assistant' ? 'model' : 'user', parts: teile });
    }
  });
  return { system: system, contents: contents };
}

/** Die Adresse hängt an der Region: global, Multiregion oder einzeln. */
function vertexAdresse(projekt, region, modell) {
  var host = region === 'global'
    ? 'aiplatform.googleapis.com'
    : (region === 'eu' || region === 'us')
      ? 'aiplatform.' + region + '.rep.googleapis.com'
      : region + '-aiplatform.googleapis.com';
  return 'https://' + host + '/v1/projects/' + projekt + '/locations/' + region +
    '/publishers/google/models/' + encodeURIComponent(modell) + ':generateContent';
}

/**
 * Zugriffstoken und Projektkennung vom Metadatenserver von Cloud Run.
 * Das Token wird behalten, bis es fast abgelaufen ist – sonst stünde
 * vor jeder Rechnung ein zusätzlicher Aufruf.
 */
function metadaten(hole, jetzt) {
  var uhr = jetzt || function () { return Date.now(); };
  var BASIS = 'http://metadata.google.internal/computeMetadata/v1/';
  var KOPF = { headers: { 'Metadata-Flavor': 'Google' } };
  var token = null, gueltigBis = 0, projekt = null, nummer = null;

  function hol(pfad) {
    return hole(BASIS + pfad, KOPF).then(function (a) {
      if (!a.ok) throw new Error('Metadatenserver antwortete mit ' + a.status);
      return a;
    });
  }

  function projektId() {
    if (projekt) return Promise.resolve(projekt);
    return hol('project/project-id').then(function (a) { return a.text(); })
      .then(function (t) { projekt = String(t).trim(); return projekt; });
  }

  /** Die Projektnummer – sie steht vorn in jeder eigenen Client-ID. */
  function projektNummer() {
    if (nummer) return Promise.resolve(nummer);
    return hol('project/numeric-project-id').then(function (a) { return a.text(); })
      .then(function (t) { nummer = String(t).trim(); return nummer; });
  }

  function zugriffToken() {
    if (token && uhr() < gueltigBis) return Promise.resolve(token);
    return hol('instance/service-accounts/default/token')
      .then(function (a) { return a.json(); })
      .then(function (d) {
        if (!d || !d.access_token) throw new Error('Kein Zugriffstoken erhalten.');
        token = d.access_token;
        var dauer = Number.isFinite(d.expires_in) ? d.expires_in : 3600;
        gueltigBis = uhr() + Math.max(dauer - 120, 60) * 1000;
        return token;
      });
  }

  function zuruecksetzen() { token = null; gueltigBis = 0; projekt = null; nummer = null; }

  return { projektId: projektId, projektNummer: projektNummer,
    zugriffToken: zugriffToken, zuruecksetzen: zuruecksetzen };
}

/** Holt den Text aus der Vertex-Antwort. Denk-Teile zählen nicht mit. */
function antwortText(roh) {
  var kandidat = roh && roh.candidates && roh.candidates[0];
  var teile = (kandidat && kandidat.content && kandidat.content.parts) || [];
  var text = teile
    .filter(function (t) { return typeof t.text === 'string' && !t.thought; })
    .map(function (t) { return t.text; })
    .join('').trim();
  if (!text) {
    throw new Error('Leere Antwort (' + ((kandidat && kandidat.finishReason) || 'ohne Grund') + ')');
  }
  return text;
}

function frageVertex(body, einst, werkzeug) {
  var hole = werkzeug.hole;
  var meta = werkzeug.metadaten;
  var umgewandelt = nachGemini(body.messages);

  /* Mit eingeschalteter Suche verträgt sich kein erzwungenes JSON:
     Die Antwort ist Fließtext, und was zählt, steht ohnehin in den
     Belegen daneben. */
  var sucht = TEXT_ZWECKE.indexOf(String(body.zweck)) !== -1;
  var generationConfig = { maxOutputTokens: MAX_TOKENS };
  if (!sucht) generationConfig.responseMimeType = 'application/json';
  if (Number.isFinite(body.temperature)) {
    generationConfig.temperature = Math.min(Math.max(body.temperature, 0), 2);
  }
  if (einst.denken) generationConfig.thinkingConfig = { thinkingLevel: einst.denken };

  var anfrage = { contents: umgewandelt.contents, generationConfig: generationConfig };
  if (umgewandelt.system.length) anfrage.systemInstruction = { parts: umgewandelt.system };
  if (sucht) anfrage.tools = [{ googleSearch: {} }];

  return Promise.all([meta.projektId(), meta.zugriffToken()]).then(function (beides) {
    var url = vertexAdresse(beides[0], einst.region, einst.modell);
    var abbruch = werkzeug.abbruch ? werkzeug.abbruch() : null;
    var zeitgeber = abbruch
      ? setTimeout(function () { abbruch.abort(); }, MAX_WARTEN_MS) : null;

    var einstellungenFetch = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + beides[1] },
      body: JSON.stringify(anfrage)
    };
    if (abbruch) einstellungenFetch.signal = abbruch.signal;

    return hole(url, einstellungenFetch)
      .then(function (a) {
        if (zeitgeber) clearTimeout(zeitgeber);
        return a.json().then(function (d) { return { ok: a.ok, status: a.status, daten: d }; },
                             function () { return { ok: a.ok, status: a.status, daten: null }; });
      })
      .then(function (r) {
        if (!r.ok) {
          var grund = (r.daten && r.daten.error && r.daten.error.message) || 'ohne Text';
          throw new Error('Vertex HTTP ' + r.status + ': ' + grund);
        }
        if (!sucht) return { text: antwortText(r.daten), modell: einst.modell };
        /* Bei der Suche darf der Text leer bleiben – es zählen die
           Belege. Ein "nichts gefunden" ist eine Antwort. */
        var text = '';
        try { text = antwortText(r.daten); } catch (e) { text = ''; }
        return pruefeFunde(r.daten, werkzeug).then(function (funde) {
          return { text: text, funde: funde, modell: einst.modell };
        });
      })
      .catch(function (e) {
        if (zeitgeber) clearTimeout(zeitgeber);
        throw e;
      });
  });
}

/**
 * Macht aus Suchbelegen geprüfte Funde.
 *
 * Jeder Beleg ist eine Weiterleitung auf Googles Suchdienst, die
 * nach kurzer Zeit verfällt – gespeichert wäre sie wertlos. Also
 * wird ihr gefolgt, bis die echte Adresse dasteht, und die wird
 * abgerufen: Antwortet sie? Ist es eine PDF oder eine Seite? Wie
 * groß? Damit steht am Ende nicht, was das Modell vermutet, sondern
 * was tatsächlich dort liegt.
 *
 * Alle Belege gleichzeitig, aber höchstens eine Handvoll: Die
 * Wartezeit des Menschen ist die Wartezeit des langsamsten Servers,
 * und mehr als ein paar Vorschläge liest ohnehin niemand.
 */
var MAX_BELEGE = 6;

function pruefeFunde(roh, werkzeug) {
  var HB = werkzeug.handbuch || HANDBUCH;
  var kandidaten = HB.kandidatenAus(roh).slice(0, MAX_BELEGE);
  if (!kandidaten.length) return Promise.resolve([]);

  return Promise.all(kandidaten.map(function (k) {
    return verfolge(k.adresse, werkzeug.hole, werkzeug.aufloesen)
      .then(function (e) {
        return {
          ok: !!e.ok,
          adresse: e.adresse || '',
          typ: e.typ || '',
          bytes: e.bytes || 0,
          status: e.status || 0,
          titel: k.titel,
          grund: e.grund || ''
        };
      });
  }));
}

/* ================================================================
 * 6. Der Endpunkt
 * ================================================================ */

function erzeuge(optionen) {
  var o = optionen || {};
  var einst = o.einstellungen || einstellungen();
  var hole = o.hole || (typeof fetch === 'function' ? fetch : null);
  var uhr = o.jetzt || function () { return Date.now(); };
  var grenze = o.zaehler || zaehler(uhr);
  var meta = o.metadaten || (hole ? metadaten(hole, uhr) : null);
  var abbruch = o.abbruch ||
    (typeof AbortController === 'function' ? function () { return new AbortController(); } : null);
  /* Der Pro-Zugang aus pro.js. Hereingereicht statt geladen: pro.js
     braucht seinerseits Teile von hier. Ist er nicht da oder nicht
     eingeschaltet, gilt der bisherige Weg unverändert. */
  var pro = o.pro && o.pro.an ? o.pro : null;

  function antwortJson(antwort, status, daten, anfrage) {
    var text = JSON.stringify(daten);
    var kopf = {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(text)
    };
    /* Ohne diesen Kopf verwirft der Browser in der App die Antwort,
       noch bevor die Seite sie sieht - auch die mit dem Ergebnis.
       Er gehört deshalb an jede Antwort, nicht nur an die guten. */
    var ursprung = ((anfrage && anfrage.headers) || {}).origin;
    if (ursprung === APP_URSPRUNG) {
      kopf['Access-Control-Allow-Origin'] = APP_URSPRUNG;
      kopf['Vary'] = 'Origin';
    }
    antwort.writeHead(status, kopf);
    antwort.end(text);
  }

  function zustand() {
    return {
      an: einst.an && !!hole,
      modell: einst.an ? einst.modell : null,
      login: einst.loginNoetig || !!pro,
      zwecke: einst.an ? ERLAUBTE_ZWECKE.slice() : [],
      rest: Math.max(einst.tagesLimit - grenze.stand().anzahl, 0)
    };
  }

  function bearbeite(antwort, anfrage) {
    if (!anfrage || String(anfrage.method).toUpperCase() !== 'POST') {
      return antwortJson(antwort, 405, { fehler: 'Nur POST.' }, anfrage);
    }
    if (!einst.an || !hole) {
      return antwortJson(antwort, 503, {
        fehler: 'Das Lesen von Rechnungen ist auf diesem Server nicht eingeschaltet.',
        code: 'AUS'
      }, anfrage);
    }

    if (!eigenerUrsprung(anfrage)) {
      return antwortJson(antwort, 403, {
        fehler: 'Diese Anfrage kommt nicht von der App.', code: 'FREMD'
      }, anfrage);
    }

    var absender = absenderVon(anfrage);
    var erlaubt = grenze.pruefe(absender, 6, einst.tagesLimit);
    if (!erlaubt.erlaubt) {
      return antwortJson(antwort, 429, {
        fehler: erlaubt.grund === 'tag'
          ? 'Für heute ist das Kontingent aufgebraucht. Morgen geht es weiter.'
          : 'Zu viele Anfragen hintereinander. Bitte eine Minute warten.',
        code: erlaubt.grund === 'tag' ? 'TAGESLIMIT' : 'ZU_SCHNELL'
      }, anfrage);
    }

    var tokenKopf = anfrage.headers && anfrage.headers['x-id-token'];
    var anmeldung = pro ? pro.anmeldung(tokenKopf)
      : einst.loginNoetig ? pruefeAnmeldung(tokenKopf, einst, hole)
        : Promise.resolve({ ok: true, email: null });

    return anmeldung.then(function (a) {
      if (!a.ok) {
        grenze.erstatten();
        antwortJson(antwort, a.status || 401,
          { fehler: a.fehler, code: a.code || 'ANMELDUNG' }, anfrage);
        return;
      }

      return leseKoerper(anfrage).then(function (roh) {
        var geprueft = pruefeKoerper(roh);
        if (!geprueft.ok) {
          grenze.erstatten();
          antwortJson(antwort, geprueft.status, { fehler: geprueft.fehler }, anfrage);
          return;
        }
        /* Erst nach der Prüfung des Inhalts: Eine Anfrage, die gar
           nicht bis zur KI kommt, soll auch nichts kosten. */
        var buchung = pro ? pro.buchen(a.email) : Promise.resolve({ erlaubt: true });
        return buchung.then(function (b) {
          if (!b.erlaubt) {
            grenze.erstatten();
            antwortJson(antwort, b.status, { fehler: b.fehler, code: b.code }, anfrage);
            return;
          }
          return frageVertex(geprueft.body, einst, { hole: hole, metadaten: meta, abbruch: abbruch })
            .then(function (r) {
              console.log('KI ' + geprueft.body.zweck + ' | ' + r.modell +
                          ' | rest heute ' + erlaubt.rest);
              antwortJson(antwort, 200, { text: r.text, modell: r.modell }, anfrage);
            }, function (e) {
              /* Nichts geliefert, also nichts berechnet. Danach geht
                 der Fehler denselben Weg wie bisher. */
              var zurueck = pro ? pro.erstatten(a.email, b) : Promise.resolve();
              return zurueck.then(function () { throw e; });
            });
        });
      });
    }).catch(function (e) {
      grenze.erstatten();
      var status = e && e.status === 413 ? 413 : 502;
      console.error('KI Fehler:', (e && e.message) || e);
      antwortJson(antwort, status, {
        fehler: status === 413
          ? 'Die Datei ist zu groß.'
          : 'Die Rechnung konnte nicht gelesen werden. Bitte später noch einmal.',
        code: status === 413 ? 'ZU_GROSS' : 'FEHLGESCHLAGEN'
      }, anfrage);
    });
  }

  return { bearbeite: bearbeite, zustand: zustand, einstellungen: einst };
}

module.exports = {
  MAX_KOERPER_BYTES: MAX_KOERPER_BYTES,
  ERLAUBTE_ZWECKE: ERLAUBTE_ZWECKE,
  ZWECKE_MIT_BEIDEM: ZWECKE_MIT_BEIDEM,
  MAX_HILFE_DATEIEN: MAX_HILFE_DATEIEN,
  ERLAUBTE_MIMES: ERLAUBTE_MIMES,
  TEXT_ZWECKE: TEXT_ZWECKE,
  istPrivateAdresse: istPrivateAdresse,
  sichereZieladresse: sichereZieladresse,
  zeigtNachDraussen: zeigtNachDraussen,
  verfolge: verfolge,
  pruefeFunde: pruefeFunde,
  MAX_BELEGE: MAX_BELEGE,
  MAX_SPRUENGE: MAX_SPRUENGE,
  einstellungen: einstellungen,
  zaehler: zaehler,
  absenderVon: absenderVon,
  eigenerUrsprung: eigenerUrsprung,
  leseKoerper: leseKoerper,
  pruefeKoerper: pruefeKoerper,
  pruefeAnmeldung: pruefeAnmeldung,
  nachGemini: nachGemini,
  vertexAdresse: vertexAdresse,
  metadaten: metadaten,
  antwortText: antwortText,
  frageVertex: frageVertex,
  erzeuge: erzeuge
};
