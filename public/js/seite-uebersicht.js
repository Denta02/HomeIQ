/**
 * HomeIQ – Übersicht
 * ------------------------------------------------------------------
 * Der Code dieser Seite. Er stand früher als <script> in der HTML-
 * Datei; ausgelagert ist er, damit die Seite ohne 'unsafe-inline'
 * auskommt. Erst dadurch wirkt die Content-Security-Policy: mit
 * erlaubtem Inline-Script könnte eingeschleustes Markup ebenso gut
 * laufen wie dieses hier.
 */

(function () {
  'use strict';

  if (typeof window.Fristen === 'undefined' || typeof window.Objekt === 'undefined' ||
      typeof window.Speicher === 'undefined' || typeof window.App === 'undefined' ||
      typeof window.I18N === 'undefined' || typeof window.Menue === 'undefined') {
    document.getElementById('ladefehler').hidden = false;
    return;
  }
  var F = window.Fristen, BR = window.Brennstoff, OB = window.Objekt;

  /* Unter so vielen Geräten findet man ohne Suche schneller. */
  var SUCHE_AB = 6;
  var suchText = '';
  /* Einmal abonnieren, nicht bei jedem Neuzeichnen erneut. */
  var driveAbbestellen = null;
  var driveBlatt = null;
  var startBlatt = null;
  var driveWahlBlatt = null;
  var I = window.I18N;
  /* Kurzform fuer die Textbausteine. I18N.t haengt nicht an `this`,
     darum darf die Funktion hier allein stehen. */
  var T = I.t;
  var menue = null;

  var objekt = null;
  var stichtagStand = null;
  var alleOffen = false;
  /* "Anstehend" beginnt zugeklappt: Was weder offen noch dringend
     ist, soll beim Öffnen der App nicht die halbe Seite füllen.
     Wer es aufklappt, findet es beim nächsten Zeichnen wieder
     offen - sonst klappte es beim Tippen im Suchfeld jedes Mal
     zu. */
  var anstehendOffen = false;
  var alleFrage = false;
  var meldung = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* Im Deutschen 01.03.2027, auf Englisch 2027-03-01. Das
     amerikanische 03/01/2027 waere fuer die Haelfte der Leser der
     erste Maerz und fuer die andere der dritte Januar. */
  function datum(iso) {
    if (!F.istGueltigesDatum(iso)) return '–';
    var t = F.parseISO(iso);
    var tt = String(t.tag).padStart(2, '0'), mm = String(t.monat).padStart(2, '0');
    return I.aktuell() === 'en' ? t.jahr + '-' + mm + '-' + tt : tt + '.' + mm + '.' + t.jahr;
  }

  /* Tausendertrennung für große Zahlen – 2226 liest sich schlechter
     als 2 226, und genau diese Zahlen stehen groß auf der Seite. */
  function zahl(n) {
    /* Im Deutschen ein schmales Leerzeichen, auf Englisch das Komma –
       "2,237" ist dort die vertraute Schreibweise. */
    var trenner = I.aktuell() === 'en' ? ',' : '\u2009';
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, trenner);
  }

  function restText(status, tage) {
    if (tage === null || tage === undefined) return '';
    if (status === 'abgelaufen') return T('zeit.seitTagen', { n: zahl(Math.abs(tage)) });
    if (status === 'laeuft_heute_ab') return T('zeit.heute');
    if (tage < 45) return T('zeit.inTagen', { n: tage });
    if (tage < 400) return T('zeit.inMonaten', { n: Math.round(tage / 30.4) });
    var jahre = (tage / 365).toFixed(1);
    return T('zeit.inJahren', { n: I.aktuell() === 'en' ? jahre : jahre.replace('.', ',') });
  }

  /**
   * Handlungsbedarf ist nicht dasselbe wie abgelaufen.
   *
   * Eine überfällige Wartung ist eine Aufgabe: man kann sie erledigen.
   * Eine abgelaufene Gewährleistung ist dagegen nur vorbei – daran
   * lässt sich nichts tun. Beides in einen Topf zu werfen, lässt bei
   * acht Geräten eine Zahl wie "6 überfällig" entstehen, von denen
   * vier gar nichts verlangen.
   */
  function handlung(e) {
    if (e.status === 'bald' || e.status === 'laeuft_heute_ab') return true;
    return e.art === 'aufgabe' && e.status === 'abgelaufen';
  }

  function vorbei(e) {
    return e.art === 'anspruch' && e.status === 'abgelaufen';
  }

  function stufe(e) {
    if (vorbei(e)) return 'alt';
    if (e.status === 'abgelaufen') return 'warn';
    if (e.status === 'bald' || e.status === 'laeuft_heute_ab') return 'bald';
    if (e.status === 'unbekannt') return 'unklar';
    return '';
  }

  /* ---------- Brennpunkt ---------- */

  function brennpunkt(liste) {
    var offen = liste.filter(handlung);
    if (!offen.length) {
      return '<div class="brennpunkt ruhe">' +
        '<span class="lage">' + esc(T('uebersicht.ruhe.lage')) + '</span>' +
        '<h1>' + esc(T('uebersicht.ruhe.titel')) + '</h1>' +
        '<p class="wo">' + esc(T('uebersicht.ruhe.text')) + '</p>' +
        '</div>';
    }
    var e = offen[0];
    var art = e.status === 'abgelaufen' ? '' : ' bald';
    return '<div class="brennpunkt' + art + '">' +
      '<span class="lage">' + esc(T(e.status === 'abgelaufen'
          ? 'uebersicht.lage.ueberfaellig' : 'uebersicht.lage.faellig',
          { rest: restText(e.status, e.restTage) })) + '</span>' +
      '<h1>' + esc(e.titel) + '</h1>' +
      '<p class="wo">' + esc(e.geraetName) +
        (e.gegenueber ? ' · ' + esc(e.gegenueber) : '') + '</p>' +
      '<div class="tun"><a class="knopf" href="geraeteakte.html?g=' +
        encodeURIComponent(e.geraetId) + '">' + esc(T('knopf.zumGeraet')) + '</a></div>' +
      '</div>';
  }

  function bilanz(liste) {
    if (!liste.length) return '';
    var zuTun = liste.filter(function (e) {
      return e.art === 'aufgabe' && e.status === 'abgelaufen';
    }).length;
    var bald = liste.filter(function (e) {
      return e.status === 'bald' || e.status === 'laeuft_heute_ab';
    }).length;
    var alt = liste.filter(vorbei).length;

    return '<div class="bilanz">' +
      '<div class="warn"><b>' + zuTun + '</b><span>' + esc(T('uebersicht.bilanz.zuErledigen')) + '</span></div>' +
      '<div class="bald"><b>' + bald + '</b><span>' + esc(T('uebersicht.bilanz.demnaechst')) + '</span></div>' +
      '<div class="alt"><b>' + alt + '</b><span>' + esc(T('uebersicht.bilanz.abgelaufen')) + '</span></div>' +
      '</div>';
  }

  /* ---------- Geräte ---------- */

  /**
   * Die sichtbaren Geräte – gefiltert, wenn im Suchfeld etwas steht.
   *
   * Nur die Liste wird gefiltert. Brennpunkt, Bilanz und Agenda
   * zeigen weiter den ganzen Haushalt: Eine Frist, die abläuft,
   * läuft auch dann ab, wenn man gerade nach etwas anderem sucht.
   */
  /**
   * Die Geräte der Liste - nach Namen sortiert.
   *
   * Vorher standen sie in der Reihenfolge, in der sie angelegt
   * wurden. Die kennt nur, wer dabei war; wer ein Gerät sucht,
   * geht nach dem Namen. Mit zwanzig Geräten wird die
   * Anlegereihenfolge zur Suche im Heuhaufen, und das Suchfeld
   * hilft nur dem, der den Namen schon weiß.
   *
   * localeCompare mit "de": Sonst käme "Ö" nach "Z", und
   * "Ölheizung" stünde hinter "Waschmaschine". sensitivity
   * "base" stellt "APPLE" zu "Apple" statt vor alle
   * Kleinbuchstaben, die Zahlenoption "Gerät 2" vor "Gerät 10".
   */
  function sichtbareGeraete() {
    return OB.suche(objekt.geraete, suchText).slice().sort(function (a, b) {
      return String(a.name || '').localeCompare(String(b.name || ''), 'de',
        { numeric: true, sensitivity: 'base' });
    });
  }

  function geraeteListe(liste) {
    var treffer = sichtbareGeraete();
    if (!treffer.length) {
      return '<p class="suchleer">' + esc(T('uebersicht.suche.nichts')) +
        ' <button type="button" class="verweis" id="sucheLeeren">' +
        esc(T('uebersicht.suche.leeren')) + '</button></p>';
    }
    return '<ul class="geraete">' + treffer.map(function (g) {
      var eigene = OB.fuerGeraet(liste, g.id);
      var z = OB.zusammenfassung(eigene);

      /* Rechts oben eine Kennzahl, die dieses Gerät beschreibt:
         Verbrauch bei der Heizung, sonst die erste Nummer. */
      var kennzahl = '';
      if (g.lieferungen && g.lieferungen.length && BR) {
        var sp = BR.verbrauchSpanne(g.lieferungen, F.istGueltigesDatum, F.tageZwischen);
        if (sp.belastbar) {
          kennzahl = T('uebersicht.proJahr', {
            menge: BR.mengeText(Math.round(sp.proJahrHundertstel), g.lieferungen[0].einheit) });
        }
      }
      if (!kennzahl) {
        var n = ((g.identitaet && g.identitaet.nummern) || [])
          .filter(function (x) { return x && x.wert; })[0];
        if (n) kennzahl = n.wert;
      }

      /* Der Balken zeigt den dringendsten Punkt dieses Geräts. */
      var dran = eigene.filter(handlung)[0] ||
        eigene.filter(function (e) { return e.datum && !vorbei(e); })
              .sort(function (a, b) { return a.datum < b.datum ? -1 : 1; })[0] ||
        eigene.filter(function (e) { return e.datum; })
              .sort(function (a, b) { return a.datum < b.datum ? -1 : 1; })[0];

      var balken = '';
      if (dran) {
        var anteil = OB.anteilVerbraucht(dran, stichtagStand, F);
        balken = '<div class="frist ' + stufe(dran) + '">' +
          '<div class="text"><span>' + esc(dran.titel) + '</span>' +
          '<b>' + esc(vorbei(dran) ? T('zeit.abgelaufen')
            : (restText(dran.status, dran.restTage) || T('zeit.unklar'))) + '</b></div>' +
          '<div class="schiene"><i style="width:' +
            (anteil === null ? 0 : Math.round(anteil * 100)) + '%"></i></div></div>';
      } else {
        balken = '<div class="frist"><div class="text">' +
          '<span>' + esc(T('uebersicht.nochNichts')) + '</span><b>—</b></div>' +
          '<div class="schiene"><i style="width:0%"></i></div></div>';
      }

      /* Das Bild, wenn es eines gibt. Ohne Adresse und verborgen -
         sie wird nach dem Zeichnen nachgereicht. Ein Platzhalter
         für Geräte ohne Bild wäre eine Reihe grauer Kästen, die
         aussähe, als fehlte überall etwas. */
      var bild = g.bildId
        ? '<img class="geraetebildchen" data-bild="' + esc(g.bildId) + '" alt="" hidden>'
        : '';

      return '<li><a href="geraeteakte.html?g=' + encodeURIComponent(g.id) + '">' +
        bild +
        '<div class="zeile1"><span class="name">' + esc(g.name) + '</span>' +
        (kennzahl ? '<span class="kennzahl">' + esc(kennzahl) + '</span>' : '') + '</div>' +
        (g.standort ? '<div class="raum">' + esc(g.standort) + '</div>' : '') +
        balken +
        '</a></li>';
    }).join('') + '</ul>' + alleLoeschen();
  }

  /** Die Überschrift zählt mit, sobald gefiltert wird. */
  function geraeteKopf() {
    var alle = objekt.geraete.length;
    var treffer = sichtbareGeraete().length;
    return esc(suchText
      ? T('uebersicht.geraete.gefunden', { treffer: treffer, n: alle })
      : T('uebersicht.geraete', { n: alle }));
  }

  /**
   * Das Suchfeld, links vom Plus.
   *
   * Bei einem oder zwei Geräten gibt es nichts zu suchen; das Feld
   * erscheint erst, wenn die Liste lang genug wird, um unübersichtlich
   * zu sein. Es bleibt sichtbar, solange etwas darin steht – sonst
   * verschwände es unter der Hand, sobald die Suche alles wegfiltert.
   */
  function suchFeld() {
    if (objekt.geraete.length < SUCHE_AB && !suchText) return '';
    return '<input type="search" id="geraetSuche" class="suchfeld" ' +
      'autocomplete="off" spellcheck="false" ' +
      'placeholder="' + esc(T('uebersicht.suche')) + '" ' +
      'aria-label="' + esc(T('uebersicht.suche')) + '" ' +
      'value="' + esc(suchText) + '">';
  }

  /* Zerstörendes gehört ans Ende, nicht neben das Plus. */
  function alleLoeschen() {
    var n = objekt.geraete.length;
    if (!n) return '';
    /* Unter einer gefilterten Liste stünde ein Knopf, der "alle 12
       löschen" sagt, während drei Geräte dastehen. Solange gesucht
       wird, gibt es ihn nicht. */
    if (suchText) return '';
    if (!alleFrage) {
      return '<div class="listenfuss">' +
        '<button type="button" class="weg" id="alleFrage">' +
        esc(T('uebersicht.alleLoeschen')) + '</button></div>';
    }
    return '<div class="listenfuss offen">' +
      '<p class="frage">' + esc(T('uebersicht.alleLoeschen.frage', { n: n })) + '</p>' +
      driveWarnung() +
      '<button type="button" class="knopf gefahr" id="alleJa">' +
        esc(T('uebersicht.alleLoeschen.ja', { n: n })) + '</button> ' +
      '<button type="button" class="knopf zart" id="alleNein">' +
        esc(T('knopf.abbrechen')) + '</button></div>';
  }

  /**
   * Der Satz, der vor dem Löschen stehen muss, wenn es Drive nicht
   * erreicht.
   *
   * Vorher und nicht nachher: Wer es hinterher erfährt, hat schon
   * geklickt, und rückgängig machen kann er es nicht. Vorher kann
   * er abbrechen und erst den Abgleich einschalten.
   */
  function driveWarnung() {
    var grund = window.App.loeschHindernis && window.App.loeschHindernis();
    if (!grund) return '';
    return '<p class="loeschwarnung">' + esc(T('loeschen.drive.' + grund)) + '</p>';
  }

  function leererAnfang() {
    return '<div class="anfang">' +
      '<h2>' + esc(T('uebersicht.leer.titel')) + '</h2>' +
      '<p>' + esc(T('uebersicht.leer.text')) + '</p>' +
      '<a class="plus" href="geraeteakte.html?neu=1"><span class="zeichen">+</span>' +
        esc(T('knopf.geraetAnlegen')) + '</a>' +
      '</div>';
  }

  /**
   * Was noch nicht in Drive ist, gehört gesagt.
   *
   * Drei Kaufbelege lagen drei Wochen lang auf genau einem Gerät,
   * ohne dass es jemand merkte: Die App zeigte sie an, also schien
   * alles in Ordnung. Sichtbar wurde es erst, als jemand in Drive
   * nachzählte.
   *
   * Der Hinweis steht nur da, wenn es etwas zu sagen gibt, und er
   * bietet gleich den Weg an - eine Meldung ohne Knopf wäre eine
   * Hausaufgabe.
   */
  function rueckstandHinweis() {
    /* Erst nachsehen, dann behaupten: Ohne `rueckstand` steht hier
       nichts. */
    if (!rueckstand || !window.App.offeneBelege().length) return '';

    function zeile(n, text, knopf) {
      return !n ? '' : '<div class="rueckstand"><span>' + belegZahl(n) + text + '</span> ' +
        '<button type="button" class="knopf zart" data-offene-nachholen="1">' + knopf + '</button></div>';
    }
    return zeile(rueckstand.hier, (rueckstand.hier === 1 ? ' liegt' : ' liegen') +
        ' nur auf diesem Gerät.', 'Jetzt hochladen') +
      zeile(rueckstand.fehlt, (rueckstand.fehlt === 1 ? ' fehlt' : ' fehlen') +
        ' auf diesem Gerät.', 'Aus Drive holen');
  }

  /* ---------- Nach dem Laden einer Sicherung ----------
     Die Gerätedaten gehen von selbst nach Drive, die Belege nicht: Der
     volle Abgleich räumt dort auf, und eine ältere Sicherung kennt
     neuere Belege nicht. Das soll niemandem unbemerkt passieren, also
     sagt es diese Info, und der Mensch drückt. */

  var ladeInfo = null;

  function ladeInfoTitel(i) {
    function zahl(n, eins, viele) { return T('geladen.' + (n === 1 ? eins : viele), { n: n || 0 }); }
    return T('geladen.titel', { haushalte: zahl(i.haushalte, 'haushalt', 'haushalte'),
      geraete: zahl(i.geraete, 'geraet', 'geraete'), belege: zahl(i.belege, 'beleg', 'belege') });
  }

  function ladeInfoHtml() {
    if (!ladeInfo) return '';
    return '<div class="rueckstand geladen"><span><b>' + esc(ladeInfoTitel(ladeInfo)) + '</b> ' +
      esc(T('geladen.drive')) + ' ' + esc(T('geladen.papierkorb')) + '</span>' +
      '<button type="button" class="knopf" data-geladen="sichern">' + esc(T('drive.jetzt')) + '</button>' +
      '<button type="button" class="knopf zart" data-geladen="zu">' + esc(T('menue.schliessen')) + '</button></div>';
  }

  /** Nur mit laufendem Abgleich der Weg nach Drive, sonst einmal der Satz. */
  function ladeInfoHolen() {
    var A = window.App;
    return Promise.all([A.einstellungLesen('geladen', null), A.zustand.sync.schalterLesen(),
      A.proVorbereiten ? A.proVorbereiten() : null]).then(function (d) {
      if (!d[0]) {
        if (!ladeInfo) return null;
        ladeInfo = null; zeichnen(); return null;
      }
      var dr = A.zustand.drive, st = (dr && dr.status && dr.status()) || {};
      if (st.angemeldet && d[1] && !A.proDriveGesperrt()) {
        ladeInfo = d[0]; zeichnen(); return null;
      }
      ladeInfo = null;
      meldung = ladeInfoTitel(d[0]);
      zeichnen();
      return A.einstellungSetzen('geladen', null);
    });
  }

  function ladeInfoHorchen() {
    document.addEventListener('click', function (e) {
      var k = e.target.closest ? e.target.closest('[data-geladen]') : null;
      if (!k) return;
      if (k.getAttribute('data-geladen') === 'zu') {
        window.App.einstellungSetzen('geladen', null).then(ladeInfoHolen);
        return;
      }
      k.disabled = true;
      allesSichern().then(null, function () { }).then(zeichnen);
    });
  }

  /** "Jetzt sichern": erst die Daten, dann die Belege. */
  function allesSichern() {
    var b = lb();
    var marke = b ? b.an('sichern') : null;
    function fertig() { if (b && marke) b.aus(marke); }
    return Promise.resolve(window.App.zustand.sync.sofortSchreiben())
      .then(function () { return belegeNachziehen(); })
      .then(function (w) { fertig(); return w; }, function (f) { fertig(); throw f; });
  }

  var rueckstand = null;

  function belegZahl(n) { return n + (n === 1 ? ' Beleg' : ' Belege'); }

  function rueckstandPruefen() {
    if (!window.App.offeneLage) return Promise.resolve();
    return window.App.offeneLage().then(function (lage) {
      var anders = JSON.stringify(lage) !== JSON.stringify(rueckstand || { hier: 0, fehlt: 0 });
      rueckstand = lage;
      if (anders) zeichnen();
    });
  }

  /** Was der Knopf erreicht hat, in ganzen Sätzen. */
  function nachholText(b) {
    var rest = b.versucht - b.geschafft - b.geholt - b.fehlt;
    return [
      b.geschafft ? belegZahl(b.geschafft) + ' hochgeladen.' : '',
      b.geholt ? belegZahl(b.geholt) + ' aus Drive geholt.' : '',
      b.fehlt ? belegZahl(b.fehlt) + (b.fehlt === 1 ? ' liegt' : ' liegen') + ' weder hier noch in ' +
        'Drive. Öffne HomeIQ auf dem Gerät, mit dem die Aufnahme entstanden ist.' : '',
      rest ? belegZahl(rest) + ' nicht übertragen. HomeIQ versucht es bei nächster Gelegenheit wieder.' : ''
    ].filter(Boolean).join(' ');
  }

  /* ---------- Agenda ---------- */

  function agenda(liste) {
    if (!liste.length) return '';
    var offen = liste.filter(handlung);
    var rest = liste.filter(function (e) { return !handlung(e); });

    var zeile = function (e) {
      return '<li class="' + stufe(e) + '">' +
        '<span class="led"></span>' +
        '<span><div class="sache">' + esc(e.titel) + '</div>' +
        '<div class="quelle">' + esc(e.geraetName) +
          (e.zusatz ? ' · ' + esc(e.zusatz) : '') + '</div></span>' +
        '<span class="wann">' + (e.datum ? datum(e.datum) : T('zeit.unklar')) +
        '<small>' + esc(restText(e.status, e.restTage)) + '</small></span></li>';
    };

    var zeigen = offen.length ? offen : rest;

    /* Gibt es etwas Offenes, steht es offen da - dafür ist es
       offen. Sind es nur Termine, die irgendwann kommen, beginnt
       der Abschnitt zugeklappt: Die Zahl im Kopf sagt, ob sich
       das Aufklappen lohnt, und bis dahin ist der Bildschirm
       frei für das, was zählt. */
    if (!offen.length) {
      return '<section style="margin-top:36px">' +
        '<details class="anstehend" id="anstehend"' +
          (anstehendOffen ? ' open' : '') + '>' +
        '<summary><span class="atitel">' +
          esc(T('uebersicht.agenda.anstehend')) + '</span>' +
          '<span class="azahl">' + zeigen.length + '</span></summary>' +
        '<ul class="agenda">' + zeigen.map(zeile).join('') + '</ul>' +
        '</details></section>';
    }

    return '<section style="margin-top:36px">' +
      '<div class="abschnitt"><h2>' + esc(T('uebersicht.agenda.offen')) + '</h2></div>' +
      '<ul class="agenda">' + zeigen.map(zeile).join('') + '</ul>' +
      (rest.length
        ? '<details class="mehr" id="mehr"' + (alleOffen ? ' open' : '') + '><summary>' +
          esc(T(alleOffen ? 'uebersicht.mehr.zu' : 'uebersicht.mehr.auf')) + '</summary>' +
          '<ul class="agenda">' + rest.map(zeile).join('') + '</ul></details>'
        : '') +
      '</section>';
  }

  /* ---------- Kopf und Fuß ---------- */

  function kopfzeile() {
    var sp = window.App.zustand.speicher;
    var sy = window.App.zustand.sync;
    var dauerhaft = sp ? sp.zustand().dauerhaft : false;
    var driveLage = sy ? sy.zustand().drive : 'aus';

    /* Der Drive-Knopf steht im Kopf, neben dem Menü – wie in
       VehicleIQ. Auch wenn Drive gar nicht eingerichtet ist: Dann
       sagt das Fenster, warum nichts geht. Vorher erschien
       überhaupt nichts, und man suchte nach einem Schalter, den es
       nie gab. */
    return window.Menue.kopfHtml(T, false, driveLage) +
      '<div class="kopf">' +
      '<span class="led' + (dauerhaft ? '' : ' warn') + '"></span>' +
      '<button type="button" class="ort" id="haushalte" aria-haspopup="dialog" aria-label="' +
        esc(T('kopf.haushaltWechseln')) + '">' +
        esc(objekt.name || T('kopf.zuhause')) +
        '<i class="ortpfeil" aria-hidden="true">▾</i></button>' +
      '<button type="button" class="ortplus" id="haushaltNeu" aria-label="' +
        esc(T('kopf.haushaltNeu')) + '">+</button>' +
      '<span class="rest">' + esc(window.App.lageText()) + '</span>' +
      /* Der Schalter steht dort, wo der Zustand steht. Wer sehen
         will, ob abgeglichen wird, und wer es umstellen will,
         schaut an dieselbe Stelle. */
      '</div>';
  }

  /* ---------- Aufbau ---------- */

  function zeichnen() {
    var feld = document.getElementById('stichtag');
    if (feld && F.istGueltigesDatum(feld.value)) stichtagStand = feld.value;
    if (!stichtagStand) stichtagStand = F.heute();

    var liste = OB.alleFristen(objekt, stichtagStand, F);
    var leer = !objekt.geraete.length;

    var html =
      kopfzeile() +
      /* In einer festen Hülle, damit der Balken nachgezogen werden
         kann, ohne die ganze Seite neu zu zeichnen - im Suchfeld
         ginge sonst die Schreibmarke verloren. */
      '<div id="anmeldeBalken">' + anmeldeHinweis() + '</div>' +
      ladeInfoHtml() +
      rueckstandHinweis() +
      (meldung ? '<p class="meldung hinweis">' + esc(meldung) + '</p>' : '') +
      (leer ? '' : brennpunkt(liste) + bilanz(liste)) +

      (leer
        ? leererAnfang()
        : '<div class="abschnitt"><h2 id="geraeteKopf">' + geraeteKopf() + '</h2>' +
          '<div class="abschnittrechts">' + suchFeld() +
          '<a class="plus" href="geraeteakte.html?neu=1"><span class="zeichen">+</span>' +
            esc(T('knopf.geraet')) + '</a></div></div>' +
          '<div id="geraeteliste">' + geraeteListe(liste) + '</div>' + agenda(liste)) +

      (leer ? ''
        : '<div class="stichtag"><label for="stichtag">' + esc(T('uebersicht.stichtag')) + '</label>' +
          '<input type="date" id="stichtag" value="' + esc(stichtagStand) + '"></div>') +

      '<p class="fussnote">' + esc(T('fuss.haftung')) + '</p>';

    document.getElementById('huelle').innerHTML = html;
    verdrahten();
  }

  /**
   * Zeichnet Liste und Überschrift neu, sonst nichts.
   *
   * Der Rest der Seite bleibt stehen, vor allem das Suchfeld selbst
   * samt Schreibmarke – wer tippt, soll weitertippen können.
   */
  function listeAuffrischen() {
    var fristen = OB.alleFristen(objekt, stichtagStand, F);
    var kasten = document.getElementById('geraeteliste');
    if (kasten) kasten.innerHTML = geraeteListe(fristen);
    var kopf = document.getElementById('geraeteKopf');
    if (kopf) kopf.innerHTML = geraeteKopf();
    verdrahteListe();
  }

  /** Die Griffe, die in der Liste stecken und mit ihr neu entstehen. */
  function verdrahteListe() {
    /* Die Bilder kommen nach. Beim Tippen im Suchfeld wird die
       Liste bei jedem Buchstaben neu gezeichnet; die Adressen
       bleiben dabei gemerkt, es wird also nicht jedes Mal neu aus
       der Datenbank gelesen. */
    var bst = bildStelle();
    if (bst) bst.einsetzen(document.getElementById('geraeteliste') || document);

    var sl = document.getElementById('sucheLeeren');
    if (sl) sl.addEventListener('click', function () {
      suchText = '';
      var feld = document.getElementById('geraetSuche');
      if (feld) { feld.value = ''; feld.focus(); }
      listeAuffrischen();
    });

    var af = document.getElementById('alleFrage');
    if (af) af.addEventListener('click', function () { alleFrage = true; zeichnen(); });
    var an = document.getElementById('alleNein');
    if (an) an.addEventListener('click', function () { alleFrage = false; zeichnen(); });
    var aj = document.getElementById('alleJa');
    if (aj) aj.addEventListener('click', function () {
      var n = objekt.geraete.length;
      /* Nur die Geräte, nicht das Zuhause selbst. */
      objekt.geraete = [];
      alleFrage = false;
      meldung = T('uebersicht.alleLoeschen.fertig', { n: n });
      zeichnen();

      /* Die Dateien hinterher. Der Abfragedialog verspricht, dass
         die Belege mit verschwinden – bis hierher taten sie es
         nicht, sie lagen nur unsichtbar weiter in der IndexedDB.
         Was dabei freigeworden ist, kommt in die Meldung: Eine
         Löschung, die man nicht sieht, glaubt man nicht. */
      window.App.speichern()
        .then(function () { return window.App.belegeAufraeumen(); })
        .then(function (r) {
          if (r && r.entfernt) {
            meldung = T('uebersicht.alleLoeschen.fertig', { n: n }) + ' '
              + T('uebersicht.alleLoeschen.belege', { n: r.entfernt });
            zeichnen();
          }
        });
    });
  }

  function verdrahten() {
    var auf = document.getElementById('menueAuf');
    if (auf) auf.addEventListener('click', function () { menue.oeffnen(); });

    var st = document.getElementById('stichtag');
    if (st) st.addEventListener('change', zeichnen);

    var mehr = document.getElementById('mehr');
    if (mehr) mehr.addEventListener('toggle', function () { alleOffen = mehr.open; });

    var anst = document.getElementById('anstehend');
    if (anst) anst.addEventListener('toggle', function () { anstehendOffen = anst.open; });

    verdrahteListe();

    var su = document.getElementById('geraetSuche');
    if (su) {
      /* Nach jeder Eingabe, nicht erst beim Verlassen des Feldes.
         Neu gezeichnet wird nur die Liste – zeichnen() würde das
         Feld ersetzen und damit den Schreibplatz verlieren, mitten
         im Wort. */
      su.addEventListener('input', function () {
        suchText = su.value;
        listeAuffrischen();
      });
      su.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape' || !su.value) return;
        su.value = ''; suchText = ''; listeAuffrischen();
      });
    }

    var hh = document.getElementById('haushalte');
    if (hh) hh.addEventListener('click', function () { menue.haushalteOeffnen(); });

    var hn = document.getElementById('haushaltNeu');
    if (hn) hn.addEventListener('click', function () { menue.fuehreAus('haushaltAnlegen'); });

    driveVerdrahten();
  }

  /**
   * Hält die Drive-Zeile am Zustand.
   *
   * Der Abgleich läuft weiter, während man die Seite ansieht: Er
   * meldet sich, wenn er fertig ist oder scheitert. Ohne dieses
   * Abonnement blieb die Zeile auf dem Stand des letzten
   * Neuzeichnens stehen – der Punkt blieb gelb, obwohl längst alles
   * übertragen war. Eine Anzeige, die nicht nachzieht, ist
   * schlimmer als keine.
   */
  function driveHorcher() {
    var sy = window.App.zustand.sync;
    if (!sy || !sy.abonnieren || driveAbbestellen) return;
    driveAbbestellen = sy.abonnieren(function () {
      /* Den Knopf im Kopf nachziehen, ohne die Seite neu zu
         zeichnen – beim Tippen im Suchfeld ginge sonst die
         Schreibmarke verloren. */
      var alt = document.getElementById('driveAuf');
      if (alt) {
        var huelle = document.createElement('span');
        huelle.innerHTML = window.Menue.driveKnopf(sy.zustand().drive, T, driveStand().konto);
        alt.parentNode.replaceChild(huelle.firstChild, alt);
        driveVerdrahten();
      }
      /* Und den Hinweis "die Anmeldung ist abgelaufen".
         ---------------------------------------------------------
         Der steht an derselben Stelle wie der Knopf im Kopf und
         sagt dasselbe, nur in Worten - also muss er auch zugleich
         verschwinden. Tat er nicht: Nach einer stillen Neuanmeldung
         wurde der Knopf nachgezogen, der Balken blieb stehen. Wer
         sich eben angemeldet hat und liest, dass seine Anmeldung
         abgelaufen sei, glaubt eher dem Text als dem grünen Punkt -
         und meldet sich noch einmal an. */
      var balken = document.getElementById('anmeldeBalken');
      if (balken) {
        var jetzt = anmeldeHinweis();
        if (balken.innerHTML !== jetzt) {
          balken.innerHTML = jetzt;
          driveVerdrahten();
        }
      }

      /* Und das Fenster, falls es offen steht. */
      if (driveBlatt && driveBlatt.istOffen()) driveBlattZeichnen(true);
    });
  }

  /**
   * Die Frage beim allerersten Mal – und nur dann.
   *
   * "Ja" öffnet die Anmeldung, "Nein" heißt offline. Beides wird
   * gespeichert, damit nicht jeder Start erneut fragt. Im Menü unter
   * „Anmelden" lässt es sich jederzeit umstoßen.
   */
  function driveErstfrage() {
    var z = window.App.zustand;
    var pl = window.App.plattform();
    if (!z.sync || !(pl.webAbgleich || pl.android)) return Promise.resolve();

    /* Nicht am Schalter allein festmachen: Der steht ohne
       gespeicherte Einstellung auf "an". Es zählt, ob schon
       geantwortet wurde – und ob längst eine Anmeldung besteht,
       denn die ist selbst die Antwort. */
    var st = {};
    try { st = (z.drive && z.drive.status && z.drive.status()) || {}; } catch (e) { st = {}; }
    if (st.angemeldet) return Promise.resolve();
    /* In der App: Wer schon ein Konto hat oder die Frage eben
       weggetippt hat, wird hier nicht noch einmal gefragt. */
    if (pl.android && (st.konto || window.App.abbruchGemerkt())) return Promise.resolve();
    /* Neu installiert: Antwort und Schalter stammen aus der
       Android-Sicherung, nicht von dieser Installation. */
    var frisch = window.App.startfrageOffen();

    return Promise.all([
      window.App.einstellungLesen('driveGefragt', null),
      z.sync.schalterLesen()
    ]).then(function (beides) {
      if (!frisch && (beides[0] || (pl.android && !beides[1]))) return;
      startBlatt = window.Menue.fenster(document);
      var knoten = startBlatt.zeige(window.Menue.driveFrageHtml(T));
      if (!knoten) return;
      knoten.addEventListener('click', function (e) {
        var k = e.target.closest ? e.target.closest('[data-drive]') : null;
        if (!k) {
          /* Weggetippt. Im Browser heißt das "nur lokal". In der App
             ist es keine Entscheidung: Nach einer Neuinstallation
             bliebe sie sonst für immer leer. Also Ruhe für diese
             Sitzung, und der nächste Start fragt wieder. */
          if (!e.target.closest || !e.target.closest('[data-menue-zu]')) return;
          if (pl.android) window.App.abbruchMerken(true);
          else window.App.einstellungSetzen('driveGefragt', 'nurLokal');
          return;
        }
        startBlatt.schliessen();
        if (k.getAttribute('data-drive') !== 'anmelden') {
          window.App.offlineArbeiten().then(zeichnen);
          return;
        }
        window.App.einstellungSetzen('driveGefragt', 'anmelden').then(function () {
          /* In der App derselbe Weg wie bei jedem Start: Ein leeres
             Gerät übernimmt, was in Drive liegt, ohne Rückfrage. War
             der Abgleich vorher aus, muss er erst eingeschaltet
             werden, und dabei entscheidet sich, welcher Stand gilt. */
          if (pl.android && beides[1]) menue.anmeldenWieBeimStart();
          else driveAnmeldenUndWaehlen();
        });
      });
    });
  }

  /**
   * Anmelden und danach klären, welcher Stand gilt.
   *
   * Die Reihenfolge ist wichtig: Erst die Anmeldung, dann die
   * Frage. Vorher weiß niemand, ob in Drive überhaupt etwas liegt.
   */
  /**
   * Holt die Belege nach und meldet, was dabei herauskam.
   *
   * Still im Erfolgsfall: Dass fünf Fotos hochgeladen wurden, ist
   * keine Nachricht. Gemeldet wird nur, was der Mensch wissen muss –
   * Dokumente, hinter denen keine Datei mehr steckt.
   */
  /**
   * Stellt sicher, dass eine Anmeldung vorliegt – notfalls durch
   * Anmelden.
   *
   * Nur aus einem Klick heraus aufrufen. Das Anmeldefenster von
   * Google ist ein Popup, und Popups ohne Zutun des Menschen
   * blockiert der Browser.
   */
  /**
   * Sichtbarer Hinweis, wenn der Abgleich eingeschaltet ist, aber
   * niemand angemeldet.
   *
   * Beim Start kann sich die App nicht von selbst anmelden: Der
   * stille Versuch braucht Zugriff auf die Google-Sitzung über
   * Drittanbieter-Cookies, die viele Browser sperren, und ein
   * Fenster ohne Klick blockiert der Popup-Blocker. Beides ist
   * nicht zu umgehen – wohl aber die Ratlosigkeit danach.
   *
   * Darum ein Knopf. Ein Klick darf ein Fenster öffnen, und das
   * ist der ganze Unterschied.
   */
  function anmeldeHinweis() {
    var sy = window.App.zustand.sync;
    var dr = window.App.zustand.drive;
    if (!sy || !dr || !dr.status) return '';

    var st = dr.status();
    if (st.angemeldet) return '';
    if (!st.konto && !st.verbunden) return '';

    /* Zwei Anlässe: Der Abgleich ist eingeschaltet, oder er hat
       gerade an der fehlenden Anmeldung aufgegeben. Der zweite
       zählt auch bei ausgeschaltetem Schalter – sonst bleibt
       unsichtbar, warum nichts passiert ist. */
    var z = sy.zustand ? sy.zustand() : {};
    var an = sy.istAktiv ? sy.istAktiv() : false;
    if (!an && !z.anmeldungFehlt) return '';
    /* Wer den Abgleich nicht hat, braucht dafür keine Anmeldung. */
    if (z.drive === 'pro') return '';

    return '<div class="anmeldebalken">' +
      '<span>' + esc(T('drive.sitzungAbgelaufen', { konto: st.konto })) + '</span>' +
      '<button type="button" class="knopf" data-drive="neuanmelden">' +
      esc(T('menue.anmelden')) + '</button></div>';
  }

  function angemeldetSein() {
    var dr = window.App.zustand.drive;
    if (!dr) return Promise.resolve(false);
    var st = dr.status && dr.status();
    if (st && st.angemeldet) return Promise.resolve(true);
    if (!dr.anmelden) return Promise.resolve(false);
    return Promise.resolve(dr.anmelden()).then(function () {
      var neu = dr.status && dr.status();
      return !!(neu && neu.angemeldet);
    });
  }

  /**
   * Welcher Stand gilt jetzt – und muss die Seite deshalb neu
   * geladen werden?
   *
   * `sync.einschalten` sagt es in `quelle`, mit denselben Worten
   * wie bei der Rückfrage. Alles, was nicht erkennbar von hier
   * stammt, gilt als übernommen: Lieber einmal zu viel neu laden
   * als einmal zu wenig – ein Neuladen kostet einen Augenblick,
   * ein veralteter Bildschirm kostet Vertrauen.
   */
  function uebernahmeArt(r) {
    var q = String((r && r.quelle) || '');
    if (/zusammen/i.test(q)) return 'zusammen';
    if (/lokal/i.test(q)) return 'lokal';
    return 'fern';
  }

  /**
   * Was beim Belegabgleich herauskam, in einem Satz.
   *
   * Der Abgleich hat seine Ergebnisse immer schon gezählt - geladen,
   * hochgeladen, entfernt, fehlgeschlagen - und ausser den verwaisten
   * nie eines davon gezeigt. Das hat zweimal an einem Abend Zeit
   * gekostet: Beim Belegverlust am 25.12.2026 wären "8 Belege in
   * Drive entfernt" der Hinweis gewesen, der alles sofort erklärt
   * hätte; eine Stunde später suchten wir eine Datei, deren
   * Übertragung mit einem gezählten, aber stummen Fehler gescheitert
   * war.
   *
   * Ein Abgleich, der schweigt, ist nicht unauffällig. Er ist
   * unprüfbar.
   */
  function belegMeldungText(e) {
    var teile = [];
    if (e.geladen) {
      teile.push(e.geladen === 1 ? 'Ein Beleg aus Drive geladen'
        : e.geladen + ' Belege aus Drive geladen');
    }
    if (e.hochgeladen) {
      teile.push(e.hochgeladen === 1 ? 'einer nach Drive gesichert'
        : e.hochgeladen + ' nach Drive gesichert');
    }
    if (e.entfernt) {
      teile.push(e.entfernt === 1 ? 'einer in Drive entfernt'
        : e.entfernt + ' in Drive entfernt');
    }
    if (e.verwaist && e.verwaist.length) {
      teile.push(e.verwaist.length === 1
        ? 'zu einem Dokument fehlt die Datei - sie liegt weder hier noch in Drive'
        : 'zu ' + e.verwaist.length + ' Dokumenten fehlen die Dateien');
    }
    if (e.nichtGeloescht) {
      teile.push(e.nichtGeloescht === 1
        ? 'eine Datei in Drive wurde vorsichtshalber behalten'
        : e.nichtGeloescht + ' Dateien in Drive wurden vorsichtshalber behalten');
    }
    if (e.fehler && e.fehler.length) {
      teile.push(e.fehler.length === 1 ? 'Fehler: ' + e.fehler[0]
        : e.fehler.length + ' Fehler, der erste: ' + e.fehler[0]);
    }
    if (!teile.length) return null;

    var satz = teile.shift();
    if (teile.length) satz += ', ' + teile.join(', ');
    return satz + '.';
  }

  function belegeNachziehen() {
    if (!window.App.belegeAbgleichen) return Promise.resolve();
    return window.App.belegeAbgleichen().then(function (e) {
      var text = e ? belegMeldungText(e) : null;
      if (text) { meldung = text; zeichnen(); }
      rueckstandPruefen();
      ladeInfoHolen();
      return e;
    }).catch(function () { /* Der Abgleich der Daten zählt, nicht dieser. */ });
  }

  /** Fenster geschlossen? Dann fragen statt einen Fehler zu zeigen. */
  function geschlossen(e, nochmal) {
    if (!e || !e.abgebrochen || !menue) return false;
    window.App.abbruchMerken(true);
    menue.offlineFragen(nochmal);
    return true;
  }

  function driveAnmeldenUndWaehlen() {
    var d = window.App.zustand.drive;
    var sy = window.App.zustand.sync;
    if (!d || !sy) return;

    Promise.resolve()
      /* Mit Kontoauswahl, aus demselben Grund wie im Menü: Wer zwei
         Adressen hat, muss wählen können. */
      .then(function () { return d.anmelden ? d.anmelden(true) : null; })
      .then(function () { return sy.einschalten(); })
      .then(function (r) {
        if (r.proNoetig && menue.proFehlt()) { zeichnen(); return; }
        if (r.fehler) { meldung = r.fehler; zeichnen(); return; }
        if (r.entscheidungNoetig) { driveWahlZeigen(r); return; }
        /* Kein Konflikt. Die Begründung sagt, warum – vor allem im
           wichtigsten Fall: In Drive liegt noch nichts, und der
           Stand von hier bleibt. */
        meldung = r.begruendung === 'In Drive liegt noch nichts.'
          ? T('drive.leerAufDrive')
          : 'Abgleich eingeschaltet. ' + (r.begruendung || '');
        zeichnen();

        /* Kam der Stand aus Drive, hält die Oberfläche noch den
           alten in der Hand – Haushalt, Liste, Fristen, alles von
           vorhin. Auf einem frisch eingerichteten Gerät heißt das:
           Man meldet sich an, der Abgleich läuft durch, und auf
           dem Bildschirm steht weiter "Noch kein Gerät erfasst".
           Erst ein Neustart der App zeigt, dass alles da ist.

           Für den Weg über die Rückfrage war das schon gelöst.
           Hier fehlte es, weil ohne Rückfrage niemand nachzieht –
           und ohne Rückfrage ist gerade der häufigste Fall: das
           erste Gerät, auf dem lokal noch nichts steht. */
        if (window.App.nachUebernahme(uebernahmeArt(r), r)) return;

        /* Jetzt erst die Belege: vorher ist nicht entschieden,
           welcher Datenstand gilt, und damit auch nicht, welche
           Dokumente es überhaupt gibt. */
        belegeNachziehen();
      })
      .catch(function (e) {
        if (geschlossen(e, driveAnmeldenUndWaehlen)) return;
        meldung = 'Anmeldung fehlgeschlagen: ' + (e && e.message ? e.message : '');
        zeichnen();
      });
  }

  /** Die Wahl zwischen beiden Ständen. */
  function driveWahlZeigen(w) {
    /* Erst das Drive-Fenster zu. Zwei Blätter übereinander heißt:
       Das obere bekommt die Klicks nicht, das untere reagiert auf
       Knöpfe, die es nicht hat, und der Mensch sitzt fest. */
    if (driveBlatt && driveBlatt.istOffen && driveBlatt.istOffen()) {
      driveBlatt.schliessen();
    }

    if (!driveWahlBlatt) driveWahlBlatt = window.Menue.fenster(document);
    /* Falls noch eine ältere Wahl offen steht: erst weg damit,
       sonst tut zeige() gar nichts. */
    if (driveWahlBlatt.istOffen && driveWahlBlatt.istOffen()) {
      driveWahlBlatt.schliessen();
    }

    /* Den eigenen Knoten nehmen, nicht im Dokument suchen: Mehrere
       Dialoge tragen dieselbe Klasse, und querySelector liefert den
       ersten – nicht den, der gerade aufgegangen ist. */
    var knoten = driveWahlBlatt.zeige(window.Menue.driveWahlHtml(w, T));
    if (!knoten) return;
    knoten.addEventListener('click', function (e) {
      /* Weggeklickt ohne Wahl: Das ist erlaubt, aber es darf nicht
         wortlos geschehen – sonst steht der Schalter auf aus und
         niemand weiß, warum. */
      if (e.target.closest && e.target.closest('[data-menue-zu]')) {
        meldung = T('drive.wahl.offen');
        setTimeout(zeichnen, 0);
        return;
      }
      var k = e.target.closest ? e.target.closest('[data-drive-wahl]') : null;
      if (!k) return;
      if (k.disabled) return;
      var wahl = k.getAttribute('data-drive-wahl');
      driveWahlBlatt.schliessen();
      var sy = window.App.zustand.sync;

      if (wahl === 'zurueck') {
        Promise.resolve(sy.sicherungWiederherstellen()).then(function (r) {
          if (!r || !r.erfolg) {
            meldung = (r && r.fehler) || T('drive.zurueck.keine');
          } else {
            /* Die Oberfläche hält den alten Stand noch in der Hand.
               Neu laden ist hier ehrlicher als an zwanzig Stellen
               nachzuziehen und eine davon zu vergessen. */
            meldung = T('drive.zurueck.erfolg', { name: r.quelle || '' });
            window.location.reload();
            return;
          }
          zeichnen();
        }).catch(function (e) {
          meldung = (e && e.message) || T('drive.zurueck.keine');
          zeichnen();
        });
        return;
      }

      Promise.resolve(sy.entscheidung(wahl)).then(function (r) {
        meldung = r && r.fehler ? r.fehler
          : 'Übernommen: ' + (r && r.quelle ? r.quelle : wahl);
        zeichnen();
        /* Bei einem Fehler steht die Wahl weiter offen - der Mensch
           muss sie noch einmal sehen, sonst bleibt er mit einer
           Meldung und ohne Möglichkeit zurück. */
        if (r && r.entscheidungNoetig) { driveWahlZeigen(r); return; }

        /* Sind andere Daten in den Speicher gekommen, hält die
           Oberfläche noch die alten in der Hand: Haushalt, Liste,
           Fristen, alles aus dem Stand von vorhin. Dann steht in
           der Meldung "Übernommen", und auf dem Bildschirm steht
           das Gegenteil.
           Neu laden ist hier ehrlicher, als an zwanzig Stellen
           nachzuziehen und eine davon zu vergessen. Bei "lokal
           behalten" ändert sich nichts, da wäre es nur Flackern. */
        if (window.App.nachUebernahme(wahl, r)) return;

        belegeNachziehen();
      });
    });
  }

  /** Was das Fenster über die Lage wissen muss. */
  function driveStand() {
    var sy = window.App.zustand.sync;
    var z = sy ? sy.zustand() : { drive: 'aus', letzterErfolg: null };
    var konto = null;
    var d = window.App.zustand.drive;
    if (d && typeof d.status === 'function') {
      try { konto = (d.status() || {}).konto || null; } catch (e) { konto = null; }
    }
    return {
      zustand: z.drive,
      eingerichtet: !!window.App.zustand.driveArt,
      konto: konto,
      zuletzt: z.letzterErfolg ? zeitText(z.letzterErfolg) : null,
      /* Nicht nur wann, sondern was. "Zuletzt abgeglichen: 18:30"
         sagt nicht, ob dabei etwas aus Drive kam oder ob dieses
         Gerät führte - und genau das ist die Frage, wenn eine
         Änderung vom anderen Gerät fehlt. */
      quelle: z.letzteQuelle || null,
      /* Der Grund wurde bisher mitgeschrieben und nie gezeigt.
         "Drive fehlgeschlagen" allein ist keine Auskunft: Der
         Mensch kann nicht unterscheiden, ob das Netz weg war, die
         Anmeldung abgelaufen ist oder in Drive ein neuerer Stand
         liegt - und damit auch nicht, was er tun soll. */
      fehler: z.drive === 'fehler' ? (z.letzterFehler || null) : null
    };
  }

  function zeitText(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return null;
    try { return d.toLocaleString(I.aktuell() === 'en' ? 'en-GB' : 'de-DE', {
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return iso.slice(0, 16).replace('T', ' '); }
  }

  /**
   * Zeichnet das Drive-Fenster.
   *
   * `neu` heißt: Es steht schon offen und soll nur nachziehen – dann
   * wird der Inhalt ersetzt, statt das Fenster zu schließen und
   * wieder zu öffnen. Sonst springt der Fokus, mitten im Umlegen.
   */
  function driveBlattZeichnen(nurInhalt) {
    var html = window.Menue.driveBlattHtml(driveStand(), T);
    if (nurInhalt) {
      var offen = document.querySelector('.drive-blatt');
      if (!offen) return;
      var huelle = document.createElement('div');
      huelle.innerHTML = html;
      var neuBlatt = huelle.querySelector('.drive-blatt');
      offen.innerHTML = neuBlatt.innerHTML;
      driveVerdrahten();
      return;
    }
    if (!driveBlatt) driveBlatt = window.Menue.fenster(document);
    driveBlatt.zeige(html);
    driveVerdrahten();
  }

  function driveVerdrahten() {
    /* Nicht zweimal verdrahten: Die Knöpfe überleben manches
       Neuzeichnen. Das Merkmal steht am Knoten selbst, weil es mit
       ihm verschwindet – eine Liste daneben müsste man aufräumen.
       Wird ein Knopf neu gezeichnet, ist er ein neuer Knoten ohne
       Merkmal und wird wieder verdrahtet; bleibt er stehen, bleibt
       es bei dem einen Horcher.

       Bisher hing das Merkmal nur am ersten Knopf. Solange nur das
       Drive-Fenster neu gezeichnet wurde, fiel das nicht auf -
       dessen Knöpfe sind jedes Mal neue Knoten. Beim Schalter im
       Kopf wäre es ein zweiter Horcher gewesen: ein Klick, zwei
       Umlegungen, und der Abgleich stünde wieder da, wo er war. */
    function einmal(knoten, ereignis, fn) {
      if (!knoten || knoten._verdrahtet) return;
      knoten._verdrahtet = true;
      knoten.addEventListener(ereignis, fn);
    }

    einmal(document.getElementById('driveAuf'), 'click',
      function () { driveBlattZeichnen(false); });

    einmal(document.querySelector('[data-drive="sichern"]'), 'click', function () {
      var sy = window.App.zustand.sync;
      if (!sy) return;
      this.disabled = true;
      allesSichern()
        .then(function () {
          driveBlattZeichnen(true);
        }).catch(function () { driveBlattZeichnen(true); });
    });

    /* Der Umlegschalter im Kopf. Er spiegelt den Zustand und setzt
       ihn – deshalb wird er beim Umlegen sofort gesperrt: Ein
       zweiter Klick, während der erste noch läuft, brächte
       Schalterstellung und Wirklichkeit auseinander. */
    einmal(document.querySelector('[data-drive="neuanmelden"]'), 'click', function () {
      this.disabled = true;
      var b = lb();
      var marke = b ? b.an('anmelden') : null;
      angemeldetSein().then(function (geht) {
        if (b && marke) b.aus(marke);
        meldung = geht ? null : T('drive.anmeldungNoetig');
        zeichnen();
        if (geht) belegeNachziehen();
      }).catch(function (e) {
        if (b && marke) b.aus(marke);
        meldung = geschlossen(e, driveAnmeldenUndWaehlen) ? null : T('drive.anmeldungNoetig');
        zeichnen();
      });
    });

    einmal(document.querySelector('[data-drive="pro"]'), 'click', function () {
      if (driveBlatt && driveBlatt.istOffen()) driveBlatt.schliessen();
      if (menue) menue.fuehreAus('pro');
    });

    einmal(document.getElementById('driveSchalter'), 'change', function () {
      var sy = window.App.zustand.sync;
      if (!sy) return;
      /* Der Schalter selbst, für die Rückfälle weiter unten: In den
         `then`-Zweigen ist `this` nicht mehr der Knoten. */
      var schalter = this;
      var soll = schalter.checked;
      schalter.disabled = true;
      var b = lb();
      var marke = b ? b.an('schalter') : null;
      var frei = function () { if (b && marke) { b.aus(marke); marke = null; } };

      if (!soll) {
        meldung = sy.warnungAbschalten();
        sy.abschalten().then(function () { frei(); zeichnen(); }, frei);
        return;
      }
      /* Ohne Anmeldung zuerst anmelden. Dieser Klick ist der
         richtige Moment dafür: Ein Anmeldefenster darf nur
         aufgehen, wenn ein Mensch etwas angeklickt hat. Beim Laden
         der Seite blockiert der Browser es – deshalb ließ sich der
         Abgleich bisher nur über das Menü einschalten. */
      angemeldetSein()
        .then(function (geht) {
          if (!geht) {
            meldung = T('drive.anmeldungNoetig');
            schalter.checked = false;
            zeichnen();
            return null;
          }
          return sy.einschalten().then(function (r) {
            /* Weichen beide Seiten voneinander ab, ist die Wahl zu
               treffen – und zwar hier und jetzt. Vorher stand hier
               nur ein Satz, der auf die Geräteakte verwies; der
               stammte aus einem früheren Entwurf, in dem der Dialog
               dort lag. Das Ergebnis war ein Schalter, der nichts
               tat, ohne zu sagen warum. */
            if (r && r.entscheidungNoetig) {
              meldung = null;
              zeichnen();
              driveWahlZeigen(r);
              return null;
            }
            if (r.proNoetig && menue.proFehlt()) { schalter.checked = false; zeichnen(); return null; }
            meldung = r.fehler ? r.fehler
              : 'Abgleich eingeschaltet. ' + (r.begruendung || '');
            zeichnen();
            return belegeNachziehen();
          });
        })
        .catch(function (e) {
          meldung = (e && e.message) || 'Abgleich ließ sich nicht einschalten.';
          schalter.checked = false;
          zeichnen();
        })
        .then(frei, frei);
    });
  }

  /* Das Menue wird einmal gebaut und bleibt. Es haengt am Dokument,
     nicht an der Huelle – sonst waere es nach jedem Neuzeichnen weg. */
  /**
   * Was die Zurück-Taste hier zumachen kann.
   *
   * Nur das Menüblatt - andere Dialoge gibt es auf der Übersicht
   * nicht. Gibt true, wenn etwas zugegangen ist; dann bleibt
   * Android stehen, statt eine Seite zurückzugehen.
   */
  function lb() {
    return window.Laden ? window.Laden.gemeinsam() : null;
  }

  /** Die Bildstelle dieser Seite. Eine für alle Zeichnungen. */
  var bilder = null;
  function bildStelle() {
    if (!bilder && window.Geraetebild) {
      bilder = window.Geraetebild.erzeuge({
        belege: window.App.zustand.belege, dokument: document,
        nachliefern: window.App.belegBesorgen });
    }
    return bilder;
  }

  /**
   * Der Weg in ein Gerät ist ein Seitenwechsel, und der dauert:
   * Das Dokument wird geladen, eine halbe Million Zeichen
   * JavaScript gelesen, dann erst steht etwas da. Bis dahin
   * passiert für den Menschen nichts - er hat getippt und wartet
   * auf eine Reaktion, die der Browser erst später liefert.
   *
   * Der Streifen kommt deshalb schon beim Tippen, nicht erst
   * drüben. Ausgeschaltet wird er nie: Diese Seite ist gleich
   * weg, und die neue bringt ihren eigenen mit.
   */
  /**
   * Der Knopf am Rückstands-Hinweis.
   *
   * Als Horcher am Dokument, nicht am Knopf: Der Hinweis
   * erscheint und verschwindet mit jedem Neuzeichnen, ein Horcher
   * am Element wäre nach dem ersten Mal weg.
   */
  function nachholenHorchen() {
    document.addEventListener('click', function (e) {
      if (!e.target.closest || !e.target.closest('[data-offene-nachholen]')) return;
      if (!window.App.offeneNachholen) return;

      var b = lb();
      var marke = b ? b.an('nachholen') : null;
      function fertig() { if (b && marke) { b.aus(marke); marke = null; } }

      window.App.offeneNachholen().then(function (bericht) {
        fertig();
        meldung = nachholText(bericht);
        zeichnen();
        return rueckstandPruefen();
      }, function (f) {
        fertig();
        meldung = 'Hochladen fehlgeschlagen: ' + ((f && f.message) || 'unbekannter Grund');
        zeichnen();
      });
    });
  }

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

  function zurueckAnmelden() {
    if (!window.Zurueck) return;
    var z = window.Zurueck.erzeuge({});
    /* Die Startfrage mit der Zurück-Taste zu schließen ist dasselbe
       wie daneben zu tippen. */
    z.anmelden(function () {
      if (!startBlatt || !startBlatt.istOffen()) return false;
      startBlatt.schliessen();
      window.App.abbruchMerken(true);
      return true;
    });
    z.anmelden(function () {
      if (menue && menue.istOffen && menue.istOffen()) {
        menue.schliessen();
        return true;
      }
      return false;
    });
    z.registriereGlobal();
  }

  function menueBauen() {
    menue = window.Menue.erzeuge({
      app: window.App,
      i18n: I,
      aufMeldung: function (text, art) {
        meldung = text;
        if (art === 'fehler') meldung = text;
        zeichnen();
      },
      aufNeuLaden: function () { window.location.reload(); },
      aufSprache: function () { zeichnen(); },
      /* Anmelden endet nicht mit der Anmeldung: Danach steht die
         Frage an, welcher Stand gilt. Die kann nur die Seite
         stellen. */
      aufAnmeldung: function () {
        window.App.einstellungSetzen('driveGefragt', 'anmelden');
        driveAnmeldenUndWaehlen();
      },
      /* Nach einem Wechsel zeigt App.zustand.objekt auf einen anderen
         Haushalt. Die Seite muss den Verweis nachziehen, sonst
         zeichnet sie weiter den alten. */
      aufHaushalt: function () {
        objekt = window.App.zustand.objekt;
        if (!Array.isArray(objekt.geraete)) objekt.geraete = [];
        alleFrage = false;
        zeichnen();
      },
      aufKontoLoeschen: function () {
        var grund = window.App.loeschHindernis && window.App.loeschHindernis();
        var frage = T('uebersicht.kontoLoeschen.frage', { n: objekt.geraete.length })
          + (grund ? '\n\n' + T('loeschen.drive.' + grund) : '');
        if (!window.confirm(frage)) return;
        window.App.zuruecksetzen().then(function () { window.location.reload(); });
      }
    });
  }

  function starten() {
    window.App.starten().then(function (zu) {
      if (!zu.objekt) {
        document.getElementById('huelle').innerHTML =
          '<div class="fehlerkasten"><h2>Kein Datenstand</h2>' +
          '<p>Es konnte nichts geladen werden. Lade die Seite neu.</p></div>';
        return;
      }
      objekt = zu.objekt;
      if (!Array.isArray(objekt.geraete)) objekt.geraete = [];

      /* Gespeicherte Sprache vor dem ersten Zeichnen setzen, sonst
         blitzt kurz die falsche auf. Ist noch keine gewaehlt, zaehlt
         die des Browsers. */
      var vorgabe = I.erkenne((window.navigator && window.navigator.language) || '');
      return window.App.einstellungLesen('sprache', vorgabe).then(function (code) {
        I.setze(code);
        menueBauen();
        zurueckAnmelden();
        wechselZeigen();
        nachholenHorchen();
        zeichnen();
        /* Nur das Gemerkte vom Gerät, damit das Menü es beim Öffnen
           gleich zeigt. Gefragt wird der Server erst dort. */
        if (window.App.proVorbereiten) window.App.proVorbereiten();
        driveHorcher();
        rueckstandPruefen();
        ladeInfoHorchen();
        ladeInfoHolen();
        window.App.beiAnmeldeAbbruch(function () {
          menue.offlineFragen(menue.anmeldenWieBeimStart);
        });
        return driveErstfrage();
      });
    }).catch(function (e) {
      document.getElementById('huelle').innerHTML =
        '<div class="fehlerkasten"><h2>Start fehlgeschlagen</h2><p>' + esc(e.message) + '</p></div>';
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', starten);
  } else {
    starten();
  }
})();
