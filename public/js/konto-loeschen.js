'use strict';

/**
 * HomeIQ – Konto-Löschen-Seite
 * ==================================================================
 *
 * Entfernt, was HomeIQ in Google Drive angelegt hat. Mehr kann und
 * soll diese Seite nicht: Auf dem Gerät löscht die App selbst, und
 * auf unseren Servern liegt nichts.
 *
 * Zwei Dinge sind hier anders als im Rest der App, mit Absicht:
 *
 * Es wird erst gezeigt, dann gelöscht. Wer auf diese Seite kommt,
 * hat meist einen Grund und wenig Geduld – aber eine Liste dessen,
 * was gleich verschwindet, ist das Mindeste. Sie kostet eine
 * Abfrage und verhindert den Klick, den man eine Stunde später
 * bereut.
 *
 * Und es wird in den Papierkorb gelegt, nicht endgültig gelöscht.
 * Dreißig Tage Rückweg. Wer es endgültig will, leert den
 * Papierkorb selbst; das steht auf der Seite.
 */

(function () {

  var drive = null;
  var befund = null;

  function el(id) { return document.getElementById(id); }

  function melden(text, art) {
    var m = el('kmeldung');
    if (!m) return;
    m.textContent = text || '';
    m.className = art || '';
  }

  function adapter() {
    if (drive) return drive;
    if (!window.DriveWeb || !window.HOMEIQ_CLIENT_ID) return null;
    drive = window.DriveWeb.erzeuge({ clientId: window.HOMEIQ_CLIENT_ID });
    return drive;
  }

  /** Was liegt dort? Gezählt, bevor etwas angefasst wird. */
  function nachsehen() {
    var dr = adapter();
    /* stand() gibt den Zeitstempel der Datendatei oder null –
       damit ist auch beantwortet, ob es sie überhaupt gibt. */
    return Promise.all([
      dr.stand().catch(function () { return null; }),
      dr.belegListe().catch(function () { return []; })
    ]).then(function (beides) {
      return { daten: beides[0] !== null, belege: (beides[1] || []).length };
    });
  }

  function befundZeigen(b) {
    var k = el('befund');
    if (!k) return;

    if (!b.daten && !b.belege) {
      k.hidden = false;
      k.innerHTML = '<div class="kkasten"><p>In deinem Google Drive liegt ' +
        'nichts von HomeIQ. Es gibt hier nichts zu löschen.</p></div>';
      el('aktion').hidden = true;
      return;
    }

    var zeilen = [];
    if (b.daten) zeilen.push('<li>die Datendatei mit Haushalten, Geräten und Fristen</li>');
    if (b.belege) {
      zeilen.push('<li>' + b.belege + ' ' +
        (b.belege === 1 ? 'angehängter Beleg' : 'angehängte Belege') +
        ' (Rechnungen, Fotos, Handbücher)</li>');
    }

    k.hidden = false;
    k.innerHTML = '<div class="kkasten warnung">' +
      '<p><strong>Das wird in den Papierkorb gelegt:</strong></p>' +
      '<ul class="kliste">' + zeilen.join('') + '</ul>' +
      '<p class="kliste">Ordner <code>HomeIQ</code> in deinem Google Drive.</p>' +
      '</div>';
    el('aktion').hidden = false;
  }

  function anmelden() {
    var dr = adapter();
    if (!dr) {
      melden('Diese Seite ist noch nicht eingerichtet: Es fehlt die Client-ID.', 'fehler');
      return;
    }
    el('anmelden').disabled = true;
    melden('Anmeldung läuft …');

    dr.anmelden(true)
      .then(function () { return nachsehen(); })
      .then(function (b) {
        befund = b;
        var st = dr.status();
        melden(st.konto ? 'Angemeldet als ' + st.konto : 'Angemeldet.', 'erfolg');
        befundZeigen(b);
      })
      .catch(function (e) {
        el('anmelden').disabled = false;
        melden(fehlerText(e), 'fehler');
      });
  }

  function loeschen() {
    var dr = adapter();
    if (!dr || !befund) return;

    /* Die letzte Rückfrage steht hier und nicht im Knopf: Ein
       Dialog, der nennt, was verschwindet, ist etwas anderes als
       ein Knopf, der rot ist. */
    var was = [];
    if (befund.daten) was.push('die Datendatei');
    if (befund.belege) was.push(befund.belege + ' Belege');
    if (!window.confirm('Wirklich ' + was.join(' und ') +
        ' in den Papierkorb deines Google Drive legen?')) return;

    el('loeschen').disabled = true;
    melden('Wird entfernt …');

    dr.alleEntfernen()
      .then(function (r) {
        el('befund').hidden = true;
        el('aktion').hidden = true;

        if (r.fehler && r.fehler.length) {
          melden('Teilweise entfernt: ' + r.dateien + ' Dateien. ' +
            'Nicht alles ging: ' + r.fehler[0], 'fehler');
          return;
        }
        melden('Entfernt: ' + r.dateien + ' ' +
          (r.dateien === 1 ? 'Datei' : 'Dateien') +
          (r.ordner ? ' und der Ordner HomeIQ' : '') +
          '. Sie liegen 30 Tage im Papierkorb deines Google Drive.', 'erfolg');
      })
      .catch(function (e) {
        el('loeschen').disabled = false;
        melden(fehlerText(e), 'fehler');
      });
  }

  function fehlerText(e) {
    var dr = drive;
    var art = dr && dr.fehlerArt ? dr.fehlerArt(e) : 'unbekannt';
    if (art === 'anmeldung') return 'Die Anmeldung hat nicht geklappt. Versuch es noch einmal.';
    if (art === 'netz') return 'Keine Verbindung. Versuch es noch einmal.';
    return (e && e.message) || 'Es ging etwas schief.';
  }

  function start() {
    /* Marke und Menüknopf wie auf der Rechtsseite. Das Menü führt
       zurück zur Übersicht – hier soll nichts an einem halben
       Zustand hängen. */
    if (window.Menue && window.I18N) {
      var kopf = el('kopf');
      if (kopf) kopf.innerHTML = window.Menue.kopfHtml(window.I18N.t, true);
      var auf = el('menueAuf');
      if (auf) auf.addEventListener('click', function () {
        window.location.href = 'index.html';
      });
    }

    var a = el('anmelden');
    if (a) a.addEventListener('click', anmelden);
    var l = el('loeschen');
    if (l) l.addEventListener('click', loeschen);
  }

  /* Ohne Dokument gibt es nichts zu tun. Die Prüfung steht hier,
     damit die Datei auch unter Node geladen werden kann – der
     Umgebungstest tut genau das für jede Datei. */
  if (typeof document === 'undefined') return;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
