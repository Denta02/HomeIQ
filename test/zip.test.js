'use strict';

/**
 * Prüft den ZIP-Teil der Sicherung.
 *
 * Das Format verzeiht nichts: Ein Byte Versatz daneben, und kein
 * Entpacker der Welt liest die Datei. Darum steht hier auch eine
 * Datei, die Python gepackt hat (komprimiert, mit Ordnereintrag) –
 * wer nur seine eigenen Dateien zurückliest, prüft seinen eigenen
 * Fehler mit.
 */

const path = require('path');
const Zip = require(path.join(__dirname, '..', 'public', 'js', 'zip.js'));

let ok = 0, fehler = 0;
const p = (n, i, s) => {
  if (JSON.stringify(i) === JSON.stringify(s)) ok++;
  else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(i) +
    '\n  soll: ' + JSON.stringify(s)); }
};

/* Von Python gepackt: deflate, mit Ordnereintrag "belege/". */
const FREMD = 'UEsDBBQAAAAAAAAAIQAAAAAAAAAAAAAAAAAHAAAAYmVsZWdlL1BLAwQUAAAACACulZld'
  + 'egENUDQAAAA1AAAACgAAAGRhdGVuLmpzb26rVspPykrNLklVsoqO1VFKT01MzUtJLSpRslIyMjAy'
  + '0zU00jUyDTE0sDIAIT0DA4MopVoAUEsDBBQAAAgIAK6VmV3XWcmVEQAAABwCAAARAAAAYmVsZWdl'
  + 'L0vDvGNoZS50eHQLSk3OyCvNS1cIGmWMMlAZAFBLAQIUAxQAAAAAAAAAIQAAAAAAAAAAAAAAAAAH'
  + 'AAAAAAAAAAAAEAD/QQAAAABiZWxlZ2UvUEsBAhQDFAAAAAgArpWZXXoBDVA0AAAANQAAAAoAAAAA'
  + 'AAAAAAAAAIABJQAAAGRhdGVuLmpzb25QSwECFAMUAAAICACulZld11nJlREAAAAcAgAAEQAAAAAA'
  + 'AAAAAAAAgAGBAAAAYmVsZWdlL0vDvGNoZS50eHRQSwUGAAAAAAMAAwCsAAAAwQAAAAAA';

(async () => {

  /* ---------- Hin und zurück ---------- */
  {
    const binaer = new Uint8Array(600);
    for (let i = 0; i < binaer.length; i++) binaer[i] = i % 256;

    const gepackt = Zip.packen([
      { name: 'daten.json', daten: '{"objekte":[],"gruss":"Grüße aus München"}' },
      { name: 'belege/d1.jpg', daten: binaer },
      { name: 'belege/Küche – Rechnung.pdf', daten: '%PDF-1.4' },
      { name: 'leer.txt', daten: '' }
    ]);

    p('sieht aus wie eine ZIP-Datei', Zip.istZip(gepackt), true);

    const zurueck = await Zip.entpacken(gepackt);
    p('vier Einträge', zurueck.length, 4);
    p('Namen in der Reihenfolge', zurueck.map(e => e.name),
      ['daten.json', 'belege/d1.jpg', 'belege/Küche – Rechnung.pdf', 'leer.txt']);
    p('Umlaute überleben', Zip.alsText(zurueck[0].daten).includes('Grüße aus München'), true);
    p('Bytes unverändert', Array.from(zurueck[1].daten), Array.from(binaer));
    p('leere Datei bleibt leer', zurueck[3].daten.length, 0);
  }

  /* ---------- Eine fremde, komprimierte Datei ---------- */
  {
    const roh = Buffer.from(FREMD, 'base64');
    const zurueck = await Zip.entpacken(roh);

    /* Der Ordnereintrag "belege/" ist keine Datei und fällt weg. */
    p('nur die Dateien', zurueck.map(e => e.name), ['daten.json', 'belege/Küche.txt']);
    p('komprimiertes JSON gelesen',
      JSON.parse(Zip.alsText(zurueck[0].daten)).geaendert, '2026-12-25T10:00:00.000Z');
    p('komprimierter Text vollständig', Zip.alsText(zurueck[1].daten).length, 540);
    p('und inhaltlich richtig',
      Zip.alsText(zurueck[1].daten).startsWith('Rechnung Rechnung '), true);
  }

  /* ---------- Was auffallen muss ---------- */
  {
    const gut = Zip.packen([{ name: 'a.txt', daten: 'Hallo Welt' }]);

    /* Ein gekipptes Byte in den Daten. Ohne Prüfsumme käme es als
       heiles Foto zurück, nur eben als falsches. */
    const kaputt = Uint8Array.from(gut);
    kaputt[40] = kaputt[40] ^ 0xFF;
    await Zip.entpacken(kaputt).then(
      () => p('beschädigte Daten fallen auf', 'durchgelassen', 'abgelehnt'),
      (e) => p('beschädigte Daten fallen auf', /beschädigt/.test(e.message), true));

    await Zip.entpacken(Zip.alsBytes('das ist gar keine ZIP-Datei')).then(
      () => p('keine ZIP-Datei fällt auf', 'durchgelassen', 'abgelehnt'),
      (e) => p('keine ZIP-Datei fällt auf', /Schlusseintrag fehlt/.test(e.message), true));

    await Zip.entpacken(new Uint8Array(4)).then(
      () => p('zu kurz fällt auf', 'durchgelassen', 'abgelehnt'),
      (e) => p('zu kurz fällt auf', /zu klein/.test(e.message), true));

    /* Abgeschnitten übertragen: Das Verzeichnis zeigt ins Leere. */
    const halb = gut.subarray(0, gut.length - 30);
    await Zip.entpacken(halb).then(
      () => p('abgeschnitten fällt auf', 'durchgelassen', 'abgelehnt'),
      () => p('abgeschnitten fällt auf', true, true));

    p('istZip sagt nein zu Text', Zip.istZip(Zip.alsBytes('kein ZIP')), false);
  }

  /* ---------- Namen, die nicht hineingehören ---------- */
  {
    /* Ein Entpacker, der "../../autostart" ausliefert, schreibt
       außerhalb des Zielordners. Das entsteht hier nicht – aber
       eine Sicherung ist eine Datei, die weitergereicht wird. */
    let geworfen = '';
    try { Zip.packen([{ name: '../weg.txt', daten: 'x' }]); }
    catch (e) { geworfen = e.message; }
    p('.. wird abgelehnt', /Unerlaubter Name/.test(geworfen), true);

    geworfen = '';
    try { Zip.packen([{ name: '/wurzel.txt', daten: 'x' }]); }
    catch (e) { geworfen = e.message; }
    p('führender Schrägstrich abgelehnt', /Unerlaubter Name/.test(geworfen), true);

    geworfen = '';
    try { Zip.packen([{ name: '', daten: 'x' }]); }
    catch (e) { geworfen = e.message; }
    p('ohne Namen abgelehnt', /ohne Namen/.test(geworfen), true);

    /* Windows-Schrägstriche werden gedreht, nicht abgelehnt. */
    const gedreht = Zip.packen([{ name: 'belege\\a.txt', daten: 'x' }]);
    const gelesen = await Zip.entpacken(gedreht);
    p('Rückwärtsschrägstrich wird gedreht', gelesen[0].name, 'belege/a.txt');
  }

  /* ---------- Prüfsumme ---------- */
  {
    /* Bekannter Wert, damit ein Umbau der Tabelle auffällt. */
    p('CRC32 von "123456789"', Zip.crc32(Zip.alsBytes('123456789')), 0xCBF43926);
    p('CRC32 von nichts', Zip.crc32(new Uint8Array(0)), 0);
  }

  /* ---------- Größere Mengen ---------- */
  {
    /* Ein Handbuch von 8 MB ist der Grund, warum nicht komprimiert
       wird: Es ist schon komprimiert, und der Durchgang kostet nur
       Zeit. Hier geht es um die Versätze bei großen Dateien. */
    const gross = new Uint8Array(3 * 1024 * 1024);
    for (let i = 0; i < gross.length; i += 997) gross[i] = (i / 997) % 256;
    const gepackt = Zip.packen([
      { name: 'daten.json', daten: '{}' },
      { name: 'belege/gross.bin', daten: gross },
      { name: 'belege/klein.txt', daten: 'danach' }
    ]);
    const zurueck = await Zip.entpacken(gepackt);
    p('auch nach 3 MB stimmt der Versatz',
      Zip.alsText(zurueck[2].daten), 'danach');
    p('die große Datei ist vollständig', zurueck[1].daten.length, gross.length);
    p('und stichprobenweise richtig',
      [zurueck[1].daten[0], zurueck[1].daten[997], zurueck[1].daten[997 * 5]],
      [0, 1, 5]);
  }

  console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
  process.exit(fehler ? 1 : 0);
})();
