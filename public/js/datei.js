'use strict';

/**
 * HomeIQ – Daten als Datei sichern und zurücklesen
 * ==================================================================
 *
 * Ein Weg aus der App heraus, der ohne Google auskommt. Wer kein
 * Konto will, hat sonst keine Sicherung; wer eines hat, bekommt
 * eine Kopie, die auch dann noch da ist, wenn an Drive etwas
 * schiefgeht.
 *
 * Was in der Datei steht: Haushalte, Geräte, Fristen, Ansprüche,
 * Störungen, Aufgaben, Verbräuche – alles, was in den Daten steht.
 *
 * Die angehängten Dateien sind mit darin. Anfangs waren sie es
 * nicht – sie überlebten das Löschen ohnehin, weil niemand sie
 * aufräumte. Seit das Löschen wirklich löscht, wäre eine Sicherung
 * ohne sie eine Sicherung, nach deren Einspielen die Geräte
 * dastehen und die Rechnungen fehlen.
 *
 * Darum eine ZIP-Datei statt einer JSON-Datei:
 *
 *   daten.json              der Datenstand
 *   belege.json             welche Datei zu welchem Dokument gehört
 *   belege/Rechnung.pdf     die Dateien, unter ihren eigenen Namen
 *   liesmich.txt            was das hier ist
 *
 * Unter ihren eigenen Namen, weil eine Sicherung, in die man
 * hineinsehen kann, mehr wert ist als eine, die nur HomeIQ
 * versteht: Wer eine einzelne Rechnung sucht, findet sie im
 * Explorer. Die Zuordnung steht deshalb daneben in `belege.json`
 * und nicht im Dateinamen.
 *
 * Gelesen wird beides – eine ZIP-Datei und die alten JSON-Dateien.
 * Wer eine Sicherung von letzter Woche hat, soll sie einspielen
 * können.
 */

/** "homeiq-2026-12-25.zip" – sortierbar, nicht hübsch. */
function dateiname(jetzt, endung) {
  var d = jetzt instanceof Date ? jetzt : new Date(jetzt || Date.now());
  function zwei(n) { return (n < 10 ? '0' : '') + n; }
  return 'homeiq-' + d.getFullYear() + '-' +
    zwei(d.getMonth() + 1) + '-' + zwei(d.getDate()) + '.' + (endung || 'zip');
}

/** Der Inhalt der Datei. Eingerückt, damit man hineinsehen kann. */
function alsText(bestand) {
  return JSON.stringify(bestand || {}, null, 2);
}

/**
 * Prüft, ob das eine HomeIQ-Sicherung ist.
 *
 * Streng genug, dass eine fremde Datei nicht durchrutscht, und
 * nachsichtig genug, dass eine ältere Fassung noch geht. Gibt
 * { ok, daten, fehler, geraete, haushalte } zurück.
 *
 * Geprüft wird vor dem Übernehmen und nicht danach: Eine Datei,
 * die man erst einspielt und dann als untauglich erkennt, hat den
 * alten Stand schon überschrieben.
 */
function pruefe(text) {
  /* Eigener Satz: Am 31.12.2026 kam eine Sicherung leer an, und "keine
     lesbare JSON-Datei" ließ jeden an der falschen Stelle suchen. */
  if (!String(text || '').trim()) {
    return { ok: false, leer: true, fehler: 'Die Datei ist leer angekommen.' };
  }
  var daten;
  try {
    daten = JSON.parse(String(text));
  } catch (e) {
    return { ok: false, fehler: 'Das ist keine HomeIQ-Sicherung. Gebraucht wird die '
      + 'ZIP-Datei aus "Als Datei sichern".' };
  }

  if (!daten || typeof daten !== 'object' || Array.isArray(daten)) {
    return { ok: false, fehler: 'Die Datei enthält keine HomeIQ-Daten.' };
  }
  if (!Array.isArray(daten.objekte)) {
    return { ok: false,
      fehler: 'Die Datei enthält keine Haushalte. Stammt sie aus HomeIQ?' };
  }

  var geraete = 0;
  for (var i = 0; i < daten.objekte.length; i++) {
    var o = daten.objekte[i];
    if (!o || typeof o !== 'object') {
      return { ok: false, fehler: 'Die Datei ist beschädigt: Haushalt ' + (i + 1) + '.' };
    }
    geraete += ((o.geraete) || []).length;
  }

  return {
    ok: true,
    daten: daten,
    haushalte: daten.objekte.length,
    geraete: geraete,
    stand: daten.geaendert || null
  };
}

/**
 * Macht die eingelesenen Daten zum geltenden Stand.
 *
 * Mit neuem Zeitstempel, und das ist der Kern: Ohne ihn hält der
 * Abgleich die Sicherung für alt und überschreibt sie beim
 * nächsten Start mit dem, was in Drive liegt. Genau so hat es
 * VehicleIQ gelöst, und aus gutem Grund.
 */
function alsJetzigerStand(daten, jetzt) {
  var kopie = JSON.parse(JSON.stringify(daten || {}));
  kopie.geaendert = new Date(jetzt || Date.now()).toISOString();
  return kopie;
}

// ── Die Belege in der Sicherung ──────────────────────────────────

var LIESMICH =
  'HomeIQ-Sicherung\r\n'
+ '=================\r\n\r\n'
+ 'daten.json    Haushalte, Geraete, Fristen, Wartungen, Verbraeuche.\r\n'
+ 'belege.json   Welche Datei im Ordner "belege" zu welchem Eintrag\r\n'
+ '              in daten.json gehoert.\r\n'
+ 'belege/       Die Fotos, Rechnungen und Handbuecher selbst. Die\r\n'
+ '              kannst du einzeln herausholen und ansehen.\r\n\r\n'
+ 'Zurueckspielen: in HomeIQ im Menue unter "Aus Datei laden" diese\r\n'
+ 'ZIP-Datei auswaehlen. Der Stand in der App wird dabei ersetzt,\r\n'
+ 'nicht ergaenzt.\r\n\r\n'
+ 'Die Dateien sind unveraendert gespeichert und nicht komprimiert.\r\n'
+ 'Du kannst das Archiv also auch mit jedem Entpacker oeffnen.\r\n';

/**
 * Holt die Nachbarmodule, im Browser wie unter Node.
 *
 * Im Browser liegen sie auf `window`, weil es keinen Bauschritt
 * gibt; unter Node holt `require` sie. Beides hier an einer Stelle,
 * damit der Rest der Datei nicht an jeder Verwendung danach fragen
 * muss.
 */
function nachbar(name) {
  if (typeof window !== 'undefined' && window[name]) return window[name];
  if (typeof require !== 'undefined') {
    try { return require('./' + name.toLowerCase().replace('belegedrive', 'belege-drive') + '.js'); }
    catch (e) { return null; }
  }
  return null;
}

function zip() { return nachbar('Zip'); }

/** Was ein Dateiname enthalten darf, damit ihn jedes System öffnet. */
function sauberName(text, ausweich) {
  var n = String(text || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim();
  n = n.replace(/^\.+/, '').slice(0, 100).trim();
  return n || ausweich;
}

/* Endungen für Belege ohne Dateinamen. Ohne sie landet im Archiv
   ein "dok_1766..." ohne Punkt, und ein Doppelklick im Explorer
   fragt nach dem Programm, statt das Foto zu zeigen. */
var ENDUNGEN = {
  'image/jpeg': '.jpg', 'image/jpg': '.jpg', 'image/png': '.png',
  'image/webp': '.webp', 'image/heic': '.heic', 'image/gif': '.gif',
  'application/pdf': '.pdf', 'text/plain': '.txt'
};

/**
 * Vergibt die Namen im Ordner "belege".
 *
 * Zwei Rechnungen dürfen "Rechnung.pdf" heißen – im selben Ordner
 * nicht. Die zweite bekommt eine Zahl, wie es jedes Betriebssystem
 * auch tut. Ohne das überschreibt die eine die andere, und beim
 * Zurücklesen hinge an zwei Geräten dasselbe Dokument.
 */
function belegNamen(dokumente) {
  var vergeben = {};
  return (dokumente || []).map(function (d) {
    var ersatz = String(d && d.id || 'beleg')
      + (ENDUNGEN[String(d && d.mime || '').toLowerCase()] || '');
    var roh = sauberName(d && d.dateiname, ersatz);
    var punkt = roh.lastIndexOf('.');
    var stamm = punkt > 0 ? roh.slice(0, punkt) : roh;
    var endung = punkt > 0 ? roh.slice(punkt) : '';
    var name = roh, zaehler = 2;
    while (vergeben[name.toLowerCase()]) {
      name = stamm + ' (' + zaehler + ')' + endung;
      zaehler++;
    }
    vergeben[name.toLowerCase()] = true;
    return { id: d.id, datei: name, mime: d.mime || '', dokument: d };
  });
}

function alsBytes(inhalt) {
  if (!inhalt) return Promise.resolve(new Uint8Array(0));
  if (inhalt instanceof Uint8Array) return Promise.resolve(inhalt);
  if (typeof inhalt === 'string') {
    return Promise.resolve(zip().alsBytes(inhalt));
  }
  if (typeof inhalt.arrayBuffer === 'function') {
    return inhalt.arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  if (inhalt.buffer) return Promise.resolve(new Uint8Array(inhalt.buffer));
  return Promise.resolve(new Uint8Array(0));
}

/**
 * Packt den Datenstand mit allen Belegen zu einer ZIP-Datei.
 *
 * `holen(id)` liefert den Eintrag aus dem Belegspeicher oder null.
 * Fehlt eine Datei, wird sie übersprungen und in `fehlend`
 * genannt – eine Sicherung, die an einer verlorenen Datei
 * scheitert, ist schlechter als eine, die sagt, was fehlt.
 */
function packen(bestand, dokumente, holen) {
  var Z = zip();
  if (!Z) {
    return Promise.reject(new Error('Das Packmodul fehlt auf dieser Seite.'));
  }
  var plan = belegNamen(dokumente);
  var eintraege = [];
  var verzeichnis = [];
  var fehlend = [];

  return plan.reduce(function (kette, e) {
    return kette.then(function () {
      return Promise.resolve(holen(e.id)).then(function (gefunden) {
        if (!gefunden || !gefunden.inhalt) { fehlend.push(e.id); return null; }
        return alsBytes(gefunden.inhalt).then(function (bytes) {
          if (!bytes.length) { fehlend.push(e.id); return null; }
          eintraege.push({ name: 'belege/' + e.datei, daten: bytes });
          verzeichnis.push({
            id: e.id,
            datei: e.datei,
            mime: gefunden.mime || e.mime || '',
            dateiname: (gefunden.dateiname || (e.dokument && e.dokument.dateiname) || ''),
            groesseBytes: bytes.length
          });
        });
      }).catch(function () { fehlend.push(e.id); return null; });
    });
  }, Promise.resolve()).then(function () {
    /* daten.json zuerst: Wer die Datei in einem Entpacker öffnet,
       soll oben sehen, worum es geht. */
    var alle = [{ name: 'daten.json', daten: alsText(bestand) }];
    if (verzeichnis.length) {
      alle.push({ name: 'belege.json',
        daten: JSON.stringify({ belege: verzeichnis }, null, 2) });
    }
    alle.push({ name: 'liesmich.txt', daten: LIESMICH });
    alle = alle.concat(eintraege);

    return {
      daten: Z.packen(alle),
      belege: verzeichnis.length,
      fehlend: fehlend
    };
  });
}

/**
 * Liest eine Sicherung – ZIP-Datei oder altes JSON.
 *
 * Rückgabe wie `pruefe`, zusätzlich `belege`:
 * [{ id, bytes, mime, dateiname }].
 *
 * Die Zuordnung kommt aus `belege.json`. Fehlt die Datei – weil
 * jemand das Archiv selbst zusammengestellt hat –, werden die
 * Dateien über ihren Namen den Dokumenteinträgen zugeordnet. Beides
 * zu versuchen kostet wenig und rettet den Fall, der sonst
 * wortlos ohne Belege endet.
 */
function lesen(roh) {
  var Z = zip();
  if (!Z || !Z.istZip(roh)) {
    var text = (typeof roh === 'string') ? roh
      : (Z ? Z.alsText(Z.alsBytes(roh)) : String(roh));
    var ergebnis = pruefe(text);
    ergebnis.belege = [];
    return Promise.resolve(ergebnis);
  }

  return Z.entpacken(roh).then(function (dateien) {
    var nach = {};
    dateien.forEach(function (d) { nach[d.name] = d.daten; });

    if (!nach['daten.json']) {
      return { ok: false, belege: [],
        fehler: 'In der ZIP-Datei fehlt daten.json. Stammt sie aus HomeIQ?' };
    }

    var ergebnis = pruefe(Z.alsText(nach['daten.json']));
    ergebnis.belege = [];
    if (!ergebnis.ok) return ergebnis;

    var zuordnung = null;
    if (nach['belege.json']) {
      try {
        zuordnung = JSON.parse(Z.alsText(nach['belege.json'])).belege;
      } catch (e) { zuordnung = null; }
    }

    if (Array.isArray(zuordnung)) {
      zuordnung.forEach(function (e) {
        var bytes = e && nach['belege/' + e.datei];
        if (!bytes || !e.id) return;
        ergebnis.belege.push({ id: e.id, bytes: bytes,
          mime: e.mime || '', dateiname: e.dateiname || e.datei });
      });
      return ergebnis;
    }

    /* Ohne Zuordnung über die Namen. Mehrdeutige werden
       ausgelassen: Lieber ein Beleg zu wenig als einer am
       falschen Gerät. */
    var nachName = {};
    var BD = nachbar('BelegeDrive');
    (BD ? BD.dokumenteAus(ergebnis.daten) : []).forEach(function (d) {
        var n = sauberName(d.dateiname, '').toLowerCase();
        if (!n) return;
        nachName[n] = nachName[n] === undefined ? d : null;
      });

    Object.keys(nach).forEach(function (name) {
      if (name.indexOf('belege/') !== 0) return;
      var kurz = name.slice(7).toLowerCase();
      var dok = nachName[kurz];
      if (!dok) return;
      ergebnis.belege.push({ id: dok.id, bytes: nach[name],
        mime: dok.mime || '', dateiname: dok.dateiname || name.slice(7) });
    });
    return ergebnis;
  });
}

var Datei = {
  dateiname: dateiname,
  alsText: alsText,
  pruefe: pruefe,
  alsJetzigerStand: alsJetzigerStand,
  belegNamen: belegNamen,
  sauberName: sauberName,
  packen: packen,
  lesen: lesen,
  LIESMICH: LIESMICH
};

if (typeof module !== 'undefined' && module.exports) module.exports = Datei;
if (typeof window !== 'undefined') window.Datei = Datei;
