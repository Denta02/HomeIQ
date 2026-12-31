'use strict';

/**
 * HomeIQ – Konto-Löschen-Seite
 * ==================================================================
 *
 * Entfernt, was HomeIQ in Google Drive angelegt hat, und den
 * Pro-Eintrag auf unserem Server. Auf dem Gerät löscht die App
 * selbst.
 *
 * Drive und Server haben je einen eigenen Knopf, und solange Pro
 * läuft, gibt es den zweiten nicht: Pro ist ein Vertrag, den darf
 * niemand mit einem Klick beim Aufräumen verlieren. Durchgesetzt
 * wird das auf dem Server.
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

  function melden(text, art, wo) {
    var m = el(wo || 'kmeldung');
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

  /* ---------- Der Eintrag auf unserem Server ---------- */

  /**
   * In der App kommt diese Seite aus der APK, der Server steht dann
   * woanders – dieselbe Weiche wie App.serverUrl, das hier nicht
   * geladen ist.
   */
  function serverRuf(pfad) {
    var inApp = window.location.hostname === 'appassets.androidplatform.net';
    var basis = inApp ? String(window.HOMEIQ_SERVER || '').replace(/\/+$/, '') + '/' : '';
    var tok = drive && drive.tokenLesen ? drive.tokenLesen() : null;
    return window.fetch(basis + pfad, { method: 'POST', headers: { 'x-id-token': tok || '' } })
      .then(function (a) {
        return a.json().then(null, function () { return null; })
          .then(function (d) { return { status: a.status, daten: d || {} }; });
      });
  }

  function serverText(text, weg) {
    var k = el('serverbefund');
    if (k) k.innerHTML = '<p>' + text + '</p>';
    var a = el('serveraktion');
    if (a) a.hidden = !weg;
  }

  /** Pro läuft: Der Eintrag gehört zum Vertrag und bleibt. */
  function proLaeuft(bis) {
    var tag = bis ? new Date(bis) : null;
    serverText('<strong>Dein HomeIQ Pro ist aktiv' + (tag && !isNaN(tag.getTime())
      ? ' bis ' + tag.toLocaleDateString('de-DE') : '') + '.</strong> Solange es läuft, ' +
      'brauchen wir den Eintrag und er lässt sich hier nicht löschen. Dein Pro bleibt also ' +
      'erhalten, auch wenn du oben deine Dateien in Google Drive löschst. Ist Pro beendet, ' +
      'entfernen wir den Eintrag automatisch.', false);
  }

  function serverNachsehen() {
    return serverRuf('api/pro/check').then(function (r) {
      if (r.status === 404 || r.daten.code === 'AUS') {
        /* Abgeschaltet heißt nicht leer: Aus einer früheren Zeit
           kann noch ein Eintrag da sein. */
        serverText('HomeIQ Pro ist auf diesem Server nicht eingeschaltet. Hattest du es ' +
          'früher, schreib uns an die Adresse unten, dann löschen wir den Eintrag.', false);
      } else if (r.status !== 200) {
        throw new Error(r.daten.fehler || '');
      } else if (!r.daten.gespeichert) {
        serverText('Zu deinem Konto gibt es keinen Eintrag. Es gibt hier nichts zu löschen.', false);
      } else if (r.daten.pro) {
        proLaeuft(r.daten.gueltigBis);
      } else {
        serverText('Dein HomeIQ Pro ist beendet. Den Eintrag entfernen wir automatisch. ' +
          'Du kannst ihn auch gleich hier löschen; rückgängig machen lässt sich das nicht.', true);
      }
    }).catch(function () {
      /* Nicht zu wissen ist etwas anderes als nichts zu haben. */
      serverText('Ob es einen Eintrag gibt, ließ sich gerade nicht feststellen. ' +
        'Lade die Seite neu und versuch es noch einmal.', false);
    });
  }

  function serverLoeschen() {
    if (!window.confirm('Deinen Pro-Eintrag auf unserem Server endgültig löschen? ' +
        'Das lässt sich nicht rückgängig machen.')) return;
    el('serverloeschen').disabled = true;
    melden('Wird gelöscht …', '', 'smeldung');
    serverRuf('api/konto/loeschen').then(function (r) {
      if (r.daten.code === 'PRO_AKTIV') {
        /* Pro kam dazu, während die Seite offen stand. */
        melden('Es wurde nichts gelöscht.', '', 'smeldung');
        return serverNachsehen();
      }
      if (r.status !== 200 || !r.daten.geloescht) {
        throw new Error(r.daten.fehler || 'Der Eintrag ließ sich gerade nicht löschen.');
      }
      serverText('Auf unserem Server liegt zu deinem Konto nichts mehr.', false);
      melden('Der Eintrag ist gelöscht.', 'erfolg', 'smeldung');
    }).catch(function (e) {
      el('serverloeschen').disabled = false;
      melden(e instanceof TypeError ? 'Keine Verbindung. Versuch es noch einmal.'
        : e.message, 'fehler', 'smeldung');
    });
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
      .then(function () { serverNachsehen(); return nachsehen(); })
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
    var s = el('serverloeschen');
    if (s) s.addEventListener('click', serverLoeschen);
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
