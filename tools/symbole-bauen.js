/**
 * Erzeugt die PNG-Symbole aus den SVG-Quellen.
 *
 * Die PNGs liegen fertig im Projekt – dieses Werkzeug wird nur
 * gebraucht, wenn sich das Zeichen ändert. Es setzt Playwright
 * voraus, das bewusst keine Abhängigkeit des Projekts ist: der Build
 * auf Cloud Run soll keinen Browser installieren müssen.
 *
 *   node tools/symbole-bauen.js
 *
 * Was entsteht und wofür:
 *   icon-48 … icon-192   Android-Launcher (mdpi bis xxxhdpi)
 *   icon-512             Play Store und Web-Manifest
 *   icon-maskable-512    Android-Adaptive-Icon. Der Zuschnitt kann
 *                        rund sein, darum sitzt das Zeichen hier in
 *                        der inneren Sicherheitszone (66 %).
 *   favicon-32, -16      Browser-Reiter, wo SVG nicht reicht
 *   apple-touch-180      iOS; dort ist Transparenz unerwünscht
 *   wortmarke            Zeichen und Schriftzug, durchsichtig,
 *                        für Store-Texte und Dokumente
 */

'use strict';

const fs = require('fs');
const path = require('path');

const IMG = path.join(__dirname, '..', 'public', 'img');
const GRUND = '#0F1419';

/* Dieselben Pfade wie in logo.svg und Menue.zeichenSvg(). Eine
   Änderung gehört an alle drei Stellen – der Gestaltungstest
   vergleicht sie. */
const HAUS = [
  'M2.6 10.6 L12 3.2 L21.4 10.6',
  'M5 8.9 V19.4 A1.6 1.6 0 0 0 6.6 21 H17.4 A1.6 1.6 0 0 0 19 19.4 V8.9'
];
const BALKEN = ['M8.6 18.4 V16.8', 'M12 18.4 V14.6', 'M15.4 18.4 V12.2'];

function zeichen(strich, akzent) {
  return '<g fill="none" stroke="' + strich + '" stroke-width="1.7" ' +
      'stroke-linecap="round" stroke-linejoin="round">' +
      HAUS.map(d => '<path d="' + d + '"/>').join('') + '</g>' +
    '<g fill="none" stroke="' + akzent + '" stroke-width="1.9" stroke-linecap="round">' +
      BALKEN.map(d => '<path d="' + d + '"/>').join('') + '</g>';
}

/**
 * Kachel: dunkler Grund, Zeichen zentriert.
 * `anteil` ist der Platz, den das Zeichen von der Kante bis zur Kante
 * einnimmt – beim Adaptive-Icon weniger, weil außen beschnitten wird.
 */
function kachel(groesse, anteil, radius) {
  const feld = groesse * anteil;
  const rand = (groesse - feld) / 2;
  const s = feld / 24;
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + groesse + '" height="' + groesse +
    '" viewBox="0 0 ' + groesse + ' ' + groesse + '">' +
    '<rect width="' + groesse + '" height="' + groesse + '" rx="' + radius + '" fill="' + GRUND + '"/>' +
    '<g transform="translate(' + rand + ' ' + rand + ') scale(' + s + ')">' +
    zeichen('#E9EEF3', '#E8A33D') + '</g></svg>';
}

function wortmarke(hoehe) {
  const s = hoehe / 24;
  const schrift = Math.round(hoehe * 0.72);
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + Math.round(hoehe * 7.4) +
    '" height="' + Math.round(hoehe * 1.3) + '">' +
    '<g transform="translate(0 ' + Math.round(hoehe * 0.15) + ') scale(' + s + ')">' +
    zeichen('#E9EEF3', '#E8A33D') + '</g>' +
    '<text x="' + Math.round(hoehe * 1.3) + '" y="' + Math.round(hoehe * 0.95) +
    '" font-family="Inter, Segoe UI, Roboto, system-ui, sans-serif" font-weight="650" ' +
    'font-size="' + schrift + '" letter-spacing="' + (-schrift * 0.02) + '" fill="#E9EEF3">' +
    'Home<tspan fill="#E8A33D">IQ</tspan></text></svg>';
}

const aufgaben = [
  ['icon-48.png', kachel(48, 0.78, 11)],
  ['icon-72.png', kachel(72, 0.78, 16)],
  ['icon-96.png', kachel(96, 0.78, 21)],
  ['icon-144.png', kachel(144, 0.78, 32)],
  ['icon-192.png', kachel(192, 0.78, 42)],
  ['icon-512.png', kachel(512, 0.78, 112)],
  /* Der runde Zuschnitt frisst die Ecken: Zeichen kleiner, Grund
     randlos, kein Eckradius. */
  ['icon-maskable-512.png', kachel(512, 0.52, 0)],
  ['favicon-32.png', kachel(32, 0.80, 7)],
  ['favicon-16.png', kachel(16, 0.86, 3)],
  ['apple-touch-180.png', kachel(180, 0.72, 0)],
  ['wortmarke.png', wortmarke(96)]
];

(async () => {
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch (e) {
    console.error('Playwright fehlt. Die fertigen PNGs liegen bereits in public/img/;\n' +
      'dieses Werkzeug wird nur gebraucht, wenn sich das Zeichen ändert.\n' +
      'Einmalig: npm i -D playwright && npx playwright install chromium');
    process.exit(1);
  }

  const browser = await chromium.launch();
  const seite = await browser.newPage();

  for (const [name, svg] of aufgaben) {
    const breite = Number(/width="(\d+)"/.exec(svg)[1]);
    const hoehe = Number(/height="(\d+)"/.exec(svg)[1]);
    await seite.setViewportSize({ width: breite, height: hoehe });
    await seite.setContent('<body style="margin:0;background:transparent">' + svg + '</body>');
    await seite.screenshot({
      path: path.join(IMG, name),
      omitBackground: true,
      clip: { x: 0, y: 0, width: breite, height: hoehe }
    });
    console.log(name + '  ' + breite + '×' + hoehe);
  }

  await browser.close();
  console.log('\n' + aufgaben.length + ' Dateien in public/img/');
})();
