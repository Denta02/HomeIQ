/**
 * HomeIQ – Schale: Marke, Kopfleiste, Menü
 * ------------------------------------------------------------------
 * Der Rahmen, den jede Seite gleich hat: links die Marke, rechts der
 * Menüknopf, dahinter das Menü. Beide Seiten holen ihn hier, damit
 * er nicht an zwei Stellen auseinanderläuft.
 *
 * Ein Menü für alle Seiten. Was hier nicht hineingehört, steht auf
 * der Seite selbst: das Menü enthält, was überall gleich ist –
 * Speichern, Laden, Konto, Sprache, Rechtliches, Löschen.
 *
 * Der Aufbau ist zweigeteilt:
 *
 *   gruppen(lage, t)   reine Funktion, liefert die Einträge als Daten
 *   erzeugeMenue(...)       hängt daraus ein Fenster ins Dokument
 *
 * Nur der zweite Teil braucht ein Dokument. Der erste lässt sich
 * prüfen, ohne eine Seite zu bauen – und genau dort entscheidet
 * sich, ob "Abmelden" erscheint, wenn niemand angemeldet ist.
 *
 * Einträge, deren Funktion noch nicht da ist, werden als `folgt`
 * geführt und sind nicht anklickbar. Ein Menüpunkt, der nichts tut,
 * ist schlimmer als keiner.
 */

'use strict';

/* ================================================================
 * 1. Lage ermitteln
 * ================================================================ */

/**
 * Fasst zusammen, was das Menü über den Zustand wissen muss.
 * `app` ist window.App; fehlt es, bleibt alles auf der sicheren Seite.
 */
function lageAus(app, sprache) {
  var z = (app && app.zustand) || {};
  var drive = z.drive || null;
  var st = null;
  if (drive && typeof drive.status === 'function') {
    try { st = drive.status(); } catch (e) { st = null; }
  }
  return {
    driveArt: z.driveArt || null,
    driveDa: !!drive,
    angemeldet: !!(st && st.angemeldet),
    konto: (st && st.konto) || null,
    /* Im Browser geht An- und Abmelden immer. Auf Android hängt es
       daran, ob die Brücke es anbietet – ältere App-Versionen können
       nur anmelden. Gefragt wird der Adapter, nicht die Plattform:
       Was geht, weiß er, und nicht wir. */
    kontoSteuerbar: z.driveArt === 'web' ||
      !!(drive && typeof drive.kannAbmelden === 'function' && drive.kannAbmelden()),
    /* Der Pro-Stand. Fehlt er, fehlt auch der Eintrag. */
    pro: app && typeof app.proStand === 'function' ? app.proStand() : undefined,
    sprache: sprache || 'de'
  };
}

/* ================================================================
 * 2. Einträge
 * ================================================================ */

/**
 * Baut die Gruppen. `t` ist der Übersetzer (I18N.t).
 *
 * Jeder Eintrag:
 *   key     eindeutig, wird beim Klick zurückgegeben
 *   titel   sichtbarer Text
 *   hilfe   eine Zeile darunter, darf fehlen
 *   art     'aktion' | 'link' | 'wahl' | 'gefahr' | 'folgt'
 *   ziel    nur bei 'link'
 *   werte   nur bei 'wahl'
 */
/**
 * Wie der Abgleich gerade steht – Farbe, Satz, Schalterstellung.
 *
 * Nach dem Vorbild von VehicleIQ: ein Punkt, dessen Farbe man im
 * Vorbeigehen liest, und ein Satz daneben für alle, die genauer
 * hinsehen. Grau heißt abgeschaltet, Grün heißt alles übertragen,
 * Gelb heißt es liegt noch etwas an, Rot heißt es ging schief.
 *
 * `zustand` ist der Wert aus sync.zustand().drive.
 */
var DRIVE_FARBE = {
  aus: 'grau', abgeschaltet: 'grau', pro: 'grau', aktuell: 'gut',
  wartet: 'warte', laeuft: 'warte', fehler: 'schlecht'
};

function driveLage(zustand, t) {
  var z = String(zustand || 'aus');
  return {
    zustand: z,
    farbe: DRIVE_FARBE[z] || 'grau',
    /* Nur wo es etwas zu schalten gibt: Ohne Verbindung schaltet
       der Schalter nichts, und ein Schalter, der nichts tut, ist
       schlimmer als keiner. */
    schaltbar: z !== 'aus' && z !== 'pro',
    an: z !== 'aus' && z !== 'pro' && z !== 'abgeschaltet',
    text: t('drive.' + z)
  };
}

/** Die Wolke, wie in VehicleIQ. */
function wolkeSvg() {
  return '<svg class="wolke" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
    '<path fill="currentColor" d="M18.5 19h-12A4.5 4.5 0 0 1 5.2 10.2 ' +
    '6 6 0 0 1 17 9.3a4.3 4.3 0 0 1 1.5 9.7z"/></svg>';
}

/**
 * Der Drive-Knopf im Kopf, neben dem Menü.
 *
 * Punkt, Wolke, Wort – mehr nicht. Die Farbe liest man im
 * Vorbeigehen, alles Weitere steht im Fenster dahinter. So macht es
 * VehicleIQ, und dort hat sich gezeigt, dass im Kopf kein Platz für
 * einen Satz und einen Schalter nebeneinander ist.
 */
function driveKnopf(zustand, t, konto) {
  var L = driveLage(zustand, t);
  /* Mit Konto im Hinweis beantwortet schon das Darueberfahren die
     erste Frage, die man an diesen Knopf hat: Bin ich verbunden,
     und mit wem? Ohne das muesste man dafuer das Fenster oeffnen. */
  var hinweis = konto ? L.text + ' – ' + konto : L.text;
  return '<button type="button" class="kopf-knopf drive-knopf" id="driveAuf" ' +
    'aria-haspopup="dialog" title="' + esc(hinweis) + '" ' +
    'aria-label="' + esc(t('drive.titel')) + ': ' + esc(hinweis) + '">' +
    '<span class="drivepunkt ' + L.farbe + '" aria-hidden="true"></span>' +
    wolkeSvg() + '<span class="drive-wort">' + esc(t('drive.kurz')) + '</span>' +
    '</button>';
}

/**
 * Das Fenster hinter dem Knopf.
 *
 * `st` beschreibt die Lage: { zustand, zuletzt, konto, eingerichtet }.
 *
 * Ist Drive gar nicht eingerichtet, steht das da – und nicht ein
 * Schalter, der nichts schaltet. Genau das war vorher die
 * Verwirrung: Ohne Zugangsdaten erschien überhaupt nichts, und man
 * suchte nach einem Schalter, den es nie gab.
 */
function driveBlattHtml(st, t) {
  var s = st || {};
  var L = driveLage(s.zustand, t);

  var kopf = '<div class="menue-kopf">' +
    '<h2>' + wolkeSvg() + ' ' + esc(t('drive.titel')) + '</h2>' +
    '<button type="button" class="menue-zu" data-menue-zu="1" aria-label="' +
      esc(t('menue.schliessen')) + '">✕</button></div>';

  var koerper;
  if (!s.eingerichtet) {
    koerper = '<p class="drive-erklaerung">' + esc(t('drive.nichtEingerichtet')) + '</p>';
  } else if (L.zustand === 'pro') {
    koerper = '<p class="drive-erklaerung">' + esc(t('drive.proText')) + '</p>' +
      '<button type="button" class="knopf gross" data-drive="pro">' +
        esc(t('pro.lage.unbekannt')) + '</button>';
  } else if (!L.schaltbar) {
    koerper = '<p class="drive-erklaerung">' + esc(t('drive.was')) + '</p>' +
      '<p class="drive-erklaerung leise">' + esc(t('drive.erstAnmelden')) + '</p>';
  } else {
    koerper = '<p class="drive-erklaerung">' + esc(t('drive.was')) + '</p>' +
      '<div class="drive-reihe">' +
        '<span>' + esc(t('drive.automatisch')) + '</span>' +
        '<label class="schieber" title="' + esc(t('drive.schalter')) + '">' +
          '<input type="checkbox" id="driveSchalter"' + (L.an ? ' checked' : '') +
            ' aria-label="' + esc(t('drive.schalter')) + '">' +
          '<span class="bahn" aria-hidden="true"></span>' +
        '</label>' +
      '</div>' +
      '<p class="drive-zuletzt">' + esc(s.zuletzt
        ? t('drive.zuletzt', { zeit: s.zuletzt })
          + (s.quelle ? ' (' + s.quelle + ')' : '')
        : t('drive.nochNie')) + '</p>' +
      (s.konto ? '<p class="drive-zuletzt leise">' +
        esc(t('menue.angemeldetAls', { konto: s.konto })) + '</p>' : '') +
      '<button type="button" class="knopf gross" data-drive="sichern">' +
        wolkeSvg() + ' ' + esc(t('drive.jetzt')) + '</button>';
  }

  /* Der Grund steht unter allem anderen, nicht als Erstes: Wer das
     Fenster oeffnet, will meist wissen, wo er steht, und erst dann,
     was schiefging. */
  if (s.fehler) {
    koerper += '<p class="drive-fehler" role="status">' + esc(s.fehler) + '</p>';
  }

  return '<div class="menue-grund" data-menue-zu="1"></div>' +
    '<div class="menue-blatt drive-blatt" role="dialog" aria-modal="true" ' +
      'aria-label="' + esc(t('drive.titel')) + '">' +
      kopf + '<div class="drive-koerper">' + koerper + '</div>' +
      '<div class="drive-fuss">' +
        '<button type="button" class="knopf zart breit" data-menue-zu="1">' +
          esc(t('menue.schliessen')) + '</button>' +
      '</div></div>';
}

/**
 * Die Frage beim allerersten Mal: abgleichen oder nicht?
 *
 * Eine Frage, zwei Antworten, und jede sagt, was sie bedeutet. Die
 * kostenlose steht oben, weil sie für die meisten die richtige ist. Ob
 * jemand Pro hat, weiß die App erst nach der Anmeldung.
 *
 * Google verlangt für den Zugriff auf Drive eine Anmeldung, und die
 * öffnet ein Fenster von Google. Wer das wegdrückt, hat damit etwas
 * gesagt – nämlich dass er es gerade nicht will. Dann soll er
 * entscheiden dürfen, ob das so bleibt, und nicht bei jedem Start
 * erneut gefragt werden.
 */
function driveFrageHtml(t) {
  return '<div class="menue-grund" data-menue-zu="1"></div>' +
    '<div class="menue-blatt drive-blatt" role="dialog" aria-modal="true" ' +
      'aria-label="' + esc(t('start.titel')) + '">' +
      '<div class="menue-kopf"><h2>' + esc(t('start.titel')) + '</h2></div>' +
      '<div class="drive-koerper">' +
        '<p class="start-frage">' + esc(t('start.frage')) + '</p>' +
        '<button type="button" class="drive-wahl start empfohlen" data-drive="nurLokal">' +
          '<b>' + esc(t('start.frei')) + '</b><small>' + esc(t('start.freiText')) + '</small></button>' +
        '<button type="button" class="drive-wahl start" data-drive="anmelden">' +
          '<b>' + esc(t('start.google')) + '</b><small>' + esc(t('start.googleText')) + '</small></button>' +
        '<p class="drive-erklaerung leise">' + esc(t('start.spaeter')) + '</p>' +
      '</div></div>';
}

/**
 * Angemeldet, aber ohne Pro – und Drive gehört dazu.
 *
 * Ohne dieses Blatt meldete man sich an und stand danach vor einer
 * leeren App, ohne zu erfahren, warum aus Drive nichts kommt.
 */
function proFehltHtml(konto, t) {
  return blattHtml(t('profehlt.titel'),
    '<div class="drive-koerper">' +
      '<p class="drive-erklaerung">' +
        esc(t('profehlt.text', { konto: konto || t('profehlt.ohneKonto') })) + '</p>' +
      '<p class="drive-erklaerung">' + esc(t('profehlt.bleibt')) + '</p>' +
      '<button type="button" class="knopf gross" data-menue="pro">' +
        esc(t('profehlt.pro')) + '</button>' +
      '<button type="button" class="knopf zart breit abstand" data-menue="proWeiter">' +
        esc(t('profehlt.weiter')) + '</button>' +
    '</div>', t);
}

/** Das Anmeldefenster wurde geschlossen: offline weiter oder doch anmelden? */
function offlineFrageHtml(t) {
  return blattHtml(t('offline.titel'),
    '<div class="drive-koerper">' +
      '<p class="drive-erklaerung">' + esc(t('offline.text')) + '</p>' +
      '<button type="button" class="knopf gross" data-menue="offline">' +
        esc(t('offline.ja')) + '</button>' +
      '<button type="button" class="knopf zart breit abstand" data-menue="dochAnmelden">' +
        esc(t('offline.nein')) + '</button>' +
    '</div>', t);
}

/**
 * Die Wahl, wenn beide Seiten etwas haben und sich unterscheiden.
 *
 * `w` ist die Rückgabe von sync.einschalten(): { lokal, fern,
 * empfehlung }, beide als beschriebener Stand. Der Mensch sieht,
 * was auf welcher Seite liegt, bevor er entscheidet – eine Wahl
 * zwischen zwei unbeschrifteten Knöpfen wäre keine.
 *
 * Nichts wird gelöscht: Was weicht, wird vorher gesichert und lässt
 * sich zurückholen.
 */
function driveWahlHtml(w, t) {
  var a = w || {};
  function seite(art, stand, empfohlen) {
    var s = stand || {};
    /* Eine Seite ohne ein einziges Gerät zu laden, loescht nur. Der
       Knopf bleibt sichtbar - sonst raetselt man, wo er hin ist -,
       ist aber gesperrt und sagt, warum. */
    var leer = s.geraete === 0;
    return '<button type="button" class="drive-wahl' + (empfohlen ? ' empfohlen' : '') +
      (leer ? ' leer" disabled aria-disabled="true' : '') +
      '" data-drive-wahl="' + esc(art) + '">' +
      '<b>' + esc(t('drive.wahl.' + art)) + '</b>' +
      '<small>' + esc(s.name || '–') + ' · ' +
        esc(t('drive.wahl.umfang', {
          geraete: s.geraete === undefined ? '?' : s.geraete,
          stand: s.geaendert ? s.geaendert.slice(0, 10) : '?' })) + '</small>' +
      (empfohlen ? '<span class="tipp">' + esc(t('drive.wahl.neuer')) + '</span>' : '') +
      (leer ? '<em class="warum">' + esc(t('drive.wahl.leer')) + '</em>' : '') +
      '</button>';
  }

  /* Eigene Klasse: Drei Dialoge hiessen drive-blatt, und wer mit
     querySelector nach einem suchte, bekam irgendeinen davon. */
  return '<div class="menue-grund"></div>' +
    '<div class="menue-blatt drive-blatt drive-wahl-blatt" role="dialog" ' +
      'aria-modal="true" aria-label="' + esc(t('drive.wahl.titel')) + '">' +
      '<div class="menue-kopf"><h2>' + esc(t('drive.wahl.titel')) + '</h2>' +
        /* Auch hier ein Weg hinaus. Wer sich jetzt nicht
           entscheiden will, soll nicht festsitzen; ohne Wahl
           bleibt der Abgleich eben aus. */
        '<button type="button" class="menue-zu" data-menue-zu aria-label="' +
          esc(t('menue.schliessen')) + '">&times;</button></div>' +
      '<div class="drive-koerper">' +
        '<p class="drive-erklaerung">' + esc(t('drive.wahl.was')) + '</p>' +
        seite('lokal', a.lokal, a.empfehlung === 'lokal') +
        seite('fern', a.fern, a.empfehlung === 'fern') +
        '<button type="button" class="knopf zart breit abstand" data-drive-wahl="zusammen">' +
          esc(t('drive.wahl.zusammen')) + '</button>' +
        '<p class="drive-zuletzt leise abstand">' + esc(t('drive.wahl.sicherung')) + '</p>' +
        /* Das Versprechen "laesst sich zurueckholen" braucht einen
           Knopf. Ohne ihn ist es ein Satz, der im Ernstfall nichts
           wert ist. */
        '<button type="button" class="knopf zart breit" data-drive-wahl="zurueck">' +
          esc(t('drive.wahl.zurueckholen')) + '</button>' +
      '</div></div>';
}

/** Eine Zeile zum Pro-Stand – im Menü und oben im Blatt dieselbe. */
function proZeile(stand, t) {
  var s = stand || {};
  if (s.lage === 'pro' && s.kontingent) {
    return t('pro.lage.proMitRest',
      { rest: s.kontingent.rest, gesamt: s.kontingent.gesamt });
  }
  return t('pro.lage.' + (s.lage || 'unbekannt'));
}

/** Kennt der Server Pro überhaupt? Sonst steht nirgends etwas davon. */
function proZeigen(stand) { return !!stand && stand.lage !== 'aus'; }

/**
 * Das Blatt hinter "HomeIQ Pro": wo man steht, was Pro bringt, was
 * ohne bleibt.
 *
 * Genannt wird nur, was heute gilt. Ein Vorteil, den es noch nicht
 * gibt, wäre ein Versprechen – und ein Kaufknopf, der nirgendwohin
 * führt, das Gegenteil von einem.
 *
 * `anlass` ist der Satz, warum sich das Blatt gerade öffnet.
 */
function proBlattHtml(stand, t, anlass) {
  var s = stand || {};
  var hat = s.lage === 'pro' || s.lage === 'frei';
  function liste(schluesselListe) {
    return '<ul class="pro-liste">' + schluesselListe.map(function (k) {
      return '<li>' + esc(t(k)) + '</li>';
    }).join('') + '</ul>';
  }
  var k = s.lage === 'pro' ? s.kontingent : null;

  return blattHtml(t('pro.titel'),
    '<div class="pro-koerper">' +
      (anlass ? '<p class="pro-anlass">' + esc(anlass) + '</p>' : '') +
      '<p class="pro-lage' + (hat ? ' an' : '') + '">' + esc(proZeile(s, t)) + '</p>' +
      (k ? '<progress class="pro-rest" max="' + esc(k.gesamt) + '" value="' +
        esc(k.verbraucht) + '" aria-label="' + esc(t('pro.verbraucht',
          { verbraucht: k.verbraucht, gesamt: k.gesamt })) + '"></progress>' : '') +
      (s.lage === 'abgemeldet'
        ? '<button type="button" class="knopf gross" data-menue="anmelden">' +
          esc(t('drive.jetztAnmelden')) + '</button>' : '') +
      '<h3>' + esc(t('pro.mit')) + '</h3>' +
      liste((s.schranken ? ['pro.mit.drive', 'pro.mit.haushalte'] : [])
        .concat(['pro.mit.rechnung', 'pro.mit.schild', 'pro.mit.handbuch', 'pro.mit.hilfe'])) +
      '<h3>' + esc(t('pro.ohne')) + '</h3>' +
      liste(['pro.ohne.geraete', 'pro.ohne.belege', 'pro.ohne.datei']) +
      (hat ? '' : '<p class="pro-kauf">' + esc(t('pro.kaufFolgt')) + '</p>') +
    '</div>', t);
}

function gruppen(lage, t) {
  var L = lage || {};
  var g = [];

  /* ---- Pro ---- */
  if (proZeigen(L.pro)) {
    g.push({ key: 'pro', titel: t('menue.gruppe.pro'), eintraege: [
      { key: 'pro', titel: t('pro.titel'), hilfe: proZeile(L.pro, t), art: 'aktion' }
    ] });
  }

  /* ---- Daten ---- */
  var daten = [
    { key: 'speichern', titel: t('menue.speichern'), hilfe: t('menue.speichern.hilfe'), art: 'aktion' }
  ];
  /* Laden holt den Stand von Drive. Ohne Drive gibt es nichts zu holen. */
  if (L.driveDa) {
    daten.push({ key: 'laden', titel: t('menue.laden'), hilfe: t('menue.laden.hilfe'), art: 'aktion' });
  }
  /* Der Weg ohne Google. Wer kein Konto will, hat sonst keine
     Sicherung; wer eines hat, bekommt eine Kopie, die auch dann
     noch da ist, wenn an Drive etwas schiefgeht. */
  daten.push({ key: 'alsDatei', titel: t('menue.alsDatei'),
    hilfe: t('menue.alsDatei.hilfe'), art: 'aktion' });
  daten.push({ key: 'ausDatei', titel: t('menue.ausDatei'),
    hilfe: t('menue.ausDatei.hilfe'), art: 'aktion' });
  g.push({ key: 'daten', titel: t('menue.gruppe.daten'), eintraege: daten });

  /* ---- Google Drive ---- */
  /* Nur An- und Abmelden. Alles andere zu Drive – ob abgeglichen
     wird, wie es steht, welches Konto – gehört an die Stelle, an der
     man es sieht: in den Kopf. Ein Zustand an zwei Orten läuft
     irgendwann auseinander. */
  var konto = [];
  if (L.driveDa && L.kontoSteuerbar) {
    konto.push(L.angemeldet
      ? { key: 'abmelden', titel: t('menue.abmelden'),
          hilfe: t('menue.angemeldetAls', { konto: L.konto || '–' }), art: 'aktion' }
      : { key: 'anmelden', titel: t('menue.anmelden'),
          hilfe: t('menue.anmelden.hilfe'), art: 'aktion' });
  }
  if (konto.length) {
    g.push({ key: 'konto', titel: t('menue.gruppe.konto'), eintraege: konto });
  }

  /* ---- App ---- */
  g.push({
    key: 'app', titel: t('menue.gruppe.app'), eintraege: [
      {
        key: 'sprache', titel: t('menue.sprache'), art: 'wahl', wert: L.sprache,
        werte: [{ code: 'de', name: 'Deutsch' }, { code: 'en', name: 'English' }]
      },
      { key: 'design', titel: t('menue.design'), hilfe: t('menue.design.hilfe'), art: 'folgt' },
      { key: 'werbung', titel: t('menue.werbung'), hilfe: t('menue.werbung.hilfe'), art: 'folgt' }
    ]
  });

  /* ---- Rechtliches ---- */
  g.push({
    key: 'recht', titel: t('menue.gruppe.recht'), eintraege: [
      { key: 'datenschutz', titel: t('menue.datenschutz'), art: 'link', ziel: 'recht.html#datenschutz' },
      { key: 'nutzung', titel: t('menue.nutzung'), art: 'link', ziel: 'recht.html#nutzung' },
      { key: 'impressum', titel: t('menue.impressum'), art: 'link', ziel: 'recht.html#impressum' }
    ]
  });

  /* ---- Endgültig ---- */
  g.push({
    key: 'endgueltig', titel: t('menue.gruppe.endgueltig'), eintraege: [
      {
        key: 'kontoLoeschen', titel: t('menue.kontoLoeschen'),
        hilfe: t('menue.kontoLoeschen.hilfe'), art: 'gefahr'
      }
    ]
  });

  return g;
}

/** Alle anklickbaren Schlüssel – praktisch für Tests und Tastatur. */
function schluessel(lage, t) {
  var raus = [];
  gruppen(lage, t).forEach(function (gr) {
    gr.eintraege.forEach(function (e) {
      if (e.art !== 'hinweis' && e.art !== 'folgt') raus.push(e.key);
    });
  });
  return raus;
}

/* ================================================================
 * 3. Markup
 * ================================================================ */

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

/**
 * Das Zeichen der Marke. Inline statt als Bild, damit es die
 * Schriftfarbe erbt und auf jedem Untergrund sitzt – und damit es
 * da ist, bevor irgendetwas nachgeladen wird.
 */
function zeichenSvg() {
  return '<svg class="logo-zeichen" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
    '<g fill="none" stroke="currentColor" stroke-width="1.7" ' +
      'stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M2.6 10.6 L12 3.2 L21.4 10.6"/>' +
      '<path d="M5 8.9 V19.4 A1.6 1.6 0 0 0 6.6 21 H17.4 A1.6 1.6 0 0 0 19 19.4 V8.9"/>' +
    '</g>' +
    '<g fill="none" stroke="var(--akzent)" stroke-width="1.9" stroke-linecap="round">' +
      '<path d="M8.6 18.4 V16.8"/><path d="M12 18.4 V14.6"/><path d="M15.4 18.4 V12.2"/>' +
    '</g></svg>';
}

/**
 * Die Kopfleiste: Marke links, Menüknopf rechts.
 * `heim` false lässt die Marke nicht verlinken – auf der Übersicht
 * führt ein Link auf die eigene Seite nur in die Irre.
 */
function kopfHtml(t, heim, driveZustand, driveKonto) {
  var marke = zeichenSvg() +
    '<span class="logo-wort">Home<i>IQ</i></span>';

  return '<div class="schalenkopf">' +
    (heim === false
      ? '<span class="logo">' + marke + '</span>'
      : '<a class="logo" href="index.html">' + marke + '</a>') +
    (driveZustand === undefined || driveZustand === null
      ? '' : driveKnopf(driveZustand, t, driveKonto)) +
    '<button type="button" class="kopf-knopf" id="menueAuf" aria-haspopup="dialog" aria-label="' +
      esc(t('menue.oeffnen')) + '">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
        '<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">' +
        '<path d="M4 7h16"/><path d="M4 12h16"/><path d="M4 17h16"/></g></svg>' +
    '</button></div>';
}

function eintragHtml(e, t) {
  var hilfe = e.hilfe ? '<small>' + esc(e.hilfe) + '</small>' : '';

  if (e.art === 'hinweis') {
    return '<li class="mp hinweis"><span>' + esc(e.titel) + '</span></li>';
  }
  if (e.art === 'folgt') {
    return '<li class="mp"><span class="mp-tot"><b>' + esc(e.titel) + '</b>' + hilfe +
      '</span><span class="mp-folgt">' + esc(t('menue.folgt')) + '</span></li>';
  }
  if (e.art === 'link') {
    return '<li class="mp"><a href="' + esc(e.ziel) + '"><b>' + esc(e.titel) + '</b>' + hilfe + '</a></li>';
  }
  if (e.art === 'wahl') {
    var knoepfe = (e.werte || []).map(function (w) {
      var an = w.code === e.wert;
      return '<button type="button" class="mp-wahl' + (an ? ' an' : '') +
        '" data-menue="' + esc(e.key) + '" data-wert="' + esc(w.code) + '"' +
        (an ? ' aria-current="true"' : '') + '>' + esc(w.name) + '</button>';
    }).join('');
    return '<li class="mp mp-zeile"><span><b>' + esc(e.titel) + '</b>' + hilfe +
      '</span><span class="mp-wahlen">' + knoepfe + '</span></li>';
  }

  var klasse = e.art === 'gefahr' ? ' class="gefahr"' : '';
  return '<li class="mp"><button type="button"' + klasse + ' data-menue="' + esc(e.key) + '">' +
    '<b>' + esc(e.titel) + '</b>' + hilfe + '</button></li>';
}

/**
 * Der Rahmen für jedes Blatt: abdunkelnder Grund, Kopf mit Titel und
 * Schließknopf, darunter der Inhalt. Menü und Haushaltswahl teilen
 * ihn sich, damit sie nicht auseinanderlaufen.
 */
function blattHtml(titel, inhalt, t) {
  return '<div class="menue-grund" data-menue-zu="1"></div>' +
    '<div class="menue-blatt" role="dialog" aria-modal="true" aria-label="' + esc(titel) + '">' +
      '<div class="menue-kopf"><h2>' + esc(titel) + '</h2>' +
        '<button type="button" class="menue-zu" data-menue-zu="1" aria-label="' +
        esc(t('menue.schliessen')) + '">×</button></div>' +
      '<div class="menue-rumpf">' + inhalt + '</div>' +
    '</div>';
}

function gruppenHtml(gr, t) {
  if (!gr.eintraege.length) return '';
  return '<div class="mgruppe"><h3>' + esc(gr.titel) + '</h3>' +
    '<ul>' + gr.eintraege.map(function (e) { return eintragHtml(e, t); }).join('') + '</ul></div>';
}

function markup(lage, t) {
  var inhalt = gruppen(lage, t).map(function (gr) { return gruppenHtml(gr, t); }).join('');
  return blattHtml(t('menue.titel'), inhalt, t);
}

/* ================================================================
 * 3b. Haushalte
 * ================================================================ */

/**
 * Die Haushaltswahl. `haushalte` ist, was App.haushalte() liefert:
 * [{ id, name, geraete, aktiv }].
 *
 * Umbenennen und Löschen beziehen sich immer auf den gewählten
 * Haushalt – deshalb stehen sie unter der Liste und nicht als
 * Knopfreihe neben jedem Eintrag. Drei kleine Knöpfe je Zeile wären
 * auf dem Telefon nicht zu treffen.
 */
function haushalteHtml(haushalte, t) {
  var liste = (haushalte || []).map(function (h) {
    return '<li class="mp"><button type="button" data-menue="haushaltWaehlen" data-wert="' +
      esc(h.id) + '"' + (h.aktiv ? ' aria-current="true" class="an"' : '') + '>' +
      '<b>' + esc(h.name) + '</b><small>' +
      esc(h.geraete === 0 ? t('haushalt.keineGeraete')
        : t(h.geraete === 1 ? 'haushalt.einGeraet' : 'haushalt.geraete', { n: h.geraete })) +
      '</small></button></li>';
  }).join('');

  var mehrAlsEiner = (haushalte || []).length > 1;
  var aktionen =
    '<li class="mp"><button type="button" data-menue="haushaltAnlegen">' +
      '<b>' + esc(t('haushalt.anlegen')) + '</b>' +
      '<small>' + esc(t('haushalt.anlegen.hilfe')) + '</small></button></li>' +
    '<li class="mp"><button type="button" data-menue="haushaltUmbenennen">' +
      '<b>' + esc(t('haushalt.umbenennen')) + '</b></button></li>' +
    (mehrAlsEiner
      ? '<li class="mp"><button type="button" class="gefahr" data-menue="haushaltLoeschen">' +
        '<b>' + esc(t('haushalt.loeschen')) + '</b>' +
        '<small>' + esc(t('haushalt.loeschen.hilfe')) + '</small></button></li>'
      : '');

  return '<div class="mgruppe"><h3>' + esc(t('haushalt.wechseln')) + '</h3>' +
      '<ul>' + liste + '</ul></div>' +
    '<div class="mgruppe"><h3>' + esc(t('haushalt.verwalten')) + '</h3>' +
      '<ul>' + aktionen + '</ul></div>';
}

function haushaltMarkup(haushalte, t) {
  return blattHtml(t('haushalt.titel'), haushalteHtml(haushalte, t), t);
}

/* ================================================================
 * 4. Das Fenster
 * ================================================================ */

/**
 * Hängt das Menü ins Dokument und verdrahtet es.
 *
 * Erwartet:
 *   app          window.App
 *   i18n         window.I18N
 *   aufNeuLaden  wird gerufen, wenn sich die Daten geändert haben
 *   aufMeldung   bekommt (text, art) für die Rückmeldung auf der Seite
 *   aufSprache   bekommt den neuen Sprachcode
 */
/**
 * Ein Blatt im Dokument: öffnen, schließen, Fokus festhalten.
 *
 * Menü und Haushaltswahl benutzen dieselbe Maschine. Sie weiß nichts
 * vom Inhalt – sie bekommt fertiges HTML und meldet Klicks auf
 * `data-menue` zurück.
 */
function fenster(dok) {
  var knoten = null;
  var vorherFokus = null;
  var ruf = null;

  function istOffen() { return !!knoten; }

  function schliessen() {
    if (!knoten) return;
    knoten.parentNode.removeChild(knoten);
    knoten = null;
    ruf = null;
    if (dok) dok.removeEventListener('keydown', beiTaste, true);
    if (vorherFokus && vorherFokus.focus) vorherFokus.focus();
    vorherFokus = null;
  }

  function beiTaste(e) {
    if (e.key === 'Escape') { e.preventDefault(); schliessen(); return; }
    if (e.key !== 'Tab' || !knoten) return;

    /* Der Fokus bleibt im Blatt. Ohne das springt er dahinter in die
       Seite, die niemand sieht. */
    var ziele = knoten.querySelectorAll('button, a[href], input, select');
    if (!ziele.length) return;
    var erster = ziele[0], letzter = ziele[ziele.length - 1];
    if (e.shiftKey && dok.activeElement === erster) { e.preventDefault(); letzter.focus(); }
    else if (!e.shiftKey && dok.activeElement === letzter) { e.preventDefault(); erster.focus(); }
  }

  function beiKlick(e) {
    var zu = e.target.closest ? e.target.closest('[data-menue-zu]') : null;
    if (zu) { schliessen(); return; }

    var k = e.target.closest ? e.target.closest('[data-menue]') : null;
    if (!k) return;
    e.preventDefault();

    /* Erst zu, dann handeln. Die Rückmeldung gehört auf die Seite,
       nicht hinter ein Blatt, das darüber liegen bleibt – und bei der
       Anmeldung schiebt sich sonst Googles Dialog dahinter. */
    var was = k.getAttribute('data-menue');
    var wert = k.getAttribute('data-wert');
    var fn = ruf;
    schliessen();
    if (fn) fn(was, wert);
  }

  function zeige(html, beiAktion) {
    if (!dok || knoten) return;
    vorherFokus = dok.activeElement;
    ruf = beiAktion || null;

    knoten = dok.createElement('div');
    knoten.className = 'menue';
    knoten.innerHTML = html;
    dok.body.appendChild(knoten);

    knoten.addEventListener('click', beiKlick);
    dok.addEventListener('keydown', beiTaste, true);

    var erste = knoten.querySelector('.menue-zu');
    if (erste && erste.focus) erste.focus();

    /* Den eingefügten Knoten zurückgeben. Wer eigene Klicks
       verdrahten will, soll ihn bekommen und nicht im Dokument
       danach suchen müssen – dort kann längst ein zweites Blatt
       mit derselben Klasse liegen. Genau daran hing der Wahldialog:
       Die Klicks landeten auf dem Drive-Fenster darunter. */
    return knoten;
  }

  return { zeige: zeige, schliessen: schliessen, istOffen: istOffen };
}

function erzeugeMenue(einst) {
  var o = einst || {};
  var dok = o.dokument || (typeof document !== 'undefined' ? document : null);
  var app = o.app;
  var i18n = o.i18n;
  var t = function (k, w) { return i18n ? i18n.t(k, w) : k; };

  var blatt = fenster(dok);

  function istOffen() { return blatt.istOffen(); }
  function schliessen() { blatt.schliessen(); }

  function melden(text, art) {
    if (typeof o.aufMeldung === 'function') o.aufMeldung(text, art || 'hinweis');
  }

  function oeffnen() {
    var lage = lageAus(app, i18n ? i18n.aktuell() : 'de');
    var knoten = blatt.zeige(markup(lage, t), fuehreAus);

    /* Das Menü steht sofort, mit dem letzten bekannten Stand. Die
       frische Antwort tauscht danach nur die eine Zeile aus – ein
       neu gebautes Menü würde den Fokus verlieren und unter dem
       Finger wegspringen. */
    if (!knoten || !app || !app.proLaden) return;
    app.proLaden().then(function (s) {
      if (!blatt.istOffen()) return;
      var zeile = knoten.querySelector('[data-menue="pro"] small');
      if (zeile && proZeigen(s)) zeile.textContent = proZeile(s, t);
    });
  }

  /** Das Pro-Blatt. Den Stand hat das Menü beim Öffnen schon erfragt. */
  function proOeffnen() {
    if (!app || !app.proStand) return Promise.resolve();
    blatt.zeige(proBlattHtml(app.proStand(), t), fuehreAus);
    return Promise.resolve();
  }

  /**
   * Nach einer Anmeldung: Gehört Drive zu Pro, und fehlt es diesem
   * Konto? Dann sagen und den Weg zu Pro zeigen. Gibt zurück, ob es so
   * war.
   */
  function proFehlt() {
    if (!app || !app.proDriveGesperrt || !app.proDriveGesperrt()) return false;
    var st = {};
    try { st = (drive() && drive().status && drive().status()) || {}; } catch (e) { st = {}; }
    if (blatt.istOffen()) blatt.schliessen();
    blatt.zeige(proFehltHtml(st.konto, t), fuehreAus);
    return true;
  }

  /** Anmelden wie beim Start, danach die Pro-Prüfung. */
  function anmeldenWieBeimStart() {
    return app.anmeldungWiederholen().then(function (geht) {
      if (geht) proFehlt();
      return geht;
    });
  }

  /** Die Haushaltswahl – dasselbe Blatt, anderer Inhalt. */
  function haushalteOeffnen() {
    var h = app && app.haushalte ? app.haushalte() : [];
    blatt.zeige(haushaltMarkup(h, t), fuehreAus);
  }

  /* ---------- Aktionen ---------- */

  function fehlerText(e) {
    return t('ruecklauf.fehler', { grund: (e && e.message) || String(e) });
  }

  function sync() { return app && app.zustand ? app.zustand.sync : null; }
  function drive() { return app && app.zustand ? app.zustand.drive : null; }

  function speichern() {
    if (!app) return Promise.resolve();
    return app.speichern()
      .then(function () {
        var s = sync();
        return s && s.sofortSchreiben ? s.sofortSchreiben() : null;
      })
      .then(function () { melden(t('ruecklauf.gespeichert'), 'erfolg'); },
            function (e) { melden(fehlerText(e), 'fehler'); });
  }

  /**
   * Schreibt die Daten in eine Datei auf dem Gerät.
   *
   * Der Weg ohne Google. Erst der Dateiauswahl-Dialog des Systems,
   * wenn der Browser ihn kennt – dann landet die Datei dort, wo der
   * Mensch sie haben will, und nicht in "Downloads". Kennt er ihn
   * nicht, der gewöhnliche Weg über einen Verweis.
   */
  function alsDatei() {
    if (!app || !window.Datei) return Promise.resolve();
    var bestand = app.zustand && app.zustand.bestand;
    if (!bestand || !(bestand.objekte || []).length) {
      melden(t('datei.nichts'), 'fehler');
      return Promise.resolve();
    }

    /* In der App führt nur die Brücke zu einer Datei. Eine ältere
       Fassung kann es nicht, und das gehört gesagt: Bis zum 31.12.2026
       stand hier "Gesichert", und es gab keine Datei. */
    var ablage = drive() && drive().dateiSpeichern;
    if (!ablage && app.zustand.driveArt === 'android') {
      melden(t('datei.appZuAlt'), 'fehler');
      return Promise.resolve();
    }

    var name = window.Datei.dateiname();
    var dokumente = window.BelegeDrive
      ? window.BelegeDrive.dokumenteAus(bestand) : [];
    var speicher = app.zustand && app.zustand.belege;

    /* Das Packen kann dauern, wenn Handbücher dabei sind. Erst
       sagen, dass es läuft – sonst sieht es aus, als sei der Klick
       ins Leere gegangen, und der nächste Klick packt noch einmal. */
    if (dokumente.length) melden(t('datei.packt', { n: dokumente.length }), 'hinweis');

    return window.Datei.packen(bestand, dokumente, function (id) {
      return speicher ? speicher.holen(id) : null;
    }).then(function (ergebnis) {
      var fertig = t('datei.gesichert', { name: name }) + ' '
        + t('datei.mitBelegen', { n: ergebnis.belege })
        + (ergebnis.fehlend.length
            ? ' ' + t('datei.fehlendeBelege', { n: ergebnis.fehlend.length }) : '');

      function ueberVerweis() {
        var blob = new Blob([ergebnis.daten], { type: 'application/zip' });
        var adresse = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = adresse;
        a.download = name;
        a.click();
        setTimeout(function () { URL.revokeObjectURL(adresse); }, 10000);
        melden(fertig, 'erfolg');
      }

      if (ablage) {
        return ablage(ergebnis.daten, name).then(function () { melden(fertig, 'erfolg'); },
          function (e) {
            if (e && e.grund === 'abgebrochen') melden(t('datei.abgebrochen'), 'hinweis');
            else melden(fehlerText(e), 'fehler');
          });
      }

      if (!window.showSaveFilePicker) { ueberVerweis(); return null; }

      return window.showSaveFilePicker({
        suggestedName: name,
        types: [{ description: 'HomeIQ-Sicherung', accept: { 'application/zip': ['.zip'] } }]
      }).then(function (griff) {
        return griff.createWritable().then(function (schreiber) {
          return schreiber.write(ergebnis.daten).then(function () {
            return schreiber.close();
          });
        });
      }).then(function () {
        melden(fertig, 'erfolg');
      }, function (e) {
        /* Abgebrochen ist kein Fehler – dann war es Absicht. Alles
           andere könnte am Browser liegen; dafür der zweite Weg. */
        if (e && e.name === 'AbortError') { melden(t('datei.abgebrochen'), 'hinweis'); return; }
        ueberVerweis();
      });
    }, function (e) {
      melden(fehlerText(e), 'fehler');
    });
  }

  var sicherungsFeld = null;

  /**
   * Liest eine gesicherte Datei zurück.
   *
   * Geprüft wird vor dem Übernehmen: Eine Datei, die man erst
   * einspielt und dann als untauglich erkennt, hat den alten Stand
   * schon überschrieben. Und gefragt wird mit Zahlen – "3 Haushalte
   * mit 12 Geräten" sagt mehr als "wirklich fortfahren?".
   */
  function ausDatei() {
    if (!app || !window.Datei) return Promise.resolve();

    var holen = drive() && drive().dateiLaden;
    if (holen) {
      return holen().then(function (d) { ausDateiUebernehmen(d.bytes, d.name); },
        function (e) {
          /* Nichts gewählt: Dann war es Absicht. */
          if (!(e && e.grund === 'abgebrochen')) melden(fehlerText(e), 'fehler');
        });
    }

    /* Festgehalten, bis die Auswahl zurückkommt: Das Feld hängt nicht
       im Dokument und könnte sonst weggeräumt werden, während der
       Mensch noch sucht. */
    var feld = sicherungsFeld = document.createElement('input');
    feld.type = 'file';
    /* Beides: Die alten Sicherungen sind JSON-Dateien, und wer eine
       von letzter Woche hat, soll sie einspielen können. */
    feld.accept = 'application/zip,.zip,application/json,.json';
    feld.addEventListener('change', function () {
      var datei = feld.files && feld.files[0];
      if (!datei) return;
      var leser = new FileReader();
      leser.onerror = function () { melden(t('fehler.lesen'), 'fehler'); };
      leser.onload = function (e) {
        ausDateiUebernehmen(new Uint8Array(e.target.result || new ArrayBuffer(0)), datei.name);
      };
      /* Als Bytes, nicht als Text: Eine ZIP-Datei durch einen
         Textleser zu schicken macht aus jedem Byte über 127 ein
         Fragezeichen, und die Datei ist hin. */
      leser.readAsArrayBuffer(datei);
    });
    feld.click();
    return Promise.resolve();
  }

  function ausDateiUebernehmen(roh, name) {
    /* Name und Größe dazu: Daran sieht man, ob die falsche Datei
       gewählt wurde oder die richtige nicht angekommen ist. */
    function nichtGegangen(grund) {
      melden(t('datei.nichtGeladen', { name: name || '?', bytes: roh.length, grund: grund }), 'fehler');
    }

    window.Datei.lesen(roh).then(function (pr) {
      if (!pr.ok) { nichtGegangen(pr.fehler); return; }

      var frage = t('datei.frage', { haushalte: pr.haushalte, geraete: pr.geraete })
        + (pr.belege.length ? ' ' + t('datei.frageBelege', { n: pr.belege.length }) : '');
      if (!window.confirm(frage)) return;

      /* Mit neuem Zeitstempel, sonst hält der Abgleich die Sicherung
         für alt und überschreibt sie beim nächsten Start mit dem, was
         in Drive liegt. */
      var neuerStand = window.Datei.alsJetzigerStand(pr.daten);

      /* Erst die Belege, dann der Stand. Andersherum stünde zwischen
         beiden Schritten ein Stand, dessen Dateien noch fehlen – und
         ein Abgleich, der genau dann läuft, hielte sie für gelöscht
         und würde sie aus Drive werfen. */
      belegeZurueck(pr.belege)
        .then(function () {
          return app.ersetzen ? app.ersetzen(neuerStand) : null;
        })
        .then(function () {
          /* Die Übersicht sagt es nach dem Neuladen noch einmal, mit
             dem Weg nach Drive. */
          return app.einstellungSetzen ? app.einstellungSetzen('geladen',
            { haushalte: pr.haushalte, geraete: pr.geraete, belege: pr.belege.length }) : null;
        })
        .then(function () {
          melden(t('datei.uebernommen',
            { haushalte: pr.haushalte, geraete: pr.geraete }), 'erfolg');
          /* Die Oberfläche hält noch die alten Daten. Neu laden ist
             ehrlicher, als an zwanzig Stellen nachzuziehen. */
          setTimeout(function () { window.location.reload(); }, 600);
        }, function (e) { melden(fehlerText(e), 'fehler'); });
    }, function (e) { nichtGegangen((e && e.message) || String(e)); });
  }

  /**
   * Legt die Belege aus der Sicherung wieder ab.
   *
   * Einer nach dem anderen, nicht alle auf einmal: Zwanzig Fotos
   * gleichzeitig in die IndexedDB zu schieben lässt auf schwachen
   * Geräten den Speicher überlaufen, und dann ist keines da.
   *
   * Scheitert einer, geht es weiter. Eine Sicherung, die an einem
   * Beleg abbricht, hinterlässt den schlechtesten aller Zustände:
   * halb eingespielt, ohne dass jemand weiß, wie weit.
   */
  function belegeZurueck(belege) {
    var speicher = app.zustand && app.zustand.belege;
    if (!speicher || !belege || !belege.length) return Promise.resolve(0);

    var zahl = 0;
    return belege.reduce(function (kette, b) {
      return kette.then(function () {
        var blob = new Blob([b.bytes], { type: b.mime || 'application/octet-stream' });
        return speicher.ablegen(b.id, blob, {
          dateiname: b.dateiname, mime: b.mime, groesseBytes: b.bytes.length
        }).then(function (r) { if (r && r.erfolg) zahl++; },
                function () { });
      });
    }, Promise.resolve()).then(function () { return zahl; });
  }

  /**
   * Holt den Stand von Drive. Der bisherige lokale Stand wird dabei
   * von sync.js gesichert und ist über die Sicherung wiederholbar –
   * sonst wäre ein Fehlgriff hier unwiderruflich.
   */
  function laden() {
    var s = sync();
    if (!s) return Promise.resolve();
    return s.einschalten()
      .then(function (r) {
        if (r && r.fehler) throw new Error(r.fehler);
        if (r && r.entscheidungNoetig) return s.entscheidung('fern');
        return r;
      })
      .then(function () {
        melden(t('ruecklauf.geladen'), 'erfolg');
        if (typeof o.aufNeuLaden === 'function') o.aufNeuLaden();
      }, function (e) { melden(fehlerText(e), 'fehler'); });
  }

  /**
   * Anmelden – und danach klären, welcher Stand gilt.
   *
   * Die Seite bekommt den Zuschlag, wenn sie `aufAnmeldung` setzt:
   * Nur sie kann die Wahl zeigen und die Rückmeldung an die richtige
   * Stelle schreiben. Ohne das bleibt es beim bloßen Anmelden, damit
   * das Menü auch allein brauchbar ist.
   */
  function anmelden(erzwingeAuswahl) {
    if (typeof o.aufAnmeldung === 'function') {
      o.aufAnmeldung(erzwingeAuswahl);
      return Promise.resolve();
    }
    var d = drive();
    if (!d || !d.anmelden) return Promise.resolve();
    return Promise.resolve(d.anmelden(erzwingeAuswahl))
      .then(function () {
              melden(t('ruecklauf.angemeldet'), 'erfolg');
              return app && app.proLaden ? app.proLaden().then(proFehlt) : null;
            },
            function (e) {
              if (e && e.abgebrochen && app && app.abbruchMerken) {
                app.abbruchMerken(true);
                offlineFragen(function () { anmelden(erzwingeAuswahl); });
                return;
              }
              melden(fehlerText(e), 'fehler');
            });
  }

  function abmelden() {
    var d = drive();
    if (!d || !d.abmelden) return Promise.resolve();
    return Promise.resolve(d.abmelden())
      .then(function () { melden(t('ruecklauf.abgemeldet'), 'hinweis'); },
            function (e) { melden(fehlerText(e), 'fehler'); });
  }

  function spracheSetzen(code) {
    if (!i18n) return Promise.resolve();
    var gesetzt = i18n.setze(code);
    var p = app && app.einstellungSetzen
      ? app.einstellungSetzen('sprache', gesetzt) : Promise.resolve();
    return p.then(function () {
      if (typeof o.aufSprache === 'function') o.aufSprache(gesetzt);
      melden(t('ruecklauf.spracheGesetzt', { sprache: i18n.sprachInfo(gesetzt).eigen }), 'hinweis');
    });
  }

  function kontoLoeschen() {
    if (typeof o.aufKontoLoeschen === 'function') o.aufKontoLoeschen();
    return Promise.resolve();
  }

  /* ---------- Haushalte ---------- */

  function frage(schluessel, vorgabe) {
    if (typeof o.frage === 'function') return o.frage(t(schluessel), vorgabe);
    if (typeof window === 'undefined' || !window.prompt) return null;
    return window.prompt(t(schluessel), vorgabe || '');
  }

  function bestaetige(text) {
    if (typeof o.bestaetige === 'function') return o.bestaetige(text);
    if (typeof window === 'undefined' || !window.confirm) return false;
    return window.confirm(text);
  }

  function fertig(schluessel, werte) {
    melden(t(schluessel, werte), 'erfolg');
    if (typeof o.aufHaushalt === 'function') o.aufHaushalt();
  }

  function haushaltWaehlen(id) {
    if (!app || !app.haushaltWechseln) return Promise.resolve();
    return app.haushaltWechseln(id).then(function (h) {
      fertig('ruecklauf.haushaltGewechselt', { name: (h && h.name) || '' });
    });
  }

  /**
   * Fragt nach dem geschlossenen Anmeldefenster. `nochmal` meldet
   * an – was danach zu tun ist, weiß nur, wer gefragt hat. Wer die
   * Frage wegtippt, hat nichts entschieden: Dann bleibt es für diese
   * Sitzung ruhig, und der nächste Start fragt wieder.
   */
  function offlineFragen(nochmal) {
    if (blatt.istOffen()) blatt.schliessen();
    blatt.zeige(offlineFrageHtml(t), function (was) {
      if (was === 'dochAnmelden') { nochmal(); return; }
      if (was !== 'offline') return;
      app.offlineArbeiten().then(function () { melden(t('offline.erledigt'), 'erfolg'); },
        function (e) { melden(fehlerText(e), 'fehler'); });
    });
  }

  function haushaltAnlegen() {
    if (!app || !app.haushaltAnlegen) return Promise.resolve();
    if (!app.haushaltErlaubt) return haushaltAnlegenJetzt();
    return app.haushaltErlaubt().then(function (ja) {
      if (ja) return haushaltAnlegenJetzt();
      /* Hier gilt die Schranke, also gehört sie auch ins Blatt –
         selbst wenn ohne Anmeldung noch niemand gefragt hat. */
      var s = Object.assign({}, app.proStand(), { schranken: true });
      blatt.zeige(proBlattHtml(s, t, t('haushalt.proText')), fuehreAus);
    });
  }

  function haushaltAnlegenJetzt() {
    var name = frage('haushalt.anlegen.frage', '');
    if (name === null) return Promise.resolve();
    return app.haushaltAnlegen(name).then(function (h) {
      fertig('ruecklauf.haushaltAngelegt', { name: (h && h.name) || '' });
    });
  }

  function haushaltUmbenennen() {
    if (!app || !app.haushaltUmbenennen || !app.zustand || !app.zustand.objekt) return Promise.resolve();
    var jetzt = app.zustand.objekt;
    var name = frage('kopf.umbenennen.frage', jetzt.name || '');
    if (name === null) return Promise.resolve();
    return app.haushaltUmbenennen(jetzt.id, name).then(function () {
      if (typeof o.aufHaushalt === 'function') o.aufHaushalt();
    });
  }

  function haushaltLoeschen() {
    if (!app || !app.haushaltLoeschen || !app.zustand || !app.zustand.objekt) return Promise.resolve();
    var jetzt = app.zustand.objekt;
    var anzahl = (jetzt.geraete || []).length;
    if (!bestaetige(t('haushalt.loeschen.frage', { name: jetzt.name || '', n: anzahl }))) {
      return Promise.resolve();
    }
    return app.haushaltLoeschen(jetzt.id).then(function () {
      fertig('ruecklauf.haushaltGeloescht', { name: jetzt.name || '' });
    });
  }

  function fuehreAus(key, wert) {
    switch (key) {
      case 'haushaltWaehlen':     return haushaltWaehlen(wert);
      case 'haushaltAnlegen':     return haushaltAnlegen();
      case 'haushaltUmbenennen':  return haushaltUmbenennen();
      case 'haushaltLoeschen':    return haushaltLoeschen();
      case 'speichern':     return speichern();
      case 'laden':         return laden();
      case 'alsDatei':      return alsDatei();
      case 'ausDatei':      return ausDatei();
      /* Immer mit Kontoauswahl. Der Eintrag erscheint nur, wenn
         gerade niemand angemeldet ist – wer ihn drückt, meint es
         also. Und wer zwei Adressen hat, muss wählen können: Ohne
         'select_account' nimmt Google stillschweigend die einzige
         offene Sitzung, und die zweite Adresse bliebe unerreichbar.
         Der eine zusätzliche Klick für alle anderen ist der Preis
         dafür, dass es überhaupt geht. */
      case 'anmelden':      return anmelden(true);
      case 'kontoWechseln': return anmelden(true);
      case 'abmelden':      return abmelden();
      case 'pro':           return proOeffnen();
      case 'sprache':       return spracheSetzen(wert);
      case 'kontoLoeschen': return kontoLoeschen();
      default:              return Promise.resolve();
    }
  }

  return {
    oeffnen: oeffnen,
    haushalteOeffnen: haushalteOeffnen,
    schliessen: schliessen,
    istOffen: istOffen,
    fuehreAus: fuehreAus,
    offlineFragen: offlineFragen,
    proFehlt: proFehlt,
    anmeldenWieBeimStart: anmeldenWieBeimStart
  };
}

var Menue = {
  lageAus: lageAus,
  zeichenSvg: zeichenSvg,
  DRIVE_FARBE: DRIVE_FARBE,
  driveLage: driveLage,
  driveKnopf: driveKnopf,
  driveBlattHtml: driveBlattHtml,
  driveFrageHtml: driveFrageHtml,
  proFehltHtml: proFehltHtml,
  driveWahlHtml: driveWahlHtml,
  wolkeSvg: wolkeSvg,
  fenster: fenster,
  kopfHtml: kopfHtml,
  gruppen: gruppen,
  schluessel: schluessel,
  markup: markup,
  blattHtml: blattHtml,
  haushalteHtml: haushalteHtml,
  haushaltMarkup: haushaltMarkup,
  proZeile: proZeile,
  proBlattHtml: proBlattHtml,
  offlineFrageHtml: offlineFrageHtml,
  erzeuge: erzeugeMenue
};

if (typeof module !== 'undefined' && module.exports) module.exports = Menue;
if (typeof window !== 'undefined') window.Menue = Menue;
