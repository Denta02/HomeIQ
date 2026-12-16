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
 *   KI_TAGESLIMIT    Anfragen pro Tag über alle Nutzer. Vorgabe 200.
 *   HOMEIQ_CLIENT_ID OAuth-Client-ID, gegen die ein Anmeldetoken
 *                    geprüft wird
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
    clientId: u.HOMEIQ_CLIENT_ID || '',
    tagesLimit: Number.isFinite(limit) && limit > 0 ? limit : 200
  };
}

var MAX_KOERPER_BYTES = 14 * 1024 * 1024;   /* 8 MB Datei werden als base64 rund 11 MB */
var MAX_WARTEN_MS = 45000;
var MAX_TOKENS = 8192;
var ERLAUBTE_ZWECKE = ['rechnung', 'typenschild'];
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
  var host = kopf['x-forwarded-host'] || kopf.host;
  if (!host) return true;
  var ohneSchema = String(ursprung).replace(/^https?:\/\//i, '');
  return ohneSchema.toLowerCase() === String(host).toLowerCase();
}

/** Absenderkennung: hinter einem Proxy steht die echte Adresse vorn. */
function absenderVon(anfrage) {
  var kopf = (anfrage && anfrage.headers) || {};
  var weiter = kopf['x-forwarded-for'];
  if (weiter) return String(weiter).split(',')[0].trim();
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
function pruefeAnmeldung(token, einst, hole) {
  if (!token) return Promise.resolve({ ok: false, fehler: 'Keine Anmeldung.' });
  if (!einst.clientId) {
    return Promise.resolve({ ok: false, fehler: 'Auf dem Server ist keine Client-ID hinterlegt.' });
  }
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
      if (!d || d.aud !== einst.clientId) {
        return { ok: false, fehler: 'Die Anmeldung gilt nicht für diese App.' };
      }
      var email = String(d.email || '').toLowerCase();
      if (!email || d.email_verified === false || d.email_verified === 'false') {
        return { ok: false, fehler: 'Die Anmeldung ist unvollständig.' };
      }
      if (einst.konten.length && einst.konten.indexOf(email) === -1) {
        return { ok: false, fehler: 'Dieses Konto ist nicht freigeschaltet.' };
      }
      return { ok: true, email: email };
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
  var token = null, gueltigBis = 0, projekt = null;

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

  function zuruecksetzen() { token = null; gueltigBis = 0; projekt = null; }

  return { projektId: projektId, zugriffToken: zugriffToken, zuruecksetzen: zuruecksetzen };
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

  var generationConfig = { maxOutputTokens: MAX_TOKENS, responseMimeType: 'application/json' };
  if (Number.isFinite(body.temperature)) {
    generationConfig.temperature = Math.min(Math.max(body.temperature, 0), 2);
  }
  if (einst.denken) generationConfig.thinkingConfig = { thinkingLevel: einst.denken };

  var anfrage = { contents: umgewandelt.contents, generationConfig: generationConfig };
  if (umgewandelt.system.length) anfrage.systemInstruction = { parts: umgewandelt.system };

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
        return { text: antwortText(r.daten), modell: einst.modell };
      })
      .catch(function (e) {
        if (zeitgeber) clearTimeout(zeitgeber);
        throw e;
      });
  });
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

  function antwortJson(antwort, status, daten) {
    var text = JSON.stringify(daten);
    antwort.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(text)
    });
    antwort.end(text);
  }

  function zustand() {
    return {
      an: einst.an && !!hole,
      modell: einst.an ? einst.modell : null,
      login: einst.loginNoetig,
      zwecke: einst.an ? ERLAUBTE_ZWECKE.slice() : [],
      rest: Math.max(einst.tagesLimit - grenze.stand().anzahl, 0)
    };
  }

  function bearbeite(antwort, anfrage) {
    if (!anfrage || String(anfrage.method).toUpperCase() !== 'POST') {
      return antwortJson(antwort, 405, { fehler: 'Nur POST.' });
    }
    if (!einst.an || !hole) {
      return antwortJson(antwort, 503, {
        fehler: 'Das Lesen von Rechnungen ist auf diesem Server nicht eingeschaltet.',
        code: 'AUS'
      });
    }

    if (!eigenerUrsprung(anfrage)) {
      return antwortJson(antwort, 403, {
        fehler: 'Diese Anfrage kommt nicht von der App.', code: 'FREMD'
      });
    }

    var absender = absenderVon(anfrage);
    var erlaubt = grenze.pruefe(absender, 6, einst.tagesLimit);
    if (!erlaubt.erlaubt) {
      return antwortJson(antwort, 429, {
        fehler: erlaubt.grund === 'tag'
          ? 'Für heute ist das Kontingent aufgebraucht. Morgen geht es weiter.'
          : 'Zu viele Anfragen hintereinander. Bitte eine Minute warten.',
        code: erlaubt.grund === 'tag' ? 'TAGESLIMIT' : 'ZU_SCHNELL'
      });
    }

    var anmeldung = einst.loginNoetig
      ? pruefeAnmeldung(anfrage.headers && anfrage.headers['x-id-token'], einst, hole)
      : Promise.resolve({ ok: true, email: null });

    return anmeldung.then(function (a) {
      if (!a.ok) {
        grenze.erstatten();
        antwortJson(antwort, 401, { fehler: a.fehler, code: 'ANMELDUNG' });
        return;
      }

      return leseKoerper(anfrage).then(function (roh) {
        var geprueft = pruefeKoerper(roh);
        if (!geprueft.ok) {
          grenze.erstatten();
          antwortJson(antwort, geprueft.status, { fehler: geprueft.fehler });
          return;
        }
        return frageVertex(geprueft.body, einst, { hole: hole, metadaten: meta, abbruch: abbruch })
          .then(function (r) {
            console.log('KI ' + geprueft.body.zweck + ' | ' + r.modell +
                        ' | rest heute ' + erlaubt.rest);
            antwortJson(antwort, 200, { text: r.text, modell: r.modell });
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
      });
    });
  }

  return { bearbeite: bearbeite, zustand: zustand, einstellungen: einst };
}

module.exports = {
  MAX_KOERPER_BYTES: MAX_KOERPER_BYTES,
  ERLAUBTE_ZWECKE: ERLAUBTE_ZWECKE,
  ERLAUBTE_MIMES: ERLAUBTE_MIMES,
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
