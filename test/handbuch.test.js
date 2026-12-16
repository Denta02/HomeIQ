'use strict';

/**
 * Prüft, was aus einer Suchantwort wird.
 *
 * Der Kern ist eine einzige Regel, und die wehzutun beginnt genau
 * dort, wo man sie bequem fände: Adressen kommen aus den Belegen,
 * nie aus dem Text. Ein Modell, das eine hübsche Adresse tippt,
 * tippt sie überzeugend und falsch.
 */

const H = require('../public/js/handbuch.js');

let ok = 0, fehler = 0;
const p = (n, ist, soll) => {
  if (JSON.stringify(ist) === JSON.stringify(soll)) ok++;
  else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(ist) + '\n  soll: ' + JSON.stringify(soll)); }
};

/* ---------- Die Frage ---------- */
{
  const f = H.prompt({ hersteller: 'Bosch', modell: 'WAN28K43', name: 'Waschmaschine',
    nummern: [{ wert: 'WAN28K43/01' }, { wert: 'FD9901' }] });
  p('nennt den Hersteller', f.indexOf('Bosch') !== -1, true);
  p('nennt das Modell', f.indexOf('WAN28K43') !== -1, true);
  p('nennt die Nummern', f.indexOf('FD9901') !== -1, true);
  p('bittet um Deutsch', /deutschsprachig/i.test(f), true);
  p('bevorzugt den Hersteller', /Hersteller/.test(f), true);
  /* Das Entscheidende: keine Bitte um einen Link. */
  p('verbietet getippte Adressen', /keine\s+Internetadressen/i.test(f), true);

  const duenn = H.prompt({ name: 'Heizung' });
  p('kommt auch mit wenig aus', duenn.indexOf('Heizung') !== -1, true);
  p('ohne Nummern keine Klammer', /\(\)/.test(duenn), false);
  p('ganz ohne Gerät kein Absturz', typeof H.prompt(null), 'string');
}

/* ---------- Belege statt Text ---------- */
{
  const antwort = {
    candidates: [{
      content: { parts: [{ text: 'Die Anleitung steht auf https://erfunden.example/x.pdf' }] },
      groundingMetadata: {
        groundingChunks: [
          { web: { uri: 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/AAA', title: 'bosch-home.de' } },
          { web: { uri: 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/BBB', title: 'dell.com' } },
          { web: { uri: 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/AAA', title: 'bosch-home.de' } }
        ]
      }
    }]
  };
  const k = H.kandidatenAus(antwort);
  p('zwei Belege, einer doppelt', k.length, 2);
  p('Titel kommt mit', k[0].titel, 'bosch-home.de');
  /* Die Adresse aus dem Fließtext taucht nirgends auf. */
  p('getippte Adresse bleibt draussen',
    k.some(x => x.adresse.indexOf('erfunden.example') !== -1), false);

  p('ohne Belege nichts', H.kandidatenAus({ candidates: [{}] }), []);
  p('ohne Antwort nichts', H.kandidatenAus(null), []);
  p('Beleg ohne Adresse zaehlt nicht', H.kandidatenAus({
    candidates: [{ groundingMetadata: { groundingChunks: [{ web: { title: 'leer' } }] } }] }), []);
}

/* ---------- Domain ---------- */
{
  p('ohne www', H.domain('https://www.bosch-home.de/x/y.pdf'), 'bosch-home.de');
  p('mit Unterdomain', H.domain('https://support.dell.com/a'), 'support.dell.com');
  p('ohne Anschluss', H.domain('https://dell.com:443/a'), 'dell.com');
  p('kein Unsinn', H.domain('nicht mal eine Adresse'), '');
}

/* ---------- PDF oder Seite ---------- */
{
  p('PDF am Inhaltstyp', H.art('application/pdf', 'https://x.de/a'), 'pdf');
  p('mit Anhang dahinter', H.art('application/pdf; charset=binary', ''), 'pdf');
  p('Seite', H.art('text/html; charset=utf-8', ''), 'seite');
  /* Der Inhaltstyp zählt mehr als die Endung – aber wenn er fehlt,
     ist die Endung besser als ein Achselzucken. */
  p('ohne Typ hilft die Endung', H.art('', 'https://x.de/handbuch.pdf'), 'pdf');
  p('Endung mit Anhaengsel', H.art('', 'https://x.de/h.pdf?v=2'), 'pdf');
  p('sonst unbekannt', H.art('application/octet-stream', 'https://x.de/a'), '');
}

/* ---------- Größe ---------- */
{
  p('Bytes', H.groesseText(800), '800 B');
  p('Kilobyte', H.groesseText(44000), '43 kB');
  p('Megabyte mit Komma', H.groesseText(2411008), '2,3 MB');
  p('nichts bei null', H.groesseText(0), '');
  p('nichts bei Unsinn', H.groesseText('viel'), '');
}

/* ---------- Bewertung ---------- */
{
  const hersteller = { adresse: 'https://www.bosch-home.de/handbuch/wan28.pdf', typ: 'application/pdf' };
  const sammler = { adresse: 'https://www.manualslib.com/manual/123/Bosch.html', typ: 'text/html' };
  const fremd = { adresse: 'https://irgendwo.de/a.html', typ: 'text/html' };

  p('Hersteller schlaegt Sammler',
    H.bewerte(hersteller, 'Bosch') > H.bewerte(sammler, 'Bosch'), true);
  p('Sammler schlaegt Unbekanntes trotzdem nicht',
    H.bewerte(sammler, 'Bosch') < H.bewerte(fremd, 'Bosch'), true);
  p('PDF schlaegt Seite bei gleicher Domain',
    H.bewerte({ adresse: 'https://x.de/a.pdf', typ: 'application/pdf' }, '') >
    H.bewerte({ adresse: 'https://x.de/a.html', typ: 'text/html' }, ''), true);
  p('Marke mit Bindestrich findet sich wieder',
    H.bewerte({ adresse: 'https://www.bosch-home.de/x', typ: '' }, 'Bosch') >= 100, true);
  /* Eine zu kurze Marke darf nicht alles treffen: "LG" käme sonst
     in jeder zweiten Domain vor. */
  p('zu kurze Marke zaehlt nicht',
    H.bewerte({ adresse: 'https://blog.de/x', typ: '' }, 'LG') < 100, true);
}

/* ---------- Ordnen ---------- */
{
  const funde = [
    { ok: true, adresse: 'https://www.manualslib.com/a.html', typ: 'text/html' },
    { ok: true, adresse: 'https://www.bosch-home.de/h/wan.pdf', typ: 'application/pdf' },
    { ok: false, adresse: 'https://tot.de/x.pdf', typ: '', grund: 'nicht erreichbar' },
    { ok: true, adresse: 'https://www.bosch-home.de/h/wan.pdf?v=2', typ: 'application/pdf' }
  ];
  const g = H.ordne(funde, 'Bosch');
  p('Hersteller zuerst', H.domain(g[0].adresse), 'bosch-home.de');
  /* Was nicht antwortet, ist für den, der gleich klickt, kein Fund. */
  p('Totes faellt weg', g.some(x => x.adresse.indexOf('tot.de') !== -1), false);
  p('derselbe Weg zaehlt einmal', g.length, 2);
  p('hoechstens drei', H.ordne(funde.concat(funde, funde), 'Bosch').length, 2);
  p('Anzahl einstellbar', H.ordne(funde, 'Bosch', 1).length, 1);
  p('ohne Funde leer', H.ordne([], 'Bosch'), []);
  p('ohne alles leer', H.ordne(null, ''), []);
}

/* ---------- Die Zeile, die der Mensch liest ---------- */
{
  p('PDF mit Groesse',
    H.beschreibe({ adresse: 'https://www.bosch-home.de/a.pdf', typ: 'application/pdf', bytes: 2411008 }),
    'bosch-home.de · PDF · 2,3 MB');
  p('Seite ohne Groesse',
    H.beschreibe({ adresse: 'https://dell.com/a', typ: 'text/html', bytes: 44000 }),
    'dell.com · Seite');
  p('unbekannt bleibt die Domain',
    H.beschreibe({ adresse: 'https://x.de/a', typ: '' }), 'x.de');
}

/* ---------- Getippte Adressen aus dem Text nehmen ---------- */

/* Der Auftrag sagt dem Modell, es solle keine Adressen schreiben.
   Ein Auftrag ist keine Garantie, und eine getippte Adresse neben
   geprüften Funden lädt zum Abschreiben ein. */
{
  p('erfundene Adresse verschwindet',
    H.textOhneAdressen('Die Anleitung liegt bei Bosch. Siehe https://erfunden.example/x.pdf'),
    'Die Anleitung liegt bei Bosch.');
  p('auch ohne Schema',
    H.textOhneAdressen('Zu finden unter www.erfunden.example/x.'),
    'Zu finden unter');
  p('normaler Satz bleibt',
    H.textOhneAdressen('Das Gerät ist eine Waschmaschine von Bosch.'),
    'Das Gerät ist eine Waschmaschine von Bosch.');
  p('nur ein Link wird leer', H.textOhneAdressen('https://nur.ein.link/x'), '');
  p('leer bleibt leer', H.textOhneAdressen(''), '');
  p('nichts bleibt nichts', H.textOhneAdressen(null), '');
  p('mehrere Adressen',
    H.textOhneAdressen('A https://a.de/1 und B https://b.de/2 Ende'),
    'A und B Ende');
}

console.log(ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
process.exit(fehler ? 1 : 0);
