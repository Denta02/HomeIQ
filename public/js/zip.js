/**
 * HomeIQ – ZIP lesen und schreiben
 * ------------------------------------------------------------------
 * Gerade so viel vom Format, wie die Sicherung braucht. Kein
 * Fremdcode: Der Rest von HomeIQ kommt auch ohne aus, und eine
 * Bibliothek für eine Datei wäre eine Abhängigkeit mehr, die bei
 * jedem Update mitgepflegt werden will.
 *
 * Geschrieben wird ohne Komprimierung ("gespeichert", Methode 0).
 * Das klingt verschwenderisch, ist es aber nicht: Fotos und PDFs
 * sind bereits komprimiert, da holt ein zweiter Durchgang nichts
 * heraus. Nur die JSON-Datei bliebe größer als nötig, und die ist
 * der kleinste Teil.
 *
 * Gelesen werden beide Methoden. Eine ZIP-Datei, die jemand unter
 * Windows neu gepackt hat, ist komprimiert – wer seine Sicherung
 * umsortiert, soll sie trotzdem zurücklesen können.
 *
 * Was hier bewusst fehlt: Zip64 (ab 4 GB), Verschlüsselung,
 * Ordnereinträge, Mehrteiligkeit. Nichts davon entsteht bei einer
 * HomeIQ-Sicherung, und ungenutzter Code altert schlecht.
 */
(function () {
  'use strict';

  /* Die vier Kennzeichen, an denen das Format hängt. */
  var SIG_LOKAL   = 0x04034b50;   // vor jeder Datei
  var SIG_ZENTRAL = 0x02014b50;   // Verzeichnis am Ende
  var SIG_ENDE    = 0x06054b50;   // Schlusseintrag

  /* Bit 11 sagt: Die Namen sind UTF-8. Ohne das zeigt Windows aus
     "Küche.jpg" ein "KÃ¼che.jpg". */
  var FLAG_UTF8 = 0x0800;

  // ── CRC32 ──────────────────────────────────────────────────────

  var tabelle = null;

  function tabelleBauen() {
    var t = new Uint32Array(256);
    for (var i = 0; i < 256; i++) {
      var c = i;
      for (var k = 0; k < 8; k++) {
        c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      }
      t[i] = c >>> 0;
    }
    return t;
  }

  /**
   * Prüfsumme über die Daten. Ohne sie hält kein Entpacker die
   * Datei für gültig – und sie ist die einzige Stelle, an der eine
   * unterwegs beschädigte Sicherung auffällt.
   */
  function crc32(bytes) {
    if (!tabelle) tabelle = tabelleBauen();
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) {
      c = tabelle[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    }
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  // ── Hilfen ─────────────────────────────────────────────────────

  function alsBytes(wert) {
    if (wert instanceof Uint8Array) return wert;
    if (typeof wert === 'string') {
      if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(wert);
      /* Ohne TextEncoder von Hand nach UTF-8. Betrifft nur alte
         Umgebungen; unescape/encodeURIComponent ist dort der
         zuverlässigste Weg. */
      var roh = unescape(encodeURIComponent(wert));
      var aus = new Uint8Array(roh.length);
      for (var i = 0; i < roh.length; i++) aus[i] = roh.charCodeAt(i);
      return aus;
    }
    if (wert && wert.buffer instanceof ArrayBuffer) {
      return new Uint8Array(wert.buffer, wert.byteOffset, wert.byteLength);
    }
    if (wert instanceof ArrayBuffer) return new Uint8Array(wert);
    throw new Error('Unbekannte Art von Daten für die ZIP-Datei.');
  }

  function alsText(bytes) {
    if (typeof TextDecoder !== 'undefined') return new TextDecoder('utf-8').decode(bytes);
    var roh = '';
    for (var i = 0; i < bytes.length; i++) roh += String.fromCharCode(bytes[i]);
    try { return decodeURIComponent(escape(roh)); } catch (e) { return roh; }
  }

  /**
   * MS-DOS-Zeitformat: Datum und Uhrzeit in je zwei Byte, Sekunden
   * nur auf zwei genau, Jahre ab 1980. Ein Entpacker zeigt sonst
   * den 1.1.1980 für jede Datei.
   */
  function dosZeit(datum) {
    var d = datum || new Date();
    var jahr = d.getFullYear();
    if (jahr < 1980) jahr = 1980;
    return {
      zeit: ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5)
            | ((d.getSeconds() / 2) & 31),
      datum: (((jahr - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5)
             | (d.getDate() & 31)
    };
  }

  function schreiber(laenge) {
    var puffer = new Uint8Array(laenge);
    var sicht = new DataView(puffer.buffer);
    var stelle = 0;
    return {
      puffer: puffer,
      zwei: function (w) { sicht.setUint16(stelle, w, true); stelle += 2; },
      vier: function (w) { sicht.setUint32(stelle, w >>> 0, true); stelle += 4; },
      bytes: function (b) { puffer.set(b, stelle); stelle += b.length; },
      stand: function () { return stelle; }
    };
  }

  // ── Schreiben ──────────────────────────────────────────────────

  /**
   * Packt Einträge zu einer ZIP-Datei.
   *
   * `eintraege` ist [{ name, daten }] – `daten` als Zeichenkette,
   * Uint8Array oder ArrayBuffer. Namen mit Schrägstrich ergeben
   * Ordner; Rückwärtsschrägstriche und ".." sind nicht erlaubt,
   * damit kein Entpacker aus dem Zielordner herausschreibt.
   *
   * Rückgabe: Uint8Array.
   */
  function packen(eintraege, datum) {
    var liste = (eintraege || []).map(function (e) {
      var name = String(e && e.name || '').replace(/\\/g, '/');
      if (!name) throw new Error('Ein Eintrag ohne Namen lässt sich nicht packen.');
      if (name.charAt(0) === '/' || name.split('/').indexOf('..') !== -1) {
        throw new Error('Unerlaubter Name in der ZIP-Datei: ' + name);
      }
      var daten = alsBytes(e.daten === undefined || e.daten === null ? '' : e.daten);
      return {
        name: alsBytes(name),
        daten: daten,
        crc: crc32(daten)
      };
    });

    var z = dosZeit(datum);
    var kopfLaenge = 30, zentralLaenge = 46;

    var gesamt = 0;
    liste.forEach(function (e) {
      e.versatz = gesamt;
      gesamt += kopfLaenge + e.name.length + e.daten.length;
    });
    var beginnVerzeichnis = gesamt;
    liste.forEach(function (e) { gesamt += zentralLaenge + e.name.length; });
    var laengeVerzeichnis = gesamt - beginnVerzeichnis;
    gesamt += 22;   // Schlusseintrag

    var s = schreiber(gesamt);

    liste.forEach(function (e) {
      s.vier(SIG_LOKAL);
      s.zwei(20);               // benötigte Fassung: 2.0
      s.zwei(FLAG_UTF8);
      s.zwei(0);                // Methode 0: gespeichert
      s.zwei(z.zeit);
      s.zwei(z.datum);
      s.vier(e.crc);
      s.vier(e.daten.length);   // gepackt
      s.vier(e.daten.length);   // ungepackt
      s.zwei(e.name.length);
      s.zwei(0);                // kein Zusatzfeld
      s.bytes(e.name);
      s.bytes(e.daten);
    });

    liste.forEach(function (e) {
      s.vier(SIG_ZENTRAL);
      s.zwei(20);               // gepackt von Fassung 2.0
      s.zwei(20);
      s.zwei(FLAG_UTF8);
      s.zwei(0);
      s.zwei(z.zeit);
      s.zwei(z.datum);
      s.vier(e.crc);
      s.vier(e.daten.length);
      s.vier(e.daten.length);
      s.zwei(e.name.length);
      s.zwei(0);                // Zusatzfeld
      s.zwei(0);                // Kommentar
      s.zwei(0);                // Datenträger
      s.zwei(0);                // interne Eigenschaften
      s.vier(0);                // externe Eigenschaften
      s.vier(e.versatz);
      s.bytes(e.name);
    });

    s.vier(SIG_ENDE);
    s.zwei(0);                  // Datenträger
    s.zwei(0);
    s.zwei(liste.length);
    s.zwei(liste.length);
    s.vier(laengeVerzeichnis);
    s.vier(beginnVerzeichnis);
    s.zwei(0);                  // kein Kommentar

    return s.puffer;
  }

  // ── Lesen ──────────────────────────────────────────────────────

  /** Sieht das nach einer ZIP-Datei aus? Die ersten zwei Byte: "PK". */
  function istZip(daten) {
    var b = alsBytes(daten);
    return b.length > 4 && b[0] === 0x50 && b[1] === 0x4B;
  }

  function schlussFinden(sicht, laenge) {
    /* Der Schlusseintrag steht am Ende, kann aber bis zu 64 kB
       Kommentar hinter sich haben. Also rückwärts suchen. */
    var frueheste = Math.max(0, laenge - 22 - 65535);
    for (var i = laenge - 22; i >= frueheste; i--) {
      if (sicht.getUint32(i, true) === SIG_ENDE) return i;
    }
    return -1;
  }

  function auspacken(bytes, methode) {
    if (methode === 0) return Promise.resolve(bytes);
    if (methode !== 8) {
      return Promise.reject(new Error('Diese ZIP-Datei verwendet ein '
        + 'unbekanntes Packverfahren (' + methode + ').'));
    }
    if (typeof DecompressionStream === 'undefined') {
      return Promise.reject(new Error('Diese ZIP-Datei ist komprimiert, und '
        + 'dieser Browser kann sie nicht auspacken. Eine mit HomeIQ '
        + 'erstellte Sicherung lässt sich hier lesen.'));
    }
    var strom = new Blob([bytes]).stream()
      .pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(strom).arrayBuffer().then(function (p) {
      return new Uint8Array(p);
    });
  }

  /**
   * Liest eine ZIP-Datei.
   *
   * Gelesen wird über das Verzeichnis am Ende, nicht über die
   * Dateiköpfe von vorn: Nur dort steht verlässlich, was wirklich
   * in der Datei ist. Ein Kopf kann die Größen auf null setzen und
   * sie hinter die Daten schreiben – dann kommt man von vorn nicht
   * weiter.
   *
   * Rückgabe: Promise<[{ name, daten }]>, `daten` als Uint8Array.
   */
  function entpacken(quelle) {
    var b;
    try {
      b = alsBytes(quelle);
    } catch (e) {
      return Promise.reject(e);
    }
    var sicht = new DataView(b.buffer, b.byteOffset, b.byteLength);

    if (b.length < 22) {
      return Promise.reject(new Error('Die Datei ist zu klein für eine ZIP-Datei.'));
    }
    var ende = schlussFinden(sicht, b.length);
    if (ende < 0) {
      return Promise.reject(new Error('Das ist keine lesbare ZIP-Datei: '
        + 'Der Schlusseintrag fehlt. Vielleicht ist sie unvollständig '
        + 'übertragen worden.'));
    }

    var anzahl = sicht.getUint16(ende + 10, true);
    var stelle = sicht.getUint32(ende + 16, true);

    var eintraege = [];
    for (var i = 0; i < anzahl; i++) {
      if (stelle + 46 > b.length || sicht.getUint32(stelle, true) !== SIG_ZENTRAL) {
        return Promise.reject(new Error('Das Verzeichnis der ZIP-Datei ist '
          + 'beschädigt (Eintrag ' + (i + 1) + ' von ' + anzahl + ').'));
      }
      var methode   = sicht.getUint16(stelle + 10, true);
      var crc       = sicht.getUint32(stelle + 16, true);
      var gepackt   = sicht.getUint32(stelle + 20, true);
      var nameLaenge = sicht.getUint16(stelle + 28, true);
      var zusatz     = sicht.getUint16(stelle + 30, true);
      var kommentar  = sicht.getUint16(stelle + 32, true);
      var versatz    = sicht.getUint32(stelle + 42, true);
      var name = alsText(b.subarray(stelle + 46, stelle + 46 + nameLaenge));

      eintraege.push({ name: name, methode: methode, crc: crc,
        gepackt: gepackt, versatz: versatz });
      stelle += 46 + nameLaenge + zusatz + kommentar;
    }

    /* Ordnereinträge haben keine Daten und enden auf "/". */
    var dateien = eintraege.filter(function (e) {
      return e.name.charAt(e.name.length - 1) !== '/';
    });

    return dateien.reduce(function (kette, e) {
      return kette.then(function (bisher) {
        var k = e.versatz;
        if (k + 30 > b.length || sicht.getUint32(k, true) !== SIG_LOKAL) {
          throw new Error('Die Datei "' + e.name + '" steht nicht da, '
            + 'wo das Verzeichnis sie angibt.');
        }
        /* Der lokale Kopf hat eigene Längen für Name und Zusatzfeld;
           sie können von denen im Verzeichnis abweichen. */
        var anfang = k + 30 + sicht.getUint16(k + 26, true)
                            + sicht.getUint16(k + 28, true);
        var roh = b.subarray(anfang, anfang + e.gepackt);

        return auspacken(roh, e.methode).then(function (daten) {
          /* Die Prüfsumme ist der Grund, warum eine beschädigte
             Sicherung hier auffällt und nicht erst dann, wenn ein
             halbes Foto angezeigt wird. */
          if (e.crc !== 0 && crc32(daten) !== e.crc) {
            throw new Error('Die Datei "' + e.name + '" in der Sicherung '
              + 'ist beschädigt.');
          }
          bisher.push({ name: e.name, daten: daten });
          return bisher;
        });
      });
    }, Promise.resolve([]));
  }

  var Zip = {
    packen: packen,
    entpacken: entpacken,
    istZip: istZip,
    crc32: crc32,
    alsBytes: alsBytes,
    alsText: alsText
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Zip;
  if (typeof window !== 'undefined') window.Zip = Zip;
})();
