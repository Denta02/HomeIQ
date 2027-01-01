/**
 * HomeIQ – Geräteakte
 * ------------------------------------------------------------------
 * Der Code dieser Seite. Er stand früher als <script> in der HTML-
 * Datei; ausgelagert ist er, damit die Seite ohne 'unsafe-inline'
 * auskommt. Erst dadurch wirkt die Content-Security-Policy: mit
 * erlaubtem Inline-Script könnte eingeschleustes Markup ebenso gut
 * laufen wie dieses hier.
 */

(function () {
  'use strict';

  if (typeof window.Fristen === 'undefined' || typeof window.Hersteller === 'undefined' ||
      typeof window.Selbsthilfe === 'undefined' || typeof window.Intervalle === 'undefined' ||
      typeof window.Brennstoff === 'undefined' ||
      typeof window.Speicher === 'undefined' || typeof window.Sync === 'undefined' ||
      typeof window.App === 'undefined' || typeof window.Belege === 'undefined' ||
      typeof window.I18N === 'undefined' || typeof window.Menue === 'undefined' ||
      typeof window.Belegleser === 'undefined' ||
      typeof window.Typenschild === 'undefined') {
    document.getElementById('ladefehler').hidden = false;
    return;
  }
  var F = window.Fristen;
  var I = window.I18N;
  var T = I.t;
  var menue = null;
  var schalenMeldung = null;
  var BL = window.Belegleser;

  /* Rechnungsscan. `kiDa` kommt vom Server – ein Knopf, der nur eine
     Fehlermeldung bringt, gehört nicht auf die Seite. */
  var kiDa = false;
  var kiLogin = false;    // verlangt der Server ein angemeldetes Konto?
  var kiPro = false;      // gehört die KI auf diesem Server zu Pro?
  var scan = null;        // { lauf, fehler, anmelden, gelesen, datei, gewaehlt }
  var schildScan = null;  // Zustand des Typenschild-Scans
  var scanGeraet = null;  // Formularstand mit den gelesenen Werten
  var TS = window.Typenschild;
  var UE = window.Uebernahme;
  var HB = window.Handbuch;
  var HS = window.Hersteller;
  var SH = window.Selbsthilfe;
  var IV = window.Intervalle;
  var BR = window.Brennstoff;

  /* ============================================================
   * Geräteliste – wird beim Start aus dem Speicher gefüllt
   * ============================================================ */

  /* Wird beim Start gefüllt. Vorher wird nicht gezeichnet. */
  var objekt = null;
  var geraete = [];
  /* Startgerät aus der Adresszeile: geraeteakte.html?g=ger_2
     Unbekannte oder fehlende Angabe fällt auf das erste Gerät zurück. */
  function startIndex() {
    var treffer = /[?&]g=([^&#]+)/.exec(window.location.search || '');
    if (!treffer) return 0;
    var gesucht = decodeURIComponent(treffer[1]);
    for (var i = 0; i < geraete.length; i++) {
      if (geraete[i].id === gesucht) return i;
    }
    return 0;
  }

  var aktivIdx = 0;
  var geraet = null;

  /* ============================================================
   * Hilfen
   * ============================================================ */

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function deDatum(iso) {
    if (!F.istGueltigesDatum(iso)) return '–';
    var t = F.parseISO(iso);
    return String(t.tag).padStart(2, '0') + '.' + String(t.monat).padStart(2, '0') + '.' + t.jahr;
  }

  function restText(status, restTage) {
    if (status === 'abgelaufen') return 'seit ' + Math.abs(restTage) + ' Tagen abgelaufen';
    if (status === 'laeuft_heute_ab') return 'läuft heute ab';
    if (restTage < 60) return 'noch ' + restTage + ' Tage';
    var monate = Math.round(restTage / 30.4);
    return 'noch etwa ' + monate + ' Monate';
  }

  /* Erklärungen zu Schritten der Herleitung, adressiert über den
     stabilen Schlüssel aus fristen.js. Ändert sich dort eine
     Formulierung, bleibt die Zuordnung erhalten. */
  var ERKLAERUNGEN = {
    'verlaengerung:nacherfuellung': { titel: 'Nacherfüllung',
      text: 'Der <b>Verkäufer</b> hat kostenlos repariert, weil er dazu verpflichtet war – nicht gegen Rechnung. ' +
            'Dafür verlängert sich die Gewährleistung einmalig um 12 Monate. Eine neue Zweijahresfrist beginnt nicht. ' +
            'Gilt für Verträge ab dem 31.07.2026.' },
    'verlaengerung:sonstige': { titel: 'Verlängerung',
      text: 'Eine zusätzliche Laufzeit, die nicht aus der gesetzlichen Nacherfüllung stammt, etwa Kulanz des Händlers.' },
    'beginn:uebergabe': { titel: 'Übergabe',
      text: 'Die Frist läuft ab dem Tag, an dem du das Gerät bekommen hast – nicht ab Bestellung oder Rechnungsdatum.' },
    'beginn:abnahme': { titel: 'Abnahme',
      text: 'Bei einer bezahlten Reparatur beginnt die Frist mit der Abnahme, also der Rückgabe des funktionierenden Geräts.' },
    'beginn:einbau': { titel: 'Einbau',
      text: 'Für ein ersetztes Bauteil zählt der Tag, an dem es eingebaut wurde.' },
    'beginn:unbekannt': { titel: 'Fristbeginn',
      text: 'Für diesen Anspruch ist nicht hinterlegt, welches Ereignis die Frist auslöst. Bitte am Beleg prüfen.' },
    'grundfrist': { titel: 'Grundfrist',
      text: 'Die reguläre Dauer des Anspruchs, bevor Verlängerungen dazukommen.' },
    'override': { titel: 'Manueller Wert',
      text: 'Das berechnete Datum wurde von Hand ersetzt, weil der Beleg etwas anderes ausweist.' }
  };

  var hinweisZaehler = 0;

  function hinweisKnopf(key) {
    var treffer = ERKLAERUNGEN[key];
    if (!treffer) return '';
    var id = 'blase_' + (++hinweisZaehler);
    return '<span class="hinweis">' +
      '<button type="button" aria-expanded="false" aria-controls="' + id + '" ' +
      'aria-label="Erklärung zu ' + esc(treffer.titel) + '">i</button>' +
      '<span class="blase" id="' + id + '" role="note">' + treffer.text + '</span></span>';
  }

  /* Kleine Bausteine, damit die Formulare nicht auseinanderlaufen. */
  function feldText(id, label, wert, platzhalter) {
    return '<label class="feld"><span>' + esc(label) + '</span>' +
      '<input type="text" id="' + id + '" value="' + esc(wert || '') +
      '" placeholder="' + esc(platzhalter || '') + '"></label>';
  }
  function feldDatum(id, label, wert) {
    return '<label class="feld"><span>' + esc(label) + '</span>' +
      '<input type="date" id="' + id + '" value="' + esc(wert || '') + '"></label>';
  }
  function feldZahl(id, label, wert, min) {
    return '<label class="feld"><span>' + esc(label) + '</span>' +
      '<input type="number" id="' + id + '" min="' + (min === undefined ? 0 : min) +
      '" value="' + esc(wert === null || wert === undefined ? '' : String(wert)) + '"></label>';
  }
  function feldWahl(id, label, wert, optionen) {
    return '<label class="feld"><span>' + esc(label) + '</span><select id="' + id + '">' +
      optionen.map(function (o) {
        return '<option value="' + esc(o[0]) + '"' + (wert === o[0] ? ' selected' : '') + '>' +
          esc(o[1]) + '</option>';
      }).join('') + '</select></label>';
  }
  function wertVon(id) { var e = document.getElementById(id); return e ? e.value : ''; }
  function hakenVon(id) { var e = document.getElementById(id); return e ? e.checked : false; }

  /* Die Kategorie steuert Sicherheitsgatter und Katalog.
     Deshalb eine feste Liste statt freier Eingabe. */
  /* Dieselben Beschriftungen wie im Formular unter "Gekauft als".
     Einmal benannt, damit Auswahl und Hinweis nicht auseinanderlaufen. */
  var KAUFART_LABEL = [
    ['neu', 'neu'],
    ['gebraucht_haendler', 'gebraucht, vom Händler'],
    ['gebraucht_privat', 'gebraucht, von privat']];

  var KATEGORIEN = [
    ['elektronik', 'Elektronik'], ['haushaltsgeraet', 'Haushaltsgerät'],
    ['heizung_oel', 'Ölheizung'], ['heizung_gas', 'Gasheizung'],
    ['gastherme', 'Gastherme'], ['klima_waermepumpe', 'Wärmepumpe oder Klimagerät'],
    ['rauchmelder', 'Rauchwarnmelder'], ['feuerloescher', 'Feuerlöscher'],
    ['wasser_sanitaer', 'Wasser und Sanitär'], ['elektro_fest', 'Feste Elektroinstallation'],
    ['druckbehaelter', 'Druckbehälter'], ['gebaeude', 'Gebäude'],
    ['moebel_bau', 'Möbel und Ausbau'], ['sonstiges', 'Sonstiges']
  ];

  var STUFENTEXT = {
    frei: 'Selbsthilfe möglich',
    eingeschraenkt: 'Selbsthilfe eingeschränkt',
    gesperrt: 'Selbsthilfe gesperrt, nur Fachbetrieb'
  };

  var ARTTEXT = {
    gewaehrleistung_kauf: 'Gewährleistung aus dem Kauf',
    gewaehrleistung_werk: 'Gewährleistung auf die Reparatur',
    herstellergarantie:   'Herstellergarantie',
    garantieverlaengerung: 'Garantieverlängerung'
  };

  var TYPTEXT = {
    kaufbeleg: 'Kauf',
    reparaturrechnung: 'Reparatur',
    uebergabeprotokoll: 'Abnahme',
    typenschild: 'Typenschild',
    bild: 'Bild'
  };

  var ROLLENSATZ = {
    verkaeufer: 'Ansprechpartner ist der Verkäufer',
    hersteller: 'Ansprechpartner ist der Hersteller',
    werkstatt:  'Ansprechpartner ist der Reparaturbetrieb',
    garantiegeber: 'Ansprechpartner ist der Garantiegeber'
  };

  /* Normalisiert für die Suche: Umlaute auflösen, Kleinschreibung. */
  function norm(s) {
    return String(s == null ? '' : s).toLowerCase()
      .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
  }
  /* Zusätzlich alles außer Buchstaben und Ziffern entfernen –
     damit "XPS159530" auch "XPS 15 9530" findet. */
  function kompakt(s) { return norm(s).replace(/[^a-z0-9]/g, ''); }

  function trifft(felder, suche) {
    if (!suche) return true;
    var heu = felder.filter(Boolean).join(' ');
    return norm(heu).indexOf(norm(suche)) !== -1 ||
           kompakt(heu).indexOf(kompakt(suche)) !== -1;
  }

  /* ============================================================
   * Rendern
   * ============================================================ */

  /* Liest die Nummern eines Geräts. Versteht auch die alte Form mit
     `seriennummer` und `weitereNummern`, damit bestehende Daten
     weiter funktionieren. */
  function nummernAusGeraet(g) {
    var i = g.identitaet || {};
    if (Array.isArray(i.nummern)) return i.nummern.slice();
    var liste = [];
    if (i.seriennummer) liste.push({ art: 'seriennummer', wert: i.seriennummer });
    (i.weitereNummern || []).forEach(function (n) { liste.push(n); });
    return liste;
  }

  function leeresGeraet() {
    return {
      id: 'ger_' + Date.now(), name: '', kategorie: 'sonstiges', status: 'aktiv',
      standort: '', notiz: '',
      identitaet: { hersteller: '', modell: '', nummern: [], eprelId: null, typenschildFotoId: null },
      kauf: { datum: '', vertragsDatum: '', verkaeufer: '', preisCent: 0, belegDokumentId: null },
      bildId: null,
      ansprueche: [], stoerungen: [], aufgaben: [], dokumente: [],
      handbuch: { url: '', quelle: '', dokumentId: null }
    };
  }

  /* Die Nummernfelder richten sich nach dem Hersteller. Wechselt er,
     wird nur dieser Block neu aufgebaut, ohne die Seite neu zu zeichnen. */
  function nummernFelder(herstellerName, nummern) {
    var schema = HS.schemaFuer(herstellerName);
    var wertNach = {};
    (nummern || []).forEach(function (n) { if (n && n.art) wertNach[n.art] = n.wert || ''; });

    /* "modell" steht schon als eigenes Feld oben beim Hersteller.
       Zweimal dasselbe abzufragen verwirrt und führt zu zwei
       Wahrheiten im Datensatz. */
    var felder = schema.nummern.filter(function (f) {
      return f.art !== 'modell';
    }).map(function (f) {
      return '<label class="feld"><span>' + esc(f.label) + (f.pflicht ? ' *' : '') + '</span>' +
        '<input type="text" class="ge_nummer" data-art="' + esc(f.art) + '" value="' +
        esc(wertNach[f.art] || '') + '"></label>';
    }).join('');

    var fremde = (nummern || []).filter(function (n) {
      return n && n.wert && !schema.nummern.some(function (f) { return f.art === n.art; });
    }).map(function (n) {
      return '<label class="feld"><span>' + esc(n.beschriftung || n.art) + '</span>' +
        '<input type="text" class="ge_nummer" data-art="' + esc(n.art) +
        '" data-beschriftung="' + esc(n.beschriftung || '') + '" value="' + esc(n.wert) + '"></label>';
    }).join('');

    return felder + fremde +
      '<p class="zusatz weit">' +
      (schema === HS.STANDARD
        ? 'Hersteller nicht hinterlegt, allgemeine Felder.'
        : 'Feldnamen nach ' + esc(schema.marken.join(', ')) +
          (schema.geprueft ? '' : ' (noch nicht verifiziert)')) + '</p>';
  }

  /* Was die Kaufart für die Gewährleistung bedeutet. Beim Anlegen
     wird der Anspruch gleich mit erzeugt, beim Bearbeiten nicht –
     dort gibt es ihn schon und er darf nicht überschrieben werden. */
  function kaufHinweisText(art, istNeu) {
    var v = F.kaufartVorschlag(art);
    if (!istNeu) {
      return 'Die Kaufart ändert bestehende Ansprüche nicht. Fristen bearbeitest du bei den Ansprüchen.';
    }
    if (!v.monate) {
      return v.hinweis;
    }
    return 'Daraus wird ein Anspruch über ' + v.monate + ' Monate angelegt, gerechnet ab der Übergabe.' +
      (v.hinweis ? ' ' + v.hinweis : '');
  }

  /* ================================================================
   * Rechnung lesen
   * ================================================================ */

  /** Angemeldet und nachweislich ohne Pro. Im Zweifel: nein. */
  function proFehlt() {
    return !!window.App.proStand && window.App.proStand().lage === 'kein';
  }

  /**
   * Steht dort, wo sonst der KI-Knopf stünde. Ein Knopf, der nur
   * abgewiesen wird, wäre eine Falle: Bei der Rechnung hätte man sie
   * dafür schon fotografiert.
   */
  function proHinweis(was) {
    return '<div class="prohinweis"><p>' + esc(was) + ' gehört zu <b>HomeIQ Pro</b>.</p>' +
      '<button type="button" class="knopf zart" data-pro-mehr="1">Was Pro bietet</button></div>';
  }

  /** Hat die Seite Eingaben, die ein Neuzeichnen verschluckt? */
  function eingabeOffen() {
    if (bearbeiteGeraet) return true;
    var felder = document.querySelectorAll('#huelle input, #huelle textarea, #huelle select');
    return Array.prototype.some.call(felder || [], function (f) {
      return f === document.activeElement ||
        (f.defaultValue !== undefined && f.type !== 'checkbox' && f.type !== 'radio' &&
          f.value !== f.defaultValue);
    });
  }

  /**
   * Fragt den Pro-Stand nach, wenn die Seite schon steht. Gezeichnet
   * wird nur neu, wenn sich etwas ändert und niemand gerade tippt –
   * sonst zeigt es eben das nächste Zeichnen.
   */
  function proNachfragen() {
    if (!kiPro || !istAngemeldet() || !window.App.proLaden) return;
    var vorher = proFehlt();
    window.App.proLaden(true).then(function () {
      if (proFehlt() !== vorher && !eingabeOffen()) zeichnen();
    });
  }

  /**
   * Der Block über dem Formular. Er zeigt immer, woran man gerade
   * ist: Angebot, Fortschritt, Fehler oder Ergebnis. Ein Knopf, der
   * nach dem Tippen nichts tut, ist schlimmer als keiner.
   */
  function scanBlock() {
    if (!kiDa) return '';

    var kopf = '<h3 class="ablaufkopf">Rechnung</h3>';
    var datei = '<input type="file" id="ge_rechnungdatei" class="versteckt" ' +
      'accept="image/*,application/pdf">';

    if (scan && scan.lauf) {
      return '<div class="scanblock">' + kopf + datei +
        '<p class="scanlage">Die Rechnung wird gelesen …</p></div>';
    }

    if (proFehlt() && !(scan && scan.gelesen)) {
      return '<div class="scanblock">' + kopf + datei +
        proHinweis('Das Auslesen von Rechnungen') + '</div>';
    }

    if (scan && scan.fehler) {
      return '<div class="scanblock">' + kopf + datei +
        '<p class="meldung fehler">' + esc(scan.fehler) + '</p>' +
        (scan.anmelden
          ? '<button type="button" class="knopf" data-rechnung-anmelden="1">' +
            'Mit Google anmelden</button>'
          : '<button type="button" class="knopf zart" data-rechnung-waehlen="1">' +
            'Noch einmal versuchen</button>') + '</div>';
    }

    /* Verlangt der Server ein Konto, wird das vorher gesagt – nicht
       erst, nachdem jemand die Rechnung fotografiert hat. */
    if (kiLogin && !istAngemeldet()) {
      return '<div class="scanblock">' + kopf + datei +
        '<p class="scanlage">Rechnungen liest HomeIQ nur für angemeldete Konten. ' +
        'Die Anmeldung ist dieselbe wie für den Drive-Abgleich.</p>' +
        '<button type="button" class="knopf" data-rechnung-anmelden="1">' +
        'Mit Google anmelden</button></div>';
    }

    if (scan && scan.gelesen) {
      return '<div class="scanblock">' + kopf + datei + scanErgebnis() + '</div>';
    }

    return '<div class="scanblock">' + kopf + datei +
      '<p class="scanlage">Foto oder PDF der Rechnung aufnehmen: Hersteller, Modell, ' +
      'Datum, Verkäufer und Preis werden eingetragen, die Datei wird als Kaufbeleg ' +
      'angehängt. Alles bleibt änderbar.</p>' +
      '<button type="button" class="knopf zart" data-rechnung-waehlen="1">' +
      'Rechnung scannen</button></div>';
  }

  /**
   * Nennt, was der Scan verdrängt hat.
   *
   * Nicht als Frage, sondern als Feststellung: Das Foto hat Vorrang,
   * und wer es besser weiß, ändert das Feld von Hand. Der Hinweis
   * steht da, damit man überhaupt merkt, dass sich etwas geändert
   * hat – vorher stand dort schließlich ein Wert.
   */
  function ersetztHinweis(liste) {
    return '<p class="meldung hinweis">' + esc(UE.hinweisText(liste)) + '</p>';
  }

  function scanErgebnis() {
    var g = scan.gelesen;
    var teile = [];

    if (!g.positionen.length) {
      teile.push('<p class="meldung hinweis">Auf der Rechnung war kein Gerät zu erkennen. ' +
        'Die Datei ist trotzdem angehängt.</p>');
    } else if (g.positionen.length > 1) {
      /* Der teuerste Posten ist nicht zwangsläufig der gemeinte –
         also wird gefragt statt geraten. */
      teile.push('<p class="scanlage">Auf der Rechnung stehen ' + g.positionen.length +
        ' Geräte. Welches soll angelegt werden?</p><div class="scanwahl">' +
        g.positionen.map(function (p, i) {
          return '<button type="button" class="scanposten' +
            (i === scan.gewaehlt ? ' an' : '') + '" data-rechnung-posten="' + i + '">' +
            '<b>' + esc(p.bezeichnung || [p.hersteller, p.modell].filter(Boolean).join(' ')) +
            '</b>' + (p.preisCent === null ? '' :
              '<small>' + esc(BL.centText(p.preisCent)) + ' €</small>') +
            '</button>';
        }).join('') + '</div>');
    }

    var bericht = BL.bericht(g, BL.nachFormular(g, scan.gewaehlt));
    if (bericht.gefunden.length) {
      teile.push('<p class="scanlage">Übernommen: ' +
        esc(bericht.gefunden.join(', ')) + '.</p>');
    }
    if (bericht.offen.length) {
      teile.push('<p class="scanlage leise">Nicht gefunden: ' +
        esc(bericht.offen.join(', ')) + '.</p>');
    }
    if (bericht.unsicher.length) {
      teile.push('<p class="meldung hinweis">Bitte nachsehen: ' +
        esc(bericht.unsicher.join(' · ')) + '</p>');
    }
    if (g.garantieMonate) {
      teile.push('<p class="scanlage leise">Die Rechnung nennt ' + g.garantieMonate +
        ' Monate Garantie. Die trägst du nach dem Speichern unter ' +
        '„Gewährleistung und Garantie" ein' +
        (g.garantieText ? ' – auf der Rechnung steht: „' + esc(g.garantieText) + '"' : '') +
        '.</p>');
    }
    BL.verlaengerungenFuer(g, scan.gewaehlt).forEach(function (v) {
      teile.push(verlaengerungHinweis(v));
    });
    if (scan.ersetzt && scan.ersetzt.length) {
      teile.push(ersetztHinweis(scan.ersetzt));
    }
    if (scan.datei) {
      teile.push('<p class="scanlage leise">Angehängt: ' + esc(scan.datei.name) +
        '. Der Beleg wird mit dem Gerät gespeichert.</p>');
    }

    teile.push('<button type="button" class="knopf zart" data-rechnung-waehlen="1">' +
      'Andere Rechnung</button>');
    return teile.join('');
  }

  /**
   * Eine dazugekaufte Garantieverlängerung ist kein zweites Gerät,
   * sondern ein zweiter Anspruch an diesem. Gesagt wird es, bevor
   * gespeichert wird, und abwählen lässt es sich hier auch.
   */
  function verlaengerungHinweis(v) {
    var name = esc(v.bezeichnung || 'Garantieverlängerung');
    var a = BL.alsAnspruch(v, scanZiel().kauf.datum, null);
    if (!a) {
      return '<p class="meldung hinweis">Auf der Rechnung steht auch „' + name + '“. ' +
        (v.monate ? 'Ohne Übergabedatum' : 'Ohne erkennbare Laufzeit') +
        ' wird sie nicht eingetragen. Trag sie nach dem Speichern unter „Schutz“ ein.</p>';
    }
    var satz = '„' + name + '“ gehört dazu: ' + v.monate + ' Monate ab Übergabe, bis ' +
      deDatum(F.berechneAnspruchEnde(a).ende) + (v.anbieter ? ', ' + esc(v.anbieter) : '') + '. ';
    if (!imFormular()) {
      return '<p class="scanlage">' + satz + 'Steht jetzt unter „Schutz“. Bitte mit deinen ' +
        'Garantieunterlagen vergleichen.</p>';
    }
    return '<p class="scanlage">' + satz + (scan.ohneVerlaengerung
      ? 'Wird nicht eingetragen.'
      : 'Wird als zweiter Anspruch eingetragen. Bitte mit deinen Garantieunterlagen vergleichen.') +
      '</p><button type="button" class="knopf zart" data-verlaengerung="1">' +
      (scan.ohneVerlaengerung ? 'Doch eintragen' : 'Nicht eintragen') + '</button>';
  }

  /**
   * Trägt die Verlängerungen aus dem Scan ein.
   *
   * Wird an einem bestehenden Gerät ein anderer Posten der Rechnung
   * gewählt, weichen die eben eingetragenen. Dieselbe Rechnung noch
   * einmal gescannt trägt nichts doppelt ein.
   */
  function verlaengerungenNachziehen(g) {
    if (!scan || !scan.gelesen) return;
    var alt = scan.eingetragen || [];
    var liste = (g.ansprueche || []).filter(function (a) { return alt.indexOf(a.id) === -1; });
    scan.eingetragen = [];
    if (!scan.ohneVerlaengerung) {
      BL.verlaengerungenFuer(scan.gelesen, scan.gewaehlt).forEach(function (v, i) {
        var a = BL.alsAnspruch(v, F.istGueltigesDatum(g.kauf.datum) ? g.kauf.datum : '',
          scan.datei ? scan.datei.id : null);
        if (!a || liste.some(function (x) {
          return x.art === a.art && x.grundlage === a.grundlage && x.beginn === a.beginn;
        })) return;
        a.id = 'ans_' + Date.now() + '_v' + i;
        scan.eingetragen.push(a.id);
        liste.push(a);
      });
    }
    g.ansprueche = liste;
  }

  /**
   * Steht gerade das Anlegen-Formular offen?
   *
   * Davon hängt ab, wohin ein Scan schreibt: in den Formularstand,
   * der erst beim Speichern zum Gerät wird, oder gleich in das
   * gespeicherte Gerät – so wie ein Klick auf einen Wert es auch
   * tut. Zwei Wege zum selben Ziel gäbe es damit nicht.
   */
  function imFormular() {
    return !!bearbeiteGeraet;
  }

  /** Der Datensatz, auf den ein Scan wirkt. */
  function scanZiel() {
    if (!imFormular()) return geraet;
    if (!scanGeraet) scanGeraet = leeresGeraet();
    return scanGeraet;
  }

  /**
   * Schreibt das Ergebnis dorthin zurück, wo es hingehört: in den
   * Formularstand, oder als Änderung am gespeicherten Gerät.
   */
  function scanFestschreiben(g, datei, titel, typ) {
    if (imFormular()) { scanGeraet = g; return; }
    if (datei) dateiAnhaengen(g, datei, titel, typ);
    anspruchNachziehen(g, datei ? datei.id : null);
    if (typ === 'kaufbeleg') verlaengerungenNachziehen(g);
    g.geaendert = new Date().toISOString();
    var ids = datei ? [datei.id] : [];
    vormerken(g, ids);
    sichern().then(function () { return gescanntesHinauf(g, ids); });
  }

  /**
   * Gescannte Dateien gehören sofort nach Drive, wie jeder andere
   * Beleg. Bis zum 31.12.2026 blieben sie auf dem Gerät liegen, und
   * niemand erfuhr davon.
   *
   * Der Vermerk kommt zuerst und fällt erst weg, wenn die Datei oben
   * ist: Geht mittendrin die Seite zu, steht in der Übersicht, was
   * noch fehlt. Ohne Anmeldung kein Vermerk – wer nur auf diesem
   * Gerät arbeitet, hat keinen Rückstand.
   */
  function vormerken(g, ids) {
    if (!istAngemeldet()) return;
    (g.dokumente || []).forEach(function (d) {
      if (ids.indexOf(d.id) !== -1 && !d.driveFileId) d.hochOffen = true;
    });
  }

  function gescanntesHinauf(g, ids) {
    var dok = (g.dokumente || []).filter(function (d) { return ids.indexOf(d.id) !== -1; });
    /* Das erste genügt: `sofortHinauf` nimmt die übrigen
       vorgemerkten gleich mit. */
    return dok.length ? sofortHinauf(dok[0]) : Promise.resolve(null);
  }

  /**
   * Hängt eine gescannte Datei als Dokument an das Gerät.
   *
   * Die Datei liegt schon im Belegspeicher; hier entsteht nur der
   * Eintrag, der sie dem Gerät zuordnet. Ohne ihn bliebe sie
   * herrenlos und verschwände beim nächsten Aufräumen.
   */
  /**
   * Eine Datei zum Ablegen vorbereiten.
   *
   * Bilder werden verkleinert, alles andere bleibt. An einer
   * Stelle, weil drei Wege eine Datei anhängen – Typenschild,
   * Rechnung, Dokument – und es nichts nützt, wenn zwei davon
   * verkleinern und der dritte nicht.
   */
  function dateiVorbereiten(datei) {
    if (!window.Bild) {
      return Promise.resolve({ datei: datei, name: datei.name,
        mime: datei.type, groesse: datei.size, verkleinert: false });
    }
    return window.Bild.verkleinern(datei);
  }

  function dateiAnhaengen(g, datei, titel, typ) {
    if (!datei) return;
    var schon = (g.dokumente || []).some(function (d) { return d && d.id === datei.id; });
    if (schon) return;
    g.dokumente = (g.dokumente || []).concat([{
      id: datei.id,
      titel: titel,
      typ: typ,
      dateiname: datei.name,
      mime: datei.mime,
      groesseBytes: datei.groesse,
      driveFileId: null,
      ocrText: '',
      bezug: { art: 'geraet', id: g.id },
      erstellt: g.kauf.datum || stichtagStand
    }]);
  }

  /** Legt die gelesenen Werte über den aktuellen Formularstand. */
  function scanAnwenden() {
    if (!scan || !scan.gelesen) return;
    var f = BL.nachFormular(scan.gelesen, scan.gewaehlt);
    var g = scanZiel();
    var weg = [];

    g.name = UE.ersetze(weg, 'Name', g.name, f.ge_name);
    if (f.ge_kategorie) {
      if (g.kategorie && g.kategorie !== f.ge_kategorie) {
        weg.push('Kategorie: „' + UE.lesbar(g.kategorie, KATEGORIEN) + '" → „' +
          UE.lesbar(f.ge_kategorie, KATEGORIEN) + '"');
      }
      g.kategorie = f.ge_kategorie;
    }
    g.identitaet.hersteller = UE.ersetze(weg, 'Hersteller', g.identitaet.hersteller, f.ge_hersteller);
    g.identitaet.modell = UE.ersetze(weg, 'Modell', g.identitaet.modell, f.ge_modell);
    if (f.nummern && f.nummern.length) {
      g.identitaet.nummern = UE.nummernVereinen(g.identitaet.nummern, f.nummern, weg,
        g.identitaet.hersteller);
    }
    g.kauf.datum = UE.ersetze(weg, 'Übergabe', g.kauf.datum, f.ge_kaufdatum);
    g.kauf.vertragsDatum = UE.ersetze(weg, 'Vertragsschluss', g.kauf.vertragsDatum, f.ge_vertrag);
    g.kauf.verkaeufer = UE.ersetze(weg, 'Verkäufer', g.kauf.verkaeufer, f.ge_verkaeufer);
    if (f.ge_kaufart) {
      if (g.kauf.art && g.kauf.art !== f.ge_kaufart) {
        weg.push('Gekauft als: „' + UE.lesbar(g.kauf.art, KAUFART_LABEL) + '" → „' +
          UE.lesbar(f.ge_kaufart, KAUFART_LABEL) + '"');
      }
      g.kauf.art = f.ge_kaufart;
    }
    var cent = zuHundertstel(f.ge_preis);
    if (cent !== null) {
      if (g.kauf.preisCent !== null && g.kauf.preisCent !== cent) {
        weg.push('Preis: „' + BL.centText(g.kauf.preisCent) + ' €" → „' +
          BL.centText(cent) + ' €"');
      }
      g.kauf.preisCent = cent;
    }
    if (scan.datei) g.kauf.belegDokumentId = scan.datei.id;

    scan.ersetzt = weg;
    scanFestschreiben(g, scan.datei, 'Kaufbeleg', 'kaufbeleg');
  }

  function driveAdapter() {
    return (window.App.zustand && window.App.zustand.drive) || null;
  }

  function istAngemeldet() {
    var d = driveAdapter();
    if (!d || !d.status) return false;
    try { return !!d.status().angemeldet; } catch (e) { return false; }
  }

  /** Meldet an und versucht danach gleich weiter. */
  function scanAnmelden() {
    var d = driveAdapter();
    if (!d || !d.anmelden) {
      scan = { fehler: 'Auf diesem Gerät ist keine Anmeldung eingerichtet.' };
      zeichnen(); return;
    }
    scan = { lauf: true, gewaehlt: 0 };
    zeichnen();
    Promise.resolve(d.anmelden()).then(function () {
      scan = null;
      zeichnen();
    }, function (e) {
      scan = { fehler: (e && e.message) || 'Die Anmeldung wurde abgebrochen.' };
      zeichnen();
    });
  }

  /** Datei → data:-URL, damit sie als ein Stück verschickt werden kann. */
  function alsDatenUrl(datei) {
    return new Promise(function (aufloesen, ablehnen) {
      var leser = new FileReader();
      leser.onload = function () { aufloesen(String(leser.result)); };
      leser.onerror = function () { ablehnen(new Error('Die Datei ließ sich nicht lesen.')); };
      leser.readAsDataURL(datei);
    });
  }

  /**
   * Schickt eine Datei an den eigenen Server und gibt den Text des
   * Modells zurück. Beide Scans gehen denselben Weg; nur der Auftrag
   * unterscheidet sich.
   */
  function kiSenden(datenUrl, koerper) {
    var kopfzeilen = { 'Content-Type': 'application/json' };

    /* Von allen Wartezeiten die längste: Ein Bild geht hoch, ein
       Modell sieht es an, ein Text kommt zurück. Hier liegt der
       Balken nicht an einer Stelle, sondern über dem ganzen Weg -
       alle vier KI-Funktionen gehen durch diese Tür. */
    var b = lb();
    var marke = b ? b.an('ki') : null;
    function fertig(w) { if (b && marke) { b.aus(marke); marke = null; } return w; }

    return window.App.tokenBesorgen().then(function (tok) {
      if (tok) kopfzeilen['x-id-token'] = tok;
      return window.fetch(window.App.serverUrl('api/ki'), {
        method: 'POST', headers: kopfzeilen, body: JSON.stringify(koerper)
      });
    }).then(function (a) {
      return a.json().then(function (d) { return { ok: a.ok, daten: d }; },
                           function () { return { ok: false, daten: null }; });
    }).then(function (r) {
      /* Der Server weiß es besser als das Gemerkte: ab jetzt steht
         an allen vier Stellen der Hinweis. */
      if (r.daten && r.daten.code === 'PRO_NOETIG' && window.App.proKeinMerken) {
        window.App.proKeinMerken();
      }
      /* "Keine Anmeldung" hilft niemandem, der angemeldet ist. Dann
         liegt es am Zugang, und der Grund ist bekannt. */
      if (r.daten && r.daten.code === 'ANMELDUNG' && istAngemeldet()) {
        var grund = window.App.tokenGrund();
        r.daten.fehler = 'Du bist angemeldet, aber der Zugang ließ sich nicht erneuern' +
          (grund ? ': ' + grund : '.');
      }
      return r;
    }).then(fertig, function (f) { fertig(); throw f; });
  }

  /* ---------- Handbuch suchen ---------- */

  /**
   * Lässt die Anleitung zum Gerät suchen.
   *
   * Der Unterschied zu "einen Link erzeugen" liegt im Server: Dort
   * wird mit eingeschalteter Websuche gefragt, und zurück kommen nur
   * Adressen, die aus den Suchbelegen stammen, aufgelöst und
   * tatsächlich abgerufen. Was hier ankommt, ist also nichts
   * Vermutetes, sondern etwas, das antwortet – mit Art und Größe.
   *
   * Eingetragen wird trotzdem nichts von allein. Dass eine PDF
   * existiert, heißt nicht, dass sie zu genau diesem Modell gehört.
   */
  function handbuchSuchen() {
    var g = imFormular() ? scanZiel() : geraet;
    var marke = (imFormular() ? wertVon('ge_hersteller') : '') ||
      (g.identitaet && g.identitaet.hersteller) || '';
    var modell = (imFormular() ? wertVon('ge_modell') : '') ||
      (g.identitaet && g.identitaet.modell) || '';
    var name = (imFormular() ? wertVon('ge_name') : '') || g.name || '';

    if (!marke && !modell && !name) {
      hbSuche = { fehler: 'Trag zuerst Hersteller und Modell ein – ' +
        'ohne die ist nicht zu sagen, wonach gesucht werden soll.' };
      zeichnen(); return;
    }

    hbSuche = { laeuft: true, marke: marke };
    zeichnen();

    kiSenden(null, {
      zweck: 'handbuch',
      messages: [{ role: 'user', content: HB.prompt({
        hersteller: marke, modell: modell, name: name,
        nummern: (g.identitaet && g.identitaet.nummern) || [] }) }]
    }).then(function (a) {
      if (!a.ok || !a.daten) {
        hbSuche = { fehler: (a.daten && a.daten.fehler) ||
          'Die Suche hat nicht geantwortet.', marke: marke };
      } else {
        var funde = HB.ordne(a.daten.funde || [], marke);
        hbSuche = funde.length
          ? { funde: funde, marke: marke, text: a.daten.text || '' }
          : { leer: true, marke: marke, text: a.daten.text || '' };
      }
      zeichnen();
    }).catch(function () {
      hbSuche = { fehler: 'Die Suche hat nicht geantwortet.', marke: marke };
      zeichnen();
    });
  }

  /** Übernimmt einen Fund als Verweis – auf Klick, nicht von allein. */
  function handbuchUebernehmen(adresse) {
    var fund = (hbSuche && hbSuche.funde || []).filter(function (f) {
      return f.adresse === adresse;
    })[0];
    if (!fund) return;

    var marke = String((hbSuche && hbSuche.marke) || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    var quelle = marke.length >= 3 &&
      HB.domain(fund.adresse).replace(/[^a-z0-9]/g, '').indexOf(marke) !== -1
      ? 'hersteller' : 'netz';

    if (imFormular()) {
      var feld = document.getElementById('ge_handbuch');
      if (feld) feld.value = fund.adresse;
      var z = scanZiel();
      if (!z.handbuch) z.handbuch = { url: '', quelle: '', dokumentId: null };
      z.handbuch.url = fund.adresse;
      z.handbuch.quelle = quelle;
    } else {
      if (!geraet.handbuch) geraet.handbuch = { url: '', quelle: '', dokumentId: null };
      geraet.handbuch.url = fund.adresse;
      geraet.handbuch.quelle = quelle;
      geraet.geaendert = new Date().toISOString();
      sichern();
    }
    hbSuche = null;
    zeichnen();
  }

  /**
   * Was die Suche gerade macht, und was sie gefunden hat.
   *
   * Jeder Fund nennt Domain, Art und Größe – damit man vor dem Klick
   * sieht, ob das die Anleitung des Herstellers ist oder eine
   * Sammelseite, und ob eine 40-MB-Datei wartet.
   */
  function handbuchSuche() {
    if (!kiDa) return '';
    if (proFehlt() && !(hbSuche && (hbSuche.laeuft || hbSuche.funde))) {
      return proHinweis('Die Suche nach Handbüchern');
    }
    if (!hbSuche) {
      return '<button type="button" class="knopf zart" data-hb-suchen="1">' +
        'Handbuch suchen</button>';
    }
    if (hbSuche.laeuft) {
      return '<p class="scanlage">Suche die Anleitung …</p>';
    }
    if (hbSuche.fehler) {
      return '<p class="meldung warnung">' + esc(hbSuche.fehler) + '</p>' +
        '<button type="button" class="knopf zart" data-hb-suchen="1">Nochmal</button>';
    }
    if (hbSuche.leer) {
      return '<p class="scanlage leise">Nichts Brauchbares gefunden.' +
        (hbSuche.text ? ' ' + esc(HB.textOhneAdressen(hbSuche.text)) : '') + '</p>' +
        '<button type="button" class="knopf zart" data-hb-suchen="1">Nochmal</button>';
    }
    return '<div class="hbfunde">' +
      (HB.textOhneAdressen(hbSuche.text)
        ? '<p class="scanlage leise">' + esc(HB.textOhneAdressen(hbSuche.text)) + '</p>' : '') +
      '<ul>' + hbSuche.funde.map(function (f) {
        return '<li><button type="button" data-hb-nehmen="' + esc(f.adresse) + '">' +
          '<b>' + esc(HB.beschreibe(f)) + '</b>' +
          '<small>' + esc(f.adresse) + '</small></button></li>';
      }).join('') + '</ul>' +
      '<p class="scanlage leise">Vor dem Übernehmen kurz ansehen, ob es ' +
      'wirklich zu diesem Modell gehört.</p>' +
      '<button type="button" class="knopf zart" data-hb-suchen="1">Nochmal suchen</button>' +
      '</div>';
  }

  /** Prüft Dateiart und Größe, bevor etwas verschickt wird. */
  function dateiTaugt(datei) {
    if (!BL.istUnterstuetzt(datei.type)) return 'Das ist weder ein Bild noch ein PDF.';
    if (datei.size > BL.MAX_BYTES) {
      return 'Die Datei ist größer als 8 MB. Ein Foto mit weniger Auflösung reicht.';
    }
    return null;
  }

  /* ---------- Typenschild ---------- */

  /**
   * Das Kästchen rechts neben den Nummernfeldern.
   *
   * Es steht bewusst daneben und nicht darüber: Die Nummern vom
   * Schild abzutippen ist die lästigste Stelle beim Anlegen, und das
   * Foto ist der Weg daran vorbei. Wer die Felder sieht, soll im
   * selben Blick sehen, dass es auch anders geht.
   */
  function schildBlock() {
    if (!kiDa) return '';
    var datei = '<input type="file" id="ge_schilddatei" class="versteckt" ' +
      'accept="image/*" capture="environment">';

    if (schildScan && schildScan.lauf) {
      return '<div class="schildfoto">' + datei +
        '<p class="scanlage">Das Schild wird gelesen …</p></div>';
    }
    if (proFehlt() && !(schildScan && schildScan.gelesen)) {
      return '<div class="schildfoto">' + datei + proHinweis('Das Auslesen des Typenschilds') + '</div>';
    }
    if (schildScan && schildScan.fehler) {
      return '<div class="schildfoto">' + datei +
        '<p class="meldung fehler">' + esc(schildScan.fehler) + '</p>' +
        (schildScan.anmelden
          ? '<button type="button" class="knopf" data-rechnung-anmelden="1">' +
            'Mit Google anmelden</button>'
          : '<button type="button" class="knopf zart" data-schildScan-waehlen="1">' +
            'Noch einmal</button>') + '</div>';
    }
    if (schildScan && schildScan.gelesen) {
      var marke = (wertVon('ge_hersteller') ||
        (scanGeraet && scanGeraet.identitaet.hersteller) || '').trim();
      var b = TS.bericht(schildScan.gelesen, marke);
      return '<div class="schildfoto gelesen">' + datei +
        (b.gefunden.length
          ? '<p class="scanlage">Vom Schild übernommen:</p><ul class="schildliste">' +
            b.gefunden.map(function (z) { return '<li>' + esc(z) + '</li>'; }).join('') + '</ul>'
          : '<p class="meldung hinweis">Auf dem Foto war keine Nummer zu lesen.</p>') +
        (b.fehlt.length
          ? '<p class="meldung hinweis">' + esc(b.fehlt.join(' ')) + '</p>' : '') +
        (b.unsicher.length
          ? '<p class="scanlage leise">Bitte nachsehen: ' +
            esc(b.unsicher.join(' · ')) + '</p>' : '') +
        (schildScan.ersetzt && schildScan.ersetzt.length
          ? ersetztHinweis(schildScan.ersetzt) : '') +
        '<button type="button" class="knopf zart" data-schildScan-waehlen="1">' +
        'Anderes Foto</button></div>';
    }

    return '<div class="schildfoto">' + datei +
      '<svg class="schildbild" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
        '<g fill="none" stroke="currentColor" stroke-width="1.5" ' +
        'stroke-linecap="round" stroke-linejoin="round">' +
        '<rect x="2.5" y="6" width="19" height="14" rx="2.5"/>' +
        '<path d="M8.5 6 L10 3.5 H14 L15.5 6"/><circle cx="12" cy="13" r="3.6"/></g></svg>' +
      '<p class="scanlage">Statt abtippen: Foto vom Typenschild.</p>' +
      '<button type="button" class="knopf zart" data-schildScan-waehlen="1">' +
      'Schild fotografieren</button></div>';
  }

  /** Legt die gelesenen Nummern über den aktuellen Formularstand. */
  function schildAnwenden() {
    if (!schildScan || !schildScan.gelesen) return;
    var g = scanZiel();
    var vorhanden = {
      hersteller: (wertVon('ge_hersteller') || g.identitaet.hersteller || '').trim(),
      modell: (wertVon('ge_modell') || g.identitaet.modell || '').trim()
    };
    /* Leer übergeben: nachFormular hält sonst zurück, was schon im
       Formular steht. Hier soll das Schild ersetzen dürfen – was es
       verdrängt, wird darunter benannt. */
    var f = TS.nachFormular(schildScan.gelesen, {});
    var weg = [];

    g.identitaet.hersteller = UE.ersetze(weg, 'Hersteller', vorhanden.hersteller, f.ge_hersteller);
    g.identitaet.modell = UE.ersetze(weg, 'Modell', vorhanden.modell, f.ge_modell);
    g.identitaet.nummern = UE.nummernVereinen(g.identitaet.nummern, f.nummern, weg,
      g.identitaet.hersteller);

    if (schildScan.datei) g.identitaet.typenschildFotoId = schildScan.datei.id;
    schildScan.ersetzt = weg;
    scanFestschreiben(g, schildScan.datei, 'Typenschild', 'typenschild');
  }

  function schildStarten(datei) {
    if (!datei) return;
    var schlecht = dateiTaugt(datei);
    if (schlecht) { schildScan = { fehler: schlecht }; zeichnen(); return; }

    schildScan = { lauf: true };
    zeichnen();

    var belege = window.App.zustand.belege;
    var dokId = 'dok_' + Date.now();
    /* Erst verkleinern, dann beides: ablegen und lesen lassen. Die
       verkleinerte Fassung geht auch an die KI – 2000 Pixel reichen
       zum Lesen, und ein Viertel der Daten ist ein Viertel der
       Wartezeit auf einer Mobilverbindung. */
    var vorbereitet = dateiVorbereiten(datei);
    var ablegen = vorbereitet.then(function (v) {
      datei = v.datei;
      if (!belege) return { erfolg: false };
      return belege.ablegen(dokId, v.datei,
        { dateiname: v.name, mime: v.mime, groesseBytes: v.groesse });
    });

    /* Der Hersteller aus dem Formular bestimmt, welche Nummernarten
       das Modell erwarten soll. */
    var marke = (wertVon('ge_hersteller') ||
      (scanGeraet && scanGeraet.identitaet.hersteller) || '').trim();

    Promise.all([ablegen, vorbereitet.then(function (v) {
      return alsDatenUrl(v.datei);
    })]).then(function (beides) {
      if (beides[0] && beides[0].erfolg) {
        schildScan.datei = { id: dokId, name: datei.name, mime: datei.type, groesse: datei.size };
      }
      return kiSenden(beides[1], TS.anfrage(beides[1], marke));
    }).then(function (r) {
      schildScan.lauf = false;
      if (!r.ok) {
        schildScan.fehler = (r.daten && r.daten.fehler) ||
          'Der Server konnte das Schild nicht lesen.';
        schildScan.anmelden = !!(r.daten && r.daten.code === 'ANMELDUNG');
        zeichnen(); return;
      }
      var gelesen = TS.deuteAntwort(r.daten.text, marke);
      if (!gelesen.ok) {
        schildScan.fehler = 'Die Antwort war nicht zu gebrauchen. Vielleicht hilft ein ' +
          'schärferes Foto, näher am Schild.';
        zeichnen(); return;
      }
      schildScan.gelesen = gelesen;
      schildAnwenden();
      zeichnen();
    }).catch(function (e) {
      schildScan.lauf = false;
      schildScan.fehler = e && e.message ? e.message : 'Das Lesen ist fehlgeschlagen.';
      zeichnen();
    });
  }

  function scanStarten(datei) {
    if (!datei) return;
    var schlecht = dateiTaugt(datei);
    if (schlecht) { scan = { fehler: schlecht }; zeichnen(); return; }

    scan = { lauf: true, gewaehlt: 0 };
    zeichnen();

    /* Die Datei wird zuerst abgelegt. Dann ist sie da, auch wenn das
       Lesen scheitert – der Beleg ist das Wertvollere von beidem. */
    var belege = window.App.zustand.belege;
    var dokId = 'dok_' + Date.now();
    /* Erst verkleinern, dann beides: ablegen und lesen lassen. Die
       verkleinerte Fassung geht auch an die KI – 2000 Pixel reichen
       zum Lesen, und ein Viertel der Daten ist ein Viertel der
       Wartezeit auf einer Mobilverbindung. */
    var vorbereitet = dateiVorbereiten(datei);
    var ablegen = vorbereitet.then(function (v) {
      datei = v.datei;
      if (!belege) return { erfolg: false };
      return belege.ablegen(dokId, v.datei,
        { dateiname: v.name, mime: v.mime, groesseBytes: v.groesse });
    });

    Promise.all([ablegen, vorbereitet.then(function (v) {
      return alsDatenUrl(v.datei);
    })]).then(function (beides) {
      if (beides[0] && beides[0].erfolg) {
        scan.datei = { id: dokId, name: datei.name, mime: datei.type, groesse: datei.size };
      }
      var baustein = HS.promptBaustein ? '' : '';
      return kiSenden(beides[1], BL.anfrage(beides[1], baustein));
    }).then(function (r) {
      if (!r.ok) {
        scan.lauf = false;
        scan.fehler = (r.daten && r.daten.fehler) ||
          'Der Server konnte die Rechnung nicht lesen.';
        /* Auch ein abgelaufenes oder zu altes Token landet hier. Dann
           hilft nur eine neue Anmeldung, nicht ein neuer Versuch. */
        scan.anmelden = !!(r.daten && r.daten.code === 'ANMELDUNG');
        zeichnen(); return;
      }
      var gelesen = BL.deuteAntwort(r.daten.text);
      scan.lauf = false;
      if (!gelesen.ok) {
        scan.fehler = 'Die Antwort war nicht zu gebrauchen. Vielleicht hilft ein ' +
          'schärferes Foto.';
        zeichnen(); return;
      }
      scan.gelesen = gelesen;
      scanAnwenden();
      zeichnen();
    }).catch(function (e) {
      scan.lauf = false;
      scan.fehler = e && e.message ? e.message : 'Das Lesen ist fehlgeschlagen.';
      zeichnen();
    });
  }

  /* Welches Fenster des Anlege-Assistenten offen steht. */
  var anlegeSchritt = 1;

  /* Kurze Namen, weil vier Schritte auf ein Telefon muessen:
     "Grunddaten" und "Typenschild" wurden bei 390 px zu
     "Grunddat…" und "Typensch…" abgeschnitten, und ein
     abgeschnittenes Wort sagt weniger als ein kurzes. */
  var ANLEGE_SCHRITTE = [
    { nr: 1, name: 'Daten' },
    { nr: 2, name: 'Schild' },
    { nr: 3, name: 'Kauf' },
    { nr: 4, name: 'Belege' }
  ];

  /**
   * Fotos, die vor dem Gerät da sind.
   *
   * Im Assistenten kann man fotografieren, bevor das Gerät
   * existiert - und ein Dokument braucht ein Gerät, zu dem es
   * gehört. Die Aufnahmen warten deshalb hier, bis gespeichert
   * wird; bricht jemand ab, verschwinden sie mit dem Formular.
   * Der umgekehrte Weg - erst ein leeres Gerät anlegen, dann
   * fotografieren - hinterliesse bei jedem Abbruch eine Leiche
   * im Datenstand und in Drive.
   */
  var anlegeFotos = { bild: null, typenschild: null, kaufbeleg: null };

  function anlegeFortschritt() {
    return '<ol class="schrittleiste">' + ANLEGE_SCHRITTE.map(function (s) {
      return '<li class="' + (s.nr === anlegeSchritt ? 'hier'
        : (s.nr < anlegeSchritt ? 'fertig' : 'offen')) + '">' +
        '<span class="nr">' + s.nr + '</span>' +
        '<span class="wort">' + esc(s.name) + '</span></li>';
    }).join('') + '</ol>';
  }

  /** Ein Platz für ein Foto, das noch auf sein Gerät wartet. */
  function fotoFeld(welche, beschriftung, hinweis) {
    var da = anlegeFotos[welche];
    return '<div class="fotofeld">' +
      '<span class="fotowort">' + esc(beschriftung) + '</span>' +
      (da
        ? '<span class="fotoda">✓ ' + esc(da.name || 'Aufnahme') + '</span> ' +
          '<button type="button" class="knopf zart" data-foto-weg="' + esc(welche) + '">entfernen</button>'
        : '<button type="button" class="knopf zart" data-foto-neu="' + esc(welche) + '">Foto oder Datei</button>') +
      '<input type="file" id="anl_' + esc(welche) + '" accept="image/*,application/pdf" hidden>' +
      (hinweis ? '<p class="fotohinweis">' + hinweis + '</p>' : '') +
      '</div>';
  }

  /**
   * Ein Platz, der schon belegt ist.
   *
   * Sieht aus wie fotoFeld, fragt aber nichts: Der Scan hat die
   * Datei bereits. Ohne diese Zeile wuerde dieselbe Aufnahme ein
   * zweites Mal verlangt - und wer sie gibt, haengt sie doppelt
   * an das Geraet.
   */
  function erledigtFeld(beschriftung, name, hinweis) {
    return '<div class="fotofeld">' +
      '<span class="fotowort">' + esc(beschriftung) + '</span>' +
      '<span class="fotoda">✓ ' + esc(name || 'Aufnahme') + '</span>' +
      '<p class="fotohinweis">' + esc(hinweis) + '</p>' +
      '</div>';
  }

  function geraetFormular(g) {
    if (bearbeiteGeraet === 'neu') return anlegeAssistent(g);
    return geraetFormularGanz(g);
  }

  /**
   * Der Assistent zum Anlegen - drei Fenster nacheinander.
   *
   * Vorher stand alles auf einer Seite: Name, Kategorie,
   * Standort, Hersteller, Modell, fünf Nummern vom Typenschild,
   * Kaufart, zwei Daten, Verkäufer, Preis, Handbuch, Notiz. Das
   * ist viel für ein Gerät, das man gerade erst ausgepackt hat,
   * und das meiste davon weiß man in dem Moment noch nicht.
   *
   * Drei Fenster machen dasselbe Formular beantwortbar: Was
   * heißt das Ding und wo steht es - was steht auf dem Schild -
   * wann und wo gekauft. Jedes einzeln überspringbar, denn
   * fehlende Angaben sind in HomeIQ immer erlaubt.
   */
  function anlegeAssistent(g) {
    var teil = '';

    if (anlegeSchritt === 1) {
      teil =
        /* Der Rechnungsscan steht ganz vorn, weil er die Arbeit
           abkürzt: Was auf der Rechnung steht - Name, Hersteller,
           Modell, Preis, Kaufdatum -, muss danach niemand mehr
           tippen. Ohne erreichbare KI fällt der Block weg, dann
           beginnt das Fenster mit den Feldern. */
        (kiDa && !proFehlt() ? '<p class="assistenttext">Schneller geht es mit der Rechnung: ' +
          'fotografieren, und was darauf steht, trägt sich selbst ein.</p>' : '') +
        scanBlock() +
        '<div class="felder">' +
          '<label class="feld weit"><span>Name</span><input type="text" id="ge_name" value="' +
            esc(g.name) + '" placeholder="z. B. Waschmaschine Küche"></label>' +
          feldWahl('ge_kategorie', 'Kategorie', g.kategorie, KATEGORIEN) +
          '<label class="feld weit"><span>Standort</span><input type="text" id="ge_standort" value="' +
            esc(g.standort) + '" placeholder="Raum, Gebäude"></label>' +
          feldText('ge_hersteller', 'Hersteller', g.identitaet.hersteller, 'z. B. Bosch') +
          feldText('ge_modell', 'Modell', g.identitaet.modell, '') +
        '</div>';

    } else if (anlegeSchritt === 2) {
      teil =
        '<p class="assistenttext">Das Typenschild klebt meist hinten, unten oder ' +
          'innen an der Tür. Die Nummern dort entscheiden später, ob ein Ersatzteil ' +
          'passt und ob eine Rückrufaktion dein Gerät betrifft.</p>' +
        '<div class="schildzeile">' +
          '<div class="felder schildfelder" id="ge_nummern">' +
            nummernFelder(g.identitaet.hersteller, g.identitaet.nummern) +
          '</div>' +
          schildBlock() +
        '</div>';

    } else if (anlegeSchritt === 3) {
      teil =
        '<div class="felder">' +
          feldWahl('ge_kaufart', 'Gekauft als', (g.kauf && g.kauf.art) || 'neu',
            KAUFART_LABEL) +
          feldDatum('ge_vertrag', 'Vertragsschluss', g.kauf.vertragsDatum) +
          feldDatum('ge_kaufdatum', 'Übergabe', g.kauf.datum) +
          '<label class="feld weit"><span>Verkäufer</span><input type="text" id="ge_verkaeufer" value="' +
            esc(g.kauf.verkaeufer) + '"></label>' +
          feldText('ge_preis', 'Preis in Euro',
            g.kauf.preisCent ? (g.kauf.preisCent / 100).toFixed(2).replace('.', ',') : '', '0,00') +
        '</div>' +
        /* Die beiden Daten werden ständig verwechselt, und sie
           entscheiden über verschiedene Fristen: Das Widerrufs-
           recht hängt am Erhalt, die Gewährleistung ebenfalls -
           der Vertrag dagegen sagt, welches Recht überhaupt gilt
           und was vereinbart war. */
        '<div class="erklaerkasten">' +
          '<p><b>Vertragsschluss</b> ist der Tag, an dem du bestellt oder ' +
            'unterschrieben hast – das Datum auf der Bestellbestätigung.</p>' +
          '<p><b>Übergabe</b> ist der Tag, an dem du das Gerät in der Hand ' +
            'hattest – Lieferung oder Abholung. Von diesem Tag an laufen ' +
            'Gewährleistung und Widerrufsfrist.</p>' +
          '<p>Im Laden ist beides derselbe Tag. Beim Versand liegen oft Tage ' +
            'dazwischen; kennst du nur eines, trag das ein und lass das andere leer.</p>' +
        '</div>';

    } else {
      /* Viertes Fenster: alles, was kein Feld ist.
         ------------------------------------------------------
         Die Fotos standen vorher verstreut in den ersten drei
         Fenstern - eines unter den Grunddaten, eines unter den
         Nummern, eines unter dem Kaufdatum. Dadurch hatte jedes
         Fenster zwei Aufgaben, und wer nur tippen wollte,
         stolperte dreimal über eine Kamera.
         Hier liegen sie beisammen, und wer sie überspringt,
         überspringt ein Fenster statt dreier Felder.
         Was der Scan schon aufgenommen hat, wird als erledigt
         gezeigt statt ein zweites Mal verlangt. */
      teil =
        '<p class="assistenttext">Bilder und Belege kannst du jetzt aufnehmen ' +
          'oder später in der Akte nachtragen.</p>' +
        fotoFeld('bild', 'Bild vom Gerät',
          'Steht später in der Liste und in der Akte. Ein Foto von vorn genügt.') +
        (schildScan && schildScan.datei
          ? erledigtFeld('Foto vom Typenschild', schildScan.datei.name,
              'Kommt aus dem Scan in Fenster 2.')
          : fotoFeld('typenschild', 'Foto vom Typenschild',
              'Bleibt als Dokument beim Gerät – dann musst du nie wieder hinter ' +
              'die Maschine kriechen.')) +
        (scan && scan.datei
          ? erledigtFeld('Kaufbeleg', scan.datei.name,
              'Kommt aus dem Rechnungsscan in Fenster 1.')
          : fotoFeld('kaufbeleg', 'Kaufbeleg',
              'Rechnung oder Kassenbon, fotografiert oder als PDF. Ohne Beleg wird ' +
              'jede Gewährleistung zur Diskussion.'));
    }

    var letzter = anlegeSchritt === ANLEGE_SCHRITTE.length;
    return '<div class="schildScan bearbeiten assistent">' +
      '<h2 class="formularkopf">Neues Gerät</h2>' +
      anlegeFortschritt() +
      teil +
      (geraetMeldung
        ? '<p class="meldung ' + esc(geraetMeldung.art) + '">' + esc(geraetMeldung.text) + '</p>'
        : '') +
      '<div class="assistentfuss">' +
        (anlegeSchritt > 1
          ? '<button type="button" class="knopf zart" data-anl-zurueck="1">Zurück</button> '
          : '<button type="button" class="knopf zart" data-ge-abbrechen="1">Abbrechen</button> ') +
        (letzter
          ? '<button type="button" class="knopf" data-ge-speichern="1">Gerät anlegen</button>'
          : '<button type="button" class="knopf" data-anl-weiter="1">Weiter</button>') +
      '</div>' +
      /* Später nachtragen ist immer erlaubt - das muss man
         sehen, sonst füllt man Felder aus, die man nicht kennt. */
      (letzter ? '' : '<p class="assistentzart">Was du nicht weißt, lässt du leer ' +
        'und trägst es später nach.</p>') +
      '</div>';
  }

  function geraetFormularGanz(g) {
    var neu = false;
    var urteil = SH.bewerteAnliegen(g.kategorie, '');

    return '<div class="schildScan bearbeiten">' +
      '<h2 class="formularkopf">' + (neu ? 'Neues Gerät' : 'Gerät bearbeiten') + '</h2>' +
      (neu ? scanBlock() : '') +
      '<div class="felder">' +
        '<label class="feld weit"><span>Name</span><input type="text" id="ge_name" value="' +
          esc(g.name) + '" placeholder="z. B. Waschmaschine Küche"></label>' +
        feldWahl('ge_kategorie', 'Kategorie', g.kategorie, KATEGORIEN) +
        /* Beim Anlegen ist der Status immer "in Benutzung" – sonst
           würde man das Gerät nicht erfassen. Die Auswahl erscheint
           erst beim Bearbeiten, wo sie etwas bedeutet. */
        (neu ? '' : feldWahl('ge_status', 'Status', g.status || 'aktiv', [
          ['aktiv', 'in Benutzung'], ['in_reparatur', 'in Reparatur'],
          ['ausgemustert', 'ausgemustert'], ['ersetzt', 'ersetzt']])) +
        '<label class="feld weit"><span>Standort</span><input type="text" id="ge_standort" value="' +
          esc(g.standort) + '" placeholder="Raum, Gebäude"></label>' +
        feldText('ge_hersteller', 'Hersteller', g.identitaet.hersteller, 'z. B. Bosch') +
        feldText('ge_modell', 'Modell', g.identitaet.modell, '') +
      '</div>' +
      '<p class="stufenzeile ' + esc(urteil.stufe) + '" id="ge_stufe">' +
        esc(STUFENTEXT[urteil.stufe] || '') + '</p>' +
      '<h3 class="ablaufkopf">Nummern vom Typenschild</h3>' +
      '<div class="schildzeile">' +
        '<div class="felder schildfelder" id="ge_nummern">' +
          nummernFelder(g.identitaet.hersteller, g.identitaet.nummern) +
        '</div>' +
        schildBlock() +
      '</div>' +
      '<h3 class="ablaufkopf">Kauf</h3>' +
      '<div class="felder">' +
        feldWahl('ge_kaufart', 'Gekauft als', (g.kauf && g.kauf.art) || 'neu',
          KAUFART_LABEL) +
        feldDatum('ge_kaufdatum', 'Übergabe', g.kauf.datum) +
        feldDatum('ge_vertrag', 'Vertragsschluss', g.kauf.vertragsDatum) +
        '<label class="feld weit"><span>Verkäufer</span><input type="text" id="ge_verkaeufer" value="' +
          esc(g.kauf.verkaeufer) + '"></label>' +
        feldText('ge_preis', 'Preis in Euro',
          g.kauf.preisCent ? (g.kauf.preisCent / 100).toFixed(2).replace('.', ',') : '', '0,00') +
        '<label class="feld weit"><span>Handbuch, Verweis</span><input type="text" id="ge_handbuch" value="' +
          esc((g.handbuch && g.handbuch.url) || '') + '" placeholder="https://..."></label>' +
        '<div class="feld weit hbsuche">' + handbuchSuche() + '</div>' +
        '<label class="feld weit"><span>Notiz</span><input type="text" id="ge_notiz" value="' +
          esc(g.notiz || '') + '"></label>' +
      '</div>' +
      '<p class="kaufhinweis" id="ge_kaufhinweis">' +
        esc(kaufHinweisText((g.kauf && g.kauf.art) || 'neu', neu)) + '</p>' +
      (geraetMeldung
        ? '<p class="meldung ' + esc(geraetMeldung.art) + '">' + esc(geraetMeldung.text) + '</p>'
        : '') +
      '<button type="button" class="knopf" data-ge-speichern="1">Speichern</button> ' +
      '<button type="button" class="knopf zart" data-ge-abbrechen="1">Abbrechen</button>' +
      '</div>';
  }

  /**
   * Rettet, was im offenen Fenster steht, in den Entwurf.
   *
   * Der Assistent zeigt je Fenster nur seine eigenen Felder. Ein
   * `geraetAusFeldern` über alle Felder läse für die anderen
   * leere Zeichenketten zurück und löschte damit beim Blättern,
   * was man gerade eingetippt hat. Deshalb wird nur übernommen,
   * was auch wirklich auf dem Bildschirm steht.
   */
  function entwurfSichern(entwurf) {
    var g = entwurf || leeresGeraet();
    function nimm(id, setzen) {
      var e = document.getElementById(id);
      if (e) setzen(String(e.value));
    }

    nimm('ge_name', function (v) { g.name = v; });
    nimm('ge_kategorie', function (v) { g.kategorie = v; });
    nimm('ge_standort', function (v) { g.standort = v; });
    nimm('ge_notiz', function (v) { g.notiz = v; });
    nimm('ge_hersteller', function (v) { g.identitaet.hersteller = v; });
    nimm('ge_modell', function (v) { g.identitaet.modell = v; });
    nimm('ge_handbuch', function (v) { g.handbuch.url = adresseOrdnen(v).url || ''; });

    nimm('ge_kaufart', function (v) { g.kauf.art = v || 'neu'; });
    nimm('ge_kaufdatum', function (v) { g.kauf.datum = v; });
    nimm('ge_vertrag', function (v) { g.kauf.vertragsDatum = v; });
    nimm('ge_verkaeufer', function (v) { g.kauf.verkaeufer = v; });
    nimm('ge_preis', function (v) {
      var c = zuHundertstel(v);
      if (c !== null) g.kauf.preisCent = c;
    });

    /* Die Nummern nur, wenn ihr Block offen steht - sonst stünde
       nach einem Blättern keine einzige mehr da. */
    if (document.getElementById('ge_nummern')) {
      var nummern = [];
      var felder = document.querySelectorAll('.ge_nummer');
      for (var i = 0; i < felder.length; i++) {
        var wert = felder[i].value;
        if (!wert || !String(wert).trim()) continue;
        var eintrag = { art: felder[i].getAttribute('data-art'), wert: String(wert).trim() };
        var besch = felder[i].getAttribute('data-beschriftung');
        if (besch) eintrag.beschriftung = besch;
        nummern.push(eintrag);
      }
      g.identitaet.nummern = nummern;
    }
    return g;
  }

  function geraetAusFeldern(vorlage) {
    var nummern = [];
    var felder = document.querySelectorAll('.ge_nummer');
    for (var i = 0; i < felder.length; i++) {
      var wert = felder[i].value;
      if (!wert || !String(wert).trim()) continue;
      var eintrag = { art: felder[i].getAttribute('data-art'), wert: String(wert).trim() };
      var besch = felder[i].getAttribute('data-beschriftung');
      if (besch) eintrag.beschriftung = besch;
      nummern.push(eintrag);
    }

    var preis = zuHundertstel(wertVon('ge_preis'));

    return {
      id: vorlage.id,
      name: wertVon('ge_name'),
      kategorie: wertVon('ge_kategorie'),
      status: wertVon('ge_status') || vorlage.status || 'aktiv',
      standort: wertVon('ge_standort'),
      notiz: wertVon('ge_notiz'),
      identitaet: {
        hersteller: wertVon('ge_hersteller'),
        modell: wertVon('ge_modell'),
        nummern: nummern,
        eprelId: vorlage.identitaet ? vorlage.identitaet.eprelId : null,
        typenschildFotoId: vorlage.identitaet ? vorlage.identitaet.typenschildFotoId : null
      },
      kauf: {
        art: wertVon('ge_kaufart') || 'neu',
        datum: wertVon('ge_kaufdatum'),
        vertragsDatum: wertVon('ge_vertrag'),
        verkaeufer: wertVon('ge_verkaeufer'),
        preisCent: preis === null ? (vorlage.kauf ? vorlage.kauf.preisCent : 0) : preis,
        belegDokumentId: vorlage.kauf ? vorlage.kauf.belegDokumentId : null
      },
      /* Dasselbe Prüfen wie beim direkten Bearbeiten: sonst käme
         über dieses Feld herein, was dort abgewiesen wird. */
      handbuch: { url: adresseOrdnen(wertVon('ge_handbuch')).url || '',
                  quelle: (vorlage.handbuch && vorlage.handbuch.quelle) || '',
                  dokumentId: (vorlage.handbuch && vorlage.handbuch.dokumentId) || null },
      /* Angehängtes wird unverändert übernommen. */
      ansprueche: vorlage.ansprueche || [],
      stoerungen: vorlage.stoerungen || [],
      aufgaben: vorlage.aufgaben || [],
      dokumente: vorlage.dokumente || [],
      lieferungen: vorlage.lieferungen,
      geaendert: new Date().toISOString()
    };
  }

  /**
   * Macht aus dem Entwurf ein vollständiges Gerät.
   *
   * Der Entwurf trägt nur, was jemand eingetippt hat; alles
   * Übrige (Kennung, Listen, Zeitstempel) kommt aus der Vorlage.
   */
  function geraetAusEntwurf(entwurf, vorlage) {
    var g = entwurf;
    g.id = vorlage.id;
    g.status = g.status || vorlage.status || 'aktiv';
    g.identitaet.eprelId = g.identitaet.eprelId
      || (vorlage.identitaet ? vorlage.identitaet.eprelId : null);
    g.identitaet.typenschildFotoId = g.identitaet.typenschildFotoId
      || (vorlage.identitaet ? vorlage.identitaet.typenschildFotoId : null);
    g.kauf.belegDokumentId = g.kauf.belegDokumentId
      || (vorlage.kauf ? vorlage.kauf.belegDokumentId : null);
    g.ansprueche = g.ansprueche || vorlage.ansprueche || [];
    g.stoerungen = g.stoerungen || vorlage.stoerungen || [];
    g.aufgaben = g.aufgaben || vorlage.aufgaben || [];
    g.dokumente = g.dokumente || vorlage.dokumente || [];
    if (g.lieferungen === undefined) g.lieferungen = vorlage.lieferungen;
    g.geaendert = new Date().toISOString();
    return g;
  }

  /**
   * Legt die im Assistenten gesammelten Fotos beim Gerät ab.
   *
   * Erst jetzt, nach dem Anlegen: Vorher gibt es keine
   * Gerätekennung, zu der ein Dokument gehören könnte, und ein
   * Abbruch hinterliesse Dateien ohne Besitzer.
   *
   * Nacheinander, und jedes für sich: Scheitert eines, sind die
   * anderen trotzdem da. Ein Gerät ohne Bild ist ärgerlich, ein
   * Gerät ohne Kaufbeleg wäre teuer - keines davon ist ein Grund,
   * das ganze Anlegen rückgängig zu machen.
   */
  function anlegeFotosAblegen(g, melden) {
    var belege = window.App.zustand.belege;
    if (!belege) return Promise.resolve(0);

    var arten = [
      { welche: 'bild', typ: 'bild', titel: 'Gerätebild', kante: 1280, guete: 0.82 },
      { welche: 'typenschild', typ: 'typenschild', titel: 'Typenschild', kante: 2000, guete: 0.88 },
      { welche: 'kaufbeleg', typ: 'kaufbeleg', titel: 'Kaufbeleg', kante: 2000, guete: 0.85 }
    ].filter(function (a) { return !!anlegeFotos[a.welche]; });

    var gezaehlt = 0;
    var kette = Promise.resolve();
    arten.forEach(function (a, nr) {
      kette = kette.then(function () {
        if (melden) melden(nr + 1, arten.length, a.titel);
        var datei = anlegeFotos[a.welche];
        var id = 'dok_' + Date.now() + '_' + Math.floor(Math.random() * 1000);

        var vorbereiten = (window.Bild && /^image\//.test(String(datei.type || '')))
          ? window.Bild.verkleinern(datei, { maxKante: a.kante, guete: a.guete })
          : Promise.resolve({ datei: datei, name: datei.name, mime: datei.type,
              groesse: datei.size, verkleinert: false });

        return vorbereiten.then(function (fassung) {
          return belege.ablegen(id, fassung.datei || datei, {
            dateiname: fassung.name, mime: fassung.mime, groesseBytes: fassung.groesse
          }).then(function (r) {
            if (!r.erfolg) return null;
            var d = {
              id: id, titel: a.titel, typ: a.typ,
              dateiname: fassung.name, mime: fassung.mime,
              groesseBytes: fassung.groesse, driveFileId: null, ocrText: '',
              bezug: { art: 'geraet', id: g.id },
              erstellt: g.kauf.datum || stichtagStand
            };
            g.dokumente = (g.dokumente || []).concat([d]);
            if (a.welche === 'bild') g.bildId = id;
            if (a.welche === 'typenschild') g.identitaet.typenschildFotoId = id;
            if (a.welche === 'kaufbeleg') g.kauf.belegDokumentId = id;
            gezaehlt++;
            return sofortHinauf(d);
          });
        }).catch(function () { return null; });
      });
    });

    return kette.then(function () { return gezaehlt; });
  }

  function geraetPruefen(g) {
    var fehler = [];
    if (!String(g.name).trim()) fehler.push('Ohne Namen ist das Gerät in der Übersicht nicht zu finden.');
    if (g.kauf.datum && !F.istGueltigesDatum(g.kauf.datum)) fehler.push('Das Übergabedatum ist ungültig.');
    if (g.kauf.vertragsDatum && !F.istGueltigesDatum(g.kauf.vertragsDatum)) fehler.push('Das Vertragsdatum ist ungültig.');
    if (g.kauf.datum && g.kauf.vertragsDatum && g.kauf.vertragsDatum > g.kauf.datum) {
      fehler.push('Der Vertrag kann nicht nach der Übergabe geschlossen worden sein.');
    }
    if (wertVon('ge_preis').trim() && zuHundertstel(wertVon('ge_preis')) === null) {
      fehler.push('Der Preis ist keine gültige Zahl, zum Beispiel 1899,00.');
    }
    return fehler;
  }

  function geraetSpeichern() {
    var neu = bearbeiteGeraet === 'neu';
    var vorlage = neu ? leeresGeraet()
      : geraete.filter(function (x) { return x.id === bearbeiteGeraet; })[0];
    if (!vorlage) { bearbeiteGeraet = null; zeichnen(); return; }

    /* Im Assistenten steht nur das letzte Fenster auf dem
       Bildschirm. Gespeichert wird deshalb der Entwurf, in den
       jedes Fenster beim Verlassen hineingeschrieben hat - und
       zuletzt dieses hier. */
    var g = neu
      ? geraetAusEntwurf(entwurfSichern(scanGeraet || leeresGeraet()), vorlage)
      : geraetAusFeldern(vorlage);
    var fehler = geraetPruefen(g);
    if (fehler.length) {
      geraetMeldung = { art: 'fehler', text: fehler.join(' ') };
      zeichnen(); return;
    }

    /* Die gescannte Datei wird zum Dokument des Geräts. Sie liegt
       schon im Belegspeicher; hier entsteht nur der Eintrag, der sie
       dem Gerät zuordnet. Das gilt für ein neu angelegtes Gerät wie
       für eines, das nachträglich fotografiert wurde – sonst bliebe
       die Datei herrenlos und verschwände beim nächsten Aufräumen. */
    if (schildScan && schildScan.datei) {
      dateiAnhaengen(g, schildScan.datei, 'Typenschild', 'typenschild');
      g.identitaet.typenschildFotoId = schildScan.datei.id;
    }
    if (scan && scan.datei) {
      dateiAnhaengen(g, scan.datei, 'Kaufbeleg', 'kaufbeleg');
      g.kauf.belegDokumentId = scan.datei.id;
    }

    anspruchNachziehen(g, (scan && scan.datei) ? scan.datei.id : null);
    verlaengerungenNachziehen(g);

    var gescannt = [scan && scan.datei, schildScan && schildScan.datei]
      .filter(Boolean).map(function (d) { return d.id; });
    vormerken(g, gescannt);

    if (neu) {
      geraete.push(g);
      aktivIdx = geraete.length - 1;
    } else {
      for (var i = 0; i < geraete.length; i++) {
        if (geraete[i].id === g.id) { geraete[i] = g; aktivIdx = i; }
      }
    }
    objekt.geraete = geraete;
    geraet = geraete[aktivIdx];
    bearbeiteGeraet = null;
    scan = null;
    schildScan = null;
    scanGeraet = null;
    geraetMeldung = { art: 'erfolg', text: neu
      ? 'Gerät angelegt' + ((g.ansprueche || []).length
          ? ', Gewährleistung bis ' + deDatum(F.berechneAnspruchEnde(g.ansprueche[0]).ende) + '.'
          : '. Ohne Gewährleistungsanspruch.')
      : 'Gerät geändert.' };
    var erstes = neu && geraete.length === 1;

    /* Sofort zeichnen, noch bevor die Arbeit beginnt. Das
       Formular ist zu, das Gerät steht da, und darüber sagt der
       Balken, was noch läuft. Ohne dieses erste Zeichnen bliebe
       der Bildschirm so lange stehen, wie das Verkleinern und
       Hochladen dauert - bei drei Aufnahmen gut und gern zehn
       Sekunden. */
    var wartende = neu
      ? ['bild', 'typenschild', 'kaufbeleg']
          .filter(function (w) { return !!anlegeFotos[w]; }).length
      : 0;
    if (wartende) {
      speicherStand = { nummer: 1, gesamt: wartende,
        text: 'Gerät angelegt. Aufnahme 1 von ' + wartende + ' wird gesichert …' };
    }
    zeichnen();

    var fotos = neu
      ? anlegeFotosAblegen(g, function (nr, gesamt, was) {
          speicherStand = { nummer: nr, gesamt: gesamt,
            text: was + ': Aufnahme ' + nr + ' von ' + gesamt + ' wird gesichert …' };
          zeichnen();
        })
      : Promise.resolve(0);
    fotos.then(function (anzahl) {
      speicherStand = null;
      if (anzahl) {
        geraetMeldung.text += ' ' + anzahl +
          (anzahl === 1 ? ' Aufnahme übernommen.' : ' Aufnahmen übernommen.');
      }
      anlegeFotos = { bild: null, typenschild: null, kaufbeleg: null };
      anlegeSchritt = 1;
      zeichnen();
    }).then(sichern).then(function () {
      var hinauf = gescanntesHinauf(g, gescannt);
      if (!erstes) return hinauf;
      /* Gleich wechselt die Seite. Der Datei etwas Zeit lassen, aber
         niemanden festhalten – der Vermerk steht ja. */
      return Promise.race([hinauf,
        new Promise(function (weiter) { window.setTimeout(weiter, 8000); })]);
    }).then(function () {
      /* Beim allerersten Gerät zurück zur Übersicht – dort sieht man,
         dass tatsächlich etwas entstanden ist. */
      if (erstes) window.location.href = 'index.html';
    });
  }

  /** Was hängt an einem Gerät? Für die Rückfrage vor dem Löschen. */
  function geraetInhalt(g) {
    var teile = [];
    if ((g.ansprueche || []).length) teile.push(g.ansprueche.length + ' Ansprüche');
    if ((g.aufgaben || []).length) teile.push(g.aufgaben.length + ' Aufgaben');
    if ((g.stoerungen || []).length) teile.push(g.stoerungen.length + ' Störungen');
    if ((g.lieferungen || []).length) teile.push(g.lieferungen.length + ' Lieferungen');
    if ((g.dokumente || []).length) teile.push(g.dokumente.length + ' Dokumente');
    return teile;
  }

  /* Kopfzeile des Typenschilds: Name links, Löschen rechts.
     Beide Ansichten benutzen denselben Baustein, damit sie nicht
     auseinanderlaufen. */
  /**
   * Was beim Löschen über Drive zu sagen ist – oder nichts.
   *
   * Eine Löschung hält nur, wenn sie Drive erreicht: Beim nächsten
   * Abgleich wird zusammengeführt, und ein Gerät, das nur noch
   * dort steht, bleibt dabei erhalten. Es kommt also zurück, und
   * niemand fragt vorher.
   */
  function driveWarnung() {
    var grund = window.App.loeschHindernis && window.App.loeschHindernis();
    if (!grund) return '';
    /* Nicht `wegwarnung`: Das Rot dieser Seite steht für das, was
       beim Löschen verschwindet. Hier verschwindet nichts – hier
       bleibt etwas, und zwar in Drive. */
    return '<p class="loeschwarnung">' + esc(T('loeschen.drive.' + grund)) + '</p>';
  }

  /** Die Bildverwaltung dieser Seite. Eine für alle Zeichnungen. */
  var bilder = null;
  function bildStelle() {
    if (!bilder && window.Geraetebild) {
      bilder = window.Geraetebild.erzeuge({
        belege: window.App.zustand.belege,
        dokument: document,
        /* Fehlt die Datei hier, liegt sie vielleicht in Drive. */
        nachliefern: window.App.belegBesorgen
      });
    }
    return bilder;
  }

  /**
   * Das Bild des Geräts, über allem anderen in der Akte.
   *
   * Es steht im Kopf und nicht unten bei den Dokumenten: Ein Foto
   * beantwortet die Frage "bin ich hier richtig?" schneller als
   * jeder Name, und diese Frage stellt sich zuerst.
   *
   * Gezeichnet wird ohne Adresse - die kommt in `nachZeichnen`
   * nachgereicht. Auf die Datenbank zu warten, bevor etwas
   * dasteht, wäre genau der Fehler, den wir beim Start schon
   * einmal gemacht haben.
   */
  function bildBlock() {
    var hat = !!geraet.bildId;
    /* Ohne `capture`: VehicleIQ macht es genauso, und das ist
       richtig. `capture="environment"` öffnet auf Android sofort
       die Kamera und nimmt damit die Galerie weg - wer das Foto
       vom Hersteller oder ein altes Bild nehmen will, kommt nicht
       mehr daran. Der gewöhnliche Dateidialog bietet die Kamera
       als eine Möglichkeit unter mehreren an.

       Beim Typenschild ist es umgekehrt richtig: Dort steht man
       vor dem Gerät und fotografiert, deshalb bleibt es dort. */
    var datei = '<input type="file" id="ge_bilddatei" class="versteckt" ' +
      'accept="image/*">';

    if (bildLauf) {
      return '<div class="geraetebild laeuft">' + datei +
        '<p class="scanlage">Bild wird gespeichert …</p></div>';
    }

    return '<div class="geraetebild' + (hat ? ' hat' : '') + '">' + datei +
      (hat
        ? '<img data-bild="' + esc(geraet.bildId) + '" alt="' +
            esc(geraet.name || 'Gerät') + '" hidden>'
        : '') +
      '<div class="bildknoepfe">' +
        '<button type="button" class="knopf zart" data-bild-neu="1">' +
          (hat ? 'Bild ersetzen' : 'Bild aufnehmen') + '</button>' +
        (hat ? ' <button type="button" class="knopf zart" data-bild-weg="1">entfernen</button>'
             : '') +
      '</div>' +
      (bildMeldung
        ? '<p class="meldung ' + esc(bildMeldung.art) + '">' + esc(bildMeldung.text) + '</p>'
        : '') +
      '</div>';
  }

  /**
   * Ein aufgenommenes Bild übernehmen.
   *
   * Verkleinert wie ein Beleg - ein Foto vom Telefon hat leicht
   * vier Megabyte, und das Vierfache davon wandert sonst bei jedem
   * Abgleich durch die Leitung. Abgelegt wird es als Dokument vom
   * Typ `bild`; damit trägt der Belegabgleich es ohne eine weitere
   * Zeile nach Drive, das Löschen des Geräts nimmt es mit, und die
   * Sicherung packt es in die ZIP.
   */
  /**
   * Bringt ein frisch angelegtes Dokument gleich nach Drive.
   *
   * Bisher wartete jedes Foto auf den naechsten Knopfdruck in der
   * Uebersicht - und bis dahin lag es auf genau einem Geraet. Wer
   * ein Geraet anlegte und das Handbuch abfotografierte, sah die
   * Seiten auf dem zweiten Geraet zwar in der Liste (die Daten
   * gehen von selbst), bekam beim Antippen aber "Die Datei zu
   * diesem Beleg ist nicht auffindbar".
   *
   * Scheitert es, bleibt es still: Der Beleg liegt lokal, und der
   * naechste Abgleich nimmt ihn mit. Eine rote Meldung waere hier
   * falsch - gespeichert ist er ja.
   */
  function sofortHinauf(dokument) {
    if (!window.App.belegHochladen || !dokument) return Promise.resolve(null);
    return window.App.belegHochladen(dokument).then(function (r) {
      /* Bei dieser Gelegenheit mitnehmen, was beim letzten Mal
         liegen geblieben ist. Kein eigener Anlass, kein längerer
         Start - nur das, was ohnehin gerade läuft, nutzt die
         bestehende Verbindung. */
      if (!window.App.offeneNachholen) return r;
      return window.App.offeneNachholen().then(function () { return r; },
        function () { return r; });
    }).catch(function () { return null; });
  }

  function bildAufnehmen(datei) {
    if (!datei) return;
    var belege = window.App.zustand.belege;
    if (!belege) {
      bildMeldung = { art: 'fehler', text: 'Der Speicher steht nicht zur Verfügung.' };
      zeichnen(); return;
    }
    if (window.Bild && !window.Bild.istBild(datei.type)) {
      bildMeldung = { art: 'fehler', text: 'Das ist kein Bild.' };
      zeichnen(); return;
    }

    var altId = geraet.bildId;
    bildMeldung = null;

    var lb2 = lb();
    var m2 = lb2 ? lb2.an('bild') : null;
    function fertig() { if (lb2 && m2) { lb2.aus(m2); m2 = null; } }

    /* Erst zuschneiden, dann ablegen.
       -------------------------------------------------------
       Der Zuschnitt liefert ein Quadrat fester Größe - damit
       zeigt die Liste denselben Ausschnitt wie die Akte, und der
       Mensch hat ihn selbst bestimmt. Bricht er ab oder kann der
       Browser das Bild nicht lesen, kommt null zurück; dann wird
       wie bisher nur verkleinert. Ein Abbruch im Zuschnitt soll
       nicht heißen, dass gar kein Bild geht. */
    var vorbereitet = window.Zuschnitt
      ? window.Zuschnitt.erzeuge({}).oeffnen(datei).then(function (blob) {
          if (!blob) return null;
          var name = String(datei.name || 'bild')
            .replace(/\.[a-z0-9]+$/i, '') + '.jpg';
          return { datei: blob, name: name, mime: 'image/jpeg',
            groesse: blob.size, verkleinert: true, vorher: datei.size };
        })
      : Promise.resolve(null);

    vorbereitet.then(function (zugeschnitten) {
      if (zugeschnitten) return zugeschnitten;
      return window.Bild
        ? window.Bild.verkleinern(datei, { maxKante: 1280 })
        : { datei: datei, name: datei.name, mime: datei.type,
            groesse: datei.size, verkleinert: false };
    }).then(function (fassung) {
      /* Jetzt erst "wird gespeichert": Solange das
         Zuschnittfenster offen stand, wartete niemand - da wurde
         gearbeitet. Der Hinweis gehört an die Stelle, an der die
         Seite wirklich nichts tun kann. */
      bildLauf = true;
      zeichnen();

      var id = 'dok_' + Date.now();
      return belege.ablegen(id, fassung.datei || datei, {
        dateiname: fassung.name, mime: fassung.mime, groesseBytes: fassung.groesse
      }).then(function (r) {
        if (!r.erfolg) throw new Error(r.fehler || 'Bild nicht gespeichert.');

        var d = window.Geraetebild.dokument(id, datei, fassung);
        d.bezug = { art: 'geraet', id: geraet.id };
        d.erstellt = stichtagStand;

        /* Das alte Bild geht, sobald das neue steht - nicht vorher.
           Scheitert das Speichern, soll das bisherige noch da sein. */
        geraet.dokumente = (geraet.dokumente || [])
          .filter(function (x) { return x.id !== altId; })
          .concat([d]);
        geraet.bildId = id;

        bildLauf = false;
        bildMeldung = { art: 'erfolg', text: 'Bild übernommen.' +
          (fassung.verkleinert && window.Bild
            ? ' Verkleinert: ' + window.Bild.ersparnisText(fassung) + '.' : '') };
        return Promise.resolve(sichern()).then(function () {
          if (altId) altesBildWeg(altId);
          return sofortHinauf(d);
        });
      });
    }).catch(function (f) {
      bildLauf = false;
      bildMeldung = { art: 'fehler', text: 'Bild nicht übernommen: ' + (f && f.message) };
      zeichnen();
    }).then(fertig, fertig);
  }

  /** Blob und Adresse des ersetzten Bildes wegräumen. */
  function altesBildWeg(id) {
    var st = bildStelle();
    if (st) st.vergessen(id);
    var belege = window.App.zustand.belege;
    if (belege && belege.entfernen) {
      Promise.resolve(belege.entfernen(id)).catch(function () { /* egal */ });
    }
    /* In Drive räumt der Belegabgleich auf: Die Datei steht nicht
       mehr in `dokumente` und gilt dort als verwaist. */
    if (window.App.belegeAufraeumen) {
      Promise.resolve(window.App.belegeAufraeumen()).catch(function () { /* egal */ });
    }
  }

  function bildEntfernen() {
    var alt = geraet.bildId;
    if (!alt) return;
    geraet.dokumente = (geraet.dokumente || [])
      .filter(function (x) { return x.id !== alt; });
    geraet.bildId = null;
    bildMeldung = null;
    Promise.resolve(sichern()).then(function () { altesBildWeg(alt); });
  }

  function schildKopf() {
    var gefragt = loeschFrage && loeschFrage.art === 'geraet' && loeschFrage.id === geraet.id;
    var inhalt = geraetInhalt(geraet);

    return '<div class="schildkopf' + (gefragt ? ' gefragt' : '') + '">' +
      '<h1>' + direkt('name', geraet.name) + '</h1>' +
      (gefragt
        ? '<span class="wegfrage">' +
          '<button type="button" class="wegknopf ja" data-loeschen-ja="1">Ja, löschen</button>' +
          '<button type="button" class="wegknopf zurueck" data-loeschen-nein="1">Abbrechen</button>' +
          '</span>'
        : '<button type="button" class="wegknopf" data-loeschen-frage="geraet" ' +
          'data-id="' + esc(geraet.id) + '">löschen</button>') +
      '</div>' +
      (gefragt && inhalt.length
        ? '<p class="wegwarnung">Mit dem Gerät verschwinden: ' + esc(inhalt.join(', ')) + '.</p>'
        : '') +
      (gefragt ? driveWarnung() : '');
  }

  function schild() {
    var i = geraet.identitaet;
    var nummern = nummernAusGeraet(geraet);
    var schema = HS.schemaFuer(i.hersteller);

    var wertNach = {};
    var beschriftungNach = {};
    nummern.forEach(function (n) {
      if (!n || !n.art) return;
      wertNach[n.art] = n.wert || '';
      if (n.beschriftung) beschriftungNach[n.art] = n.beschriftung;
    });

    /* Jeder Wert ist anklickbar, genau wie in der einfachen Ansicht.
       Ein eigener Bearbeiten-Modus wäre ein zweiter Weg zum selben
       Ziel – und zwei Wege laufen irgendwann auseinander. */
    function paar(label, schluessel, anzeige, weit) {
      return '<div class="paar' + (weit ? ' weit' : '') + '">' +
             '<dt>' + esc(label) + '</dt>' +
             '<dd>' + direkt(schluessel, anzeige) + '</dd></div>';
    }

    var zeilen = paar('Hersteller', 'hersteller', i.hersteller) +
                 paar('Modell', 'modell', i.modell) +
                 paar('Kategorie', 'kategorie', INLINE.kategorie.anzeige()) +
                 paar('Status', 'status', INLINE.status.anzeige());

    /* Zuerst die Nummern in der Reihenfolge des Herstellerschemas … */
    schema.nummern.forEach(function (feld) {
      if (feld.rolle === 'variante') return;   // steckt in der Modellnummer
      if (feld.art === 'modell') return;       // steht schon als eigene Zeile
      var wert = wertNach[feld.art];
      /* Auch ohne Wert: Die Zeile ist der einzige Weg, die Nummer
         nachzutragen. Wurde sie ausgeblendet, gab es für ein
         gespeichertes Gerät nichts zum Antippen – das volle
         Formular mit den Nummernfeldern gibt es nur beim Anlegen. */
      zeilen += paar(feld.label, 'nummer:' + feld.art, wert, String(wert || '').length > 14);
    });

    /* … danach alles, was das Schema nicht kennt. */
    nummern.forEach(function (n) {
      if (!n || !n.wert) return;
      var imSchema = schema.nummern.some(function (f) { return f.art === n.art; });
      if (imSchema) return;
      zeilen += paar(n.beschriftung || HS.labelFuer(i.hersteller, n.art),
                     'nummer:' + n.art, n.wert, true);
    });

    zeilen += paar('Gekauft als', 'kaufart', INLINE.kaufart.anzeige()) +
              paar('Gekauft am', 'kaufdatum',
                   F.istGueltigesDatum(geraet.kauf.datum) ? deDatum(geraet.kauf.datum) : '') +
              paar('Verkäufer', 'verkaeufer', geraet.kauf.verkaeufer, true) +
              paar('Preis', 'preis', geraet.kauf.preisCent
                   ? (geraet.kauf.preisCent / 100).toFixed(2).replace('.', ',') + ' €' : '') +
              paar('Notiz', 'notiz', geraet.notiz, true);

    var hinweise = HS.pruefeNummern(i.hersteller, nummern, i)
      .filter(function (h) { return h.schwere !== 'unpassend'; })
      .map(function (h) { return '<li class="' + esc(h.schwere) + '">' + esc(h.text) + '</li>'; })
      .join('');

    return '<div class="schildScan">' +
      schildKopf() +
      bildBlock() +
      '<p class="ort">' + direkt('standort', geraet.standort) + '</p>' +
      '<dl class="paare">' + zeilen + '</dl>' +
      (inlineMeldung
        ? '<p class="meldung ' + esc(inlineMeldung.art) + '">' + esc(inlineMeldung.text) + '</p>'
        : '<p class="tipphinweis">Auf einen Wert tippen, um ihn zu ändern.</p>') +
      (hinweise ? '<ul class="schildhinweise">' + hinweise + '</ul>' : '') +
      '</div>';
  }

  /**
   * Die beiden Scan-Kästchen am gespeicherten Gerät.
   *
   * Dasselbe Lesen wie beim Anlegen, nur nachträglich: Wer ein Gerät
   * von Hand erfasst hat und später das Schild oder die Rechnung
   * findet, soll die Lücken nicht abtippen müssen. Gelesene Werte
   * ersetzen, was dasteht; darunter steht, was sie ersetzt haben.
   *
   * Sie standen bis zum 26.12.2026 oben am Schild und sahen dort
   * aus wie eine zweite Art, einen Beleg anzuhängen - das kann
   * man unter Dokumente ja auch. Der Unterschied ist aber ein
   * anderer: Unter Dokumente wird eine Datei *angehängt*, hier
   * wird sie *gelesen* und füllt Felder. Darum stehen sie jetzt
   * im Reiter Dokumente, wo man sie sucht, und nicht mehr
   * daneben.
   */
  function nachtragKaesten() {
    if (!kiDa) return '';
    /* Einmal gesagt genügt, zwei Kästen nebeneinander wären zwei
       Schilder an derselben Tür. */
    if (proFehlt() && !scan && !schildScan) {
      return '<div class="nachtrag">' +
        '<h3 class="ablaufkopf">Angaben vom Foto ergänzen</h3>' +
        proHinweis('Das Auslesen von Rechnung und Typenschild') + '</div>';
    }
    return '<div class="nachtrag">' +
      '<h3 class="ablaufkopf">Angaben vom Foto ergänzen</h3>' +
      '<div class="nachtragzeile">' + schildBlock() + scanBlock() + '</div></div>';
  }

  /**
   * Legt die gesetzliche Gewährleistung an, sobald das Kaufdatum
   * dasteht – nicht nur in der Sekunde des Anlegens.
   *
   * Vorher entstand sie ausschließlich beim Speichern eines neuen
   * Geräts und nur, wenn das Datum zu genau diesem Zeitpunkt gültig
   * war. Wer es eine Minute später nachtrug – von Hand oder per
   * Rechnungsscan –, bekam nie einen Anspruch, obwohl alle Angaben
   * dastanden. Und es sagte ihm niemand.
   *
   * Zweimal darf sie nicht entstehen. Dagegen stehen zwei Riegel:
   * ein vorhandener Anspruch dieser Art, und `kauf.anspruchAngelegt`
   * für den Fall, dass jemand ihn bewusst gelöscht hat. Ohne den
   * zweiten käme er beim nächsten Speichern ungefragt zurück.
   *
   * Gibt zurück, ob gerade einer entstanden ist – der Mensch soll
   * erfahren, dass sich etwas in seinen Daten geändert hat.
   */
  function anspruchNachziehen(g, belegId) {
    if (!g || !g.kauf) return false;
    if (g.kauf.anspruchAngelegt) return false;

    var schonDa = (g.ansprueche || []).some(function (a) {
      return a && a.art === 'gewaehrleistung_kauf';
    });
    if (schonDa) {
      /* Beim ersten Speichern eines Geräts aus der Zeit davor den
         Riegel setzen, damit hier nie ein zweiter entsteht. */
      g.kauf.anspruchAngelegt = true;
      return false;
    }

    var v = F.kaufartVorschlag(g.kauf.art);
    if (!(v.monate > 0) || !F.istGueltigesDatum(g.kauf.datum)) return false;

    g.ansprueche = (g.ansprueche || []).concat([{
      id: 'ans_' + Date.now(),
      art: 'gewaehrleistung_kauf',
      bezug: 'geraet',
      bauteil: '',
      gegenueber: { rolle: 'verkaeufer', name: g.kauf.verkaeufer || '' },
      beginn: g.kauf.datum,
      beginnKey: 'uebergabe',
      beginnBezeichnung: 'Übergabe',
      dauerMonate: v.monate,
      endeManuell: null,
      grundlage: v.grundlage,
      verlaengerungen: [],
      belegDokumentId: belegId || g.kauf.belegDokumentId || null,
      aktiv: true
    }]);
    g.kauf.anspruchAngelegt = true;
    return true;
  }

  /**
   * Wer für eine Rolle zuständig ist, steht meist schon am Gerät.
   *
   * Den Namen abzutippen, der zwei Zeilen höher in der Akte steht,
   * ist Arbeit ohne Ertrag – und die häufigste Ursache der Meldung,
   * dass er fehle.
   */
  function nameFuerRolle(rolle) {
    if (rolle === 'verkaeufer') return (geraet.kauf && geraet.kauf.verkaeufer) || '';
    if (rolle === 'hersteller') return (geraet.identitaet && geraet.identitaet.hersteller) || '';
    return '';
  }

  function leererAnspruch() {
    return {
      id: 'ans_' + Date.now(), art: 'herstellergarantie', bezug: 'geraet', bauteil: '',
      gegenueber: { rolle: 'hersteller', name: nameFuerRolle('hersteller') },
      beginn: geraet.kauf ? geraet.kauf.datum : '', beginnKey: 'uebergabe',
      beginnBezeichnung: 'Übergabe', dauerMonate: 24, endeManuell: null,
      grundlage: '', verlaengerungen: [], belegDokumentId: null, aktiv: true
    };
  }

  function anspruchFormular(a) {
    var neu = bearbeiteAnspruch === 'neu';
    var auskunft = null;
    try { auskunft = F.berechneAnspruchEnde(a); } catch (e) { /* noch unvollständig */ }

    return '<div class="zeile bearbeiten"><h3>' + (neu ? 'Neuer Anspruch' : 'Anspruch bearbeiten') + '</h3>' +
      '<div class="felder">' +
        feldWahl('an_art', 'Art', a.art, [
          ['gewaehrleistung_kauf', 'Gewährleistung aus dem Kauf'],
          ['gewaehrleistung_werk', 'Gewährleistung auf die Reparatur'],
          ['herstellergarantie', 'Herstellergarantie'],
          ['garantieverlaengerung', 'Garantieverlängerung']]) +
        feldWahl('an_rolle', 'Ansprechpartner', a.gegenueber.rolle, [
          ['verkaeufer', 'Verkäufer'], ['hersteller', 'Hersteller'], ['werkstatt', 'Werkstatt'],
          ['garantiegeber', 'Garantiegeber']]) +
        feldText('an_name', 'Name des Ansprechpartners', a.gegenueber.name, 'Firma') +
        feldWahl('an_bezug', 'Gilt für', a.bezug, [
          ['geraet', 'das gesamte Gerät'], ['bauteil', 'nur ein Bauteil']]) +
        feldText('an_bauteil', 'Bauteil', a.bauteil, 'nur bei Bauteil nötig') +
        feldWahl('an_beginnkey', 'Fristbeginn durch', a.beginnKey || 'uebergabe', [
          ['uebergabe', 'Übergabe'], ['abnahme', 'Abnahme der Reparatur'],
          ['einbau', 'Einbau'], ['unbekannt', 'unbekannt']]) +
        feldDatum('an_beginn', 'Beginn', a.beginn) +
        feldZahl('an_dauer', 'Grundfrist in Monaten', a.dauerMonate, 0) +
        feldDatum('an_manuell', 'Ende von Hand (optional)', a.endeManuell) +
        feldText('an_grundlage', 'Grundlage', a.grundlage, 'z. B. Gesetzliche Gewährleistung') +
      '</div>' +
      '<label class="schalter"><input type="checkbox" id="an_aktiv"' +
        (a.aktiv !== false ? ' checked' : '') + '> aktiv</label>' +
      (a.verlaengerungen && a.verlaengerungen.length
        ? '<p class="zusatz">' + a.verlaengerungen.length + ' Verlängerung' +
          (a.verlaengerungen.length > 1 ? 'en' : '') + ' bleibt erhalten.</p>'
        : '') +
      '<p class="vorschau-zeile">Ende: <b id="an_vorschau">' +
        (auskunft ? deDatum(auskunft.ende) : '—') + '</b></p>' +
      '<button type="button" class="knopf" data-an-speichern="1">Speichern</button> ' +
      '<button type="button" class="knopf zart" data-an-abbrechen="1">Abbrechen</button></div>';
  }

  /** Baut aus den Formularfeldern einen Anspruch. Reine Lesefunktion. */
  function anspruchAusFeldern(vorlage) {
    var manuell = wertVon('an_manuell');
    return {
      id: vorlage.id,
      art: wertVon('an_art'),
      bezug: wertVon('an_bezug'),
      bauteil: wertVon('an_bauteil'),
      gegenueber: { rolle: wertVon('an_rolle'), name: wertVon('an_name') },
      beginn: wertVon('an_beginn'),
      beginnKey: wertVon('an_beginnkey'),
      beginnBezeichnung: {
        uebergabe: 'Übergabe', abnahme: 'Abnahme der Reparatur',
        einbau: 'Einbau', unbekannt: 'Übergabe bzw. Abnahme'
      }[wertVon('an_beginnkey')] || 'Übergabe',
      dauerMonate: parseInt(wertVon('an_dauer'), 10),
      endeManuell: F.istGueltigesDatum(manuell) ? manuell : null,
      grundlage: wertVon('an_grundlage'),
      verlaengerungen: vorlage.verlaengerungen || [],
      belegDokumentId: vorlage.belegDokumentId || null,
      aktiv: hakenVon('an_aktiv')
    };
  }

  function anspruchPruefen(a) {
    var fehler = [];
    if (!F.istGueltigesDatum(a.beginn)) fehler.push('Ohne gültiges Beginndatum lässt sich keine Frist rechnen.');
    if (!Number.isInteger(a.dauerMonate) || a.dauerMonate < 0) fehler.push('Die Grundfrist muss eine Zahl ab 0 sein.');
    if (a.bezug === 'bauteil' && !String(a.bauteil).trim()) fehler.push('Bei einem Bauteilanspruch fehlt die Bezeichnung des Bauteils.');
    /* Das Feld beim Namen nennen: "Ansprechpartner" heißt die
       Auswahl darüber, und die ist immer gefüllt. Wer die Meldung
       las, sah ein ausgefülltes Feld und suchte vergeblich. */
    if (!String(a.gegenueber.name).trim()) {
      fehler.push('Der Name des Ansprechpartners fehlt – ohne ihn weiß ' +
        'niemand, an wen man sich wenden soll.');
    }
    return fehler;
  }

  function anspruchSpeichern() {
    var neu = bearbeiteAnspruch === 'neu';
    var vorlage = neu ? leererAnspruch()
      : (geraet.ansprueche || []).filter(function (x) { return x.id === bearbeiteAnspruch; })[0];
    if (!vorlage) { bearbeiteAnspruch = null; zeichnen(); return; }

    var a = anspruchAusFeldern(vorlage);
    var fehler = anspruchPruefen(a);
    if (fehler.length) {
      anspruchEntwurf = a;
      anspruchMeldung = { art: 'fehler', text: fehler.join(' ') };
      zeichnen(); return;
    }

    geraet.ansprueche = neu
      ? (geraet.ansprueche || []).concat([a])
      : (geraet.ansprueche || []).map(function (x) { return x.id === a.id ? a : x; });

    bearbeiteAnspruch = null;
    anspruchEntwurf = null;
    anspruchMeldung = { art: 'erfolg',
      text: (neu ? 'Anspruch angelegt' : 'Anspruch geändert') +
            ', läuft bis ' + deDatum(F.berechneAnspruchEnde(a).ende) + '.' };
    sichern();
  }

  function anspruchZeile(a, stichtag) {
    if (bearbeiteAnspruch === a.id) return anspruchFormular(anspruchEntwurf || a);
    var auskunft;
    try {
      auskunft = F.anspruchsAuskunft(a, stichtag, 30,
        geraet.kauf ? geraet.kauf.art : null);
    } catch (e) {
      return '<div class="zeile"><h3>' + esc(a.bauteil || 'Anspruch') + '</h3>' +
             '<p class="gegen">Frist nicht berechenbar: ' + esc(e.message) + '</p></div>';
    }

    var kette = auskunft.herleitung.map(function (h) {
      return '<li><span class="wert">' + deDatum(h.ergebnis) + '</span>' +
             esc(h.schritt) + hinweisKnopf(h.key) + '</li>';
    }).join('');

    var worauf = a.bezug === 'bauteil'
      ? 'Gilt nur für: ' + esc(a.bauteil)
      : 'Gilt für das gesamte Gerät';

    return '<div class="zeile ' + auskunft.status + '">' +
      '<h3>' + esc(ARTTEXT[a.art] || a.art) + '</h3>' +
      '<p class="gegen">' + esc(ROLLENSATZ[a.gegenueber.rolle] || 'Ansprechpartner unbekannt') +
        ': <b>' + esc(a.gegenueber.name) + '</b><br>' + worauf + '</p>' +
      '<div class="fristzeile">' +
        '<span class="datum">' + deDatum(auskunft.ende) + '</span>' +
        '<span class="rest ' + auskunft.status + '">' + esc(restText(auskunft.status, auskunft.restTage)) + '</span>' +
      '</div>' +
      beweislastZeile(auskunft.beweislast) +
      '<details><summary>Wie kommt dieses Datum zustande?</summary>' +
        '<ul class="kette">' + kette + '</ul>' +
        '<p class="grundlage">' + esc(auskunft.grundlage) + '. ' + esc(auskunft.hinweis) + '</p>' +
      '</details>' +
      '<div class="zeilenknoepfe">' +
        '<button type="button" class="knopf zart" data-an-bearbeiten="' + esc(a.id) + '">bearbeiten</button> ' +
        loeschKnoepfe('anspruch', a.id) +
        ((loeschFrage && loeschFrage.art === 'anspruch' && loeschFrage.id === a.id &&
          a.verlaengerungen && a.verlaengerungen.length)
          ? '<div class="warnung">Enthält ' + a.verlaengerungen.length +
            ' Verlängerung' + (a.verlaengerungen.length > 1 ? 'en' : '') +
            ' aus Reparaturen. Die Begründung geht mit verloren.</div>'
          : '') +
      '</div></div>';
  }

  /**
   * Der Tag, an dem die Beweislast kippt (§ 477 BGB).
   *
   * Für den Menschen oft wichtiger als das Fristende: Davor muss der
   * Verkäufer beweisen, dass das Gerät in Ordnung war, danach muss
   * er selbst beweisen, dass es das nicht war. Ein Defekt am Tag
   * davor und einer am Tag danach führen zu ganz verschiedenen
   * Gesprächen – also gehört das Datum dorthin, wo er hinsieht,
   * bevor er zum Händler geht, und nicht in eine Fußnote.
   *
   * Nach Ablauf der Frist bleibt es stehen, aber ohne Dringlichkeit:
   * Dann gibt es keinen Anspruch mehr, über den zu streiten wäre.
   */
  function beweislastZeile(lage) {
    if (!lage) return '';
    if (lage.gegenstandslos) return '';

    var text = lage.vorbei
      ? 'Seit ' + deDatum(lage.grenze) + ' musst du beweisen, dass der ' +
        'Mangel schon bei der Übergabe vorlag.'
      : 'Bis ' + deDatum(lage.grenze) + ' muss der Verkäufer beweisen, dass ' +
        'das Gerät in Ordnung war – danach musst du es.';

    return '<p class="beweislast' + (lage.vorbei ? ' vorbei' : '') + '">' +
      esc(text) + ' <span class="fundstelle">' + esc(lage.fundstelle) + '</span></p>';
  }

  function historie() {
    var punkte = [];
    punkte.push({
      wann: geraet.kauf.datum,
      was: 'Gekauft bei ' + geraet.kauf.verkaeufer,
      detail: (geraet.kauf.preisCent / 100).toFixed(2).replace('.', ',') + ' € · Vertrag vom ' + deDatum(geraet.kauf.vertragsDatum),
      art: 'kauf'
    });
    geraet.stoerungen.forEach(function (s) {
      punkte.push({ wann: s.gemeldet, was: 'Störung gemeldet', detail: s.symptom,
                    art: 'stoerung', stoerungId: s.id });
      if (s.auftrag && s.auftrag.abnahmeDatum) {
        var teile = (s.auftrag.getauschteTeile || []).map(function (t) { return t.bezeichnung; }).join(', ');
        punkte.push({
          wann: s.auftrag.abnahmeDatum,
          was: 'Reparatur abgenommen',
          detail: s.auftrag.firma + ' · getauscht: ' + (teile || 'nichts vermerkt'),
          art: 'abnahme'
        });
      }
    });
    punkte.sort(function (a, b) { return a.wann < b.wann ? -1 : 1; });

    return '<ul class="verlauf">' + punkte.map(function (p) {
      var haengt = p.stoerungId ? abhaengigeAnsprueche(p.stoerungId) : [];
      var warnung = (loeschFrage && loeschFrage.art === 'stoerung' && loeschFrage.id === p.stoerungId && haengt.length)
        ? '<div class="warnung">Daran hängt: ' + esc(haengt.join(', ')) +
          '. Das bleibt bestehen und muss bei Bedarf von Hand entfernt werden.</div>'
        : '';

      return '<li class="' + esc(p.art || '') + '"><div class="wann">' + deDatum(p.wann) + '</div>' +
             '<div class="was">' + esc(p.was) + '</div>' +
             '<div class="detail">' + esc(p.detail) + '</div>' + warnung +
             (p.stoerungId
               ? '<div class="zeilenknoepfe">' + loeschKnoepfe('stoerung', p.stoerungId) + '</div>'
               : '') + '</li>';
    }).join('') + '</ul>';
  }

  /* Meldungen je Aufgabe, überleben nur bis zum nächsten Vorgang. */
  var meldungen = {};

  /* Welcher Reiter in der vollen Ansicht offen ist. Überlebt das
     Neuzeichnen, sonst spränge die Seite bei jeder Eingabe zurück
     auf den ersten.

     Vorher waren es aufklappbare Blöcke, mehrere gleichzeitig
     offen. Nebeneinander ist es dasselbe wie in der einfachen
     Ansicht: Man sieht auf einen Blick, was es gibt, und der
     Bildschirm wird nicht länger als das Fenster. */
  /* Welches Feld der Funktionsleiste offen steht. Dokumente:
     Rechnung, Handbuch und Garantiekarte sind das, wofür die
     Akte am häufigsten aufgeschlagen wird. Was abläuft, steht
     ohnehin oben in der Lagezeile - dafür muss der Schutz nicht
     offen stehen. */
  var vollReiter = 'dokumente';
  /* Ob gerade gewechselt wurde - entscheidet über die Bewegung. */
  var feldGewechselt = false;

  /* Eine laufende Serie: mehrere Seiten, die zusammengehören.
     ---------------------------------------------------------
     Ein Handbuch passt selten auf ein Foto. Bisher war jede
     Aufnahme ein eigener Eintrag, und nach dem Speichern war das
     Formular zu: Wer vier Seiten brauchte, ging viermal
     denselben Weg und hatte danach vier lose "Handbuch"-Zeilen,
     ohne Reihenfolge. */
  var belegSerie = null;   // { id, typ, titel, naechste }
  /* Welche Serien in der Liste aufgeklappt sind. */
  var serienOffen = {};

  /* Das offene Bild: { adresse, titel, steuerung }. */
  var schau = null;

  /**
   * Ein aufklappbarer Abschnitt. Das Abzeichen in der Kopfzeile soll
   * die Frage beantworten, ob sich das Aufklappen lohnt.
   */
  /**
   * Das Datum, gegen das die Fristen gerechnet werden.
   *
   * Es stand oben neben einem Suchfeld, mit dem es nichts zu tun
   * hat, unter der Zeile "Stichtag frei wählbar, um Fristen zu
   * prüfen" – die sagt, was man darf, aber nicht, was passiert.
   * Jetzt steht es in dem Block, dessen Zahlen sich ändern, wenn
   * man daran dreht.
   */
  function stichtagZeile() {
    return '<p class="stichtagzeile">' +
      '<label for="stichtag">Fristen prüfen zum</label> ' +
      '<input type="date" id="stichtag" value="' + esc(stichtagStand) + '">' +
      (stichtagStand !== heute()
        ? ' <button type="button" class="verweis" id="stichtagHeute">auf heute zurück</button>'
        : '') +
      '</p>';
  }

  /**
   * Ein Abschnitt der vollen Ansicht, als Reiterteil.
   *
   * Das Abzeichen beantwortete früher die Frage, ob sich das
   * Aufklappen lohnt. Jetzt steht es im Reiter selbst und
   * beantwortet dieselbe Frage, bevor man hinklickt.
   */
  function teil(schluessel, titel, abzeichen, inhalt, dringend) {
    return { schl: schluessel, name: titel, abzeichen: abzeichen || '',
      dringend: !!dringend, inhalt: inhalt };
  }

  function findeAufgabe(id) {
    for (var i = 0; i < geraet.aufgaben.length; i++) {
      if (geraet.aufgaben[i].id === id) return geraet.aufgaben[i];
    }
    return null;
  }

  /**
   * Trägt eine Erledigung ein. Prüft vorher, statt stillschweigend
   * etwas zu speichern, das die Berechnung später ignoriert.
   */
  function erledigungEintragen(aufgabeId, datum) {
    var auf = findeAufgabe(aufgabeId);
    if (!auf) return;

    if (!F.istGueltigesDatum(datum)) {
      meldungen[aufgabeId] = { art: 'fehler', text: 'Kein gültiges Datum.' };
      zeichnen(); return;
    }
    if (datum > stichtagStand) {
      meldungen[aufgabeId] = { art: 'fehler',
        text: 'Das Datum liegt nach dem Stichtag und würde bei der Berechnung übergangen.' };
      zeichnen(); return;
    }
    var doppelt = (auf.erledigungen || []).some(function (e) { return e.datum === datum; });
    if (doppelt) {
      meldungen[aufgabeId] = { art: 'fehler', text: 'Für diesen Tag ist bereits eine Erledigung eingetragen.' };
      zeichnen(); return;
    }

    var eintrag = {
      id: 'erl_' + Date.now(),
      datum: datum,
      ausfuehrender: 'selbst',
      firma: '',
      kostenCent: 0,
      ergebnis: 'ok',
      notiz: '',
      dokumentIds: [],
      neu: true                      // nur zur Kennzeichnung im Prototyp
    };
    auf.erledigungen = (auf.erledigungen || []).concat([eintrag]);
    auf.geaendert = new Date().toISOString();

    meldungen[aufgabeId] = { art: 'erfolg', text: 'Eingetragen für den ' + deDatum(datum) + '.', erlId: eintrag.id };
    sichern();
  }

  function erledigungEntfernen(aufgabeId, erlId) {
    var auf = findeAufgabe(aufgabeId);
    if (!auf) return;
    auf.erledigungen = (auf.erledigungen || []).filter(function (e) { return e.id !== erlId; });
    auf.geaendert = new Date().toISOString();
    meldungen[aufgabeId] = { art: 'hinweis', text: 'Eintrag wieder entfernt.' };
    sichern();
  }

  function leereAufgabe() {
    return {
      id: 'auf_' + Date.now(), titel: '', quelle: 'eigen', aktiv: true,
      intervallBasis: 'erledigung', intervallWert: 12, intervallEinheit: 'monate',
      ankerDatum: stichtagStand, vorlaufTage: 14, erledigungen: []
    };
  }

  function aufgabeFormular(auf) {
    var neu = bearbeiteAufgabe === 'neu';
    var f = F.naechsteFaelligkeit(auf, stichtagStand);

    return '<li class="bearbeiten"><span><h3>' + (neu ? 'Neue Aufgabe' : 'Aufgabe bearbeiten') + '</h3>' +
      '<div class="felder">' +
        '<label class="feld weit"><span>Titel</span><input type="text" id="au_titel" value="' +
          esc(auf.titel) + '" placeholder="z. B. Filter wechseln"></label>' +
        feldZahl('au_wert', 'Alle', auf.intervallWert, 1) +
        feldWahl('au_einheit', 'Einheit', auf.intervallEinheit, [
          ['tage', 'Tage'], ['monate', 'Monate'], ['jahre', 'Jahre']]) +
        feldWahl('au_basis', 'Rhythmus', auf.intervallBasis || 'erledigung', [
          ['erledigung', 'ab der letzten Erledigung'], ['plan', 'fester Plan ab Ankerdatum']]) +
        feldDatum('au_anker', 'Ankerdatum', auf.ankerDatum) +
        feldZahl('au_vorlauf', 'Vorwarnung in Tagen', auf.vorlaufTage, 0) +
      '</div>' +
      '<label class="schalter"><input type="checkbox" id="au_aktiv"' +
        (auf.aktiv !== false ? ' checked' : '') + '> aktiv</label>' +
      (auf.erledigungen && auf.erledigungen.length
        ? '<p class="zusatz">' + auf.erledigungen.length + ' Erledigung' +
          (auf.erledigungen.length > 1 ? 'en' : '') + ' bleibt erhalten.</p>'
        : '') +
      '<p class="vorschau-zeile">Nächste Fälligkeit: <b id="au_vorschau">' +
        (f && f.faellig ? deDatum(f.faellig) : '—') + '</b></p>' +
      '<button type="button" class="knopf" data-au-speichern="1">Speichern</button> ' +
      '<button type="button" class="knopf zart" data-au-abbrechen="1">Abbrechen</button>' +
      '</span></li>';
  }

  function aufgabeAusFeldern(vorlage) {
    return {
      id: vorlage.id,
      titel: wertVon('au_titel'),
      quelle: vorlage.quelle || 'eigen',
      aktiv: hakenVon('au_aktiv'),
      intervallBasis: wertVon('au_basis'),
      intervallWert: parseInt(wertVon('au_wert'), 10),
      intervallEinheit: wertVon('au_einheit'),
      ankerDatum: wertVon('au_anker'),
      vorlaufTage: parseInt(wertVon('au_vorlauf'), 10),
      erledigungen: vorlage.erledigungen || []
    };
  }

  function aufgabePruefen(auf) {
    var fehler = [];
    if (!String(auf.titel).trim()) fehler.push('Ohne Titel lässt sich die Aufgabe später nicht zuordnen.');
    if (!Number.isInteger(auf.intervallWert) || auf.intervallWert < 1) fehler.push('Das Intervall muss mindestens 1 sein.');
    if (!Number.isInteger(auf.vorlaufTage) || auf.vorlaufTage < 0) fehler.push('Die Vorwarnung muss eine Zahl ab 0 sein.');
    if (!F.istGueltigesDatum(auf.ankerDatum)) fehler.push('Das Ankerdatum fehlt oder ist ungültig.');
    return fehler;
  }

  function aufgabeSpeichern() {
    var neu = bearbeiteAufgabe === 'neu';
    var vorlage = neu ? leereAufgabe() : findeAufgabe(bearbeiteAufgabe);
    if (!vorlage) { bearbeiteAufgabe = null; zeichnen(); return; }

    var auf = aufgabeAusFeldern(vorlage);
    var fehler = aufgabePruefen(auf);
    if (fehler.length) {
      aufgabeMeldung = { art: 'fehler', text: fehler.join(' ') };
      zeichnen(); return;
    }

    geraet.aufgaben = neu
      ? (geraet.aufgaben || []).concat([auf])
      : (geraet.aufgaben || []).map(function (x) { return x.id === auf.id ? auf : x; });

    bearbeiteAufgabe = null;
    var f = F.naechsteFaelligkeit(auf, stichtagStand);
    aufgabeMeldung = { art: 'erfolg',
      text: (neu ? 'Aufgabe angelegt' : 'Aufgabe geändert') +
            (f && f.faellig ? ', nächste Fälligkeit ' + deDatum(f.faellig) + '.' : '.') };
    sichern();
  }

  /**
   * Ein leerer Abschnitt.
   *
   * "Kein Dokument enthält \u201e\u201c" stand bis heute an einem Gerät
   * ohne Dateien - der Satz war für die Suche gedacht und lief ins
   * Leere, wenn gar nicht gesucht wurde. Ein leerer Bildschirm ist
   * aber keine Fehlermeldung, sondern eine Einladung: Er sagt, was
   * hier hingehört und wie es hereinkommt.
   *
   * Die Zeichnung ist bewusst eine Linie ohne Fläche - sie soll
   * den Platz füllen, ohne sich wichtiger zu nehmen als der Satz
   * daneben.
   */
  function leerzustand(bild, satz, hinweis) {
    return '<div class="leerstelle">' +
      '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" ' +
        'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        (LEER_BILD[bild] || '') + '</svg>' +
      '<p class="leersatz">' + satz + '</p>' +
      (hinweis ? '<p class="leerzusatz">' + hinweis + '</p>' : '') +
      '</div>';
  }

  var LEER_BILD = {
    dokumente: '<path d="M14 6h12l8 8v28H14z"/><path d="M26 6v8h8"/>' +
      '<path d="M19 24h14M19 31h9"/>',
    wartung: '<circle cx="24" cy="24" r="13"/><path d="M24 16v8l6 4"/>',
    brennstoff: '<path d="M24 8c5 7 9 11 9 17a9 9 0 0 1-18 0c0-2.6 1.1-5 3-7.3' +
      '.5 1.9 1.6 3.2 3 3.7-.4-4.6.9-9.2 3-13.4z"/>'
  };

  function wartung(stichtag) {
    var eintraege = geraet.aufgaben.map(function (auf) {
      if (bearbeiteAufgabe === auf.id) return aufgabeFormular(auf);

      var f = F.naechsteFaelligkeit(auf, stichtag);
      if (!f) {
        /* Inaktive Aufgaben verschwanden bisher spurlos. */
        return '<li class="inaktiv"><span><span class="titel">' + esc(auf.titel) + '</span> ' +
          '<span class="modus">inaktiv</span>' +
          '<span class="zeilenknoepfe">' +
            '<button type="button" class="knopf zart" data-au-bearbeiten="' + esc(auf.id) + '">bearbeiten</button> ' +
            loeschKnoepfe('aufgabe', auf.id) + '</span></span>' +
          '<span class="wert"></span></li>';
      }

      var zukunftHinweis = f.ignorierteZukunft
        ? '<br><span class="warnung">' + f.ignorierteZukunft +
          ' Eintrag' + (f.ignorierteZukunft > 1 ? 'e liegen' : ' liegt') +
          ' nach dem Stichtag und bleibt unberücksichtigt</span>'
        : '';

      var meldung = meldungen[auf.id];
      var meldungHtml = meldung
        ? '<p class="meldung ' + esc(meldung.art) + '">' + esc(meldung.text) +
          (meldung.art === 'erfolg' && meldung.erlId
            ? ' <button type="button" class="knopf zart" data-rueckgaengig="' + esc(auf.id) +
              '" data-eintrag="' + esc(meldung.erlId) + '">rückgängig</button>'
            : '') + '</p>'
        : '';

      var erledigt = (auf.erledigungen || []).slice()
        .filter(function (x) { return F.istGueltigesDatum(x.datum); })
        .sort(function (a, b) { return a.datum < b.datum ? 1 : -1; });

      var erledigtListe = erledigt.length
        ? '<details class="erledigtliste"><summary>' + erledigt.length +
          ' Erledigung' + (erledigt.length > 1 ? 'en' : '') + '</summary><ul>' +
          erledigt.map(function (e) {
            return '<li>' + deDatum(e.datum) +
              (e.firma ? ' · ' + esc(e.firma) : '') +
              (e.kostenCent ? ' · ' + (e.kostenCent / 100).toFixed(2).replace('.', ',') + ' €' : '') +
              ' ' + loeschKnoepfe('erledigung', e.id, auf.id) + '</li>';
          }).join('') + '</ul></details>'
        : '';

      var knoepfe = '<span class="zeilenknoepfe">' +
        '<button type="button" class="knopf zart" data-au-bearbeiten="' + esc(auf.id) + '">bearbeiten</button> ' +
        loeschKnoepfe('aufgabe', auf.id) +
        ((loeschFrage && loeschFrage.art === 'aufgabe' && loeschFrage.id === auf.id &&
          auf.erledigungen && auf.erledigungen.length)
          ? '<div class="warnung">' + auf.erledigungen.length + ' Erledigung' +
            (auf.erledigungen.length > 1 ? 'en gehen' : ' geht') + ' mit verloren.</div>'
          : '') +
        '</span>';

      var bedienung =
        '<div class="tun">' + knoepfe + erledigtListe +
          '<button type="button" class="knopf" data-erledigt="' + esc(auf.id) + '">' +
            'Erledigt am ' + deDatum(stichtag) + '</button>' +
          '<details class="datumwahl"><summary>anderes Datum</summary>' +
            '<div class="datumzeile">' +
              '<input type="date" id="dat_' + esc(auf.id) + '" value="' + esc(stichtag) +
              '" max="' + esc(stichtag) + '" aria-label="Datum der Erledigung">' +
              '<button type="button" class="knopf zart" data-erledigt-feld="' + esc(auf.id) + '">Eintragen</button>' +
            '</div>' +
          '</details>' +
          meldungHtml +
        '</div>';

      if (f.fehler) {
        return '<li><span><span class="titel">' + esc(f.titel || auf.titel) + '</span>' + zukunftHinweis +
               bedienung + '</span>' +
               '<span class="wert abgelaufen">' + esc(f.fehler) + '</span></li>';
      }

      var rhythmus = f.intervallBasis === 'plan'
        ? '<span class="modus plan" title="Verspätete Erledigung verschiebt den Rhythmus nicht">fester Plan</span>'
        : '<span class="modus">ab Erledigung</span>';

      var basiszeile = '<span class="zusatz">' + esc(f.basisArt) + ': ' + deDatum(f.basis) + '</span>';
      if (f.intervallBasis === 'plan') {
        basiszeile += '<br><span class="zusatz">zuletzt erledigt: ' +
          (f.letzteErledigung ? deDatum(f.letzteErledigung) : 'noch nie') + '</span>';
      }

      return '<li><span><span class="titel">' + esc(f.titel) + '</span> ' + rhythmus + '<br>' +
             basiszeile +
             zukunftHinweis + bedienung + '</span>' +
             '<span class="wert ' + f.status + '">' +
             '<span class="zusatz">fällig</span><br>' + deDatum(f.faellig) + '<br>' +
             '<span class="zusatz">' + esc(restText(f.status, f.restTage)) + '</span></span></li>';
    }).join('');
    var meldung = aufgabeMeldung
      ? '<p class="meldung ' + esc(aufgabeMeldung.art) + '">' + esc(aufgabeMeldung.text) + '</p>'
      : '';

    return (eintraege || bearbeiteAufgabe === 'neu'
      ? '<ul class="liste">' + eintraege +
        (bearbeiteAufgabe === 'neu' ? aufgabeFormular(leereAufgabe()) : '') + '</ul>'
      : leerzustand('wartung', 'Für dieses Gerät steht nichts an.',
          'Filter wechseln, entkalken, warten lassen – was wiederkehrt, gehört hierher.')) +
      meldung +
      (bearbeiteAufgabe ? '' :
        '<button type="button" class="knopf zart" data-au-neu="1">Eigene Aufgabe anlegen</button>');
  }

  /* Alle durchsuchbaren Felder eines Geräts, inklusive der Nummern. */
  function suchfelder() {
    var i = geraet.identitaet || {};
    var felder = [geraet.name, geraet.standort, i.hersteller, i.modell, geraet.kauf.verkaeufer];
    nummernAusGeraet(geraet).forEach(function (n) {
      if (n && n.wert) { felder.push(n.wert); felder.push(n.beschriftung || ''); }
    });
    return felder;
  }

  /* Arten, bei denen eine zweite Seite der Normalfall ist. Ein
     Kassenbon ist es nicht, ein Handbuch fast immer. */
  var MEHRSEITIG = { handbuch: true, garantiebedingungen: true,
    uebergabeprotokoll: true, kostenvoranschlag: true };

  /* Ein Symbol je Art. Alle Zeilen sahen gleich aus: Wer den
     Kaufbeleg suchte, musste jeden Titel lesen, weil das Auge
     keinen Halt fand. Dünne Striche, eine Farbe - sie sollen den
     Blick führen, nicht um Aufmerksamkeit bitten. */
  var DOKBILD = {
    kaufbeleg: '<path d="M6 2h8l4 4v16H6z"/><path d="M14 2v4h4"/>' +
      '<path d="M9 12h6M9 16h4"/>',
    kostenvoranschlag: '<path d="M6 2h8l4 4v16H6z"/><path d="M14 2v4h4"/>' +
      '<path d="M9 12h6M9 16h4"/>',
    sonstiges: '<path d="M6 2h8l4 4v16H6z"/><path d="M14 2v4h4"/>',
    reparaturrechnung: '<path d="M14 6a4 4 0 00-5 5l-6 6 2 2 6-6a4 4 0 005-5' +
      'l-2 2-2-2 2-2z"/>',
    uebergabeprotokoll: '<path d="M4 13l5 5L20 7"/>',
    garantiebedingungen: '<path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z"/>',
    handbuch: '<path d="M4 4h7a2 2 0 012 2v14a2 2 0 00-2-2H4z"/>' +
      '<path d="M20 4h-7a2 2 0 00-2 2v14a2 2 0 012-2h7z"/>',
    typenschild: '<path d="M3 7h18v10H3z"/><path d="M7 11h4M7 14h8"/>',
    foto: '<path d="M3 8h4l2-3h6l2 3h4v12H3z"/><circle cx="12" cy="13" r="3.5"/>',
    bild: '<path d="M3 8h4l2-3h6l2 3h4v12H3z"/><circle cx="12" cy="13" r="3.5"/>'
  };

  function dokBild(typ) {
    var pfad = DOKBILD[typ] || DOKBILD.sonstiges;
    return '<svg class="dokbild" viewBox="0 0 24 24" fill="none" ' +
      'stroke="currentColor" stroke-width="1.6" stroke-linecap="round" ' +
      'stroke-linejoin="round" aria-hidden="true">' + pfad + '</svg>';
  }

  var DOKUMENTARTEN = [
    ['kaufbeleg', 'Kaufbeleg'],
    ['reparaturrechnung', 'Reparaturrechnung'],
    ['kostenvoranschlag', 'Kostenvoranschlag'],
    ['uebergabeprotokoll', 'Übergabeprotokoll'],
    ['garantiebedingungen', 'Garantiebedingungen'],
    ['handbuch', 'Handbuch'],
    ['typenschild', 'Typenschild'],
    ['foto', 'Foto'],
    ['sonstiges', 'Sonstiges']
  ];

  /**
   * Nimmt eine Seite auf: verkleinern, ablegen, eintragen, hinauf.
   *
   * Gibt ein Versprechen auf den Eintrag zurück (oder null, wenn
   * es schiefging). Das Verkleinern steht hier, weil ein Foto aus
   * der Kamera mehrere Megabyte hat.
   *
   * Eine Anleitung wird weniger stark verkleinert als ein
   * Kassenbon: Sie soll später lesbar sein, auch das
   * Kleingedruckte. 3000 Punkte lange Kante bei hoher Güte sind
   * etwa ein Megabyte - genug zum Lesen und wenig genug für den
   * Weg über die Brücke nach Drive.
   */
  function seiteAblegen(datei, titel, typ, datum) {
    var belege = window.App.zustand.belege;
    var id = 'dok_' + Date.now() + '_' + Math.floor(Math.random() * 1000);

    var lesbar = (typ === 'handbuch' || typ === 'garantiebedingungen');
    var ohne = { datei: datei, name: datei.name, mime: datei.type,
      groesse: datei.size, verkleinert: false };
    var vorbereiten = window.Bild
      ? window.Bild.verkleinern(datei, lesbar ? { maxKante: 3000, guete: 0.9 } : {})
      : Promise.resolve(ohne);

    return vorbereiten.then(function (fassung) {
      return belege.ablegen(id, fassung.datei || datei, {
        dateiname: fassung.name, mime: fassung.mime, groesseBytes: fassung.groesse
      }).then(function (r) {
        if (!r.erfolg) {
          belegMeldung = { art: 'fehler', text: r.fehler };
          return null;
        }

        var eintrag = {
          id: id,
          titel: String(titel).trim() || datei.name,
          typ: typ,
          dateiname: fassung.name,
          mime: fassung.mime,
          groesseBytes: fassung.groesse,
          driveFileId: null,
          ocrText: '',
          bezug: { art: 'geraet', id: geraet.id },
          erstellt: datum || stichtagStand
        };
        if (belegSerie) {
          eintrag.serie = belegSerie.id;
          eintrag.seite = belegSerie.naechste;
          eintrag.titel = belegSerie.titel;
          belegSerie.naechste += 1;
        }
        geraet.dokumente = (geraet.dokumente || []).concat([eintrag]);

        /* Dass verkleinert wurde, gehört gesagt: Der Mensch hat
           eine Datei ausgewählt und bekommt eine andere
           gespeichert. */
        var kleiner = fassung.verkleinert && window.Bild
          ? ' Bild verkleinert: ' + window.Bild.ersparnisText(fassung) + '.'
          : '';
        belegMeldung = { art: r.warnung ? 'hinweis' : 'erfolg',
          text: (r.warnung ? r.warnung + ' ' : '') +
            (eintrag.seite ? 'Seite ' + eintrag.seite + ' aufgenommen.' : 'Beleg aufgenommen.') +
            kleiner };

        return Promise.resolve(sichern())
          .then(function () { return sofortHinauf(eintrag); })
          .then(function () { return eintrag; });
      });
    });
  }

  /**
   * Der Knopf "Aufnehmen".
   *
   * Ein Handbuch passt selten auf ein Foto. Bis zum 27.12.2026
   * war jede Aufnahme ein eigener Eintrag, und nach dem Speichern
   * schloss sich das Formular: Wer vier Seiten brauchte, ging
   * viermal denselben Weg und hatte danach vier lose
   * "Handbuch"-Zeilen ohne Reihenfolge.
   *
   * Jetzt gilt: Mehrere gewählte Dateien werden nacheinander
   * abgelegt - nicht gleichzeitig, denn vier Fotos auf einmal zu
   * verkleinern und hochzuladen bringt ein älteres Telefon an den
   * Rand, und beim Scheitern wüsste niemand, welche Seite fehlt.
   * Bei den Arten, bei denen eine zweite Seite der Normalfall ist,
   * bleibt das Formular danach offen und zählt weiter.
   */
  function belegAufnehmen() {
    var feld = document.getElementById('bl_datei');
    var dateien = feld && feld.files ? [].slice.call(feld.files) : [];
    var titel = belegSerie ? belegSerie.titel : wertVon('bl_titel');
    var typ = belegSerie ? belegSerie.typ : wertVon('bl_typ');
    var datum = belegSerie ? belegSerie.datum : wertVon('bl_datum');

    if (!dateien.length) {
      belegMeldung = { art: 'fehler', text: 'Es ist keine Datei gewählt.' };
      zeichnen(); return;
    }
    if (datum && !F.istGueltigesDatum(datum)) {
      belegMeldung = { art: 'fehler', text: 'Das Datum ist ungültig.' };
      zeichnen(); return;
    }
    if (!window.App.zustand.belege) {
      belegMeldung = { art: 'fehler', text: 'Der Belegspeicher steht nicht zur Verfügung.' };
      zeichnen(); return;
    }

    /* Mehrere auf einmal heisst: Das gehört zusammen. */
    if (!belegSerie && dateien.length > 1) {
      belegSerie = { id: 'ser_' + Date.now(), typ: typ, datum: datum,
        titel: String(titel).trim() || 'Seiten', naechste: 1 };
    }

    var bAuf = lb();
    var mAuf = bAuf ? bAuf.an('beleg-sichern') : null;
    function aufFertig() { if (bAuf && mAuf) { bAuf.aus(mAuf); mAuf = null; } }

    var kette = Promise.resolve(null);
    dateien.forEach(function (d) {
      kette = kette.then(function () { return seiteAblegen(d, titel, typ, datum); });
    });

    kette.then(function (letzter) {
      /* Nach der ersten Seite einer mehrseitigen Art bleibt das
         Formular offen und zählt weiter. Wer doch nur eine Seite
         wollte, tippt auf "Fertig". */
      if (!belegSerie && letzter && MEHRSEITIG[typ]) {
        belegSerie = { id: 'ser_' + letzter.id.slice(4), typ: typ, datum: datum,
          titel: letzter.titel, naechste: 2 };
        letzter.serie = belegSerie.id;
        letzter.seite = 1;
        return Promise.resolve(sichern());
      }
      if (!belegSerie) belegFormular = null;
      return null;
    }).then(aufFertig, aufFertig).then(function () { zeichnen(); })
      .catch(function (f) {
        /* Ein Fehler hier blieb bis zum 26.12.2026 unsichtbar: Er
           landete in einem Versprechen, das niemand abfing, und
           auf dem Bildschirm stand weiter das Formular. */
        aufFertig();
        belegMeldung = { art: 'fehler',
          text: 'Der Beleg ließ sich nicht aufnehmen: ' +
            ((f && f.message) || 'unbekannter Grund') };
        zeichnen();
      });
  }

  function belegOeffnen(id) {
    var belege = window.App.zustand.belege;
    if (!belege) return;
    belege.holen(id).then(function (e) {
      if (e && e.inhalt) return zeigen(e);
      /* Nicht hier, aber vielleicht in Drive: Dann wird geholt,
         nicht weggeschickt. Auf einem frisch eingerichteten Gerät
         ist das der Normalfall. */
      return nachladenUndZeigen(id);
    });
  }

  /**
   * Öffnet ein Bild im eigenen Betrachter.
   *
   * Der Knoten wird hier von Hand gebaut und nicht über
   * `zeichnen()` mitgezeichnet: Die Akte baut bei jedem
   * Tastendruck ihr ganzes HTML neu, und dabei ginge das Bild
   * jedes Mal verloren - samt Zoomstufe und Ausschnitt.
   */
  function betrachterOeffnen(e) {
    betrachterSchliessen();

    var adresse = URL.createObjectURL(e.inhalt);
    var steuerung = window.Betrachter.erzeuge();

    var huelle = document.createElement('div');
    huelle.className = 'betrachter';
    huelle.setAttribute('role', 'dialog');
    huelle.setAttribute('aria-label', 'Bild ansehen');
    huelle.innerHTML =
      /* Schließen steht links, der Dateiname rechts davon.
         Rechts aussen war der Knopf angeschnitten: Ist die Seite
         hineingezoomt, wird die Leiste für die breitere
         Layoutfläche gebaut, und was rechts klebt, liegt neben
         dem Bildschirm. Links beginnt die Leiste immer sichtbar.
         Dass der Name dann abgeschnitten wird, ist zu
         verschmerzen - der Weg hinaus nicht. */
      '<div class="betrachterkopf">' +
        '<button type="button" class="knopf zart" data-schau-zu="1">Schließen</button>' +
        '<span class="betrachtertitel">' + esc(e.dateiname || 'Beleg') + '</span>' +
      '</div>' +
      '<div class="betrachterfeld"><img class="betrachterbild" alt=""></div>' +
      '<div class="betrachterfuss">Zwei Finger zum Vergrößern · Doppeltippen ' +
        'wechselt zwischen ganz und nah</div>';

    var feld = huelle.querySelector('.betrachterfeld');
    var bild = huelle.querySelector('.betrachterbild');
    schau = { adresse: adresse, huelle: huelle, bild: bild, steuerung: steuerung };

    function zeichneLage() {
      var l = steuerung.lage();
      bild.style.transform = 'translate(' + l.x + 'px,' + l.y + 'px) scale(' + l.z + ')';
    }
    function masse() {
      var r = feld.getBoundingClientRect();
      steuerung.rahmen(r.width, r.height);
      zeichneLage();
    }
    function ort(b) {
      var r = feld.getBoundingClientRect();
      return { x: b.clientX - r.left, y: b.clientY - r.top };
    }

    bild.onload = function () {
      bild.style.width = bild.naturalWidth + 'px';
      bild.style.height = bild.naturalHeight + 'px';
      steuerung.bild(bild.naturalWidth, bild.naturalHeight);
      masse();
    };
    bild.onerror = function () {
      betrachterSchliessen();
      belegMeldung = { art: 'fehler', text: 'Das Bild ließ sich nicht anzeigen.' };
      zeichnen();
    };
    bild.src = adresse;

    /* Finger und Maus über dieselben Ereignisse: Pointer-Events
       kennt jeder Browser, den diese App erreicht, und ein
       zweiter Satz Horcher für Touch wäre ein zweiter Satz
       Fehler. */
    var finger = {};
    var letzterTipp = 0;

    feld.addEventListener('pointerdown', function (b) {
      finger[b.pointerId] = ort(b);
      var ids = Object.keys(finger);
      if (ids.length === 2) {
        steuerung.kneifenStart(finger[ids[0]], finger[ids[1]]);
      } else if (ids.length === 1) {
        steuerung.schiebenStart(finger[ids[0]].x, finger[ids[0]].y);
        var jetzt = Date.now();
        if (jetzt - letzterTipp < 320) {
          steuerung.doppelTipp(finger[ids[0]].x, finger[ids[0]].y);
          zeichneLage();
          letzterTipp = 0;
        } else {
          letzterTipp = jetzt;
        }
      }
      if (feld.setPointerCapture) { try { feld.setPointerCapture(b.pointerId); } catch (x) { } }
    });

    feld.addEventListener('pointermove', function (b) {
      if (!finger[b.pointerId]) return;
      finger[b.pointerId] = ort(b);
      var ids = Object.keys(finger);
      if (ids.length >= 2) {
        steuerung.kneifen(finger[ids[0]], finger[ids[1]]);
      } else if (steuerung.gezoomt()) {
        steuerung.schieben(finger[ids[0]].x, finger[ids[0]].y);
      }
      zeichneLage();
    });

    function los(b) {
      delete finger[b.pointerId];
      steuerung.kneifenEnde();
      steuerung.schiebenEnde();
      /* Bleibt ein Finger liegen, zieht er ab jetzt allein -
         sonst springt das Bild beim Loslassen des zweiten. */
      var ids = Object.keys(finger);
      if (ids.length === 1) steuerung.schiebenStart(finger[ids[0]].x, finger[ids[0]].y);
    }
    feld.addEventListener('pointerup', los);
    feld.addEventListener('pointercancel', los);

    /* Am Rechner das Rad, mit Strg wie überall sonst auch. */
    feld.addEventListener('wheel', function (b) {
      if (!schau) return;
      b.preventDefault();
      var o = ort(b);
      var l = steuerung.lage();
      var r = feld.getBoundingClientRect();
      steuerung.rahmen(r.width, r.height);
      steuerung.bild(bild.naturalWidth, bild.naturalHeight);
      var neu = window.Betrachter.zoomUm(l, l.z * (b.deltaY < 0 ? 1.15 : 0.87),
        o.x, o.y, bild.naturalWidth, bild.naturalHeight, r.width, r.height);
      bild.style.transform = 'translate(' + neu.x + 'px,' + neu.y + 'px) scale(' + neu.z + ')';
    }, { passive: false });

    huelle.addEventListener('click', function (b) {
      if (b.target.closest('[data-schau-zu]')) betrachterSchliessen();
    });

    document.body.appendChild(huelle);
  }

  /**
   * Räumt den Betrachter ab - und gibt die Adresse frei.
   *
   * Ohne `revokeObjectURL` hielte der Browser jedes angesehene
   * Bild im Speicher, bis die Seite neu geladen wird. Bei
   * mehreren Megabyte je Handbuchseite merkt man das.
   */
  function betrachterSchliessen() {
    if (!schau) return;
    try { if (schau.huelle.parentNode) schau.huelle.parentNode.removeChild(schau.huelle); }
    catch (x) { }
    try { URL.revokeObjectURL(schau.adresse); } catch (x2) { }
    schau = null;
  }

  /** Meldungstexte zu den Gründen aus BelegeDrive.nachladen. */
  function lb() {
    return window.Laden ? window.Laden.gemeinsam() : null;
  }

  /**
   * Auch der Weg zurück zur Übersicht ist ein Seitenwechsel, und
   * der dauert. Der Streifen kommt beim Tippen, nicht erst drüben;
   * ausgeschaltet wird er nie, weil diese Seite gleich weg ist und
   * die neue ihren eigenen mitbringt.
   */
  function wechselZeigen() {
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a || a.target === '_blank' || e.metaKey || e.ctrlKey || e.shiftKey) return;
      var ziel = a.getAttribute('href') || '';
      if (!ziel || ziel.charAt(0) === '#' || /^[a-z]+:/i.test(ziel)) return;
      var b = lb();
      if (b) b.an('seitenwechsel');
    });
  }

  function nachladeText(r) {
    if (r.grund === 'nichtAngemeldet') {
      return 'Die Datei liegt nicht auf diesem Gerät. Zum Nachladen aus Drive anmelden.';
    }
    if (r.grund === 'keineKennung' || r.grund === 'nichtInDrive') {
      return 'Die Datei zu diesem Beleg ist nicht auffindbar. Sie wurde eventuell auf einem anderen Gerät aufgenommen.';
    }
    if (r.grund === 'speicher') {
      return 'Beleg geholt, aber nicht zu speichern.' + (r.fehler ? ' ' + r.fehler : '');
    }
    if (r.grund === 'fehler') {
      return 'Beleg lässt sich nicht aus Drive holen: ' + (r.fehler || 'unbekannter Grund');
    }
    return 'Die Datei zu diesem Beleg ist nicht auffindbar.';
  }

  /* Ab hier lohnt der Umweg über die Seite nicht mehr.
     -----------------------------------------------------------------
     Ein Beleg, der von Drive in die App soll, wird auf dem Weg durch
     die Seite zu Base64-Text (ein Drittel grösser), liegt dabei
     mehrfach im Speicher und geht am Ende doch nur an den Betrachter
     des Geräts. Bis zu ein paar Megabyte ist das die bessere Wahl,
     weil der Beleg dabei lokal landet und danach auch ohne Netz da
     ist. Beim 8,6-MB-Handbuch des Fernsehers ist es Unfug. */
  var DIREKT_AB_BYTES = 2 * 1024 * 1024;

  function nachladenUndZeigen(id) {
    var dok = (geraet.dokumente || []).filter(function (d) { return d.id === id; })[0];
    if (!window.BelegeDrive || !window.BelegeDrive.nachladen || !dok) {
      belegMeldung = { art: 'fehler', text: nachladeText({ grund: 'keineKennung' }) };
      zeichnen(); return Promise.resolve();
    }

    var dr = window.App.zustand.drive;
    var gross = !dok.groesseBytes || dok.groesseBytes >= DIREKT_AB_BYTES;
    if (gross && dok.driveFileId && dr && typeof dr.belegAusDriveOeffnen === 'function') {
      belegMeldung = { art: 'hinweis', text: 'Beleg wird aus Drive geöffnet …' };
      zeichnen();
      var b1 = lb();
      var m1 = b1 ? b1.an('beleg') : null;
      return Promise.resolve(dr.belegAusDriveOeffnen(
        dok.driveFileId, dok.mime, dok.dateiname))
        .then(function (w) { if (b1 && m1) b1.aus(m1); return w; },
          function (f) { if (b1 && m1) b1.aus(m1); throw f; })
        .then(function () { belegMeldung = null; zeichnen(); },
          function (f) {
            belegMeldung = { art: 'fehler',
              text: 'Beleg lässt sich nicht aus Drive öffnen: ' + f.message };
            zeichnen();
          });
    }

    belegMeldung = { art: 'hinweis', text: 'Beleg wird aus Drive geholt …' };
    zeichnen();

    var b2 = lb();
    var m2 = b2 ? b2.an('beleg') : null;
    return window.BelegeDrive.nachladen({
      belege: window.App.zustand.belege,
      drive: window.App.zustand.drive,
      dokument: dok
    }).then(function (r) {
      if (b2 && m2) b2.aus(m2);
      if (r.erfolg) { belegMeldung = null; return zeigen(r.eintrag); }
      belegMeldung = { art: 'fehler', text: nachladeText(r) };
      zeichnen();
    });
  }

  /**
   * Ein Bild bleibt in der App, alles andere geht hinaus.
   *
   * Ein PDF kann HomeIQ nicht darstellen - dafür bräuchte es eine
   * fremde Bibliothek, und die gibt es hier bewusst nicht. Ein
   * Bild dagegen schon, und genau dort war der Bedarf: Wer ein
   * abfotografiertes Handbuch lesen wollte, kam im Betrachter des
   * Systems nicht nah genug heran.
   */
  function zeigen(e) {
      if (e && e.inhalt && window.Betrachter &&
          /^image\//.test(String(e.mime || ''))) {
        betrachterOeffnen(e);
        return;
      }

      /* In der App geht kein window.open: Eine WebView hat kein
         zweites Fenster, in dem ein PDF erscheinen könnte, und
         eine blob:-Adresse kann sie an keine andere App
         weiterreichen. Der Klick lief deshalb auf Android ins
         Leere – ohne Fehler, ohne Hinweis.

         Also über die Brücke: Android legt die Datei in seinen
         Zwischenspeicher und übergibt sie dem Betrachter des
         Geräts. Dieselbe Lösung wie in VehicleIQ. */
      var dr = window.App.zustand.drive;
      if (dr && typeof dr.belegOeffnen === 'function') {
        dr.belegOeffnen(e.inhalt, e.mime, e.dateiname).then(function () { },
          function (f) {
            belegMeldung = { art: 'fehler', text: 'Öffnen fehlgeschlagen: ' + f.message };
            zeichnen();
          });
        return;
      }

      try {
        var url = URL.createObjectURL(e.inhalt);
        window.open(url, '_blank');
        setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
      } catch (f) {
        belegMeldung = { art: 'fehler', text: 'Öffnen fehlgeschlagen: ' + f.message };
        zeichnen();
      }
  }

  /**
   * Nimmt einen Beleg aus dem Datensatz und aus dem Speicher.
   *
   * `stillInSerie` heisst: Teil eines Stapels - dann keine
   * eigene Meldung und kein eigenes Speichern, sonst stünde nach
   * dem Löschen einer vierseitigen Serie viermal "Beleg
   * entfernt", und viermal ginge derselbe Stand nach Drive.
   */
  function belegEntfernen(id, stillInSerie) {
    /* Das Dokument festhalten, bevor es aus der Liste fällt - ohne
       seine driveFileId wäre die Datei in Drive nur noch über die
       Belegliste zu finden. */
    var weg = (geraet.dokumente || []).filter(function (d) { return d.id === id; });
    geraet.dokumente = (geraet.dokumente || []).filter(function (d) { return d.id !== id; });
    var belege = window.App.zustand.belege;
    if (belege) belege.entfernen(id);
    /* Auch in Drive, und zwar gleich. Angelegt wird sofort
       hochgeladen; gelöscht blieb bisher bis zum nächsten vollen
       Abgleich liegen, den jemand von Hand anstoßen musste. */
    var drive = window.App.belegeEntfernen
      ? window.App.belegeEntfernen(weg) : Promise.resolve(null);
    if (stillInSerie) return drive.then(function () { return null; });
    belegMeldung = { art: 'hinweis', text: 'Beleg entfernt.' };
    return drive.then(function () { return sichern(); });
  }

  /* Ein Formular, zwei Einstiege: aus den Rechnungen und aus dem
     Handbuch. Der Bereich bestimmt nur die Vorauswahl der Art. */
  /**
   * Der Knopf, mit dem ein Beleg hereinkommt.
   *
   * Vorher ein rundes Plus unter der Liste, daneben der Satz
   * "Beleg hinzufügen" als eigener Text - zwei Dinge für eine
   * Handlung, und das Plus allein sagte nicht, wofür es gilt.
   * Jetzt ein Knopf mit beidem darin, oben rechts in der
   * Kopfzeile: dort wird er gesucht, nicht am Ende einer langen
   * Liste.
   */
  function belegPlus(bereich) {
    var meiner = bereich || 'rechnung';
    if (belegFormular === meiner) return '';
    var beschriftung = meiner === 'handbuch' ? 'Handbuch hinzufügen' : 'Beleg hinzufügen';
    /* Die volle Akzentfarbe, nicht die zarte Fassung: Das ist die
       Handlung, für die dieser Abschnitt da ist. Alles andere in
       der Liste tritt zurück - dann darf der eine Weg hinein auch
       aussehen wie einer. */
    return '<button type="button" class="knopf plusknopf" data-beleg-neu="' +
      esc(meiner) + '"><span aria-hidden="true">+</span> ' + esc(beschriftung) + '</button>';
  }

  function belegFormularHtml(bereich) {
    var meiner = bereich || 'rechnung';
    var beschriftung = meiner === 'handbuch' ? 'Handbuch hinzufügen' : 'Beleg hinzufügen';

    /* Geschlossen steht hier nichts mehr: Der Knopf sitzt oben in
       der Kopfzeile neben "Handbuch", nicht unter der Liste.
       Siehe belegPlus(). */
    if (belegFormular !== meiner) return '';

    /* Läuft eine Serie, steht Art und Titel schon fest - gefragt
       wird nur noch nach der nächsten Seite. Die Felder noch
       einmal zu zeigen hiesse, bei jeder Seite dieselbe Antwort
       zu verlangen, und eine falsche Antwort zerrisse die
       Serie. */
    if (belegSerie) {
      return '<div class="belegformular serie">' +
        '<h3>' + esc(belegSerie.titel) + ' · Seite ' + belegSerie.naechste + '</h3>' +
        '<p class="zusatz">Seite ' + (belegSerie.naechste - 1) + ' ist gespeichert. ' +
          'Noch eine Seite aufnehmen, oder fertig.</p>' +
        '<label class="feld weit"><span>Nächste Seite</span>' +
        '<input type="file" id="bl_datei" accept="image/*,application/pdf" multiple></label>' +
        '<button type="button" class="knopf" data-beleg-speichern="1">Seite aufnehmen</button> ' +
        '<button type="button" class="knopf zart" data-serie-fertig="1">Fertig</button>' +
        '</div>';
    }

    return '<div class="belegformular">' +
      '<h3>' + esc(beschriftung) + '</h3>' +
      /* Mehrere auf einmal: Aus der Galerie lassen sich alle
         Seiten in einem Griff wählen, dann entsteht daraus eine
         Serie. Die Kamera liefert weiterhin eine nach der
         anderen - dafür bleibt das Formular offen. */
      '<label class="feld weit"><span>Datei oder Foto</span>' +
      '<input type="file" id="bl_datei" accept="image/*,application/pdf" multiple></label>' +
      '<div class="felder">' +
        '<label class="feld weit"><span>Titel</span><input type="text" id="bl_titel" ' +
          'placeholder="bleibt leer: Dateiname"></label>' +
        feldWahl('bl_typ', 'Art', meiner === 'handbuch' ? 'handbuch' : 'kaufbeleg', DOKUMENTARTEN) +
        feldDatum('bl_datum', 'Datum', stichtagStand) +
      '</div>' +
      /* Stand aus einer Zeit, in der es den Belegabgleich noch
         nicht gab. Inzwischen geht die Datei nach Drive, sobald
         der Abgleich an ist - das Gegenteil dessen, was hier
         stand. */
      '<p class="zusatz">Die Datei liegt auf diesem Gerät und geht ' +
      'nach Drive, sobald der Abgleich eingeschaltet ist.</p>' +
      '<button type="button" class="knopf" data-beleg-speichern="1">Aufnehmen</button> ' +
      '<button type="button" class="knopf zart" data-beleg-abbrechen="1">Abbrechen</button>' +
      '</div>';
  }

  /**
   * Eine Zeile in der Dokumentenliste.
   *
   * Vorher brauchte ein Dokument fünf Zeilen: eine farbige
   * Plakette, der Titel, ein grünes Datum, drei Zeilen
   * Maschinentext aus der Texterkennung und darunter zwei
   * Knöpfe. Bei vier Dokumenten standen vier verschiedene
   * Plakettenfarben untereinander, und nichts davon half beim
   * Suchen.
   *
   * Jetzt zwei Zeilen: oben Titel und Datum, darunter leise die
   * Art, die Datei und die beiden Knöpfe. Die Farbe ist weg -
   * die Art steht als Wort da, und das liest sich schneller als
   * ein Farbcode, den man erst lernen muss.
   *
   * Der erkannte Text ist nicht mehr zu sehen. Er bleibt
   * gespeichert und durchsuchbar; hingeschrieben war er nur
   * Lärm, weil ihn niemand liest - "Dell XPS 15 9530
   * Seriennummer CN0X7K…" beantwortet keine Frage.
   */
  function dokumentZeile(d) {
    var hatDatei = !!(d.dateiname || d.mime);
    var art = TYPTEXT[d.typ] || DOKUMENTTEXT(d.typ);
    var offen = dokOffen === d.id;
    return '<li class="dokzeile' + (offen ? ' auf' : '') + '">' +
      '<button type="button" class="dokgriff" data-dok-auf="' + esc(d.id) + '" ' +
        'aria-expanded="' + (offen ? 'true' : 'false') + '">' +
        dokBild(d.typ) +
        '<span class="doktext">' +
          '<span class="doktitel">' + esc(d.titel) +
            (d.seite ? ' <span class="dokzart">Seite ' + d.seite + '</span>' : '') +
          '</span>' +
          '<span class="dokzart">' + esc(art) +
            (d.dateiname ? ' · ' + esc(d.dateiname) : '') + '</span>' +
        '</span>' +
        '<span class="dokdatum">' + deDatum(d.erstellt) + '</span>' +
      '</button>' +
      (offen
        ? '<span class="doktun">' +
            (hatDatei
              ? '<button type="button" class="knopf zart" data-beleg-oeffnen="' +
                esc(d.id) + '">öffnen</button>'
              : '<span class="dokzart">keine Datei</span>') +
            loeschKnoepfe('beleg', d.id) +
          '</span>'
        : '') +
      '</li>';
  }


  /**
   * Eine Serie als ein Eintrag, zum Aufklappen.
   *
   * Zugeklappt steht da, was zählt: Titel und Seitenzahl.
   * Aufgeklappt jede Seite einzeln, mit "öffnen" und "löschen" -
   * eine unscharfe Seite soll man austauschen können, ohne die
   * ganze Serie zu verlieren. Daneben löscht ein Knopf die
   * ganze Serie, sonst wären es vier Fragen für eine
   * Entscheidung.
   */
  function serienZeile(serieId, seiten) {
    var erste = seiten[0];
    var offen = serienOffen[serieId];
    return '<li class="serie dokzeile"><span class="dokkopf">' +
      '<span class="doktitel">' + esc(erste.titel) + '</span>' +
      '<span class="dokdatum">' + deDatum(erste.erstellt) + '</span>' +
      '</span><span class="dokfuss">' +
      '<span class="dokzart">' +
        esc(TYPTEXT[erste.typ] || DOKUMENTTEXT(erste.typ)) +
        ' · ' + seiten.length + ' Seiten</span>' +
      '<span class="zeilenknoepfe">' +
        '<button type="button" class="knopf zart" data-serie-auf="' + esc(serieId) + '">' +
          (offen ? 'zuklappen' : 'Seiten zeigen') + '</button> ' +
        loeschKnoepfe('serie', serieId) +
      '</span>' +
      (offen
        ? '<ul class="seitenliste">' + seiten.map(function (s) {
            return '<li><span class="zusatz">Seite ' + (s.seite || '?') + '</span> ' +
              ((s.dateiname || s.mime)
                ? '<button type="button" class="knopf zart" data-beleg-oeffnen="' + esc(s.id) +
                  '">öffnen</button> ' : '') +
              loeschKnoepfe('beleg', s.id) + '</li>';
          }).join('') + '</ul>'
        : '') +
      '</span></li>';
  }

  /* Ohne Suchfeld ohne Filter: Das Feld stand ganz oben, filterte
     nur diesen einen Block und versprach im Platzhalter eine Suche
     über das ganze Gerät. Der Parameter bleibt, falls hier später
     doch gefiltert werden soll. */
  function dokumente(suche) {
    /* Passt die Suche auf das Gerät selbst, etwa auf eine Nummer vom
       Typenschild, bleiben alle Dokumente sichtbar. */
    var geraetTrifft = trifft(suchfelder(), suche);
    /* Das Gerätebild steht oben im Kopf. Hier noch einmal als
       Zeile "Bild - Gerätebild" wäre dieselbe Sache zweimal, mit
       zwei Wegen, sie zu löschen. */
    var treffer = geraet.dokumente.filter(function (d) {
      if (d.typ === 'bild' && d.id === geraet.bildId) return false;
      return geraetTrifft || trifft([d.titel, d.typ, d.ocrText], suche);
    });
    /* Das Handbuch stand bis zum 27.12.2026 als Zeile in den
       Stammdaten, zwischen Preis und Notiz. Dort war es ein
       Fremdkörper: Die Stammdaten sind Werte zum Ablesen, hier
       hingen vier Knöpfe und ein Verweis. Ein Handbuch ist ein
       Dokument - also steht es bei den Dokumenten. */
    var kasten = '<div class="handbuchkasten">' +
      '<div class="dokkopfzeile">' +
        '<h3 class="ablaufkopf">Handbuch</h3>' +
        belegPlus('rechnung') +
      '</div>' + handbuchZelle() + '</div>';

    if (!treffer.length) {
      /* Zwei verschiedene Lagen, bisher mit demselben Satz: Eine
         Suche ohne Treffer ist etwas anderes als ein Gerät ohne
         Dateien. */
      return kasten + (suche
        ? '<p class="leerhinweis">Kein Dokument enthält „' + esc(suche) + '“. ' +
          'Gesucht wird auch im erkannten Text der Belege.</p>'
        : leerzustand('dokumente', 'Noch keine Rechnung, kein Handbuch, keine Garantiekarte.',
            'Mit dem Plus kommt die erste Datei herein – fotografiert oder aus dem Speicher.')) +
        belegFormularHtml('rechnung');
    }
    /* Seiten einer Serie stehen als ein Eintrag.
       ----------------------------------------------------------
       Vier Fotos eines Handbuchs waren vier Zeilen, jede mit
       demselben Titel und ohne Reihenfolge - in der Liste nicht
       auseinanderzuhalten und einzeln zu löschen. Jetzt trägt
       die erste Seite die Serie, die übrigen hängen darunter. */
    var zeilen = [];
    var gesehen = {};
    treffer.forEach(function (d) {
      if (!d.serie) { zeilen.push(dokumentZeile(d)); return; }
      if (gesehen[d.serie]) return;
      gesehen[d.serie] = true;
      var seiten = treffer.filter(function (x) { return x.serie === d.serie; })
        .sort(function (a, b) { return (a.seite || 0) - (b.seite || 0); });
      zeilen.push(seiten.length > 1 ? serienZeile(d.serie, seiten) : dokumentZeile(seiten[0]));
    });

    return kasten + '<ul class="liste">' + zeilen.join('') + '</ul>' +
      (belegMeldung
        ? '<p class="meldung ' + esc(belegMeldung.art) + '">' + esc(belegMeldung.text) + '</p>'
        : '') +
      belegFormularHtml('rechnung');
  }

  function DOKUMENTTEXT(typ) {
    for (var i = 0; i < DOKUMENTARTEN.length; i++) {
      if (DOKUMENTARTEN[i][0] === typ) return DOKUMENTARTEN[i][1];
    }
    return typ;
  }

  /**
   * Heute, als YYYY-MM-DD in Ortszeit.
   *
   * Nicht toISOString(): Das rechnet nach UTC um und liefert in
   * Deutschland zwischen Mitternacht und ein Uhr noch den Vortag.
   * Bei einem Datum, an dem Fristen hängen, ist das ein Tag zu
   * wenig.
   */
  function heute() {
    var d = new Date();
    var m = d.getMonth() + 1;
    var t = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (t < 10 ? '0' : '') + t;
  }

  /**
   * Das Datum, gegen das gerechnet wird. Vorgabe: heute.
   *
   * Hier stand ein fester Tag aus der Entwicklung. Er war nicht nur
   * die Anzeige: Gegen ihn wurde jede Frist gerechnet, mit ihm wurde
   * jedes neue Dokument gestempelt, an ihm hing das Ankerdatum jeder
   * neuen Wartungsaufgabe. Ein Gerät, das gestern gekauft wurde,
   * bekam damit den Gewährleistungsstand von übermorgen.
   */
  var stichtagStand = heute();

  /* ============================================================
   * Störungsablauf
   * ============================================================ */

  var ablauf = {
    symptom: '',
    traeger: '',
    bezahlt: '',
    abnahme: '',
    firma: '',
    ergebnis: null,      // Vorschau von folgeAusReparatur
    meldung: null,
    rat: null            // { laeuft } | { text, quellen } | { fehler }
  };

  function ablaufLesen() {
    var f = function (id) { var e = document.getElementById(id); return e ? e.value : ''; };
    ablauf.symptom = f('sym');
    ablauf.traeger = f('traeger');
    ablauf.bezahlt = f('bezahlt');
    ablauf.abnahme = f('abnahme');
    ablauf.firma = f('firma');
  }

  function folgeBerechnen() {
    ablaufLesen();
    ablauf.ergebnis = null;
    ablauf.meldung = null;

    if (!ablauf.traeger) {
      ablauf.meldung = { art: 'fehler', text: 'Bitte angeben, wer repariert hat.' };
      zeichnen(); return;
    }
    if (!ablauf.bezahlt) {
      ablauf.meldung = { art: 'fehler', text: 'Bitte angeben, ob die Reparatur bezahlt wurde.' };
      zeichnen(); return;
    }

    ablauf.ergebnis = F.folgeAusReparatur(geraet.ansprueche, {
      traeger: ablauf.traeger,
      bezahlt: ablauf.bezahlt === 'ja',
      abnahmeDatum: ablauf.abnahme,
      vertragsDatum: geraet.kauf.vertragsDatum,
      firma: ablauf.firma,
      stoerungId: 'sto_neu',
      getauschteTeile: []
    });
    zeichnen();
  }

  /* Übernimmt die Vorschau in die Daten. Erst hier wird geschrieben. */
  function folgeUebernehmen() {
    if (!ablauf.ergebnis) return;
    var zahl = 0;

    ablauf.ergebnis.folgen.forEach(function (folge) {
      if (folge.art === 'verlaengerung') {
        for (var i = 0; i < geraet.ansprueche.length; i++) {
          if (geraet.ansprueche[i].id === folge.anspruchId) {
            geraet.ansprueche[i].verlaengerungen =
              (geraet.ansprueche[i].verlaengerungen || []).concat([folge.verlaengerung]);
            zahl++;
          }
        }
      } else if (folge.art === 'neuerAnspruch') {
        geraet.ansprueche = geraet.ansprueche.concat([folge.anspruch]);
        zahl++;
      }
    });

    geraet.stoerungen = geraet.stoerungen.concat([{
      id: 'sto_' + Date.now(),
      gemeldet: ablauf.abnahme || stichtagStand,
      symptom: ablauf.symptom || 'ohne Beschreibung',
      status: 'erledigt',
      auftrag: {
        firma: ablauf.firma || '',
        abnahmeDatum: ablauf.abnahme || '',
        getauschteTeile: []
      },
      ergebnis: 'repariert',
      dokumentIds: []
    }]);

    ablauf.ergebnis = null;
    ablauf.meldung = { art: 'erfolg', text: zahl
      ? 'Übernommen. ' + zahl + ' Anspruch' + (zahl > 1 ? 'sänderungen' : 'sänderung') + ' eingetragen.'
      : 'Störung vermerkt. Es ergab sich keine Änderung an den Ansprüchen.' };
    sichern();
  }

  /**
   * Die Seiten der Bedienungsanleitung, die mitgeschickt werden.
   *
   * Was hier liegt, kennt das Gerät besser als jede Websuche: die
   * Fehlercodetabelle, die Reinigungsanleitung, die Angabe, welcher
   * Filter wo sitzt. Liegt nichts vor, sucht das Modell im Netz -
   * dann ist die Antwort allgemeiner, aber immer noch eine.
   */
  /**
   * Die Seiten der Anleitung, die das Modell lesen soll.
   *
   * Hier standen drei. Wer ein Handbuch in vier Aufnahmen
   * fotografiert - weil eine Buchseite auf einem Foto nicht
   * lesbar wird -, verlor die vierte wortlos, und ausgerechnet
   * am Ende steht oft die Störungstabelle.
   *
   * Nach Seiten sortiert, nicht nach Anlagedatum: Eine
   * nachträglich ersetzte Seite 2 gehört vor Seite 3, nicht ans
   * Ende. Die Obergrenze liegt beim Server (MAX_HILFE_DATEIEN);
   * mehr als sechs Seiten auf einmal wären auch für das Modell
   * eher Last als Hilfe.
   */
  function anleitungsSeiten() {
    var max = 6;
    return (geraet.dokumente || []).filter(function (d) {
      return (d.typ === 'handbuch' || d.typ === 'anleitung') && (d.dateiname || d.mime);
    }).sort(function (a, b) {
      return (a.seite || 99) - (b.seite || 99);
    }).slice(0, max);
  }

  function ratAntwort() {
    if (!ablauf.rat) return '';
    if (ablauf.rat.laeuft) return '';
    if (ablauf.rat.fehler) {
      return '<p class="meldung fehler">' + esc(ablauf.rat.fehler) + '</p>';
    }
    /* Als Absätze, nicht als eine Wand: Das Modell antwortet in
       Schritten, und die liest man einzeln ab. */
    var teile = String(ablauf.rat.text || '').split(/\n{2,}/)
      .map(function (t) { return t.trim(); })
      .filter(Boolean);
    return '<div class="rat">' +
      '<h3 class="ablaufkopf">Rat zum Anliegen</h3>' +
      teile.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') +
      '<p class="zusatz">' + esc(ablauf.rat.quelle === 'anleitung'
        ? 'Gelesen aus deiner hinterlegten Anleitung.'
        : 'Aus einer Suche im Netz - ohne deine Anleitung, die hier nicht hinterlegt ist.') +
      ' Antworten einer KI können falsch sein. Im Zweifel gilt die Anleitung.</p>' +
      '</div>';
  }

  /**
   * Fragt das Modell - nach den Gattern, nicht davor.
   *
   * `bewerteAnliegen` entscheidet hier ein zweites Mal, obwohl der
   * Knopf schon nur bei Erlaubnis erscheint. Ein Knopf ist
   * Darstellung; die Entscheidung gehört an die Stelle, an der es
   * ernst wird. Wer das Gatter umgeht, kommt hier nicht vorbei.
   */
  function ratHolen() {
    var urteil = SH.bewerteAnliegen(geraet.kategorie, ablauf.symptom);
    if (!urteil.darfModellFragen) {
      ablauf.rat = { fehler: 'Für dieses Anliegen gibt es keine Selbsthilfe.' };
      zeichnen(); return;
    }

    var seiten = anleitungsSeiten();
    ablauf.rat = { laeuft: true };
    zeichnen();

    var bezeichnung = [geraet.identitaet.hersteller, geraet.identitaet.modell || geraet.name]
      .filter(Boolean).join(' ');

    var auftrag = SH.selbsthilfePrompt(urteil, bezeichnung) +
      '\n\nAnliegen: ' + String(ablauf.symptom || '').trim() +
      (seiten.length
        ? '\n\nDie mitgeschickten Seiten stammen aus der Bedienungsanleitung dieses Geräts. ' +
          'Beziehe dich zuerst auf sie; nur was dort fehlt, ergänze aus allgemeinem Wissen.'
        : '\n\nEs liegt keine Anleitung vor. Suche im Netz nach der Anleitung dieses Geräts ' +
          'und sage dazu, worauf du dich stützt.');

    var belege = window.App.zustand.belege;
    var holen = seiten.map(function (d) {
      return Promise.resolve(belege && belege.holen ? belege.holen(d.id) : null)
        .then(function (e) { return (e && e.inhalt) ? alsDatenUrl(e.inhalt) : null; })
        .catch(function () { return null; });
    });

    Promise.all(holen).then(function (urls) {
      var inhalt = [{ type: 'text', text: auftrag }];
      urls.filter(Boolean).forEach(function (u) {
        inhalt.push({ type: 'image_url', image_url: { url: u } });
      });
      return kiSenden(null, {
        zweck: 'hilfe',
        messages: [{ role: 'user', content: inhalt }]
      });
    }).then(function (a) {
      if (!a.ok || !a.daten || !a.daten.text) {
        ablauf.rat = { fehler: (a.daten && a.daten.fehler) || 'Es kam keine Antwort.' };
      } else {
        ablauf.rat = { text: a.daten.text,
          quelle: seiten.length ? 'anleitung' : 'netz' };
      }
      zeichnen();
    }).catch(function (f) {
      ablauf.rat = { fehler: 'Die Anfrage ging nicht durch: ' + (f && f.message) };
      zeichnen();
    });
  }

  function stoerungsAblauf() {
    var urteil = SH.bewerteAnliegen(geraet.kategorie, ablauf.symptom);

    var sicherheit;
    if (urteil.notfall) {
      sicherheit = '<div class="gefahr"><h3>' + esc(urteil.notfall.titel) + '</h3><ol>' +
        urteil.notfall.schritte.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') +
        '</ol><p>Keine Selbsthilfe, keine Ferndiagnose. Erst wenn die Lage sicher ist, weiter im Gerät.</p></div>';
    } else if (urteil.stufe === 'gesperrt') {
      sicherheit = '<div class="gesperrt"><b>Keine Selbsthilfe möglich.</b> ' + esc(urteil.grund) +
        (urteil.fachbetrieb ? ' Zuständig: ' + esc(urteil.fachbetrieb) + '.' : '') + '</div>';
    } else {
      sicherheit = '<div class="erlaubt"><b>Selbsthilfe möglich</b> – ' + esc(urteil.grund) +
        '<br>Themen: ' + esc(urteil.erlaubteThemen.join(' · ')) + '</div>';
    }

    /* Der Knopf stand hier seit dem Entwurf, abgeschaltet, mit dem
       Hinweis "Im Prototyp ohne Modellanbindung". Jetzt tut er
       etwas - und zwar nur, wenn die Gatter es erlauben und ein
       Anliegen dasteht. Ohne Beschreibung gäbe es nichts zu
       fragen, und das Modell würde raten. */
    var ratBereit = urteil.darfModellFragen && kiDa
      && String(ablauf.symptom || '').trim().length >= 5;
    var knopfKI = !urteil.darfModellFragen ? ''
      : kiDa && proFehlt() && !(ablauf.rat && (ablauf.rat.laeuft || ablauf.rat.text))
      ? proHinweis('Der Rat der KI')
      : '<button type="button" class="knopf zart" data-rat="1"' +
          (ratBereit && !(ablauf.rat && ablauf.rat.laeuft) ? '' : ' disabled') +
          (!kiDa ? ' title="Auf diesem Server ist die KI nicht eingeschaltet"'
                 : (ratBereit ? '' : ' title="Beschreibe zuerst, was passiert ist"')) +
          '>' + (ablauf.rat && ablauf.rat.laeuft ? 'Wird gelesen …' : 'KI um Rat fragen') +
          '</button>' + ratAntwort();

    var vorschau = '';
    if (ablauf.ergebnis) {
      var folgen = ablauf.ergebnis.folgen.map(function (x) {
        if (x.art === 'verlaengerung') {
          return '<li><b>Verlängerung um ' + x.verlaengerung.monate + ' Monate</b> am bestehenden Anspruch</li>';
        }
        var ende = F.berechneAnspruchEnde(x.anspruch).ende;
        return '<li><b>Neuer Anspruch</b> gegen ' + esc(x.anspruch.gegenueber.name || 'den Betrieb') +
               ', läuft bis ' + deDatum(ende) + ' – gilt nur für die Reparatur</li>';
      }).join('');

      var hinweise = ablauf.ergebnis.hinweise.map(function (h) {
        return '<li class="' + esc(h.schwere) + '">' + esc(h.text) + '</li>';
      }).join('');

      vorschau = '<div class="vorschau"><h3>Das würde sich ändern</h3>' +
        (folgen ? '<ul class="folgen">' + folgen + '</ul>'
                : '<p class="zusatz">Keine Änderung an den Ansprüchen.</p>') +
        (hinweise ? '<ul class="folgen">' + hinweise + '</ul>' : '') +
        '<button type="button" class="knopf" data-uebernehmen="1">Übernehmen</button> ' +
        '<button type="button" class="knopf zart" data-verwerfen="1">Verwerfen</button></div>';
    }

    var meldung = ablauf.meldung
      ? '<p class="meldung ' + esc(ablauf.meldung.art) + '">' + esc(ablauf.meldung.text) + '</p>'
      : '';

    return '<div class="ablauf">' +
      '<label class="feld"><span>Was ist passiert?</span>' +
      '<textarea id="sym" rows="2" placeholder="z. B. Lüfter laut, Fehlercode E18">' +
      esc(ablauf.symptom) + '</textarea></label>' +
      '<button type="button" class="knopf zart" data-pruefen="1">Sicherheit prüfen</button>' +
      sicherheit + knopfKI +

      '<h3 class="ablaufkopf">Wurde repariert?</h3>' +
      '<div class="felder">' +
        '<label class="feld"><span>Wer hat repariert?</span><select id="traeger">' +
          '<option value="">bitte wählen</option>' +
          '<option value="verkaeufer"' + (ablauf.traeger === 'verkaeufer' ? ' selected' : '') + '>Verkäufer</option>' +
          '<option value="hersteller"' + (ablauf.traeger === 'hersteller' ? ' selected' : '') + '>Hersteller</option>' +
          '<option value="werkstatt"' + (ablauf.traeger === 'werkstatt' ? ' selected' : '') + '>freie Werkstatt</option>' +
          '<option value="selbst"' + (ablauf.traeger === 'selbst' ? ' selected' : '') + '>selbst</option>' +
        '</select></label>' +
        '<label class="feld"><span>Hast du bezahlt?</span><select id="bezahlt">' +
          '<option value="">bitte wählen</option>' +
          '<option value="nein"' + (ablauf.bezahlt === 'nein' ? ' selected' : '') + '>nein, kostenlos</option>' +
          '<option value="ja"' + (ablauf.bezahlt === 'ja' ? ' selected' : '') + '>ja, gegen Rechnung</option>' +
        '</select></label>' +
        '<label class="feld"><span>Abnahme</span>' +
        '<input type="date" id="abnahme" value="' + esc(ablauf.abnahme) + '" max="' + esc(stichtagStand) + '"></label>' +
        '<label class="feld"><span>Betrieb</span>' +
        '<input type="text" id="firma" value="' + esc(ablauf.firma) + '" placeholder="Name"></label>' +
      '</div>' +
      '<button type="button" class="knopf" data-folge="1">Folge berechnen</button>' +
      meldung + vorschau +
      '</div>';
  }

  /* ============================================================
   * Vorlagen aus dem Intervallkatalog
   * ============================================================ */

  /* Der Kontext gehört eigentlich ans Objekt, nicht ans Gerät.
     Im Prototyp steht er hier, damit die Filterung sichtbar wird. */
  var objektKontext = { nutzung: 'privat', einheiten: 1 };
  var vorlagenMeldung = null;

  function bereitsAngelegt(key) {
    return geraet.aufgaben.some(function (a) { return a.quelle === 'vorlage:' + key; });
  }

  function vorlageHinzufuegen(key) {
    var vorlage = IV.vorlageNach(key);
    if (!vorlage) return;
    if (bereitsAngelegt(key)) {
      vorlagenMeldung = { art: 'fehler', text: 'Diese Aufgabe ist bereits angelegt.' };
      zeichnen(); return;
    }
    try {
      var neu = IV.aufgabeAusVorlage(key, stichtagStand);
      geraet.aufgaben = geraet.aufgaben.concat([neu]);
      vorlagenMeldung = { art: 'erfolg',
        text: '„' + vorlage.titel + '" angelegt, Ankerdatum ' + deDatum(stichtagStand) + '.' };
    } catch (e) {
      vorlagenMeldung = { art: 'fehler', text: e.message };
      zeichnen(); return;
    }
    sichern();
  }

  function vorlagenListe() {
    var passend = IV.vorlagenFuer(null, objektKontext);
    var eigene = passend.filter(function (v) { return v.kategorie === geraet.kategorie; });
    var weitere = passend.filter(function (v) { return v.kategorie !== geraet.kategorie; });

    function zeile(v) {
      var schon = bereitsAngelegt(v.key);
      var machbar = v.art === 'wiederkehrend';
      var knopf = !machbar
        ? '<span class="zusatz">keine Intervallaufgabe</span>'
        : schon
          ? '<span class="zusatz">angelegt</span>'
          : '<button type="button" class="knopf zart" data-vorlage="' + esc(v.key) + '">hinzufügen</button>';

      return '<li class="vorlage ' + esc(v.pflichtArt) + '">' +
        '<div class="vkopf"><span class="titel">' + esc(v.titel) + '</span>' +
        (v.geprueft ? '' : '<span class="modus" title="Noch nicht an einer Quelle verifiziert">ungeprüft</span>') +
        '</div>' +
        '<div class="zusatz">' + esc(IV.herkunftText(v)) + '</div>' +
        (v.hinweis ? '<div class="vhinweis">' + esc(v.hinweis) + '</div>' : '') +
        '<div class="vfuss">' + knopf + '</div></li>';
    }

    var meldung = vorlagenMeldung
      ? '<p class="meldung ' + esc(vorlagenMeldung.art) + '">' + esc(vorlagenMeldung.text) + '</p>'
      : '';

    return '<details class="katalog"><summary>Aufgabe aus dem Katalog hinzufügen</summary>' +
      '<div class="kontext">' +
        '<label class="feld"><span>Nutzung</span><select id="knutzung">' +
          '<option value="privat"' + (objektKontext.nutzung === 'privat' ? ' selected' : '') + '>privat</option>' +
          '<option value="gewerblich"' + (objektKontext.nutzung === 'gewerblich' ? ' selected' : '') + '>gewerblich</option>' +
        '</select></label>' +
        '<label class="feld"><span>Wohn-/Nutzungseinheiten</span>' +
        '<input type="number" id="keinheiten" min="1" max="999" value="' + objektKontext.einheiten + '"></label>' +
      '</div>' +
      '<p class="zusatz">Der Katalog zeigt nur, was für dieses Gebäude gilt. ' +
      'Ab sechs Einheiten kommen weitere Pflichten dazu.</p>' +
      meldung +
      '<ul class="vorlagen">' + eigene.map(zeile).join('') + '</ul>' +
      (weitere.length
        ? '<details class="weitere"><summary>Weitere Vorlagen (' + weitere.length + ')</summary>' +
          '<ul class="vorlagen">' + weitere.map(zeile).join('') + '</ul></details>'
        : '') +
      '</details>';
  }

  /* ============================================================
   * Brennstofflieferungen
   * ============================================================ */

  var lieferMeldung = null;
  var anspruchMeldung = null;
  var aufgabeMeldung = null;
  var bearbeiteLieferung = null;   // id der Lieferung im Bearbeitungsmodus
  var bearbeiteAnspruch = null;    // id oder 'neu'
  /* Was zuletzt im Anspruchsformular stand, falls das Speichern an
     einer Prüfung scheiterte. Ohne das wurde das Formular aus der
     Vorlage neu gezeichnet und warf jede Eingabe weg: Wer fünf
     Felder füllte und bei einem danebenlag, fing von vorn an – und
     bekam beim zweiten Versuch eine Meldung über ein Feld, das er
     längst ausgefüllt hatte. */
  var anspruchEntwurf = null;
  var bearbeiteAufgabe = null;     // id oder 'neu'
  var bearbeiteGeraet = null;      // id oder 'neu'
  var geraetMeldung = null;
  /* Welche Dokumentzeile ihre Handlungen zeigt, oder null.
     ------------------------------------------------------------
     "öffnen" und "löschen" standen an jeder Zeile. Bei vier
     Dokumenten also achtmal, obwohl Löschen die seltenste
     Handlung von allen ist. Jetzt zeigt sie nur die Zeile, die
     angetippt wurde. */
  var dokOffen = null;
  /* Woran das Speichern gerade arbeitet, oder null.
     ------------------------------------------------------------
     Ein Gerät mit drei Aufnahmen braucht spürbar Zeit: Jedes Bild
     wird erst verkleinert - das rechnet das Telefon selbst - und
     dann einzeln hochgeladen. Vorher passierte in dieser Zeit
     sichtbar nichts: Der Knopf blieb stehen, die Seite blieb
     stehen, und wer nicht wusste, was im Hintergrund läuft,
     drückte ein zweites Mal. */
  var speicherStand = null;
  /* Vorgabe ist die einfache Ansicht. Wer eine Akte öffnet, will
     meist eines von drei Dingen: wo gekauft, bis wann geschützt,
     wo die Rechnung liegt. Fristen, Wartung und Störungen sind
     seltener und eine Umschaltung entfernt. */

  /* Welcher Reiter in der einfachen Ansicht offen ist. Nicht
     gespeichert: Die Wahl gehört zum Hinsehen, nicht zu den
     Einstellungen, und beim nächsten Öffnen beginnt man wieder
     oben. */
  var inlineFeld = null;   // welches Feld gerade direkt bearbeitet wird
  var inlineMeldung = null;
  var abgleichFrage = null;   // Rückfrage beim Wiedereinschalten
  var abgleichMeldung = null;
  var bildLauf = false;       // ein Bild wird gerade gespeichert
  var bildMeldung = null;
  var belegFormular = null;   // null, 'rechnung' oder 'handbuch'
  var hbSuche = null;         // null, {laeuft}, {funde}, {leer} oder {fehler}
  var belegMeldung = null;
  var loeschFrage = null;          // { art, id, aufgabeId }

  /* Nichts wird auf einen Klick gelöscht. Der erste Klick stellt die
     Frage, der zweite führt sie aus. */
  function loeschKnoepfe(art, id, aufgabeId) {
    var gefragt = loeschFrage && loeschFrage.art === art && loeschFrage.id === id;
    if (gefragt) {
      /* Die Frage steht in einer eigenen Zeile, die Antworten darunter.
         So liegt "Ja, löschen" nicht dort, wo eben noch "löschen" war:
         Ein versehentlicher Doppeltipp löscht nichts. */
      return '<span class="loeschfrage"><span class="loeschtext">Wirklich löschen?</span>' +
        '<button type="button" class="knopf gefahr" data-loeschen-ja="1">Ja, löschen</button>' +
        '<button type="button" class="knopf zart" data-loeschen-nein="1">Abbrechen</button></span>';
    }
    return '<button type="button" class="knopf zart" data-loeschen-frage="' + esc(art) +
      '" data-id="' + esc(id) + '"' + (aufgabeId ? ' data-aufgabe="' + esc(aufgabeId) + '"' : '') +
      '>löschen</button>';
  }

  function loeschenAusfuehren() {
    if (!loeschFrage) return;
    var f = loeschFrage;
    loeschFrage = null;

    if (f.art === 'lieferung') {
      geraet.lieferungen = (geraet.lieferungen || []).filter(function (x) { return x.id !== f.id; });
      if (bearbeiteLieferung === f.id) bearbeiteLieferung = null;
      lieferMeldung = { art: 'hinweis', text: 'Lieferung gelöscht.' };
    } else if (f.art === 'erledigung') {
      var auf = findeAufgabe(f.aufgabeId);
      if (auf) {
        auf.erledigungen = (auf.erledigungen || []).filter(function (x) { return x.id !== f.id; });
        meldungen[f.aufgabeId] = { art: 'hinweis', text: 'Erledigung gelöscht.' };
      }
    } else if (f.art === 'stoerung') {
      geraet.stoerungen = (geraet.stoerungen || []).filter(function (x) { return x.id !== f.id; });
    } else if (f.art === 'anspruch') {
      geraet.ansprueche = (geraet.ansprueche || []).filter(function (x) { return x.id !== f.id; });
      if (bearbeiteAnspruch === f.id) bearbeiteAnspruch = null;
    } else if (f.art === 'beleg') {
      belegEntfernen(f.id);
      return;
    } else if (f.art === 'serie') {
      /* Eine Serie ist eine Sache: vier Fragen für eine
         Entscheidung wären vier Gelegenheiten, auf halbem Weg
         aufzuhören und drei Seiten eines Handbuchs zu behalten. */
      var weg = (geraet.dokumente || []).filter(function (d) { return d.serie === f.id; });
      loeschFrage = null;
      var reihe = Promise.resolve();
      weg.forEach(function (d) {
        reihe = reihe.then(function () { return belegEntfernen(d.id, true); });
      });
      belegMeldung = { art: 'hinweis',
        text: weg.length + ' Seiten entfernt.' };
      reihe.then(function () { return sichern(); }).then(function () { zeichnen(); });
      return;
    } else if (f.art === 'geraet') {
      /* Die Dokumente einsammeln, solange das Gerät noch in der
         Liste steht - gleich ist es weg, und mit ihm der einzige
         Verweis auf seine Dateien in Drive. */
      var wegGeraet = geraete.filter(function (x) { return x.id === f.id; })[0];
      var wegDokumente = (wegGeraet && wegGeraet.dokumente)
        ? wegGeraet.dokumente.slice() : [];
      geraete = geraete.filter(function (x) { return x.id !== f.id; });
      objekt.geraete = geraete;
      if (aktivIdx >= geraete.length) aktivIdx = Math.max(0, geraete.length - 1);
      geraet = geraete[aktivIdx] || null;
      /* Das angesehene Gerät ist weg – zurück zur Übersicht, statt
         wortlos ein anderes zu zeigen.

         Vorher die Dateien des Geräts abräumen, und zwar abgewartet:
         Ein Seitenwechsel mitten in der Aufräumaktion bricht sie ab,
         und die Fotos blieben liegen. Schlägt sie fehl, geht es
         trotzdem weiter – das Gerät ist gelöscht, und der nächste
         Löschvorgang räumt nach. */
      sichern()
        .then(function () {
          /* Erst Drive, dann der lokale Speicher: Das Aufräumen
             unten löscht die Datei hier, und ohne sie wäre in
             Drive nichts mehr zuzuordnen, falls die Kennung
             fehlt. */
          return window.App.belegeEntfernen
            ? window.App.belegeEntfernen(wegDokumente) : null;
        })
        .then(function () {
          return window.App.belegeAufraeumen
            ? window.App.belegeAufraeumen() : null;
        })
        .catch(function (e) { if (window.console) console.warn(e); })
        .then(function () { window.location.href = 'index.html'; });
      return;
    } else if (f.art === 'aufgabe') {
      geraet.aufgaben = (geraet.aufgaben || []).filter(function (x) { return x.id !== f.id; });
      if (bearbeiteAufgabe === f.id) bearbeiteAufgabe = null;
    }
    sichern();
  }

  /**
   * Welche Ansprüche hängen an einer Störung? Eine Störung zu löschen
   * entfernt nicht automatisch die Verlängerung oder den Anspruch, der
   * daraus entstanden ist – das muss sichtbar sein, sonst bleibt eine
   * Frist ohne Begründung stehen.
   */
  function abhaengigeAnsprueche(stoerungId) {
    var treffer = [];
    (geraet.ansprueche || []).forEach(function (a) {
      (a.verlaengerungen || []).forEach(function (v) {
        if (v.stoerungId === stoerungId) {
          treffer.push('Verlängerung um ' + v.monate + ' Monate');
        }
      });
    });
    return treffer;
  }

  /* Texteingaben in ganzzahlige Einheiten wandeln, ohne den Umweg
     über Fließkomma: der Nachkommateil wird als Zeichenkette auf
     zwei Stellen gebracht und ganzzahlig angehängt. */
  function zuHundertstel(text) {
    var t = String(text == null ? '' : text).trim().replace(/\s/g, '').replace(',', '.');
    if (!/^\d+(\.\d{0,2})?$/.test(t)) return null;
    var teile = t.split('.');
    var ganz = parseInt(teile[0], 10);
    var nk = (teile[1] || '').padEnd(2, '0');
    return ganz * 100 + parseInt(nk, 10);
  }

  function lieferungAusFeldern(id) {
    var wert = function (f) { var e = document.getElementById(f); return e ? e.value : ''; };
    var voll = document.getElementById('lvoll');

    return {
      id: id,
      datum: wert('ldatum'),
      einheit: 'liter',
      mengeHundertstel: zuHundertstel(wert('lmenge')),
      gesamtCent: zuHundertstel(wert('lpreis')),
      volltankung: voll ? voll.checked : false,
      lieferant: wert('llieferant'),
      belegDokumentId: null
    };
  }

  /** Prüft eine Lieferung aus dem Formular. Leere Liste heißt: in Ordnung. */
  function lieferungPruefen(neu) {
    var fehler = BR.pruefeLieferung(neu, F.istGueltigesDatum)
      .filter(function (h) { return h.schwere === 'fehler'; });

    if (neu.mengeHundertstel === null) {
      fehler.push({ text: 'Die Menge ist keine gültige Zahl, zum Beispiel 2500 oder 2500,50.' });
    }
    if (neu.gesamtCent === null) {
      fehler.push({ text: 'Der Preis ist keine gültige Zahl, zum Beispiel 2250,00.' });
    }
    if (neu.datum && F.istGueltigesDatum(neu.datum) && neu.datum > stichtagStand) {
      fehler.push({ text: 'Das Lieferdatum liegt nach dem Stichtag.' });
    }

    return fehler;
  }

  function lieferungEintragen() {
    var neu = lieferungAusFeldern('lf_' + Date.now());
    var fehler = lieferungPruefen(neu);
    if (fehler.length) {
      lieferMeldung = { art: 'fehler', text: fehler.map(function (f) { return f.text; }).join(' ') };
      zeichnen(); return;
    }

    geraet.lieferungen = (geraet.lieferungen || []).concat([neu]);
    lieferMeldung = { art: 'erfolg',
      text: BR.mengeText(neu.mengeHundertstel, 'liter') + ' für ' + BR.eurText(neu.gesamtCent) +
            ' eingetragen (' + BR.preisText(neu) + ').' };
    sichern();
  }

  function lieferungAendern() {
    if (!bearbeiteLieferung) return;
    var geaendert = lieferungAusFeldern(bearbeiteLieferung);
    var fehler = lieferungPruefen(geaendert);
    if (fehler.length) {
      lieferMeldung = { art: 'fehler', text: fehler.map(function (f) { return f.text; }).join(' ') };
      zeichnen(); return;
    }

    geraet.lieferungen = (geraet.lieferungen || []).map(function (x) {
      if (x.id !== bearbeiteLieferung) return x;
      /* Felder übernehmen, aber Notiz und Belegverweis behalten –
         die stehen nicht im Formular und gingen sonst verloren. */
      geaendert.notiz = x.notiz;
      geaendert.belegDokumentId = x.belegDokumentId;
      return geaendert;
    });

    bearbeiteLieferung = null;
    lieferMeldung = { art: 'erfolg', text: 'Lieferung geändert.' };
    sichern();
  }

  function lieferungen() {
    var liste = BR.sortiert(geraet.lieferungen, F.istGueltigesDatum);
    var einheit = liste.length ? liste[0].einheit : 'liter';

    var zeilen = liste.slice().reverse().map(function (e) {
      var inArbeit = bearbeiteLieferung === e.id;
      return '<li' + (inArbeit ? ' class="inarbeit"' : '') + '>' +
        '<span><span class="titel">' + BR.mengeText(e.mengeHundertstel, e.einheit) + '</span> ' +
        (e.volltankung
          ? '<span class="modus plan" title="Bis zur gewohnten Höhe befüllt">voll</span>'
          : '<span class="modus" title="Teilbefüllung – verfälscht die Abschnittsrechnung">teilweise</span>') +
        '<br><span class="zusatz">' + deDatum(e.datum) +
        (e.lieferant ? ' · ' + esc(e.lieferant) : '') +
        (e.notiz ? '<br>' + esc(e.notiz) : '') + '</span>' +
        '<span class="zeilenknoepfe">' +
          (inArbeit
            ? '<span class="zusatz">wird bearbeitet</span>'
            : '<button type="button" class="knopf zart" data-lf-bearbeiten="' + esc(e.id) + '">bearbeiten</button> ' +
              loeschKnoepfe('lieferung', e.id)) +
        '</span></span>' +
        '<span class="wert">' + BR.eurText(e.gesamtCent) +
        '<br><span class="zusatz">' + BR.preisText(e) + '</span></span></li>';
    }).join('');

    /* Gesamtspanne */
    var sp = BR.verbrauchSpanne(geraet.lieferungen, F.istGueltigesDatum, F.tageZwischen);
    var spanneHtml = sp.belastbar
      ? '<div class="kennzahl">' +
          '<div class="gross">' + BR.mengeText(Math.round(sp.proJahrHundertstel), einheit) + '</div>' +
          '<div class="zusatz">hochgerechnet je Jahr · ' +
          BR.eurText(Math.round(sp.kostenProTagCent * 365)) + ' Brennstoffkosten</div>' +
          '<div class="zusatz">Grundlage: ' + BR.mengeText(sp.mengeHundertstel, einheit) +
          ' in ' + sp.tage + ' Tagen, ' + deDatum(sp.von) + ' bis ' + deDatum(sp.bis) + '</div>' +
        '</div>'
      : '<p class="leerhinweis">' + esc(sp.grund) + '</p>';

    /* Abschnitte */
    var ab = BR.verbrauchsAbschnitte(geraet.lieferungen, F.istGueltigesDatum, F.tageZwischen);
    var abHtml = ab.length
      ? '<ul class="liste">' + ab.slice().reverse().map(function (a) {
          return '<li><span><span class="titel">' + deDatum(a.von) + ' bis ' + deDatum(a.bis) + '</span><br>' +
            '<span class="zusatz">' + a.tage + ' Tage · ' + BR.mengeText(a.mengeHundertstel, einheit) + '</span>' +
            (a.belastbar ? '' : '<br><span class="warnung">' + esc(a.grund) + '</span>') + '</span>' +
            '<span class="wert ' + (a.belastbar ? '' : 'bald') + '">' +
            (a.proTagHundertstel / 100).toFixed(1).replace('.', ',') + ' l<br>' +
            '<span class="zusatz">je Tag</span></span></li>';
        }).join('') + '</ul>'
      : '';

    /* Jahre */
    var jahre = BR.jahresUebersicht(geraet.lieferungen, F.istGueltigesDatum);
    var jahrHtml = jahre.length
      ? '<ul class="liste">' + jahre.slice().reverse().map(function (j) {
          return '<li><span><span class="titel">' + esc(j.jahr) + '</span><br>' +
            '<span class="zusatz">' + j.anzahl + ' Lieferung' + (j.anzahl > 1 ? 'en' : '') + ' · ' +
            BR.preisText(j.schnittPreisProBezug, einheit) + ' im Schnitt</span></span>' +
            '<span class="wert">' + BR.mengeText(j.mengeHundertstel, einheit) + '<br>' +
            '<span class="zusatz">' + BR.eurText(j.gesamtCent) + '</span></span></li>';
        }).join('') + '</ul>'
      : '';

    var meldung = lieferMeldung
      ? '<p class="meldung ' + esc(lieferMeldung.art) + '">' + esc(lieferMeldung.text) + '</p>'
      : '';

    return spanneHtml +
      '<h3 class="ablaufkopf">Verbrauch je Abschnitt</h3>' + abHtml +
      '<h3 class="ablaufkopf">Nach Jahren</h3>' + jahrHtml +
      '<h3 class="ablaufkopf">Lieferungen</h3>' +
      '<ul class="liste">' + zeilen + '</ul>' +
      lieferFormular(meldung);
  }

  /* Ein Formular für beides. Im Bearbeitungsmodus ist es vorbelegt,
     immer offen und hat einen Abbruchknopf. */
  function lieferFormular(meldung) {
    var vorlage = bearbeiteLieferung
      ? (geraet.lieferungen || []).filter(function (x) { return x.id === bearbeiteLieferung; })[0]
      : null;

    var zahl = function (h) {
      if (!vorlage || !Number.isFinite(h)) return '';
      return (h / 100).toFixed(2).replace('.', ',');
    };

    return '<details class="katalog"' + (bearbeiteLieferung ? ' open' : '') + '>' +
      '<summary>' + (vorlage ? 'Lieferung bearbeiten' : 'Lieferung eintragen') + '</summary>' +
        '<div class="felder">' +
          '<label class="feld"><span>Datum</span><input type="date" id="ldatum" max="' +
            esc(stichtagStand) + '" value="' + esc(vorlage ? vorlage.datum : '') + '"></label>' +
          '<label class="feld"><span>Menge in Litern</span><input type="text" id="lmenge" inputmode="decimal" placeholder="2500" value="' +
            esc(vorlage ? zahl(vorlage.mengeHundertstel) : '') + '"></label>' +
          '<label class="feld"><span>Gesamtpreis in Euro</span><input type="text" id="lpreis" inputmode="decimal" placeholder="2250,00" value="' +
            esc(vorlage ? zahl(vorlage.gesamtCent) : '') + '"></label>' +
          '<label class="feld"><span>Lieferant</span><input type="text" id="llieferant" placeholder="Name" value="' +
            esc(vorlage ? (vorlage.lieferant || '') : '') + '"></label>' +
        '</div>' +
        '<label class="schalter"><input type="checkbox" id="lvoll"' +
          (!vorlage || vorlage.volltankung ? ' checked' : '') + '> ' +
        'bis zur gewohnten Höhe befüllt</label>' +
        '<p class="zusatz">Ohne diese Angabe lässt sich der Verbrauch zwischen zwei Lieferungen nicht belastbar berechnen.</p>' +
        meldung +
        (vorlage
          ? '<button type="button" class="knopf" data-lf-speichern="1">Änderung speichern</button> ' +
            '<button type="button" class="knopf zart" data-lf-abbrechen="1">Abbrechen</button>'
          : '<button type="button" class="knopf" data-lieferung="1">Eintragen</button>') +
      '</details>';
  }

  /* Schreibt und zeichnet neu. Der Schreibvorgang läuft weiter,
     auch wenn die Anzeige schon aktualisiert ist – scheitert er,
     erscheint die Meldung in der Kopfzeile. */
  function sichern() {
    zeichnen();
    return window.App.speichern().then(function (r) {
      if (!r.erfolg) zeichnen();
      return r;
    });
  }

  /* ============================================================
   * Direktes Bearbeiten in der einfachen Ansicht
   * ============================================================
   * Ein Klick auf den Wert macht ihn zum Eingabefeld. Enter oder
   * Verlassen speichert, Escape verwirft. Kein eigener Bearbeiten-
   * Modus, weil die einfache Ansicht sonst wieder kompliziert wird.
   */

  /**
   * Bringt eine eingetippte Adresse in Ordnung.
   *
   * "www.google.de" ohne Schema ist für den Browser eine Datei im
   * selben Ordner – daher wird https:// ergänzt. Schemata, mit denen
   * sich Schadcode ausführen ließe, werden abgewiesen: der Verweis
   * landet später in einem anklickbaren Link.
   */
  /**
   * Was als href in die Seite darf.
   *
   * `esc()` maskiert spitze Klammern und Anführungszeichen, aber
   * nicht das Schema: `javascript:…` übersteht es unbeschadet und
   * wird zu einem Link, der beim Klick Code ausführt.
   *
   * `adresseOrdnen()` weist so etwas beim Eingeben ab – aber eine
   * Adresse kann auch anders hereinkommen: über den Drive-Abgleich
   * von einem anderen Gerät, aus einem älteren Stand oder aus einer
   * Datei, die jemand selbst geschrieben hat. Darum wird hier noch
   * einmal geprüft, unmittelbar vor dem Anzeigen. Eine Prüfung am
   * Eingang allein schützt nur den Eingang.
   */
  function sichereAdresse(eingabe) {
    var t = String(eingabe == null ? '' : eingabe).trim();
    if (!t) return '';
    return /^https?:\/\//i.test(t) ? t : '';
  }

  function adresseOrdnen(eingabe) {
    var t = String(eingabe == null ? '' : eingabe).trim();
    if (!t) return { url: '' };

    if (/^(javascript|data|vbscript|file):/i.test(t)) {
      return { fehler: 'Diese Art von Adresse ist hier nicht erlaubt.' };
    }
    if (/^https?:\/\//i.test(t)) return { url: t };
    if (/^\/\//.test(t)) return { url: 'https:' + t };

    /* Sieht es überhaupt nach einer Adresse aus? Ein Punkt im ersten
       Abschnitt und kein Leerzeichen reichen als Unterscheidung. */
    var erster = t.split(/[\/?#]/)[0];
    if (/\s/.test(erster) || erster.indexOf('.') === -1) {
      return { fehler: 'Das sieht nicht nach einer Internetadresse aus, zum Beispiel www.hersteller.de/handbuch.' };
    }
    return { url: 'https://' + t };
  }

  var INLINE = {
    name: {
      label: 'Name', typ: 'text',
      lesen: function () { return geraet.name; },
      schreiben: function (w) {
        if (!String(w).trim()) return 'Ohne Namen ist das Gerät nicht zu finden.';
        geraet.name = String(w).trim();
      }
    },
    standort: {
      label: 'Standort', typ: 'text',
      lesen: function () { return geraet.standort; },
      schreiben: function (w) { geraet.standort = String(w).trim(); }
    },
    hersteller: {
      label: 'Hersteller', typ: 'text',
      lesen: function () { return geraet.identitaet.hersteller; },
      schreiben: function (w) { geraet.identitaet.hersteller = String(w).trim(); }
    },
    modell: {
      label: 'Modell', typ: 'text',
      lesen: function () { return geraet.identitaet.modell; },
      schreiben: function (w) { geraet.identitaet.modell = String(w).trim(); }
    },
    nummer: {
      label: 'Nummer', typ: 'text',
      lesen: function () {
        var n = nummernAusGeraet(geraet).filter(function (x) { return x && x.wert; })[0];
        return n ? n.wert : '';
      },
      schreiben: function (w) {
        var wert = String(w).trim();
        var liste = nummernAusGeraet(geraet);
        var erste = liste.filter(function (x) { return x && x.wert; })[0];
        if (erste) {
          erste.wert = wert;
        } else if (wert) {
          /* Noch keine Nummer: die Art kommt aus dem Herstellerschema,
             damit sie später im richtigen Feld steht. */
          var schema = HS.schemaFuer(geraet.identitaet.hersteller);
          var pflicht = schema.nummern.filter(function (f) {
            return f.pflicht && f.art !== 'modell';
          })[0] || schema.nummern[0];
          liste.push({ art: pflicht ? pflicht.art : 'unbekannt', wert: wert });
        }
        geraet.identitaet.nummern = liste;
      }
    },
    verkaeufer: {
      label: 'Verkäufer', typ: 'text',
      lesen: function () { return geraet.kauf.verkaeufer; },
      schreiben: function (w) { geraet.kauf.verkaeufer = String(w).trim(); }
    },
    kaufdatum: {
      label: 'Kaufdatum', typ: 'datum',
      lesen: function () { return geraet.kauf.datum; },
      schreiben: function (w) {
        if (w && !F.istGueltigesDatum(w)) return 'Das Datum ist ungültig.';
        geraet.kauf.datum = w;
      }
    },
    kategorie: {
      label: 'Kategorie', typ: 'wahl', wahl: function () { return KATEGORIEN; },
      lesen: function () { return geraet.kategorie; },
      anzeige: function () {
        var t = KATEGORIEN.filter(function (k) { return k[0] === geraet.kategorie; })[0];
        return t ? t[1] : geraet.kategorie;
      },
      schreiben: function (w) { geraet.kategorie = w; }
    },
    status: {
      label: 'Status', typ: 'wahl',
      wahl: function () {
        return [['aktiv', 'in Benutzung'], ['in_reparatur', 'in Reparatur'],
                ['ausgemustert', 'ausgemustert'], ['ersetzt', 'ersetzt']];
      },
      lesen: function () { return geraet.status || 'aktiv'; },
      anzeige: function () {
        var t = INLINE.status.wahl().filter(function (k) { return k[0] === (geraet.status || 'aktiv'); })[0];
        return t ? t[1] : geraet.status;
      },
      schreiben: function (w) { geraet.status = w; }
    },
    kaufart: {
      label: 'Gekauft als', typ: 'wahl',
      wahl: function () {
        return [['neu', 'neu'], ['gebraucht_haendler', 'gebraucht, vom Händler'],
                ['gebraucht_privat', 'gebraucht, von privat']];
      },
      lesen: function () { return (geraet.kauf && geraet.kauf.art) || 'neu'; },
      anzeige: function () { return F.kaufartVorschlag(INLINE.kaufart.lesen()).text; },
      schreiben: function (w) { geraet.kauf.art = w; }
    },
    notiz: {
      label: 'Notiz', typ: 'text',
      lesen: function () { return geraet.notiz; },
      schreiben: function (w) { geraet.notiz = String(w).trim(); }
    },
    handbuch: {
      label: 'Handbuch', typ: 'text',
      lesen: function () { return (geraet.handbuch && geraet.handbuch.url) || ''; },
      schreiben: function (w) {
        var fertig = adresseOrdnen(w);
        if (fertig.fehler) return fertig.fehler;
        if (!geraet.handbuch) geraet.handbuch = { url: '', quelle: '', dokumentId: null };
        geraet.handbuch.url = fertig.url;
      }
    },
    preis: {
      label: 'Preis', typ: 'geld',
      lesen: function () {
        return geraet.kauf.preisCent ? (geraet.kauf.preisCent / 100).toFixed(2).replace('.', ',') : '';
      },
      schreiben: function (w) {
        var t = String(w).trim();
        if (!t) { geraet.kauf.preisCent = 0; return; }
        var cent = zuHundertstel(t);
        if (cent === null) return 'Der Preis ist keine gültige Zahl, zum Beispiel 29,99.';
        geraet.kauf.preisCent = cent;
      }
    }
  };

  /* Nummern vom Typenschild sind nicht fest, sondern hängen am
     Herstellerschema. Deshalb werden sie bei Bedarf erzeugt statt
     in der Tabelle oben aufgezählt. */
  function inlineFuer(schluessel) {
    if (INLINE[schluessel]) return INLINE[schluessel];
    if (schluessel.indexOf('nummer:') !== 0) return null;

    var art = schluessel.slice(7);
    return {
      label: HS.labelFuer(geraet.identitaet.hersteller, art),
      typ: 'text',
      lesen: function () {
        var n = nummernAusGeraet(geraet).filter(function (x) { return x && x.art === art; })[0];
        return n ? n.wert : '';
      },
      schreiben: function (w) {
        var wert = String(w).trim();
        var liste = nummernAusGeraet(geraet);
        var da = liste.filter(function (x) { return x && x.art === art; })[0];
        if (da) { da.wert = wert; }
        else if (wert) { liste.push({ art: art, wert: wert }); }
        geraet.identitaet.nummern = liste.filter(function (x) { return x && x.wert; });
      }
    };
  }

  /** Wert als anklickbarer Text oder, wenn gerade dran, als Eingabe. */
  function direkt(schluessel, anzeige) {
    var f = inlineFuer(schluessel);
    if (!f) return esc(anzeige || '');

    if (inlineFeld === schluessel) {
      var roh = f.lesen() || '';
      if (f.typ === 'wahl') {
        return '<select class="direkt-feld" id="direkt_' + esc(schluessel) + '" ' +
          'aria-label="' + esc(f.label) + '">' +
          f.wahl().map(function (o) {
            return '<option value="' + esc(o[0]) + '"' + (roh === o[0] ? ' selected' : '') + '>' +
              esc(o[1]) + '</option>';
          }).join('') + '</select>';
      }
      var typ = f.typ === 'datum' ? 'date' : 'text';
      return '<input class="direkt-feld" type="' + typ + '" id="direkt_' + esc(schluessel) + '" ' +
        'value="' + esc(roh) + '" aria-label="' + esc(f.label) + '">';
    }

    var leer = !anzeige || !String(anzeige).trim();
    return '<button type="button" class="direkt' + (leer ? ' leer' : '') +
      '" data-direkt="' + esc(schluessel) + '" title="' + esc(f.label) + ' ändern">' +
      esc(leer ? 'eintragen' : anzeige) + '</button>';
  }

  function direktSpeichern() {
    if (!inlineFeld) return;
    var f = inlineFuer(inlineFeld);
    var feld = document.getElementById('direkt_' + inlineFeld);
    if (!f || !feld) { inlineFeld = null; zeichnen(); return; }

    var fehler = f.schreiben(feld.value);
    if (fehler) {
      inlineMeldung = { art: 'fehler', text: fehler };
      zeichnen(); return;
    }
    inlineFeld = null;
    inlineMeldung = null;
    if (anspruchNachziehen(geraet)) {
      inlineMeldung = { art: 'hinweis', text: 'Gesetzliche Gewährleistung ' +
        'angelegt, ab Übergabe. Unter „Gewährleistung und Garantie" ' +
        'nachzusehen und zu ändern.' };
    }
    geraet.geaendert = new Date().toISOString();
    sichern();
  }

  function direktAbbrechen() {
    inlineFeld = null;
    inlineMeldung = null;
    zeichnen();
  }

  /**
   * Einfache Ansicht: Gerät, wo gekauft, Rechnungen. Sonst nichts.
   * Fristen, Wartung und Störungen bleiben bewusst draußen – wer sie
   * braucht, schaltet um.
   */
  /**
   * Handbuch: entweder eine hochgeladene Datei, die sich direkt
   * öffnen lässt, oder ein Verweis auf die Herstellerseite. Beides
   * kann nebeneinander bestehen – die Datei hat Vorrang, weil sie
   * ohne Netz funktioniert.
   */
  /**
   * Eine Zeile fürs Handbuch, in beiden Ansichten gleich.
   * Liegt eine Datei vor, führt der erste Klick direkt hinein –
   * das ist der Fall, der im Heizungskeller ohne Netz zählt.
   */
  /**
   * Das Handbuch als Zeile - wie jedes andere Dokument auch.
   *
   * Vorher standen hier bis zu fünf Dinge in einer Kette,
   * getrennt durch Mittelpunkte: ein Link zum Hersteller, ein
   * Bearbeitungsfeld, ein Knopf für eine Datei, eine Suche. Durch
   * die Punkte sahen sie alle gleich aus, obwohl das eine die App
   * verlässt, das nächste eine Einstellung ändert und das dritte
   * eine Datei aufnimmt. Dazu kamen leere Teile, die sichtbare
   * Trenner ohne Inhalt erzeugten.
   *
   * Jetzt dieselbe Form wie die Dokumente darunter: oben in einem
   * Satz, woran man ist, darunter leise die Herkunft und rechts
   * die Handlungen. Wer die Liste lesen kann, kann auch diese
   * Zeile lesen.
   */
  function handbuchZelle() {
    var doku = (geraet.dokumente || []).filter(function (d) {
      return d.typ === 'handbuch' && (d.dateiname || d.mime);
    })[0];
    var url = (geraet.handbuch && geraet.handbuch.url) || '';
    var sicher = sichereAdresse(url);

    /* Woran man ist, in einem Satz statt in Knopfbeschriftungen. */
    var stand = doku ? (doku.dateiname || 'Datei hinterlegt')
      : sicher ? 'Beim Hersteller hinterlegt'
      : url ? 'Verweis hinterlegt, aber keine Internetadresse'
      : 'Noch kein Handbuch';

    /* Die Herkunft leise darunter: bei einem Verweis der
       Rechnername, denn der sagt, wo man landet. */
    var woher = doku ? 'Datei auf diesem Gerät'
      : sicher ? sicher.replace(/^https?:\/\//, '').split('/')[0]
      : url ? esc(url)
      : '';

    var tun = [];
    if (doku) {
      tun.push('<button type="button" class="knopf zart" data-beleg-oeffnen="' +
        esc(doku.id) + '">öffnen</button>');
    }
    if (sicher) {
      tun.push('<a href="' + esc(sicher) + '" target="_blank" rel="noopener noreferrer">' +
        'aufrufen</a>');
    }
    if (!doku && belegFormular !== 'handbuch') {
      tun.push('<button type="button" class="knopf zart" data-beleg-neu="handbuch">' +
        'Datei hinzufügen</button>');
    }
    tun.push(direkt('handbuch', (doku || url) ? 'Verweis ändern' : 'Verweis hinterlegen'));

    /* Die Suche steht darunter, nicht in der Reihe: Sie antwortet
       mit mehreren Zeilen, manchmal mit einer Fehlermeldung. */
    var suche = handbuchSuche();

    return '<div class="dokzeile handbuchzeile">' +
        '<span class="dokkopf">' +
          '<span class="doktitel">' + esc(stand) + '</span>' +
        '</span>' +
        '<span class="dokfuss">' +
          '<span class="dokzart">' + woher + '</span>' +
          '<span class="zeilenknoepfe">' +
            tun.filter(function (t) { return String(t).trim() !== ''; }).join(' ') +
          '</span>' +
        '</span>' +
      '</div>' +
      (suche ? '<div class="handbuchsuche">' + suche + '</div>' : '') +
      (belegFormular === 'handbuch' ? belegFormularHtml('handbuch') : '');
  }

  /**
   * Die drei Blöcke der einfachen Ansicht als Reiter.
   *
   * Untereinander waren es drei Überschriften mit wenig darunter -
   * der Bildschirm war lang und wirkte voller, als er war. Als
   * Reiter steht alles auf einer Höhe, und man sieht auf einen
   * Blick, was es überhaupt gibt.
   *
   * Der Anspruch bekommt seinen eigenen Namen als Beschriftung
   * ("Gewährleistung aus dem Kauf", "Herstellergarantie"), denn das
   * ist die Auskunft, die man sucht. Gibt es keinen, fehlt der
   * Reiter - ein leerer Reiter wäre eine Einladung zum Danebengreifen.
   *
   * Nicht gespeichert: Beim nächsten Öffnen beginnt man wieder bei
   * "Gekauft". Das ist der Block, der immer da ist.
   */
  /**
   * Reiter, für beide Ansichten dieselbe Darstellung.
   *
   * `teile`: [{ schl, name, abzeichen, dringend, inhalt }]
   * `offen`: der Schlüssel des offenen Reiters
   * `art`:   'einfach' oder 'voll' - steht im Griff, damit ein
   *          Klick weiß, welcher der beiden Stände gemeint ist.
   *
   * Alle Inhalte stehen im Dokument, verborgen wird nur. Nur den
   * offenen zu zeichnen wäre weniger HTML und wäre falsch: Die
   * Textsuche des Browsers fände dann nichts, was hinter einem
   * anderen Reiter liegt.
   */
  /**
   * Die Sinnbilder der Funktionsleiste.
   *
   * Eine Leiste lebt von Formen, nicht von Wörtern: Bei neun
   * Zeichen Platz liest niemand "Störungen und Reparaturen". Die
   * Umrisse sind bewusst schlicht gehalten - ein Schild, ein
   * Schlüssel, ein Warndreieck, ein Blatt, eine Flamme.
   */
  var LEISTEN_BILD = {
    ansprueche: '<path d="M12 3l7 3v5c0 4.4-3 8.3-7 10-4-1.7-7-5.6-7-10V6z"/>',
    wartung: '<path d="M14.7 6.3a4 4 0 1 0 5 5L15 16l-3.5-3.5z"/>' +
      '<path d="M11.5 12.5L5 19l-1-1 6.5-6.5"/>',
    stoerungen: '<path d="M12 4l9 16H3z"/><path d="M12 10v4"/><path d="M12 17.5v.5"/>',
    dokumente: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/>' +
      '<path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/>',
    brennstoff: '<path d="M12 3c3 4 5 6 5 9a5 5 0 0 1-10 0c0-1.4.6-2.7 1.6-4 .3 1 .9 1.7 1.7 2 ' +
      '-.2-2.5.5-5 1.7-7z"/>'
  };

  /* Was in der Leiste steht - kurz genug für neun Zeichen. Die
     ausführliche Bezeichnung bleibt als Überschrift im Inhalt. */
  var LEISTEN_WORT = {
    ansprueche: 'Schutz', wartung: 'Wartung', stoerungen: 'Störungen',
    dokumente: 'Dokumente', brennstoff: 'Brennstoff'
  };

  /**
   * Die Funktionsleiste am unteren Rand - wie bei VehicleIQ.
   *
   * Reiter in einer Zeile wurden mit jedem Abschnitt enger; fünf
   * Wörter nebeneinander passen auf keinem Telefon. Unten ist
   * Platz, die Leiste steht immer am selben Fleck, und der Daumen
   * kommt hin, ohne dass die Hand wandert.
   *
   * Alle fünf Abschnitte stehen im Dokument, vier davon
   * verborgen. Das kostet beim Zeichnen, hält aber die Textsuche
   * des Browsers am Leben: Eine Rechnungsnummer hinter einem
   * anderen Feld soll sich finden lassen, ohne dass man vorher
   * weiß, wo sie steht.
   */
  /**
   * Holt den offenen Abschnitt an den oberen Rand.
   *
   * Über `scrollBy` statt `scrollTo`, weil nur die Strecke zählt,
   * die der Abschnitt vom Rand entfernt ist - absolute Werte
   * müssten die sicheren Ränder und die Kopfzeile mitrechnen und
   * gingen schief, sobald sich oben etwas ändert.
   *
   * Acht Punkte Luft, damit die Überschrift nicht am Rand klebt.
   * Reicht die Seite nicht so weit, bremst der Browser von
   * selbst - dann steht der Abschnitt eben so weit oben, wie es
   * geht.
   */
  function zumOffenenFeld() {
    if (!window.document || !window.scrollBy) return;
    var auf = document.querySelector('.feld:not([hidden])');
    if (!auf || !auf.getBoundingClientRect) return;
    try {
      luftAnpassen(auf);
      var oben = auf.getBoundingClientRect().top;
      if (Math.abs(oben - 8) > 1) window.scrollBy(0, oben - 8);
    } catch (x) { /* Prüfstand ohne Maße: dann eben nicht. */ }
  }

  /**
   * Macht die Seite so lang, dass jeder Abschnitt nach oben kann.
   *
   * Bei "Störungen" und "Brennstoff" rührte sich nichts, und das
   * sah nach einem kaputten Knopf aus. Es war Arithmetik: Über
   * dem Abschnitt stehen Bild und Stammdaten, zusammen gut
   * tausend Punkte. Darunter steht bei einem kurzen Abschnitt
   * fast nichts. Der Browser kann nur scrollen, solange unten
   * noch etwas kommt - also blieb der Abschnitt auf halber Höhe
   * stehen, und bei den langen Abschnitten (Schutz, Dokumente)
   * fiel es nicht auf, weil sie selbst genug Inhalt mitbringen.
   *
   * Der Platzhalter am Ende wächst deshalb so weit, wie noch
   * gescrollt werden muss. Leerer Raum unter dem letzten Absatz
   * ist der Preis; dafür verhält sich jedes Feld gleich, und
   * gleiches Verhalten ist mehr wert als ein knapper Abschluss.
   */
  function luftAnpassen(auf) {
    var luft = document.querySelector('.leistenluft');
    if (!luft || !luft.style || !window.innerHeight || !document.body) return;

    /* Erst auf das Mindestmaß zurück, sonst misst man die Luft
       vom letzten Mal mit. */
    luft.style.height = GRUNDLUFT + 'px';
    var hoehe = document.body.scrollHeight;
    var obenAbsolut = (window.scrollY || 0) + auf.getBoundingClientRect().top;
    var noetig = obenAbsolut + window.innerHeight - hoehe + GRUNDLUFT;
    luft.style.height = Math.max(GRUNDLUFT, Math.round(noetig)) + 'px';
  }

  /* So viel Platz braucht die Leiste selbst, damit sie das Ende
     der Seite nicht verdeckt. */
  var GRUNDLUFT = 104;

  function leisteHtml(teile, offen) {
    var da = teile.some(function (t) { return t.schl === offen; });
    var jetzt = da ? offen : (teile[0] && teile[0].schl);

    /* Abwechselnd Spitze oben und Spitze unten.
       ----------------------------------------------------------
       Fünf Dreiecke, die ineinandergreifen, belegen zusammen nur
       drei Grundseiten statt fünf: Jedes sitzt in der Lücke
       seiner Nachbarn. Das Wort steht auf der Grundseite, also
       der Spitze gegenüber - dort ist das Dreieck am breitesten.
       Gerechnet auf einem schmalen Telefon von 320 px: vorher
       52,4 px je Wort, jetzt 76,7. "Brennstoff" braucht 66,2 und
       passte vorher auf keinem Gerät unter 390 px. */
    var knoepfe = teile.map(function (t, nr) {
      return '<button type="button" class="leistenknopf ' +
        (nr % 2 ? 'abwaerts' : 'aufwaerts') +
        (t.schl === jetzt ? ' an' : '') + (t.dringend ? ' dringend' : '') +
        '" style="--platz:' + (nr + 1) + '" data-feld="' + esc(t.schl) + '"' +
        (t.schl === jetzt ? ' aria-current="page"' : '') + '>' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
          'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          (LEISTEN_BILD[t.schl] || '') + '</svg>' +
        '<span>' + esc(LEISTEN_WORT[t.schl] || t.name) + '</span>' +
        /* Ein Punkt nur, wenn etwas drängt. Ein grauer Punkt an
           jedem Feld wäre Lärm: Er stünde immer da und sagte
           nie etwas. Was in ihm steckt, steht als Text im Feld
           selbst. */
        (t.dringend ? '<span class="lzahl" aria-hidden="true"></span>' : '') +
        '</button>';
    }).join('');

    /* Die Bewegung gehört an den Wechsel, nicht ans Ankommen.
       Eine Seite, die beim Öffnen hereinwischt, hält nur auf -
       und beim ersten Blick weiss niemand, was sich geändert
       haben soll. Deshalb trägt der Abschnitt die Marke nur,
       wenn der Mensch gerade ein anderes Feld gewählt hat. */
    var frisch = feldGewechselt;
    feldGewechselt = false;

    var inhalte = teile.map(function (t) {
      return '<section class="feld' + (frisch && t.schl === jetzt ? ' gewechselt' : '') +
        '" data-feldteil="' + esc(t.schl) + '"' +
        (t.schl === jetzt ? '' : ' hidden') + '>' +
        '<h2 class="feldkopf">' + esc(t.name) + '</h2>' + t.inhalt + '</section>';
    }).join('');

    return inhalte +
      '<nav class="funktionsleiste" aria-label="Bereiche"><div class="leisteninnen">' +
      knoepfe + '</div></nav>';
  }

  function lagezeile() {
    var sp = window.App.zustand.speicher;
    var sy = window.App.zustand.sync;
    var dauerhaft = sp ? sp.zustand().dauerhaft : false;
    var an = sy ? sy.istAktiv() : false;
    var verbunden = sy && sy.zustand().drive !== 'aus';

    /* "Abgleich abschalten" stand hier neben dem Gerätenamen.
       Das ist eine Einstellung für das ganze Haus, kein Knopf
       für ein Gerät - und ein Fehlgriff kostet den Abgleich
       aller Objekte. Er steht jetzt nur noch in der Übersicht.
       Das Einschalten bleibt: Ist der Abgleich aus, soll die
       Akte keine Sackgasse sein. */
    return '<p class="lage' + (dauerhaft ? '' : ' fluechtig') + (an ? '' : ' abgeschaltet') + '">' +
      esc(window.App.lageText()) +
      (verbunden && !an
        ? ' <button type="button" class="knopf zart" data-abgleich="an">' +
          'Abgleich einschalten</button>'
        : '') +
      '</p>' +
      (abgleichMeldung
        ? '<p class="meldung ' + esc(abgleichMeldung.art) + '">' + esc(abgleichMeldung.text) + '</p>'
        : '') +
      abgleichDialog();
  }

  function standText(b) {
    if (!b) return 'leer';
    return b.geraete + ' Geräte, ' + b.eintraege + ' Einträge' +
      (b.geaendert ? ', zuletzt geändert ' + deDatum(String(b.geaendert).slice(0, 10)) : '');
  }

  /* Beim Wiedereinschalten wird gefragt statt geraten. */
  function abgleichDialog() {
    if (!abgleichFrage) return '';
    return '<div class="abgleichfrage">' +
      '<h3>Welcher Stand soll gelten?</h3>' +
      '<p class="zusatz">Während der Abgleich aus war, haben sich beide Seiten verändert. ' +
      'Die nicht gewählte Seite wird überschrieben.</p>' +
      '<ul class="wahlliste">' +
        '<li><b>Dieses Gerät</b><br><span class="zusatz">' + esc(standText(abgleichFrage.lokal)) + '</span><br>' +
          '<button type="button" class="knopf" data-wahl="lokal">Diesen behalten</button></li>' +
        '<li><b>Drive</b><br><span class="zusatz">' + esc(standText(abgleichFrage.fern)) + '</span><br>' +
          '<button type="button" class="knopf" data-wahl="fern">Drive übernehmen</button></li>' +
        '<li><b>Beide zusammenführen</b><br><span class="zusatz">Je Gerät gewinnt der neuere Stand. ' +
          'Nichts geht verloren, was nur auf einer Seite existiert.</span><br>' +
          '<button type="button" class="knopf zart" data-wahl="zusammen">Zusammenführen</button></li>' +
      '</ul>' +
      (abgleichFrage.empfehlung
        ? '<p class="zusatz">Neuer ist: ' +
          (abgleichFrage.empfehlung === 'fern' ? 'Drive' : 'dieses Gerät') + '.</p>'
        : '') +
      '<button type="button" class="knopf zart" data-wahl-abbrechen="1">Abbrechen, aus lassen</button>' +
      '</div>';
  }

  /**
   * Der Weg zurück, und sonst nichts.
   *
   * Hier stand zusätzlich eine Reiterzeile mit allen Geräten des
   * Haushalts. Sie wiederholte die Übersicht, nur schmaler und
   * abgeschnitten, und schob bei vielen Geräten die Akte selbst aus
   * dem Bild. Gewechselt wird über die Übersicht – ein Weg, der
   * vollständig ist und den es ohnehin gibt.
   */
  function zurueckZeile() {
    return '<p class="zurueck"><a href="index.html">Zur Übersicht ' +
      esc(objekt.name) + '</a></p>';
  }

  function fussnote() {
    return '<p class="fussnote">Alle Fristen sind Orientierungswerte und ersetzen keine Rechtsberatung. ' +
      'Maßgeblich sind die Belege und die vertraglichen Vereinbarungen.</p>';
  }

  /**
   * Der Fortschrittsbalken beim Speichern, oder nichts.
   *
   * Bewusst mit Zahlen statt mit einem endlos kreisenden Ring:
   * "Aufnahme 2 von 3" sagt, wie lange es noch dauert, ein
   * kreisender Ring sagt nur, dass überhaupt etwas läuft.
   */
  function speicherBalken() {
    if (!speicherStand) return '';
    var anteil = speicherStand.gesamt
      ? Math.round((speicherStand.nummer - 1) / speicherStand.gesamt * 100) : 0;
    return '<div class="speichert" role="status" aria-live="polite">' +
      '<p class="speichertwort">' + esc(speicherStand.text) + '</p>' +
      '<span class="speichertbalken" aria-hidden="true">' +
        '<i style="width:' + anteil + '%"></i>' +
      '</span></div>';
  }

  function zeichneHtml(html) {
    var huelle = document.getElementById('huelle');
    /* Die Kopfleiste steht vor allem anderen und wird bei jedem
       Neuzeichnen mitgebaut – sie liegt innerhalb der Hülle, deren
       Inhalt vollständig ersetzt wird. */
    huelle.innerHTML = window.Menue.kopfHtml(T, true) +
      (schalenMeldung
        ? '<p class="meldung ' + esc(schalenMeldung.art) + '">' + esc(schalenMeldung.text) + '</p>'
        : '') + html;
    /* Einmal zeigen, dann weg: beim nächsten Zeichnen ist sie alt. */
    schalenMeldung = null;
    var auf = document.getElementById('menueAuf');
    if (auf) auf.addEventListener('click', function () { if (menue) menue.oeffnen(); });
    leistenhoeheMerken();
    nachZeichnen(huelle);
  }

  /**
   * Die wirkliche Höhe der Funktionsleiste festhalten.
   *
   * Unter der Leiste muss genau so viel Platz frei bleiben, wie
   * sie einnimmt - sonst liegt der letzte Satz der Seite
   * dahinter. Bis zum 29.12.2026 stand dafür eine feste Zahl im
   * CSS: 56 px. Dann wurde die Leiste zur Dreieckskette und 88 px
   * hoch, die Zahl blieb stehen, und die letzte Zeile der
   * Fussnote verschwand.
   *
   * Eine Zahl, die jemand bei jeder Änderung nachziehen muss, ist
   * eine Zahl, die irgendwann falsch ist. Darum wird die Höhe
   * gemessen. Das zählt auch den Sicherheitsrand unten mit, den
   * das Telefon meldet - auf einem Gerät mit drei Tasten sind das
   * noch einmal rund 48 px, auf einem ohne gar keine.
   */
  function leistenhoeheMerken() {
    var leiste = document.querySelector('.funktionsleiste');
    if (!leiste) return;
    var hoch = Math.ceil(leiste.getBoundingClientRect().height);
    if (hoch > 0) {
      document.documentElement.style.setProperty('--leistenhoehe', hoch + 'px');
    }
  }

  function zeichnen() {
    hinweisZaehler = 0;
    geraet = geraete[aktivIdx] || null;

    /* Ohne Gerät gibt es nichts anzuzeigen außer dem Formular. */
    if (!geraet && bearbeiteGeraet !== 'neu') bearbeiteGeraet = 'neu';
    if (!geraet) {
      /* Auch hier der Stand aus dem Rechnungsscan: dies ist der Weg
         beim allerersten Gerät, und genau dort wird gescannt. */
      zeichneHtml(zurueckZeile() +
        geraetFormular(scanGeraet || leeresGeraet()) + fussnote());
      return;
    }
    var stichtagFeld = document.getElementById('stichtag');
    if (stichtagFeld && F.istGueltigesDatum(stichtagFeld.value)) {
      stichtagStand = stichtagFeld.value;
    }
    var stichtag = stichtagStand;

    var aktive = geraet.ansprueche.filter(function (a) { return a.aktiv !== false; });

    /* Zahlen für die Kopfzeilen der Blöcke. */
    var zaehlwerk = (function () {
      var abgelaufen = 0, laufend = 0;
      aktive.forEach(function (a) {
        try {
          var st = F.anspruchsAuskunft(a, stichtag, 30).status;
          if (st === 'abgelaufen') abgelaufen += 1; else laufend += 1;
        } catch (e) { /* fehlerhafte Ansprüche zählen nirgends mit */ }
      });

      var offen = 0, gesamt = 0;
      (geraet.aufgaben || []).forEach(function (auf) {
        var f = F.naechsteFaelligkeit(auf, stichtag);
        if (!f || f.fehler) return;
        gesamt += 1;
        if (f.status === 'abgelaufen' || f.status === 'bald' || f.status === 'laeuft_heute_ab') offen += 1;
      });

      var brennText = '';
      if (geraet.lieferungen && geraet.lieferungen.length) {
        var sp = BR.verbrauchSpanne(geraet.lieferungen, F.istGueltigesDatum, F.tageZwischen);
        brennText = sp.belastbar
          ? BR.mengeText(Math.round(sp.proJahrHundertstel), geraet.lieferungen[0].einheit) + ' im Jahr'
          : geraet.lieferungen.length + ' Lieferungen';
      }

      return {
        anspruchText: abgelaufen ? abgelaufen + ' abgelaufen, ' + laufend + ' laufend'
                                 : laufend + ' laufend',
        anspruchDringend: abgelaufen > 0,
        wartungText: offen ? offen + ' von ' + gesamt + ' fällig' : gesamt + ' Aufgaben',
        wartungDringend: offen > 0,
        brennstoffText: brennText,
        stoerungText: (geraet.stoerungen || []).length
          ? (geraet.stoerungen || []).length + ' erfasst' : 'keine erfasst',
        dokumentText: (geraet.dokumente || []).length + ' Dateien'
      };
    })();


    var html =
      zurueckZeile() +
      lagezeile() +
      speicherBalken() +
      (bearbeiteGeraet
        ? geraetFormular(bearbeiteGeraet === 'neu' ? (scanGeraet || leeresGeraet()) : geraet)
        : schild());

    /* Beim Anlegen endet die Seite hier.
       -------------------------------------------------------
       Darunter standen bisher Schutz, Wartung, Störungen,
       Dokumente und Brennstoff - vom zuletzt geöffneten Gerät.
       Wer ein neues Gerät anlegt, sieht also die Fristen eines
       anderen und die Leiste lädt ein, dorthin zu wechseln,
       mitten im Ausfüllen. */
    if (bearbeiteGeraet === 'neu') {
      zeichneHtml(html + fussnote() +
        '<div class="leistenluft" aria-hidden="true"></div>');
      return;
    }

    html +=
      leisteHtml([
      /* Dokumente zuerst, und beim Öffnen gleich offen:
         Rechnung, Handbuch und Garantiekarte sind das, wofür die
         Akte am häufigsten aufgeschlagen wird - und der Daumen
         liegt links. */
      teil('dokumente', 'Dokumente', zaehlwerk.dokumentText,
        dokumente() + nachtragKaesten(), false),

      teil('ansprueche', 'Gewährleistung und Garantie',
        zaehlwerk.anspruchText,
        stichtagZeile() +
        (aktive.length > 1
          ? '<p class="unterzeile">Mehrere Ansprüche laufen parallel, mit verschiedenen Ansprechpartnern.</p>'
          : '') +
        aktive.map(function (a) { return anspruchZeile(a, stichtag); }).join('') +
        (bearbeiteAnspruch === 'neu'
          ? anspruchFormular(anspruchEntwurf || leererAnspruch()) : '') +
        (anspruchMeldung
          ? '<p class="meldung ' + esc(anspruchMeldung.art) + '">' + esc(anspruchMeldung.text) + '</p>'
          : '') +
        (bearbeiteAnspruch ? '' :
          '<button type="button" class="knopf zart" data-an-neu="1">Anspruch hinzufügen</button>'),
        zaehlwerk.anspruchDringend),

      teil('wartung', 'Wartung', zaehlwerk.wartungText,
        wartung(stichtag) + vorlagenListe(), zaehlwerk.wartungDringend),


      teil('stoerungen', 'Störungen und Reparaturen', zaehlwerk.stoerungText,
        '<p class="unterzeile">Zwei Angaben entscheiden, was rechtlich folgt: wer repariert hat und ob du bezahlt hast.</p>' +
        stoerungsAblauf() +
        '<h3 class="ablaufkopf">Verlauf</h3>' + historie(), false),

      /* Die Leiste hat immer fünf Felder, auch bei einem
         Fernseher. Eine Leiste, die je nach Gerät die Plätze
         tauscht, zwingt zum Lesen - und der Daumen soll treffen,
         ohne hinzusehen. Ohne Lieferungen steht hier, wie welche
         hereinkommen. */
      teil('brennstoff', 'Brennstoff', zaehlwerk.brennstoffText,
        geraet.lieferungen
          ? '<p class="unterzeile">Aus den Lieferungen ergibt sich der Verbrauch – belastbar nur, wenn bis zur gewohnten Höhe befüllt wurde.</p>' +
            lieferungen()
          : leerzustand('brennstoff', 'Dieses Gerät verbraucht keinen Brennstoff.',
              'Heizöl, Pellets oder Gas trägst du über <b>Alle Angaben bearbeiten</b> ' +
              'ein; danach steht hier der Verbrauch.'), false)
      ], vollReiter) +

      fussnote() +
      /* Luft unter allem: Die Leiste schwebt über der Seite und
         verdeckte sonst das Ende - und das Ende ist oft genau
         der Knopf, den man sucht. */
      '<div class="leistenluft" aria-hidden="true"></div>';

    zeichneHtml(html);

    /* Der Ablauf wird bei jedem Neuaufbau neu erzeugt – Eingaben
       kommen aus dem Zustandsobjekt zurück, damit nichts verloren geht. */
    /* nur noch Verdrahtung; der Aufbau steckt in zeichnen() */
  }

  function nachZeichnen(huelle) {
    /* Die drei Dateifelder des Assistenten. Sie sammeln nur -
       gespeichert wird erst beim Anlegen, wenn das Gerät eine
       Kennung hat, zu der ein Dokument gehören kann. */
    ['bild', 'typenschild', 'kaufbeleg'].forEach(function (welche) {
      var f = huelle.querySelector('#anl_' + welche);
      if (!f) return;
      f.addEventListener('change', function () {
        var d = this.files && this.files[0];
        this.value = '';
        if (!d) return;
        scanGeraet = entwurfSichern(scanGeraet || leeresGeraet());
        anlegeFotos[welche] = d;
        zeichnen();
      });
    });

    /* Das Dateifeld fuer den Rechnungsscan. Es wird bei jedem
       Neuaufbau ersetzt, also hier und nicht einmalig verdrahtet. */
    var bildfeld = huelle.querySelector('#ge_bilddatei');
    if (bildfeld) {
      bildfeld.addEventListener('change', function () {
        var d = this.files && this.files[0];
        /* Zurücksetzen, damit dasselbe Bild noch einmal gewählt
           werden kann - sonst feuert change beim zweiten Mal nicht. */
        this.value = '';
        bildAufnehmen(d);
      });
    }

    /* Die Bilder kommen nach. Die Seite steht da, die Adressen
       werden aus der Datenbank geholt und eingesetzt - auf sie zu
       warten, bevor etwas sichtbar ist, wäre derselbe Fehler wie
       beim Start. */
    var bst = bildStelle();
    if (bst) bst.einsetzen(huelle);

    var schildfeld = huelle.querySelector('#ge_schilddatei');
    if (schildfeld) {
      schildfeld.addEventListener('change', function () {
        var d = this.files && this.files[0];
        this.value = '';
        schildStarten(d);
      });
    }

    var rechnung = huelle.querySelector('#ge_rechnungdatei');
    if (rechnung) {
      rechnung.addEventListener('change', function () {
        var d = this.files && this.files[0];
        /* Zurücksetzen, damit dieselbe Datei noch einmal gewählt
           werden kann – sonst feuert change beim zweiten Mal nicht. */
        this.value = '';
        scanStarten(d);
      });
    }

    /* Das Eingabefeld beim direkten Bearbeiten: Enter speichert,
       Escape verwirft, Verlassen speichert ebenfalls. */
    if (inlineFeld) {
      var dfeld = document.getElementById('direkt_' + inlineFeld);
      if (dfeld) {
        dfeld.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') { e.preventDefault(); direktSpeichern(); }
          else if (e.key === 'Escape') { e.preventDefault(); direktAbbrechen(); }
        });
        dfeld.addEventListener('blur', function () {
          if (inlineFeld) direktSpeichern();
        });
      }
    }

    /* Vorschau der berechneten Frist. Schreibt nur in ein einzelnes
       Element – ein Neuzeichnen würde den Fokus aus dem Feld reißen. */
    function vorschauAnspruch() {
      var ziel = document.getElementById('an_vorschau');
      if (!ziel) return;
      var vorlage = bearbeiteAnspruch === 'neu' ? leererAnspruch()
        : (geraet.ansprueche || []).filter(function (x) { return x.id === bearbeiteAnspruch; })[0];
      if (!vorlage) return;
      try {
        var a = anspruchAusFeldern(vorlage);
        var fehler = anspruchPruefen(a);
        ziel.textContent = fehler.length ? '—' : deDatum(F.berechneAnspruchEnde(a).ende);
      } catch (e) { ziel.textContent = '—'; }
    }

    function vorschauAufgabe() {
      var ziel = document.getElementById('au_vorschau');
      if (!ziel) return;
      var vorlage = bearbeiteAufgabe === 'neu' ? leereAufgabe() : findeAufgabe(bearbeiteAufgabe);
      if (!vorlage) return;
      var auf = aufgabeAusFeldern(vorlage);
      if (aufgabePruefen(auf).length) { ziel.textContent = '—'; return; }
      var f = F.naechsteFaelligkeit(auf, stichtagStand);
      ziel.textContent = (f && f.faellig) ? deDatum(f.faellig) : '—';
    }

    ['an_art','an_rolle','an_name','an_bezug','an_bauteil','an_beginnkey',
     'an_beginn','an_dauer','an_manuell','an_grundlage','an_aktiv'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) { el.addEventListener('input', vorschauAnspruch); el.addEventListener('change', vorschauAnspruch); }
    });
    /* Wechselt die Rolle, folgt der Name – aber nur, solange dort
       nichts von Hand steht oder nur der Vorschlag der vorigen
       Rolle. Was jemand selbst getippt hat, wird nicht überschrieben. */
    var rolleFeld = document.getElementById('an_rolle');
    var nameFeld = document.getElementById('an_name');
    if (rolleFeld && nameFeld) {
      rolleFeld.addEventListener('change', function () {
        var jetzt = String(nameFeld.value || '').trim();
        var warVorschlag = !jetzt || ['verkaeufer', 'hersteller', 'werkstatt']
          .some(function (r) { return jetzt === String(nameFuerRolle(r) || '').trim(); });
        if (!warVorschlag) return;
        nameFeld.value = nameFuerRolle(rolleFeld.value);
        vorschauAnspruch();
      });
    }

    ['au_titel','au_wert','au_einheit','au_basis','au_anker','au_vorlauf','au_aktiv'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) { el.addEventListener('input', vorschauAufgabe); el.addEventListener('change', vorschauAufgabe); }
    });

    var herstFeld = document.getElementById('ge_hersteller');
    if (herstFeld) {
      herstFeld.addEventListener('change', function () {
        var ziel = document.getElementById('ge_nummern');
        if (!ziel) return;
        /* Bereits getippte Werte retten, bevor das Schema wechselt. */
        var bisher = [];
        var alt = document.querySelectorAll('.ge_nummer');
        for (var i = 0; i < alt.length; i++) {
          if (alt[i].value) bisher.push({ art: alt[i].getAttribute('data-art'), wert: alt[i].value });
        }
        ziel.innerHTML = nummernFelder(this.value, bisher);
      });
    }
    var kaufartFeld = document.getElementById('ge_kaufart');
    if (kaufartFeld) {
      kaufartFeld.addEventListener('change', function () {
        var ziel = document.getElementById('ge_kaufhinweis');
        if (ziel) ziel.textContent = kaufHinweisText(this.value, bearbeiteGeraet === 'neu');
      });
    }

    var katFeld = document.getElementById('ge_kategorie');
    if (katFeld) {
      katFeld.addEventListener('change', function () {
        var ziel = document.getElementById('ge_stufe');
        if (!ziel) return;
        var u = SH.bewerteAnliegen(this.value, '');
        ziel.textContent = STUFENTEXT[u.stufe] || '';
        ziel.className = 'stufenzeile ' + u.stufe;
      });
    }

    var symFeld = document.getElementById('sym');
    if (symFeld) {
      symFeld.addEventListener('input', function () { ablauf.symptom = this.value; });
    }
    ['traeger', 'bezahlt', 'abnahme', 'firma'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('change', function () { ablaufLesen(); });
    });

    /* Diese beiden gehören zum Objekt und wurden bisher nur im
       Arbeitsspeicher geändert – ohne sichern() war die Einstellung
       nach dem Neuladen wieder weg. */
    var nutz = document.getElementById('knutzung');
    if (nutz) nutz.addEventListener('change', function () {
      objektKontext.nutzung = this.value;
      objekt.gebaeude = objektKontext;
      vorlagenMeldung = null; sichern();
    });
    var einh = document.getElementById('keinheiten');
    if (einh) einh.addEventListener('change', function () {
      var n = parseInt(this.value, 10);
      objektKontext.einheiten = (n > 0 && n < 1000) ? n : 1;
      objekt.gebaeude = objektKontext;
      vorlagenMeldung = null; sichern();
    });

    /* Suche und Stichtag gibt es nur in der vollen Ansicht. In der
       einfachen Ansicht und im Geräteformular fehlen sie, und ein
       ungeprüfter Zugriff bricht den ganzen Aufbau ab. */
    var stich = document.getElementById('stichtag');
    if (stich) stich.addEventListener('change', zeichnen);

    var zurueck = document.getElementById('stichtagHeute');
    if (zurueck) zurueck.addEventListener('click', function () {
      stichtagStand = heute();
      /* Auch ins Feld schreiben: zeichnen() liest es als Erstes aus
         und setzte den Stichtag sonst gleich wieder auf den alten
         Wert zurück. */
      var feld = document.getElementById('stichtag');
      if (feld) feld.value = stichtagStand;
      zeichnen();
    });
  }

  /* Hinweisblasen: einmalig delegiert, damit Neuaufbauten nichts doppeln.
     Hover deckt nur Mauszeiger ab, Tippen und Tastatur brauchen dies hier. */
  function alleSchliessen(ausser) {
    var knoepfe = document.querySelectorAll('.hinweis > button[aria-expanded="true"]');
    for (var i = 0; i < knoepfe.length; i++) {
      if (knoepfe[i] !== ausser) knoepfe[i].setAttribute('aria-expanded', 'false');
    }
  }

  /**
   * "Jetzt sichern" im Menü - auch hier.
   *
   * Der Knopf steht im Menü jeder Seite, aber einen Horcher hatte
   * er nur in der Übersicht. In der Geräteakte passierte beim
   * Drücken buchstäblich nichts: kein Abgleich, keine Meldung,
   * kein Fehler. Wer dort eine Rechnung anhängte und dann auf
   * "Jetzt sichern" tippte - der naheliegendste Weg, man ist ja
   * beim Gerät -, bekam ein stummes Nichts und die Datei blieb
   * liegen. Genau so sind drei Kaufbelege nie in Drive
   * angekommen.
   */
  function jetztSichern(knopf) {
    var sy = window.App.zustand.sync;
    if (!sy) return;
    if (knopf) knopf.disabled = true;

    var b = lb();
    var marke = b ? b.an('sichern') : null;
    function fertig() { if (b && marke) { b.aus(marke); marke = null; } }

    Promise.resolve(sy.sofortSchreiben())
      .then(function () { return window.App.belegeAbgleichen(); })
      .then(function (r) {
        fertig();
        /* Sagen, was war. Ein Knopf, der sich nur entsperrt,
           lässt offen, ob er etwas getan hat. */
        var teile = [];
        if (r && r.hochgeladen) teile.push(r.hochgeladen + ' hochgeladen');
        if (r && r.geladen) teile.push(r.geladen + ' geholt');
        if (r && r.umbenannt) teile.push(r.umbenannt + ' umbenannt');
        if (r && r.entfernt) teile.push(r.entfernt + ' entfernt');
        schalenMeldung = {
          art: (r && r.fehler && r.fehler.length) ? 'hinweis' : 'erfolg',
          text: 'Gesichert.' + (teile.length ? ' Belege: ' + teile.join(', ') + '.' : '') +
            (r && r.fehler && r.fehler.length ? ' ' + r.fehler.length + ' Fehler.' : '')
        };
        zeichnen();
      })
      .catch(function (f) {
        fertig();
        schalenMeldung = { art: 'fehler',
          text: 'Sichern fehlgeschlagen: ' + ((f && f.message) || 'unbekannter Grund') };
        zeichnen();
      });
  }

  document.addEventListener('click', function (e) {
    if (!e.target.closest) return;

    var sichernKnopf = e.target.closest('[data-drive="sichern"]');
    if (sichernKnopf) { jetztSichern(sichernKnopf); return; }

    if (e.target.closest('[data-rechnung-anmelden]')) {
      scanAnmelden();
      return;
    }
    if (e.target.closest('[data-schildScan-waehlen]')) {
      var sfeld = document.getElementById('ge_schilddatei');
      if (sfeld) sfeld.click();
      return;
    }
    if (e.target.closest('[data-rechnung-waehlen]')) {
      var feld = document.getElementById('ge_rechnungdatei');
      if (feld) feld.click();
      return;
    }
    var posten = e.target.closest('[data-rechnung-posten]');
    if (posten) {
      scan.gewaehlt = Number(posten.getAttribute('data-rechnung-posten')) || 0;
      /* Von vorn aufbauen: sonst bliebe der Name des zuerst
         gewählten Geräts stehen. */
      if (imFormular()) scanGeraet = null;
      scanAnwenden();
      zeichnen();
      return;
    }

    var erledigt = e.target.closest('[data-erledigt]');
    if (erledigt) {
      alleSchliessen(null);
      erledigungEintragen(erledigt.getAttribute('data-erledigt'), stichtagStand);
      return;
    }

    var ausFeld = e.target.closest('[data-erledigt-feld]');
    if (ausFeld) {
      alleSchliessen(null);
      var id = ausFeld.getAttribute('data-erledigt-feld');
      var feld = document.getElementById('dat_' + id);
      erledigungEintragen(id, feld ? feld.value : '');
      return;
    }

    if (e.target.closest('[data-zuruecksetzen]')) {
      alleSchliessen(null);
      window.App.zuruecksetzen().then(function () { window.location.reload(); });
      return;
    }

    if (e.target.closest('[data-hb-suchen]')) { handbuchSuchen(); return; }
    if (e.target.closest('[data-pro-mehr]')) { if (menue) menue.fuehreAus('pro'); return; }
    var hbNehmen = e.target.closest('[data-hb-nehmen]');
    if (hbNehmen) {
      handbuchUebernehmen(hbNehmen.getAttribute('data-hb-nehmen'));
      return;
    }

    if (e.target.closest('[data-lieferung]')) { alleSchliessen(null); lieferungEintragen(); return; }

    var lfBearbeiten = e.target.closest('[data-lf-bearbeiten]');
    if (lfBearbeiten) {
      alleSchliessen(null);
      bearbeiteLieferung = lfBearbeiten.getAttribute('data-lf-bearbeiten');
      loeschFrage = null; lieferMeldung = null;
      zeichnen(); return;
    }
    if (e.target.closest('[data-lf-speichern]')) { alleSchliessen(null); lieferungAendern(); return; }
    if (e.target.closest('[data-lf-abbrechen]')) {
      alleSchliessen(null);
      bearbeiteLieferung = null;
      lieferMeldung = { art: 'hinweis', text: 'Bearbeitung abgebrochen, nichts geändert.' };
      zeichnen(); return;
    }

    var blNeu = e.target.closest('[data-beleg-neu]');
    if (blNeu) {
      alleSchliessen(null);
      belegFormular = blNeu.getAttribute('data-beleg-neu') || 'rechnung';
      belegMeldung = null; zeichnen(); return;
    }
    if (e.target.closest('[data-beleg-speichern]')) { alleSchliessen(null); belegAufnehmen(); return; }

    /* Eine Dokumentzeile antippen heisst: zeig mir, was ich damit
       tun kann. Nicht: öffne die Datei. Ein Fehlgriff soll keinen
       Betrachter aufreissen, und "löschen" muss erreichbar
       bleiben, ohne an jeder Zeile zu stehen. */
    var dokAuf = e.target.closest('[data-dok-auf]');
    if (dokAuf) {
      var did = dokAuf.getAttribute('data-dok-auf');
      dokOffen = (dokOffen === did) ? null : did;
      zeichnen(); return;
    }

    var serieAuf = e.target.closest('[data-serie-auf]');
    if (serieAuf) {
      var sid = serieAuf.getAttribute('data-serie-auf');
      serienOffen[sid] = !serienOffen[sid];
      zeichnen(); return;
    }

    if (e.target.closest('[data-serie-fertig]')) {
      /* Die Serie ist beendet, die Seiten bleiben. */
      belegSerie = null;
      belegFormular = null;
      belegMeldung = null;
      zeichnen(); return;
    }
    if (e.target.closest('[data-beleg-abbrechen]')) {
      alleSchliessen(null); belegFormular = null;
      belegMeldung = { art: 'hinweis', text: 'Abgebrochen, nichts aufgenommen.' };
      zeichnen(); return;
    }
    var blOeffnen = e.target.closest('[data-beleg-oeffnen]');
    if (blOeffnen) {
      alleSchliessen(null); belegOeffnen(blOeffnen.getAttribute('data-beleg-oeffnen')); return;
    }

    var abg = e.target.closest('[data-abgleich]');
    if (abg) {
      alleSchliessen(null);
      var sy = window.App.zustand.sync;
      if (abg.getAttribute('data-abgleich') === 'aus') {
        abgleichMeldung = { art: 'hinweis', text: sy.warnungAbschalten() };
        sy.abschalten().then(zeichnen);
      } else {
        abgleichMeldung = null;
        sy.einschalten().then(function (r) {
          if (r.fehler) { abgleichMeldung = { art: 'fehler', text: r.fehler }; }
          else if (r.entscheidungNoetig) { abgleichFrage = r; }
          else { abgleichMeldung = { art: 'erfolg',
            text: 'Abgleich eingeschaltet. ' + (r.begruendung || '') }; }
          zeichnen();
        });
      }
      zeichnen(); return;
    }

    var wahl = e.target.closest('[data-wahl]');
    if (wahl) {
      alleSchliessen(null);
      var w = wahl.getAttribute('data-wahl');
      abgleichFrage = null;
      window.App.zustand.sync.entscheidung(w).then(function (r) {
        /* Kam ein anderer Stand herein, reicht es nicht, das eigene
           Objekt nachzuziehen: Haushalte, Belege und Fristen hängen
           genauso daran. */
        if (window.App.nachUebernahme(w, r)) return;
        if (r.daten) { objekt = r.daten; geraete = objekt.geraete || [];
          if (aktivIdx >= geraete.length) aktivIdx = 0;
          geraet = geraete[aktivIdx];
          objektKontext = objekt.gebaeude || objektKontext; }
        abgleichMeldung = { art: 'erfolg', text: 'Abgleich eingeschaltet, ' + r.quelle + '.' };
        zeichnen();
      });
      zeichnen(); return;
    }
    if (e.target.closest('[data-wahl-abbrechen]')) {
      alleSchliessen(null); abgleichFrage = null;
      abgleichMeldung = { art: 'hinweis', text: 'Abgleich bleibt abgeschaltet.' };
      zeichnen(); return;
    }

    var dir = e.target.closest('[data-direkt]');
    if (dir) {
      alleSchliessen(null);
      inlineFeld = dir.getAttribute('data-direkt');
      inlineMeldung = null;
      zeichnen();
      var feld = document.getElementById('direkt_' + inlineFeld);
      if (feld) { feld.focus(); if (feld.select) feld.select(); }
      return;
    }

    if (e.target.closest('[data-bild-neu]')) {
      var bfeld = document.getElementById('ge_bilddatei');
      if (bfeld) bfeld.click();
      return;
    }
    if (e.target.closest('[data-bild-weg]')) { bildEntfernen(); return; }

    var feld = e.target.closest('[data-feld]');
    if (feld) {
      vollReiter = feld.getAttribute('data-feld');
      feldGewechselt = true;
      /* Gemerkt wird es, damit der Weg in ein Gerät und zurück
         nicht jedes Mal beim Schutz landet. Nicht dauerhaft
         gespeichert: Welches Feld gerade offen stand, ist kein
         Wunsch, sondern ein Zwischenstand. */
      try {
        if (window.sessionStorage) window.sessionStorage.setItem('ge_feld', vollReiter);
      } catch (x) { /* Browser ohne Sitzungsspeicher: dann eben nicht. */ }
      inlineFeld = null;
      zeichnen();
      /* Nach dem Zeichnen an den Anfang des gewählten Abschnitts -
         nicht an den Anfang der Seite.
         -------------------------------------------------------
         Zuerst sprang die Seite hier ganz nach oben. Wer weit
         unten stand und auf "Wartung" tippte, landete wieder
         beim Gerätenamen und musste denselben Weg noch einmal
         scrollen. Getippt wurde aber nicht "nach oben", sondern
         "Wartung" - also gehört die Wartung vor die Augen.

         Gar nicht zu scrollen wäre auch falsch: Der neue
         Abschnitt ist selten so lang wie der alte, und man
         stünde irgendwo in seiner Mitte oder hinter seinem
         Ende. */
      zumOffenenFeld();
      return;
    }

    if (e.target.closest('[data-ge-neu]')) {
      alleSchliessen(null); bearbeiteGeraet = 'neu'; geraetMeldung = null;
      scan = null; schildScan = null; scanGeraet = null;
      zeichnen(); return;
    }
    var anlWeiter = e.target.closest('[data-anl-weiter]');
    var anlZurueck = e.target.closest('[data-anl-zurueck]');
    if (anlWeiter || anlZurueck) {
      /* Erst retten, was im Fenster steht, dann blättern. */
      scanGeraet = entwurfSichern(scanGeraet || leeresGeraet());
      anlegeSchritt += anlWeiter ? 1 : -1;
      if (anlegeSchritt < 1) anlegeSchritt = 1;
      if (anlegeSchritt > ANLEGE_SCHRITTE.length) anlegeSchritt = ANLEGE_SCHRITTE.length;
      geraetMeldung = null;
      if (window.scrollTo) { try { window.scrollTo(0, 0); } catch (x) { } }
      zeichnen(); return;
    }

    var fotoNeu = e.target.closest('[data-foto-neu]');
    if (fotoNeu) {
      var feld = document.getElementById('anl_' + fotoNeu.getAttribute('data-foto-neu'));
      if (feld) feld.click();
      return;
    }
    var fotoWeg = e.target.closest('[data-foto-weg]');
    if (fotoWeg) {
      scanGeraet = entwurfSichern(scanGeraet || leeresGeraet());
      anlegeFotos[fotoWeg.getAttribute('data-foto-weg')] = null;
      zeichnen(); return;
    }

    if (e.target.closest('[data-ge-speichern]')) { alleSchliessen(null); geraetSpeichern(); return; }
    if (e.target.closest('[data-ge-abbrechen]')) {
      alleSchliessen(null);
      if (!geraete.length) { window.location.href = 'index.html'; return; }
      bearbeiteGeraet = null;
      /* Die abgelegte Datei bleibt zunächst liegen; sie verschwindet
         beim nächsten Aufräumen des Belegspeichers, weil kein Gerät
         sie nennt. */
      scan = null;
      schildScan = null;
      scanGeraet = null;
      /* Die Aufnahmen verschwinden mit dem Formular - sie waren
         nie irgendwo gespeichert, genau dafür warten sie hier. */
      anlegeFotos = { bild: null, typenschild: null, kaufbeleg: null };
      anlegeSchritt = 1;
      geraetMeldung = { art: 'hinweis', text: 'Abgebrochen, nichts geändert.' };
      zeichnen(); return;
    }

    var anBearb = e.target.closest('[data-an-bearbeiten]');
    if (anBearb) {
      alleSchliessen(null);
      bearbeiteAnspruch = anBearb.getAttribute('data-an-bearbeiten');
      anspruchEntwurf = null;
      loeschFrage = null; anspruchMeldung = null; zeichnen(); return;
    }
    if (e.target.closest('[data-verlaengerung]')) {
      /* Was in den Feldern steht, darf das Neuzeichnen nicht kosten. */
      if (bearbeiteGeraet === 'neu') scanGeraet = entwurfSichern(scanGeraet || leeresGeraet());
      scan.ohneVerlaengerung = !scan.ohneVerlaengerung;
      zeichnen(); return;
    }
    if (e.target.closest('[data-an-neu]')) {
      alleSchliessen(null); bearbeiteAnspruch = 'neu'; anspruchEntwurf = null;
      anspruchMeldung = null; zeichnen(); return;
    }
    if (e.target.closest('[data-an-speichern]')) { alleSchliessen(null); anspruchSpeichern(); return; }
    if (e.target.closest('[data-an-abbrechen]')) {
      alleSchliessen(null); bearbeiteAnspruch = null; anspruchEntwurf = null;
      anspruchMeldung = { art: 'hinweis', text: 'Abgebrochen, nichts geändert.' };
      zeichnen(); return;
    }

    var auBearb = e.target.closest('[data-au-bearbeiten]');
    if (auBearb) {
      alleSchliessen(null);
      bearbeiteAufgabe = auBearb.getAttribute('data-au-bearbeiten');
      loeschFrage = null; aufgabeMeldung = null; zeichnen(); return;
    }
    if (e.target.closest('[data-au-neu]')) {
      alleSchliessen(null); bearbeiteAufgabe = 'neu'; aufgabeMeldung = null; zeichnen(); return;
    }
    if (e.target.closest('[data-au-speichern]')) { alleSchliessen(null); aufgabeSpeichern(); return; }
    if (e.target.closest('[data-au-abbrechen]')) {
      alleSchliessen(null); bearbeiteAufgabe = null;
      aufgabeMeldung = { art: 'hinweis', text: 'Abgebrochen, nichts geändert.' };
      zeichnen(); return;
    }

    var frage = e.target.closest('[data-loeschen-frage]');
    if (frage) {
      alleSchliessen(null);
      loeschFrage = {
        art: frage.getAttribute('data-loeschen-frage'),
        id: frage.getAttribute('data-id'),
        aufgabeId: frage.getAttribute('data-aufgabe')
      };
      zeichnen(); return;
    }
    if (e.target.closest('[data-loeschen-ja]')) { alleSchliessen(null); loeschenAusfuehren(); return; }
    if (e.target.closest('[data-loeschen-nein]')) {
      alleSchliessen(null); loeschFrage = null; zeichnen(); return;
    }

    var vorl = e.target.closest('[data-vorlage]');
    if (vorl) { alleSchliessen(null); vorlageHinzufuegen(vorl.getAttribute('data-vorlage')); return; }

    if (e.target.closest('[data-pruefen]')) { alleSchliessen(null); ablaufLesen(); zeichnen(); return; }
    if (e.target.closest('[data-rat]')) { alleSchliessen(null); ablaufLesen(); ratHolen(); return; }
    if (e.target.closest('[data-folge]'))   { alleSchliessen(null); folgeBerechnen(); return; }
    if (e.target.closest('[data-uebernehmen]')) { alleSchliessen(null); folgeUebernehmen(); return; }
    if (e.target.closest('[data-verwerfen]')) {
      alleSchliessen(null); ablauf.ergebnis = null;
      ablauf.meldung = { art: 'hinweis', text: 'Vorschau verworfen, nichts gespeichert.' };
      zeichnen(); return;
    }

    var zurueck = e.target.closest('[data-rueckgaengig]');
    if (zurueck) {
      alleSchliessen(null);
      erledigungEntfernen(zurueck.getAttribute('data-rueckgaengig'), zurueck.getAttribute('data-eintrag'));
      return;
    }

    var knopf = e.target.closest('.hinweis > button');
    if (!knopf) { alleSchliessen(null); return; }
    e.preventDefault();
    var offen = knopf.getAttribute('aria-expanded') === 'true';
    alleSchliessen(knopf);
    knopf.setAttribute('aria-expanded', offen ? 'false' : 'true');
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var offen = document.querySelector('.hinweis > button[aria-expanded="true"]');
    if (!offen) return;
    alleSchliessen(null);
    offen.focus();
  });

  /**
   * Was die Zurück-Taste hier zumachen kann, von oben nach unten.
   *
   * Erst das Menüblatt, dann ein offenes Belegformular. Wer gerade
   * eine Rechnung hinzufügt und Zurück drückt, meint dieses
   * Formular und nicht die Übersicht - dort wäre die halb
   * ausgefüllte Eingabe weg.
   */
  function zurueckAnmelden() {
    if (!window.Zurueck) return;
    var z = window.Zurueck.erzeuge({});
    /* Zuletzt angemeldet wird zuerst gefragt - der Betrachter
       liegt über allem, also muss er auch zuerst weichen. Ohne
       das verliesse die Zurück-Taste die Seite, während das Bild
       noch offen ist. */
    z.anmelden(function () {
      if (belegFormular) { belegFormular = null; belegMeldung = null; zeichnen(); return true; }
      return false;
    });
    z.anmelden(function () {
      if (menue && menue.istOffen && menue.istOffen()) {
        menue.schliessen();
        return true;
      }
      return false;
    });
    z.anmelden(function () {
      if (schau) { betrachterSchliessen(); return true; }
      return false;
    });
    z.registriereGlobal();

    /* Am Rechner tut dasselbe die Esc-Taste. */
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && schau) betrachterSchliessen();
    });
  }

  function menueBauen() {
    menue = window.Menue.erzeuge({
      app: window.App,
      i18n: I,
      aufMeldung: function (text, art) {
        schalenMeldung = { text: text, art: art || 'hinweis' };
        zeichnen();
      },
      aufNeuLaden: function () { window.location.reload(); },
      aufSprache: function () { zeichnen(); },
      /* Ein Wechsel hier würde eine Akte zeigen, die zum neuen
         Haushalt nicht gehört. Darum zurück zur Übersicht. */
      aufHaushalt: function () { window.location.href = 'index.html'; },
      aufKontoLoeschen: function () {
        if (!window.confirm(T('menue.kontoLoeschen') + '?')) return;
        window.App.zuruecksetzen().then(function () { window.location.href = 'index.html'; });
      }
    });
  }

  function starten() {
    window.App.starten().then(function (z) {
      if (!z.objekt) {
        document.getElementById('huelle').innerHTML =
          '<div class="fehlerkasten"><h2>Keine Daten</h2><p>Es konnte kein Datenstand geladen werden.</p></div>';
        return;
      }
      /* Ein Verweis auf ein Gerät kann in einen anderen Haushalt
         zeigen als den zuletzt geöffneten. Dann wird gewechselt,
         statt wortlos das erste Gerät des falschen zu zeigen. */
      var verweis = /[?&]g=([^&#]+)/.exec(window.location.search || '');
      var vorbereiten = Promise.resolve();
      if (verweis && window.App.haushaltFuerGeraet) {
        var heim = window.App.haushaltFuerGeraet(decodeURIComponent(verweis[1]));
        if (heim && heim.id !== z.objekt.id) {
          vorbereiten = window.App.haushaltWechseln(heim.id);
        }
      }
      return vorbereiten.then(function () { return weiterStarten(); });
    }).then(null, function (e) {
      document.getElementById('huelle').innerHTML =
        '<div class="fehlerkasten"><h2>Start fehlgeschlagen</h2><p>' + esc(e.message) + '</p></div>';
    });
  }

  function weiterStarten() {
    objekt = window.App.zustand.objekt;
    geraete = objekt.geraete || [];
    objektKontext = objekt.gebaeude || objektKontext;
    aktivIdx = startIndex();
    geraet = geraete[aktivIdx] || null;

    /* Von der Übersicht mit ?neu=1 gekommen, oder es gibt noch gar
       kein Gerät: direkt das Formular zeigen statt einer leeren Akte. */
    if (/[?&]neu=1/.test(window.location.search || '') || !geraet) {
      bearbeiteGeraet = 'neu';
    }
    var vorgabe = I.erkenne((window.navigator && window.navigator.language) || '');
    /* Was der Server kann, sagt der Server. Scheitert die Frage –
       offline, altes Abbild –, bleibt der Scan einfach aus. */
    var koennen = (window.fetch
      ? window.fetch(window.App.serverUrl('api/faehigkeiten'))
          .then(function (a) { return a.json(); })
      : Promise.resolve(null)
    ).then(function (f) {
      kiDa = !!(f && f.ki && (f.kiZwecke || []).indexOf('rechnung') !== -1);
      kiLogin = !!(f && f.kiLogin);
      kiPro = !!(f && f.pro);
    }, function () { kiDa = false; kiLogin = false; kiPro = false; });

    try {
      var gemerkt = window.sessionStorage && window.sessionStorage.getItem('ge_feld');
      if (gemerkt) vollReiter = gemerkt;
    } catch (x) { /* ohne Sitzungsspeicher bleibt es beim Schutz */ }

    return Promise.all([
      window.App.einstellungLesen('sprache', vorgabe),
      koennen,
      /* Nur vom Gerät gelesen, das kostet keine Zeit. */
      window.App.proVorbereiten ? window.App.proVorbereiten() : null
    ]).then(function (beides) {
      I.setze(beides[0]);
      menueBauen();
      zurueckAnmelden();
      wechselZeigen();
      zeichnen();
      window.App.beiAnmeldeAbbruch(function () {
        menue.offlineFragen(menue.anmeldenWieBeimStart);
      });
      proNachfragen();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', starten);
  } else {
    starten();
  }
})();
