'use strict';

/**
 * Löst echte Klicks aus, statt nur das erzeugte HTML anzusehen.
 *
 * Die bisherigen Prüfungen sahen nur, DASS ein Knopf da ist. Ein Knopf,
 * der seinen Zustand setzt, aber nirgends gezeichnet wird, blieb
 * dadurch unentdeckt – genau so war das Plus beim Handbuch kaputt.
 */

const fs = require('fs');
const path = require('path');
const P = path.join(__dirname, '..', 'public') + '/';
const B = require('./beispiel.js');

let ok = 0, fehler = 0;
const p = (n, i, s) => { if (JSON.stringify(i) === JSON.stringify(s)) ok++;
  else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(i) + '\n  soll: ' + JSON.stringify(s)); } };

function seitenSkript(seite) {
  /* Der Code der Seite liegt seit der Content-Security-Policy in
     einer eigenen Datei und nicht mehr als <script> im HTML. */
  const nach = { 'index.html': 'seite-uebersicht.js',
                 'geraeteakte.html': 'seite-geraeteakte.js' };
  return fs.readFileSync(P + 'js/' + nach[seite], 'utf8');
}

/* Bis zum 27.12.2026 nahm diese Funktion als erstes Argument die
   Ansicht ("einfach" oder "alles") und jede Pruefung lief zweimal.
   Es gibt nur noch eine Ansicht. */
function bau(anpassen, suche) {
  const objekt = JSON.parse(JSON.stringify(B.OBJEKT));
  objekt.schemaVersion = 1;
  if (anpassen) anpassen(objekt);

  const lager = {
    'homeiq:objekt': JSON.stringify(objekt),
    'homeiq:einstellungen': JSON.stringify({ schemaVersion: 1 })
  };
  const knoten = [], statisch = ['huelle', 'ladefehler'], horcher = {};

  function mach(id) {
    const hu = knoten.find(x => x._id === 'huelle');
    const da = statisch.indexOf(id) !== -1 || (hu && hu.innerHTML.indexOf('id="' + id + '"') !== -1);
    if (!da) return null;
    let k = knoten.find(x => x._id === id);
    if (!k) {
      k = { _id: id, innerHTML: '', value: '', _griffe: {},
        addEventListener(art, fn) { (this._griffe[art] = this._griffe[art] || []).push(fn); },
        loese(art, e) { (this._griffe[art] || []).forEach(fn => fn.call(this, e || { target: this })); },
        setAttribute() {},
        getAttribute() { return null; }, querySelectorAll() { return []; },
        querySelector() { return null; }, closest() { return null; }, focus() {},
        setSelectionRange() {}, selectionStart: 0,
        files: [], style: {}, open: false };
      knoten.push(k);
    }
    return k;
  }

  const win = {
    localStorage: {
      getItem: k => (k in lager ? lager[k] : null),
      setItem: (k, v) => { lager[k] = String(v); },
      removeItem: k => { delete lager[k]; }
    },
    location: { search: suche || '', reload() {}, href: '' },
    setTimeout, clearTimeout,
    /* Gescrollt wird nur mitgeschrieben, nicht ausgefuehrt. Dass
       beim Feldwechsel der Abschnitt und nicht der Seitenanfang
       angesteuert wird, laesst sich daran pruefen. */
    gescrollt: [],
    scrollBy(x, y) { win.gescrollt.push(y); },
    scrollTo(x, y) { win.gescrollt.push('zu:' + y); }
  };
  /* Der offene Abschnitt steht in diesem Prüfstand 260 Punkte
     unter dem oberen Rand. */
  win.feldOben = 260;
  /* Fensterhöhe und Seitenlänge, damit sich nachrechnen lässt,
     wie viel Luft unten nötig ist. */
  win.innerHeight = 800;
  win.scrollY = 0;
  win.luft = { style: {} };
  win.seitenHoehe = 3000;
  win.document = { readyState: 'complete', getElementById: mach,
    querySelectorAll: () => [],
    body: { get scrollHeight() { return win.seitenHoehe; } },
    querySelector: (w) => {
      if (w === '.feld:not([hidden])') {
        return { getBoundingClientRect: () => ({ top: win.feldOben }) };
      }
      if (w === '.leistenluft') return win.luft;
      return null;
    },
    addEventListener(art, fn) { (horcher[art] = horcher[art] || []).push(fn); } };

  ['fristen', 'hersteller', 'selbsthilfe', 'intervalle', 'brennstoff', 'objekt',
   'speicher', 'sync', 'drive', 'drive-web', 'belege', 'app', 'i18n', 'menue',
   'belegleser', 'typenschild', 'uebernahme', 'handbuch']
    .forEach(m => new Function('window', 'module', 'document',
      fs.readFileSync(P + 'js/' + m + '.js', 'utf8'))(win, { exports: {} }, win.document));

  new Function('window', 'document',
    seitenSkript('geraeteakte.html'))(win, win.document);

  /* Klick auf ein Element, das bestimmte data-Attribute trägt.
     `weitere` bildet die zusätzlichen Attribute nach, etwa data-id –
     ohne sie findet der Code das gemeinte Element nicht. */
  function klick(attr, wert, weitere) {
    const alle = Object.assign({}, weitere || {});
    alle[attr] = wert;
    const ziel = {
      getAttribute: a => (a in alle ? alle[a] : null),
      closest: sel => (sel === '[' + attr + ']' || sel === '[' + attr + '="' + wert + '"]') ? ziel : null
    };
    (horcher.click || []).forEach(fn => fn({ target: ziel, preventDefault() {} }));
  }

  /* Einen Wert von Hand eintragen, wie ein Klick auf den Wert und
     anschließendes Tippen. */
  /* Gespeichert wird nicht per Knopf, sondern mit Enter im Feld
     oder beim Verlassen – also genau das nachstellen. */
  function eintragen(feldname, wert) {
    klick('data-direkt', feldname);
    const feld = mach('direkt_' + feldname);
    if (!feld) return false;
    feld.value = wert;
    feld.loese('keydown', { key: 'Enter', preventDefault() {}, target: feld });
    return true;
  }

  /* Vor dem ersten Speichern liegt noch die alte Form im Lager,
     danach die neue mit objekte[]. Beide Formen lesen. */
  function geraete() {
    const d = JSON.parse(lager['homeiq:objekt']);
    return d.objekte ? d.objekte[0].geraete : d.geraete;
  }

  /* Ein Formularfeld füllen, wie getippt. */
  function tippe(id, wert) {
    const f = mach(id);
    if (!f) return false;
    f.value = wert;
    return true;
  }

  return { win, klick, eintragen, geraete, mach, tippe,
    html: () => mach('huelle').innerHTML, lager };
}

const warte = () => new Promise(r => setTimeout(r, 40));

(async () => {

{

  /* Plus bei den Dokumenten */
  {
    const u = bau();
    await warte();
    p('Plus für Belege da', /data-beleg-neu="rechnung"/.test(u.html()), true);
    u.klick('data-beleg-neu', 'rechnung');
    await warte();
    p('Belegformular erscheint', /id="bl_datei"/.test(u.html()), true);
    p('Art vorbelegt', /value="kaufbeleg" selected/.test(u.html()), true);

    u.klick('data-beleg-abbrechen', '1');
    await warte();
    p('Abbrechen schließt', /id="bl_datei"/.test(u.html()), false);
  }

  /* Plus beim Handbuch */
  {
    const u = bau();
    await warte();
    p('Plus fürs Handbuch da', /data-beleg-neu="handbuch"/.test(u.html()), true);
    u.klick('data-beleg-neu', 'handbuch');
    await warte();
    p('Handbuchformular erscheint', /id="bl_datei"/.test(u.html()), true);
    p('Art Handbuch vorbelegt', /value="handbuch" selected/.test(u.html()), true);
  }

  /* Dokumente mit Datei lassen sich öffnen und löschen */
  {
    const u = bau(o => {
      /* Kein Handbuch: Das erscheint zusaetzlich in der
         Handbuchzeile mit eigenem "öffnen", und dann misst der
         Test zwei Dinge auf einmal. */
      o.geraete[0].dokumente.push({ id: 'dok_pdf', titel: 'Anleitung', typ: 'kaufbeleg',
        dateiname: 'x.pdf', mime: 'application/pdf', erstellt: '2026-08-20', ocrText: '' });
    });
    await warte();
    /* Geschlossen zeigt die Zeile keine Handlungen: "öffnen" und
       "löschen" standen vorher an jeder Zeile, bei vier
       Dokumenten also achtmal. Jetzt zeigt sie nur die Zeile,
       die angetippt wurde. */
    p('zu: nichts zu tun angeboten',
      /data-beleg-oeffnen="dok_pdf"/.test(u.html()), false);
    p('aber die Zeile ist ein Griff',
      /data-dok-auf="dok_pdf"/.test(u.html()), true);

    u.klick('data-dok-auf', 'dok_pdf');
    await warte();
    p('offen: Datei öffnen angeboten',
      /data-beleg-oeffnen="dok_pdf"/.test(u.html()), true);
    p('offen: Löschen angeboten',
      /data-loeschen-frage="beleg"/.test(u.html()), true);

    u.klick('data-loeschen-frage', 'beleg', { 'data-id': 'dok_pdf' });
    await warte();
    p('erst Rückfrage', /data-loeschen-ja/.test(u.html()), true);

    /* Noch einmal auf den Griff schliesst wieder. */
    u.klick('data-dok-auf', 'dok_pdf');
    await warte();
    p('zugetippt ist wieder zu',
      /data-beleg-oeffnen="dok_pdf"/.test(u.html()), false);
  }

  /* Eine Serie: vier Aufnahmen eines Handbuchs als ein Eintrag.
     ------------------------------------------------------------
     Eine Buchseite wird auf einem Handyfoto nicht lesbar, also
     fotografiert man sie in Teilen. Bis zum 27.12.2026 waren das
     vier lose Zeilen mit demselben Titel, ohne Reihenfolge, jede
     einzeln zu loeschen. */
  {
    const u = bau(o => {
      [1, 2, 3, 4].forEach(n => o.geraete[0].dokumente.push({
        id: 'dok_s' + n, titel: 'Handbuch', typ: 'handbuch', serie: 'ser_1', seite: n,
        dateiname: 's' + n + '.jpg', mime: 'image/jpeg', erstellt: '2026-12-27', ocrText: ''
      }));
    });
    await warte();
    const h = u.html();
    p('ein Eintrag statt vier', (h.match(/data-serie-auf="ser_1"/g) || []).length, 1);
    p('mit der Seitenzahl', /4 Seiten/.test(h), true);
    p('zugeklappt keine Einzelseiten', /data-beleg-oeffnen="dok_s3"/.test(h), false);
    p('die ganze Serie laesst sich loeschen',
      /data-loeschen-frage="serie"/.test(h), true);

    u.klick('data-serie-auf', 'ser_1');
    await warte();
    const auf = u.html();
    /* Eine unscharfe Seite soll man austauschen koennen, ohne die
       ganze Serie zu verlieren. */
    p('aufgeklappt jede Seite einzeln', /data-beleg-oeffnen="dok_s3"/.test(auf), true);
    p('und einzeln loeschbar', /data-loeschen-frage="beleg"/.test(auf), true);

    /* Vier Fragen fuer eine Entscheidung waeren vier
       Gelegenheiten, auf halbem Weg aufzuhoeren und drei Seiten
       eines Handbuchs zu behalten. */
    u.klick('data-loeschen-frage', 'serie', { 'data-id': 'ser_1' });
    await warte();
    p('erst die Rueckfrage', /data-loeschen-ja/.test(u.html()), true);
    u.klick('data-loeschen-ja', '1');
    await warte();
    p('dann alle vier weg',
      u.geraete()[0].dokumente.filter(d => d.serie === 'ser_1').length, 0);
  }

  /* "Jetzt sichern" wirkt auch in der Geraeteakte.
     ------------------------------------------------------------
     Der Knopf steht im Menue jeder Seite, einen Horcher hatte er
     bis zum 29.12.2026 nur in der Uebersicht. In der Akte
     passierte beim Druecken buchstaeblich nichts - kein
     Abgleich, keine Meldung, kein Fehler. Wer dort eine Rechnung
     anhaengte und dann sicherte, bekam ein stummes Nichts, und
     die Datei blieb liegen. */
  {
    let geschrieben = 0, abgeglichen = 0;
    const u = bau();
    await warte();
    const echt = u.win.App.zustand.sync || {};
    u.win.App.zustand.sync = Object.assign(Object.create(echt), {
      sofortSchreiben: () => { geschrieben++; return Promise.resolve(); }
    });
    u.win.App.belegeAbgleichen = () => {
      abgeglichen++;
      return Promise.resolve({ hochgeladen: 3, geladen: 0, umbenannt: 24, entfernt: 0, fehler: [] });
    };

    u.klick('data-drive', 'sichern');
    await warte();
    p('der Stand geht hinauf', geschrieben, 1);
    p('und die Belege auch', abgeglichen, 1);
    /* Ein Knopf, der sich nur entsperrt, laesst offen, ob er
       etwas getan hat. */
    p('und es steht da, was war', /3 hochgeladen, 24 umbenannt/.test(u.html()), true);
  }

  /* Der Assistent zum Anlegen: vier Fenster statt einer langen
     Liste.
     ------------------------------------------------------------
     Vorher stand alles auf einer Seite, und darunter die
     Funktionsleiste mit Schutz, Wartung und Dokumenten - vom
     zuletzt geoeffneten Geraet. Wer ein neues anlegt, sah also
     die Fristen eines anderen. */
  {
    const u = bau(null, '?neu=1');
    await warte();
    const eins = u.html();

    p('vier Fenster', (eins.match(/class="(?:hier|fertig|offen)"/g) || []).length, 4);
    p('das erste steht offen', /<li class="hier"><span class="nr">1/.test(eins), true);
    /* Keine Leiste und keine fremden Daten darunter. */
    p('keine Funktionsleiste beim Anlegen', /class="funktionsleiste"/.test(eins), false);
    p('und kein Abschnitt eines anderen Geraets', /data-feldteil=/.test(eins), false);

    p('Fenster 1: Grunddaten', /id="ge_name"/.test(eins), true);
    /* Die Fotos stehen gesammelt im vierten Fenster, nicht
       verstreut zwischen den Feldern. */
    p('ohne Foto dazwischen', /data-foto-neu=/.test(eins), false);
    p('Fenster 2 noch nicht', /id="ge_nummern"/.test(eins), false);

    /* Was eingetippt wurde, muss das Blaettern ueberleben: Jedes
       Fenster zeigt nur seine eigenen Felder, ein Auslesen ueber
       alle laese fuer die anderen leere Zeichenketten zurueck. */
    u.tippe('ge_name', 'Spülmaschine');
    u.tippe('ge_hersteller', 'Bosch');
    u.klick('data-anl-weiter', '1');
    await warte();
    const zwei = u.html();
    p('Fenster 2: Typenschild', /id="ge_nummern"/.test(zwei), true);
    p('auch hier kein Foto dazwischen', /data-foto-neu=/.test(zwei), false);
    p('Grunddaten sind weg vom Bildschirm', /id="ge_name"/.test(zwei), false);

    u.klick('data-anl-weiter', '1');
    await warte();
    const drei = u.html();
    p('Fenster 3: Kauf', /id="ge_verkaeufer"/.test(drei), true);
    /* Uebergabe und Vertragsschluss werden staendig verwechselt
       und entscheiden ueber verschiedene Fristen. */
    p('mit Erklaerung dazu', /class="erklaerkasten"/.test(drei), true);
    p('Vertragsschluss erklaert', /bestellt oder/.test(drei), true);
    p('Uebergabe erklaert', /Lieferung oder Abholung/.test(drei), true);
    p('und noch nicht angelegt', /data-ge-speichern/.test(drei), false);

    u.klick('data-anl-weiter', '1');
    await warte();
    const vier = u.html();
    p('Fenster 4: Dokumente und Bilder', /data-foto-neu="bild"/.test(vier), true);
    p('mit Typenschildfoto', /data-foto-neu="typenschild"/.test(vier), true);
    p('und dem Kaufbeleg', /data-foto-neu="kaufbeleg"/.test(vier), true);
    p('am Ende wird angelegt', /data-ge-speichern/.test(vier), true);
    p('und nicht weitergeblaettert', /data-anl-weiter/.test(vier), false);

    u.klick('data-anl-zurueck', '1');
    await warte();
    u.klick('data-anl-zurueck', '1');
    await warte();
    u.klick('data-anl-zurueck', '1');
    await warte();
    p('der Name hat das Blaettern ueberlebt',
      /id="ge_name" value="Spülmaschine"/.test(u.html()), true);
    p('der Hersteller auch', /id="ge_hersteller"[^>]*value="Bosch"/.test(u.html()), true);

    /* Und das Anlegen selbst. */
    u.klick('data-anl-weiter', '1'); await warte();
    u.klick('data-anl-weiter', '1'); await warte();
    u.tippe('ge_verkaeufer', 'Media Markt');
    u.klick('data-anl-weiter', '1'); await warte();
    u.klick('data-ge-speichern', '1');
    await warte();
    const neu = u.geraete().filter(g => g.name === 'Spülmaschine')[0];
    p('Geraet angelegt', !!neu, true);
    p('mit Hersteller aus Fenster 1', neu && neu.identitaet.hersteller, 'Bosch');
    p('und Verkaeufer aus Fenster 3', neu && neu.kauf.verkaeufer, 'Media Markt');
  }

  /* Loeschen raeumt Drive sofort.
     --------------------------------------------------------
     Angelegt wurde immer gleich hochgeladen, geloescht aber nur
     lokal: Die Datei in Drive blieb bis zum naechsten vollen
     Abgleich liegen, den jemand von Hand anstossen musste. Wer
     ein Geraet loeschte und nicht daran dachte, hatte seine
     Fotos auf Jahre dort stehen. */
  {
    /* Das Dokument ueber bau() mitgeben: geraete() liest aus dem
       Lager, eine Aenderung daran erreicht die Seite nicht. */
    const u = bau((o) => {
      o.geraete[0].dokumente.push(
        { id: 'dok_test_1', titel: 'Testbeleg', driveFileId: null });
    });
    await warte();
    let weggeraeumt = null;
    u.win.App.belegeEntfernen = (dok) => {
      weggeraeumt = (dok || []).map((d) => d.id);
      return Promise.resolve({ entfernt: dok.length, fehler: [] });
    };
    p('das Geraet hat ein Dokument',
      u.geraete()[0].dokumente.some((d) => d.id === 'dok_test_1'), true);

    /* Die Kennung muss mit: Der Pruefstand baut das Klickziel
       synthetisch, und ohne data-id findet der Loeschweg kein
       Geraet - der Test waere dann gruen, ohne etwas zu pruefen. */
    const id = (u.html().match(/data-loeschen-frage="geraet" data-id="([^"]+)"/) || [])[1];
    p('der Loeschknopf nennt sein Geraet', !!id, true);
    u.klick('data-loeschen-frage', 'geraet', { 'data-id': id });
    await warte();
    u.klick('data-loeschen-ja', '1');
    await warte();
    p('das Geraet ist weg',
      u.geraete().some((g) => g.id === id), false);
    p('die Dateien gehen gleich mit', weggeraeumt !== null, true);
    p('und zwar genau die des Geraets',
      (weggeraeumt || []).indexOf('dok_test_1') > -1, true);
  }

  /* Kein Abschalt-Knopf in der Geraeteakte.
     --------------------------------------------------------
     Der Abgleich gilt fuer alle Objekte. Ein Knopf dafuer neben
     dem Namen eines einzelnen Geraets laedt zum Fehlgriff ein;
     er steht nur noch in der Uebersicht. Das Einschalten bleibt,
     damit eine Akte bei abgeschaltetem Abgleich keine Sackgasse
     ist. */
  {
    const u = bau();
    await warte();
    /* Ohne verbundenes Drive zeichnet die Lagezeile ueberhaupt
       keinen Knopf - der Test waere dann blind und auch mit dem
       alten Stand gruen. Also erst verbinden. */
    const echt = u.win.App.zustand.sync || {};
    u.win.App.zustand.sync = Object.assign(Object.create(echt), {
      istAktiv: () => true,
      zustand: () => ({ drive: 'an' })
    });
    u.klick('data-feld', 'dokumente');
    await warte();
    const h = u.html();
    p('die Lagezeile steht da', /class="lage/.test(h), true);
    p('kein Abschalten in der Akte', /data-abgleich="aus"/.test(h), false);
    p('und der Wortlaut auch nicht', /Abgleich abschalten/.test(h), false);
  }

  /* Felder der Funktionsleiste wechseln */
  {
    const u = bau();
    await warte();
    p('Dokumente stehen offen', /data-feldteil="dokumente"(?! hidden)/.test(u.html()), true);
    u.klick('data-feld', 'wartung');
    await warte();
    p('Wechsel wirkt', /data-feldteil="wartung"(?! hidden)/.test(u.html()), true);
    p('und die Dokumente sind zu', /data-feldteil="dokumente" hidden/.test(u.html()), true);
    p('die Leiste zeigt es an',
      /data-feld="wartung"[^>]*aria-current/.test(u.html()), true);

    /* Wer weit unten steht und auf "Wartung" tippt, landete bis
       zum 27.12.2026 wieder beim Geraetenamen und musste denselben
       Weg noch einmal scrollen. Getippt wurde aber nicht "nach
       oben", sondern "Wartung". */
    p('nicht an den Seitenanfang',
      u.win.gescrollt.filter(x => String(x).startsWith('zu:')).length, 0);
    p('sondern an den Anfang des Abschnitts',
      u.win.gescrollt[u.win.gescrollt.length - 1], 260 - 8);

    /* Kurze Abschnitte kamen nicht nach oben.
       --------------------------------------------------------
       Bei "Stoerungen" und "Brennstoff" ruehrte sich nichts, und
       das sah nach einem kaputten Knopf aus. Es war Arithmetik:
       Ueber dem Abschnitt stehen Bild und Stammdaten, darunter
       bei einem kurzen Abschnitt fast nichts - und der Browser
       scrollt nur, solange unten noch etwas kommt. */
    u.win.feldOben = 1000;
    u.win.seitenHoehe = 1400;      // kurze Seite
    u.klick('data-feld', 'brennstoff');
    await warte();
    p('die Luft unten waechst mit',
      u.win.luft.style.height, (1000 + 800 - 1400 + 104) + 'px');

    /* Reicht die Seite von sich aus, bleibt es beim Mindestmass -
       sonst haengte unter jedem langen Abschnitt eine leere
       Flaeche. */
    u.win.seitenHoehe = 3000;
    u.klick('data-feld', 'stoerungen');
    await warte();
    p('und sonst bleibt es beim Mindestmass', u.win.luft.style.height, '104px');

    /* Steht der Abschnitt schon oben, wird nicht gerueckt. */
    u.win.feldOben = 8;
    u.win.seitenHoehe = 3000;
    u.win.gescrollt.length = 0;
    u.klick('data-feld', 'dokumente');
    await warte();
    p('und sonst gar nicht', u.win.gescrollt.length, 0);
  }

  /* Gerät löschen fragt nach, statt sofort zu löschen */
  {
    const u = bau();
    await warte();
    const ersteId = B.OBJEKT.geraete[0].id;
    u.klick('data-loeschen-frage', 'geraet', { 'data-id': ersteId });
    await warte();
    p('Löschen fragt nach', /data-loeschen-ja/.test(u.html()), true);
    p('Gerät noch da', JSON.parse(u.lager['homeiq:objekt']).geraete.length, 2);
  }
}

/* ================================================================
 * Die Gewährleistung entsteht, sobald das Kaufdatum dasteht
 * ================================================================
 *
 * Vorher entstand sie ausschließlich beim Speichern eines neuen
 * Geräts und nur, wenn das Datum zu genau diesem Zeitpunkt gültig
 * war. Wer es eine Minute später nachtrug, bekam nie einen
 * Anspruch, obwohl alle Angaben dastanden – und es sagte ihm
 * niemand.
 */
{
  /* Ein Gerät mit Kaufdatum, aber ohne Anspruch: genau die Lage
     nach einem von Hand nachgetragenen Datum. */
  const u = bau(o => {
    const g = o.geraete[0];
    g.ansprueche = [];
    g.kauf.datum = '2026-02-19';
    g.kauf.art = 'neu';
    delete g.kauf.anspruchAngelegt;
  });
  await warte();
  p('vorher ohne Anspruch', u.geraete()[0].ansprueche.length, 0);

  u.eintragen('standort', 'Küche');
  await warte();
  const g = u.geraete()[0];
  p('eine Änderung genügt', g.ansprueche.length, 1);
  p('und es ist die gesetzliche', g.ansprueche[0].art, 'gewaehrleistung_kauf');
  p('ab Übergabe', g.ansprueche[0].beginn, '2026-02-19');
  p('mit dem Verkäufer', g.ansprueche[0].gegenueber.rolle, 'verkaeufer');
  p('Riegel gesetzt', g.kauf.anspruchAngelegt, true);
  /* Der Mensch soll erfahren, dass sich etwas in seinen Daten
     geändert hat. */
  p('und es wird gesagt', /Gewährleistung angelegt/.test(u.html()), true);

  /* Ein zweites Mal darf nichts entstehen. */
  u.eintragen('standort', 'Keller');
  await warte();
  p('kein zweiter beim nächsten Mal', u.geraete()[0].ansprueche.length, 1);
}

{
  /* Ohne Kaufdatum entsteht nichts – und sobald es da ist, schon. */
  const u = bau(o => {
    const g = o.geraete[0];
    g.ansprueche = [];
    g.kauf.datum = '';
    g.kauf.art = 'neu';
  });
  await warte();
  u.eintragen('standort', 'Büro');
  await warte();
  p('ohne Datum kein Anspruch', u.geraete()[0].ansprueche.length, 0);
  p('und kein Riegel', !!u.geraete()[0].kauf.anspruchAngelegt, false);

  u.eintragen('kaufdatum', '2026-10-27');
  await warte();
  p('mit Datum dann doch', u.geraete()[0].ansprueche.length, 1);
  p('ab diesem Datum', u.geraete()[0].ansprueche[0].beginn, '2026-10-27');
}

{
  /* Wer schon einen hat, bekommt keinen zweiten – auch nicht beim
     ersten Speichern eines Geräts aus der Zeit vor dem Riegel. */
  const u = bau(o => { delete o.geraete[0].kauf.anspruchAngelegt; });
  await warte();
  const vorher = u.geraete()[0].ansprueche.length;
  u.eintragen('standort', 'Flur');
  await warte();
  p('Anzahl unverändert', u.geraete()[0].ansprueche.length, vorher);
  p('aber Riegel gesetzt', u.geraete()[0].kauf.anspruchAngelegt, true);
}

{
  /* Bewusst gelöscht heißt gelöscht: Der Riegel verhindert, dass er
     beim nächsten Speichern ungefragt zurückkommt. */
  const u = bau(o => {
    const g = o.geraete[0];
    g.ansprueche = [];
    g.kauf.datum = '2026-02-19';
    g.kauf.anspruchAngelegt = true;
  });
  await warte();
  u.eintragen('standort', 'Dachboden');
  await warte();
  p('gelöscht bleibt gelöscht', u.geraete()[0].ansprueche.length, 0);
}

/* ================================================================
 * Der Ansprechpartner
 * ================================================================
 *
 * Gemeldet als "Fehler sagt, ich soll ihn ausfüllen, ist aber".
 * Zwei Ursachen, und die zweite war die schlimmere: Die Meldung
 * nannte ein anderes Feld, als sie prüfte – und ein Fehlschlag warf
 * alles Getippte weg, sodass beim zweiten Versuch ein Feld leer war,
 * das man längst gefüllt hatte.
 */
{
  const u = bau();
  await warte();
  u.klick('data-an-neu', '1');
  await warte();
  const html = u.html();

  /* "Ansprechpartner" heißt die Auswahl darüber, und die ist immer
     gefüllt. Das geprüfte Feld muss sich selbst benennen. */
  p('Namensfeld nennt sich beim Namen',
    /Name des Ansprechpartners/.test(html), true);

  /* Der Name steht meist schon am Gerät – ihn abzutippen ist Arbeit
     ohne Ertrag und war die häufigste Ursache der Meldung. Geprüft
     am erzeugten HTML: Die Attrappe behält eigene Werte über das
     Neuzeichnen hinweg, ein echtes Eingabefeld nicht. */
  p('Rolle steht auf Hersteller', /id="an_rolle"/.test(html), true);
  p('Name ist mit dem Hersteller vorbelegt',
    /id="an_name" value="Dell"/.test(html), true);
}

{
  /* Ein Fehlschlag darf das Getippte nicht wegwerfen. */
  const u = bau();
  await warte();
  u.klick('data-an-neu', '1');
  await warte();

  u.tippe('an_name', 'Meine Werkstatt GmbH');
  u.tippe('an_dauer', '36');
  u.tippe('an_grundlage', 'Herstellergarantie 3 Jahre');
  u.tippe('an_beginn', '');           // genau das fehlt
  u.klick('data-an-speichern', '1');
  await warte();

  p('Meldung nennt das fehlende Feld',
    /Beginndatum/.test(u.html()), true);
  p('Name ueberlebt', u.mach('an_name').value, 'Meine Werkstatt GmbH');
  p('Dauer ueberlebt', u.mach('an_dauer').value, '36');
  p('Grundlage ueberlebt', u.mach('an_grundlage').value, 'Herstellergarantie 3 Jahre');

  /* Nur noch das eine Feld nachtragen, dann geht es durch. */
  u.tippe('an_beginn', '2026-10-27');
  u.klick('data-an-speichern', '1');
  await warte();
  const neueste = u.geraete()[0].ansprueche.slice(-1)[0];
  p('gespeichert', neueste.gegenueber.name, 'Meine Werkstatt GmbH');
  p('mit allem', [neueste.beginn, neueste.dauerMonate], ['2026-10-27', 36]);
}

{
  /* Fehlt der Name wirklich, nennt die Meldung ihn – und nicht die
     Auswahl, die darüber steht. */
  const u = bau(o => {
    o.geraete[0].identitaet.hersteller = '';
    o.geraete[0].kauf.verkaeufer = '';
  });
  await warte();
  u.klick('data-an-neu', '1');
  await warte();
  u.tippe('an_beginn', '2026-10-27');
  u.tippe('an_dauer', '24');
  u.tippe('an_name', '');
  u.klick('data-an-speichern', '1');
  await warte();
  p('Meldung nennt den Namen',
    /Name des Ansprechpartners fehlt/.test(u.html()), true);
  p('und nicht mehr nur "Ansprechpartner"',
    /Ohne Ansprechpartner wei/.test(u.html()), false);
}

{
  /* Abbrechen und neu öffnen fängt sauber an, nicht mit dem
     Entwurf von vorhin. */
  const u = bau();
  await warte();
  u.klick('data-an-neu', '1');
  await warte();
  u.tippe('an_name', 'Irgendwas');
  u.tippe('an_beginn', '');
  u.klick('data-an-speichern', '1');
  await warte();
  u.klick('data-an-abbrechen', '1');
  await warte();
  u.klick('data-an-neu', '1');
  await warte();
  p('neuer Anlauf ohne alten Entwurf',
    /id="an_name" value="Irgendwas"/.test(u.html()), false);
  p('sondern wieder vorbelegt',
    /id="an_name" value="Dell"/.test(u.html()), true);
}

console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
process.exit(fehler ? 1 : 0);
})();
