'use strict';

/**
 * Simulation der KI-Hilfe: Anliegen eintippen, Rat holen.
 *
 * Gespielt wird der ganze Weg - Sicherheitsgatter, Zusammenbau der
 * Anfrage, Prüfung im Server, Antwort zurück in die Seite - mit
 * einem erfundenen Modell. Keine Leitung, kein Konto, kein Geld,
 * und trotzdem fällt auf, wenn eine der Stellen nicht passt.
 */

const path = require('path');
const SH = require(path.join(__dirname, '..', 'public', 'js', 'selbsthilfe.js'));
const KI = require(path.join(__dirname, '..', 'ki.js'));

let ok = 0, fehler = 0;
const p = (n, i, s) => {
  if (JSON.stringify(i) === JSON.stringify(s)) ok++;
  else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(i) +
    '\n  soll: ' + JSON.stringify(s)); }
};

/** Ein Blatt Anleitung als data:-URL, wie es die Seite schickt. */
const SEITE = 'data:image/jpeg;base64,' + Buffer.from('seite').toString('base64');
const PDF = 'data:application/pdf;base64,' + Buffer.from('%PDF-').toString('base64');

/** Baut die Anfrage so, wie die Geraeteakte sie baut. */
function anfrageBauen(kategorie, symptom, seiten) {
  const urteil = SH.bewerteAnliegen(kategorie, symptom);
  if (!urteil.darfModellFragen) return { urteil, body: null };
  const auftrag = SH.selbsthilfePrompt(urteil, 'BEKO BBSM12340X') +
    '\n\nAnliegen: ' + symptom;
  const inhalt = [{ type: 'text', text: auftrag }]
    .concat((seiten || []).map((u) => ({ type: 'image_url', image_url: { url: u } })));
  return { urteil, body: { zweck: 'hilfe', messages: [{ role: 'user', content: inhalt }] } };
}

{
  /* Der gewoehnliche Fall: Haushaltsgeraet, harmloses Symptom, eine
     Seite Anleitung dabei. */
  const { urteil, body } = anfrageBauen('haushaltsgeraet',
    'Backofen heizt nicht mehr, Display zeigt E18', [SEITE]);
  p('Selbsthilfe erlaubt', urteil.darfModellFragen, true);
  /* Haushaltsgeraet ist "eingeschraenkt": beraten ja, Gehaeuse
     oeffnen nein. Genau dafuer ist die Stufe da. */
  p('Stufe', urteil.stufe, 'eingeschraenkt');

  const geprueft = KI.pruefeKoerper
    ? KI.pruefeKoerper(JSON.stringify(body))
    : { ok: true, body };
  p('der Server nimmt es an', geprueft.ok, true);
  p('das Anliegen steht drin',
    /E18/.test(body.messages[0].content[0].text), true);
  p('die Regeln stehen davor',
    /Keine Arbeiten an Gas/.test(body.messages[0].content[0].text), true);
  p('und die Seite haengt dran', body.messages[0].content[1].type, 'image_url');
}

{
  /* Gasheizung: gesperrt. Hier darf gar nichts gefragt werden -
     und zwar bevor eine Leitung angefasst wird. */
  const { urteil, body } = anfrageBauen('heizung_gas', 'Heizung wird nicht warm');
  p('gesperrt', urteil.stufe, 'gesperrt');
  p('kein Modell', urteil.darfModellFragen, false);
  p('also keine Anfrage', body, null);
  p('und ein Fachbetrieb steht dabei', !!urteil.fachbetrieb, true);
}

{
  /* Notfall schlaegt alles: Auch bei einer Kategorie, die sonst
     frei waere, wird nicht gefragt, sondern gehandelt. */
  const urteil = SH.bewerteAnliegen('haushaltsgeraet', 'Es riecht nach Gas in der Kueche');
  p('Notfall erkannt', !!urteil.notfall, true);
  p('kein Modell im Notfall', urteil.darfModellFragen, false);
  p('mit Handlungsanweisung', urteil.notfall.schritte.length > 2, true);
}

{
  /* Ohne Anleitung: Die Anfrage geht trotzdem - dann sucht das
     Modell im Netz. */
  const { body } = anfrageBauen('elektronik', 'Fernseher startet immer wieder neu');
  p('nur Text', body.messages[0].content.length, 1);
  const geprueft = KI.pruefeKoerper(JSON.stringify(body));
  p('angenommen', geprueft.ok, true);
}

{
  /* Ein PDF ist erlaubt. Seit dem 27.12.2026 auch sechs Seiten:
     Eine Buchseite wird auf einem Handyfoto nicht lesbar, also
     fotografiert man sie in Teilen - bei drei fiel die vierte
     Aufnahme wortlos heraus, und ausgerechnet am Ende eines
     Handbuchs steht die Stoerungstabelle. */
  const mitPdf = anfrageBauen('haushaltsgeraet', 'Pumpe laeuft nicht ab', [PDF]).body;
  p('PDF angenommen', KI.pruefeKoerper(JSON.stringify(mitPdf)).ok, true);

  const sechs = anfrageBauen('haushaltsgeraet', 'Pumpe laeuft nicht ab',
    [SEITE, SEITE, SEITE, SEITE, SEITE, SEITE]).body;
  p('sechs Seiten angenommen', KI.pruefeKoerper(JSON.stringify(sechs)).ok, true);

  /* Irgendwo ist Schluss: Mehr Bilder sind auch fuer das Modell
     eher Last als Hilfe. */
  const zuViel = anfrageBauen('haushaltsgeraet', 'Pumpe laeuft nicht ab',
    [SEITE, SEITE, SEITE, SEITE, SEITE, SEITE, SEITE]).body;
  const r = KI.pruefeKoerper(JSON.stringify(zuViel));
  p('sieben Seiten abgelehnt', r.ok, false);
  p('mit Begruendung', /Seiten/.test(r.fehler), true);
}

{
  /* Ein Format, das nirgends gelesen wird, kommt auch hier nicht
     durch. Der zweite Weg herein darf nicht laxer sein als der
     erste - sonst waere er die Luecke. */
  const boese = anfrageBauen('haushaltsgeraet', 'Geraet piept',
    ['data:application/x-msdownload;base64,QQ==']).body;
  const r = KI.pruefeKoerper(JSON.stringify(boese));
  p('fremdes Format abgelehnt', r.ok, false);
  p('Statuscode', r.status, 415);

  const ohneDatenUrl = anfrageBauen('haushaltsgeraet', 'Geraet piept',
    ['https://example.invalid/handbuch.pdf']).body;
  p('Verweis nach draussen abgelehnt', KI.pruefeKoerper(JSON.stringify(ohneDatenUrl)).ok, false);
}

{
  /* Die Handbuchsuche darf weiterhin keine Datei mitschicken -
     dass "hilfe" es darf, lockert sie nicht mit. */
  const r = KI.pruefeKoerper({ zweck: 'handbuch', messages: [{ role: 'user',
    content: [{ type: 'text', text: 'Suche' },
              { type: 'image_url', image_url: { url: SEITE } }] }] });
  p('handbuch bleibt ohne Datei', r.ok, false);
}

{
  /* Und das ganze Spiel einmal durch, mit erfundenem Modell. */
  const antworten = [];
  const modell = (koerper) => {
    const geprueft = KI.pruefeKoerper(JSON.stringify(koerper));
    if (!geprueft.ok) return { ok: false, daten: { fehler: geprueft.fehler } };
    const text = koerper.messages[0].content[0].text;
    const mitSeite = koerper.messages[0].content.length > 1;
    antworten.push(mitSeite);
    return { ok: true, daten: { text: mitSeite
      ? 'Laut Anleitung steht E18 fuer den Temperaturfuehler.\n\nZieh den Stecker fuer eine Minute.'
      : 'Dazu finde ich im Netz: Haeufig hilft ein Neustart.' } };
  };

  const mit = modell(anfrageBauen('haushaltsgeraet', 'Fehlercode E18', [SEITE]).body);
  p('mit Anleitung geantwortet', /Anleitung/.test(mit.daten.text), true);
  p('zwei Absaetze', mit.daten.text.split(/\n{2,}/).length, 2);

  const ohne = modell(anfrageBauen('haushaltsgeraet', 'Fehlercode E18').body);
  p('ohne Anleitung aus dem Netz', /Netz/.test(ohne.daten.text), true);
  p('einmal mit, einmal ohne Seite', antworten, [true, false]);
}

console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
process.exit(fehler ? 1 : 0);
