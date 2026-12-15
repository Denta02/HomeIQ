/**
 * HomeIQ – Rechtliches
 * ------------------------------------------------------------------
 * Der Code dieser Seite. Er stand früher als <script> in der HTML-
 * Datei; ausgelagert ist er, damit die Seite ohne 'unsafe-inline'
 * auskommt. Erst dadurch wirkt die Content-Security-Policy: mit
 * erlaubtem Inline-Script könnte eingeschleustes Markup ebenso gut
 * laufen wie dieses hier.
 */

(function () {
  'use strict';
  /* Diese Seite braucht keine Daten – nur Marke und Menüknopf. Das
     Menü selbst öffnet die Übersicht, damit hier nichts an einem
     halben Zustand hängt. */
  if (!window.Menue || !window.I18N) return;
  var kopf = document.getElementById('kopf');
  if (kopf) kopf.innerHTML = window.Menue.kopfHtml(window.I18N.t, true);
  var auf = document.getElementById('menueAuf');
  if (auf) auf.addEventListener('click', function () { window.location.href = 'index.html'; });
})();
