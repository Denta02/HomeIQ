const B = require('../public/js/belegleser.js');
let ok = 0, fehler = 0;
function p(n, ist, soll) {
  const g = JSON.stringify(ist) === JSON.stringify(soll);
  if (g) ok++; else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(ist) + '\n  soll: ' + JSON.stringify(soll)); }
}

/* ---------- Preise ---------- */

p('deutsch mit Tausenderpunkt', B.preisCent('1.899,00 €'), 189900);
p('deutsch ohne Tausender', B.preisCent('89,99 €'), 8999);
p('englisch', B.preisCent('$1,899.00'), 189900);
p('ohne Nachkommastellen', B.preisCent('1899'), 189900);
p('Tausenderpunkt ohne Komma', B.preisCent('1.899'), 189900);
p('mit EUR dahinter', B.preisCent('1899,00 EUR'), 189900);
p('mit geschuetztem Leerzeichen', B.preisCent('1 899,00 €'), 189900);
p('negativ (Gutschrift)', B.preisCent('-19,99 €'), -1999);
p('null bleibt null', B.preisCent(null), null);
p('leer bleibt null', B.preisCent(''), null);
p('Text ohne Zahl', B.preisCent('kostenlos'), null);
p('Null Euro', B.preisCent('0,00'), 0);

/* Was nicht nur eine Zahl ist, wird abgelehnt. Alle anderen Zeichen
   wegzuwerfen wäre bequem und falsch: aus den Ziffern im Fremdtext
   entstünde ein Betrag, der im Formular aussieht wie gelesen. */
p('Text um die Zahl herum wird abgelehnt', B.preisCent('ca. 1.899,00 EUR (UVP 2.199,00)'), null);
p('eingeschmuggelter Text wird abgelehnt',
  B.preisCent('<img src=x onerror="a=1"> 1.899,00'), null);
p('zwei Betraege werden abgelehnt', B.preisCent('1.899,00 / 2.199,00'), null);
p('Zahl mit Einheit wird abgelehnt', B.preisCent('1899 Stück'), null);
p('englische Tausendertrennung geht', B.preisCent('1,234,567'), 123456700);
p('grosser Betrag geht', B.preisCent('12.345.678,90'), 1234567890);

/* Eine Nachkommastelle ist zweideutig: 1,9 könnte 1,90 oder 19 sein,
   je nachdem ob da ein Komma oder ein abgeschnittener Punkt steht. */
p('eine Nachkommastelle wird verweigert', B.preisCent('1,9'), null);
p('vier Nachkommastellen verweigert', B.preisCent('1,9999'), null);

/* ---------- Daten ---------- */

p('deutsches Datum', B.isoDatum('15.08.2026'), '2026-08-15');
p('deutsch mit Leerzeichen', B.isoDatum('15. 08. 2026'), '2026-08-15');
p('ISO bleibt ISO', B.isoDatum('2026-08-15'), '2026-08-15');
p('zweistelliges Jahr', B.isoDatum('15.08.26'), '2026-08-15');
p('ausgeschriebener Monat', B.isoDatum('15. August 2026'), '2026-08-15');
p('Monat abgekuerzt', B.isoDatum('3. Okt. 2027'), '2027-10-03');
p('im Satz', B.isoDatum('Rechnungsdatum: 15.08.2026, Seite 1'), '2026-08-15');
p('null bleibt null', B.isoDatum(null), null);
p('Unsinn bleibt null', B.isoDatum('demnächst'), null);

/* Unmögliche Daten sind ein Lesefehler, kein Datum. */
p('31. Februar verweigert', B.isoDatum('31.02.2026'), null);
p('29. Februar im Schaltjahr', B.isoDatum('29.02.2028'), '2028-02-29');
p('29. Februar sonst verweigert', B.isoDatum('29.02.2027'), null);
p('Monat 13 verweigert', B.isoDatum('01.13.2026'), null);

/* Schrägstriche: entscheidbar, sobald eine Zahl kein Monat sein kann. */
p('15/08 ist der 15. August', B.isoDatum('15/08/2026'), '2026-08-15');
p('08/15 ist auch der 15. August', B.isoDatum('08/15/2026'), '2026-08-15');
p('06/12 bleibt offen', B.isoDatum('06/12/2026'), null);
p('06/12 ist mehrdeutig', B.mehrdeutig('06/12/2026'), true);
p('15/08 ist eindeutig', B.mehrdeutig('15/08/2026'), false);
p('Punkte sind deutsch und eindeutig', B.mehrdeutig('06.12.2026'), false);
p('ISO ist eindeutig', B.mehrdeutig('2026-12-06'), false);

/* Was der Parser nicht entscheiden kann, entscheidet das Modell –
   aber nur, wenn die Zahlen wirklich auf dem Beleg stehen. */
p('Deutung vom Modell wird genommen',
  B.datumAus('06/12/2026', '2026-12-06'), { wert: '2026-12-06', gedeutet: true });
p('und als Deutung gekennzeichnet',
  B.datumAus('06/12/2026', '2026-12-06').gedeutet, true);
p('eindeutiger Text braucht das Modell nicht',
  B.datumAus('06.12.2026', '2026-06-12'), { wert: '2026-12-06', gedeutet: false });
p('erfundenes Datum wird verworfen',
  B.datumAus('06/12/2026', '2025-01-30'), { wert: '', gedeutet: false });
p('ohne beides nichts', B.datumAus('', ''), { wert: '', gedeutet: false });
p('nur Modell, kein Text', B.datumAus('', '2026-12-06'),
  { wert: '2026-12-06', gedeutet: true });

p('deutsches Datum lesbar', B.deutschesDatum('2026-12-06'), '6. Dezember 2026');
p('Unsinn bleibt stehen', B.deutschesDatum('quatsch'), 'quatsch');

/* ---------- JSON aus der Antwort schneiden ---------- */

p('reines JSON', B.jsonAusText('{"a":1}'), { a: 1 });
p('in einem Codeblock', B.jsonAusText('```json\n{"a":1}\n```'), { a: 1 });
p('mit Text davor', B.jsonAusText('Hier das Ergebnis:\n{"a":1}'), { a: 1 });
p('kaputt liefert null', B.jsonAusText('{"a":'), null);
p('leer liefert null', B.jsonAusText(''), null);
p('null liefert null', B.jsonAusText(null), null);

/* ---------- Eine vollständige Antwort ---------- */

const antwort = JSON.stringify({
  positionen: [{
    bezeichnung: 'Waschmaschine WAU28T40',
    hersteller: 'Bosch', modell: 'WAU28T40/09',
    kategorie: 'haushaltsgeraet', preisText: '1.899,00 €', menge: 1,
    nummern: [{ art: 'e_nr', wert: 'WAU28T40/09' }, { art: 'fd', wert: '9905' }]
  }],
  verkaeufer: 'Media Markt Filiale Nord',
  kaufdatumText: '15.08.2026',
  lieferdatumText: '22.08.2026',
  gesamtText: '1.899,00 €',
  kaufart: 'neu',
  garantieMonate: 24,
  garantieText: '2 Jahre Herstellergarantie',
  unsicher: []
});

const g = B.deuteAntwort(antwort);
p('gelesen', g.ok, true);
p('eine Position', g.positionen.length, 1);
p('Preis in Cent', g.positionen[0].preisCent, 189900);
p('Hersteller', g.positionen[0].hersteller, 'Bosch');
p('Kategorie uebernommen', g.positionen[0].kategorie, 'haushaltsgeraet');
p('Nummern uebernommen', g.positionen[0].nummern.length, 2);
p('Verkaeufer', g.verkaeufer, 'Media Markt Filiale Nord');
/* Übergabe ist das Lieferdatum, der Vertrag das Rechnungsdatum. */
p('Uebergabe ist die Lieferung', g.kaufdatum, '2026-08-22');
p('Vertrag ist die Rechnung', g.vertragsDatum, '2026-08-15');
p('Garantie in Monaten', g.garantieMonate, 24);
p('nichts unsicher', g.unsicher, []);

/* ---------- Welches Datum wohin ---------- */

/* Übergabe ist die Lieferung, Vertragsschluss die Bestellung. Das
   Belegdatum springt ein, wo eines von beiden fehlt. */
{
  const voll = B.deuteAntwort(JSON.stringify({
    positionen: [{ bezeichnung: 'G' }],
    bestelldatumText: '01.12.2026', kaufdatumText: '02.12.2026',
    lieferdatumText: '10.12.2026' }));
  p('Uebergabe ist die Lieferung', voll.kaufdatum, '2026-12-10');
  p('Vertrag ist die Bestellung', voll.vertragsDatum, '2026-12-01');

  const ohneLieferung = B.deuteAntwort(JSON.stringify({
    positionen: [{ bezeichnung: 'G' }],
    bestelldatumText: '01.12.2026', kaufdatumText: '02.12.2026' }));
  p('ohne Lieferung springt der Beleg ein', ohneLieferung.kaufdatum, '2026-12-02');
  p('Vertrag bleibt die Bestellung', ohneLieferung.vertragsDatum, '2026-12-01');

  const nurBeleg = B.deuteAntwort(JSON.stringify({
    positionen: [{ bezeichnung: 'G' }], kaufdatumText: '02.12.2026' }));
  p('ein Datum fuellt die Uebergabe', nurBeleg.kaufdatum, '2026-12-02');
  /* Beide Felder, nicht nur eines: Ein leeres Feld sieht aus wie
     etwas, das nicht erkannt wurde, und ohne Vertragsdatum fehlt
     die Grundlage fuer die Verlaengerung nach 475e Abs. 5 BGB. */
  p('und auch den Vertrag', nurBeleg.vertragsDatum, '2026-12-02');

  /* Steht nur ein Bestelldatum da – ein Kassenbeleg vom Abholer,
     eine Bestellbestätigung –, springt es als Übergabe ein. Gar
     kein Datum wäre schlechter: Dann läuft keine Frist, und das
     Gerät steht ohne Gewährleistung da. Woher es kommt, wird
     gesagt. */
  const nurBestellung = B.deuteAntwort(JSON.stringify({
    positionen: [{ bezeichnung: 'G' }], bestelldatumText: '27.10.2026' }));
  p('Bestelldatum wird zur Uebergabe', nurBestellung.kaufdatum, '2026-10-27');
  p('und steht auch im Vertrag', nurBestellung.vertragsDatum, '2026-10-27');
  p('mit Hinweis', nurBestellung.unsicher.length, 1);
  p('der die Herkunft nennt',
    nurBestellung.unsicher[0].indexOf('Bestelldatum') !== -1, true);
  p('und die Folge', nurBestellung.unsicher[0].indexOf('später') !== -1, true);

  /* Nur wenn sonst nichts da ist: Liegt ein Beleg- oder Lieferdatum
     vor, bleibt das Bestelldatum der Vertragsschluss. */
  const mitBeleg = B.deuteAntwort(JSON.stringify({
    positionen: [{ bezeichnung: 'G' }],
    bestelldatumText: '01.12.2026', kaufdatumText: '02.12.2026' }));
  p('Belegdatum geht vor', mitBeleg.kaufdatum, '2026-12-02');
  p('Bestellung bleibt der Vertrag', mitBeleg.vertragsDatum, '2026-12-01');
  p('und kein Hinweis', mitBeleg.unsicher.length, 0);

  /* Genau der Beleg aus der Praxis: drei gleiche Daten mit
     Schrägstrichen, davon eines ein Zahlungsdatum, das gar nicht
     erst geschickt werden soll. */
  const echt = B.deuteAntwort(JSON.stringify({
    positionen: [{ bezeichnung: 'G' }],
    kaufdatumText: '06/12/2026', kaufdatumIso: '2026-12-06',
    bestelldatumText: '06/12/2026', bestelldatumIso: '2026-12-06' }));
  p('Uebergabe gefuellt', echt.kaufdatum, '2026-12-06');
  p('Vertrag am selben Tag steht trotzdem da', echt.vertragsDatum, echt.kaufdatum);
  p('Deutung genau einmal gemeldet', echt.unsicher.length, 1);
  p('Hinweis nennt die Lesart',
    echt.unsicher[0].indexOf('6. Dezember 2026') !== -1, true);
}

/* Die Tabelle in docs/felder.md ist der verbindliche Teil. Benennt
   jemand ein Feld um, soll die Doku nicht stillschweigend veralten. */
{
  const fs = require('fs');
  const path = require('path');
  const doku = fs.readFileSync(
    path.join(__dirname, '..', 'docs', 'felder.md'), 'utf8');
  ['kaufdatum', 'bestelldatum', 'lieferdatum', 'Übergabe', 'Vertragsschluss',
    'Zahlungsdatum'].forEach(function (feld) {
    p('Doku nennt ' + feld, doku.indexOf(feld) !== -1, true);
  });
}

/* Der Auftrag muss sagen, welches Datum wohin gehoert – sonst
   landet das Zahlungsdatum als Kaufdatum im Formular. */
{
  const pr = B.prompt('');
  p('Prompt nennt Bestelldatum', pr.indexOf('bestelldatumText') !== -1, true);
  p('Prompt nennt Lieferdatum', pr.indexOf('lieferdatumText') !== -1, true);
  p('Prompt schliesst Zahlungsdatum aus', pr.indexOf('Zahlungsdatum') !== -1, true);
  p('Prompt verlangt ein Iso-Feld', pr.indexOf('YYYY-MM-DD') !== -1, true);
  p('Prompt erklaert die Reihenfolge', pr.indexOf('06/12/2026') !== -1, true);
}

/* Gleiches Datum: beide Felder werden gefuellt. Ein leeres Feld
   sieht aus wie etwas, das nicht erkannt wurde. */
const gleich = B.deuteAntwort(JSON.stringify({
  positionen: [{ bezeichnung: 'Toaster' }],
  kaufdatumText: '01.03.2026', lieferdatumText: '01.03.2026'
}));
p('gleiches Datum in beiden Feldern', gleich.vertragsDatum, '2026-03-01');

/* Kein Feld bleibt leer, sobald der Beleg ueberhaupt ein Datum
   hergibt - egal welches der drei es ist. */
['kaufdatumText', 'lieferdatumText', 'bestelldatumText'].forEach(function (feld) {
  const eins = {};
  eins.positionen = [{ bezeichnung: 'Toaster' }];
  eins[feld] = '04.05.2026';
  const r = B.deuteAntwort(JSON.stringify(eins));
  p('nur ' + feld + ': Uebergabe gefuellt', r.kaufdatum, '2026-05-04');
  p('nur ' + feld + ': Vertrag gefuellt', r.vertragsDatum, '2026-05-04');
});

/* Zwei verschiedene Daten bleiben zwei verschiedene. */
{
  const zwei = B.deuteAntwort(JSON.stringify({
    positionen: [{ bezeichnung: 'Toaster' }],
    bestelldatumText: '01.03.2026', lieferdatumText: '05.03.2026'
  }));
  p('Vertrag ist die Bestellung', zwei.vertragsDatum, '2026-03-01');
  p('Uebergabe ist die Lieferung', zwei.kaufdatum, '2026-03-05');
}
p('Uebergabe gesetzt', gleich.kaufdatum, '2026-03-01');

/* ---------- Was schiefgehen darf ---------- */

p('kein JSON wird gemeldet', B.deuteAntwort('ich kann das nicht lesen').ok, false);
p('kein JSON ohne Positionen', B.deuteAntwort('nope').positionen, []);
p('leeres Objekt ist gueltig', B.deuteAntwort('{}').ok, true);
p('leeres Objekt ohne Positionen', B.deuteAntwort('{}').positionen.length, 0);

/* Ein Preistext, der sich nicht rechnen lässt, wird gemeldet. */
const unklar = B.deuteAntwort(JSON.stringify({
  positionen: [{ bezeichnung: 'Gerät', preisText: 'ca. 1,9' }]
}));
p('unlesbarer Preis bleibt leer', unklar.positionen[0].preisCent, null);
p('unlesbarer Preis wird gemeldet',
  unklar.unsicher.some(x => x.indexOf('1,9') !== -1), true);

/* Erfundene Kategorien und Kaufarten werden verworfen. */
const quatsch = B.deuteAntwort(JSON.stringify({
  positionen: [{ bezeichnung: 'X', kategorie: 'raumschiff' }],
  kaufart: 'geschenkt'
}));
p('unbekannte Kategorie verworfen', quatsch.positionen[0].kategorie, '');
p('unbekannte Kaufart verworfen', quatsch.kaufart, '');

/* Positionen ohne jede Bezeichnung sind Zeilen wie "Versand". */
p('leere Position faellt raus',
  B.deuteAntwort(JSON.stringify({ positionen: [{ preisText: '4,99' }] })).positionen.length, 0);

/* Nummern ohne Wert sind nichts wert. */
p('leere Nummer faellt raus',
  B.deuteAntwort(JSON.stringify({ positionen: [
    { bezeichnung: 'X', nummern: [{ art: 'seriennummer', wert: '' }] }] }))
    .positionen[0].nummern.length, 0);

/* Unsinnige Garantiedauern */
p('negative Garantie verworfen',
  B.deuteAntwort(JSON.stringify({ positionen: [], garantieMonate: -5 })).garantieMonate, null);
p('Garantie gedeckelt',
  B.deuteAntwort(JSON.stringify({ positionen: [], garantieMonate: 99999 })).garantieMonate, 600);

/* ---------- In die Formularfelder ---------- */

const f = B.nachFormular(g, 0);
p('Name gesetzt', f.ge_name, 'Waschmaschine WAU28T40');
p('Preis als deutsches Feld', f.ge_preis, '1899,00');
p('Uebergabe gesetzt', f.ge_kaufdatum, '2026-08-22');
p('Kaufart gesetzt', f.ge_kaufart, 'neu');
p('Nummern mitgegeben', f.nummern.length, 2);

/* Ohne Bezeichnung wird der Name aus Hersteller und Modell gebaut. */
const ohneNamen = B.deuteAntwort(JSON.stringify({
  positionen: [{ hersteller: 'Dell', modell: 'XPS 15 9530' }] }));
p('Name aus Hersteller und Modell',
  B.nachFormular(ohneNamen, 0).ge_name, 'Dell XPS 15 9530');

/* Ein Gerät, kein Einzelpreis: der Endbetrag ist sein Preis. */
const einzeln = B.deuteAntwort(JSON.stringify({
  positionen: [{ bezeichnung: 'Spülmaschine' }], gesamtText: '649,00 €' }));
p('Endbetrag gilt bei einem Geraet', B.nachFormular(einzeln, 0).ge_preis, '649,00');

/* Bei mehreren Geräten wäre das falsch. */
const mehrere = B.deuteAntwort(JSON.stringify({
  positionen: [{ bezeichnung: 'Spülmaschine' }, { bezeichnung: 'Trockner' }],
  gesamtText: '1.298,00 €' }));
p('Endbetrag gilt nicht bei mehreren', B.nachFormular(mehrere, 0).ge_preis, '');
p('zwei Positionen angeboten', mehrere.positionen.length, 2);
p('zweite waehlbar', B.nachFormular(mehrere, 1).ge_name, 'Trockner');
p('Index daneben stuerzt nicht', B.nachFormular(mehrere, 99).ge_name, '');
p('ohne Ergebnis leer', B.nachFormular(null, 0), {});

/* ---------- Grenzen gegen aufgeblaehte Antworten ---------- */

/* Eine Antwort mit riesigen Feldern ist kein Angriff auf die Seite,
   wuerde aber den lokalen Speicher zumuellen. */
const riesig = B.deuteAntwort(JSON.stringify({
  positionen: [{ bezeichnung: 'x'.repeat(5000), hersteller: 'y'.repeat(5000),
                 nummern: Array.from({length: 50}, (_, i) => ({ art: 'n', wert: 'w' + i })) }],
  verkaeufer: 'z'.repeat(5000),
  unsicher: Array.from({length: 100}, (_, i) => 'u' + i)
}));
p('Feld gekuerzt', riesig.positionen[0].bezeichnung.length, B.MAX_FELD);
p('Verkaeufer gekuerzt', riesig.verkaeufer.length, B.MAX_FELD);
p('Nummern begrenzt', riesig.positionen[0].nummern.length, 12);
p('Unsicher-Liste begrenzt', riesig.unsicher.length <= 20, true);
p('viele Positionen begrenzt',
  B.deuteAntwort(JSON.stringify({ positionen:
    Array.from({length: 200}, (_, i) => ({ bezeichnung: 'G' + i })) })).positionen.length, 40);

/* Was in den Feldern steht, bleibt Text – maskiert wird beim
   Anzeigen, nicht beim Lesen. Hier wird nur geprueft, dass der Wert
   unveraendert durchkommt und nicht etwa teilweise verschwindet. */
const spitz = B.deuteAntwort(JSON.stringify({
  positionen: [{ bezeichnung: '<img src=x onerror="a=1">Waschmaschine' }] }));
p('spitze Klammern bleiben Text',
  spitz.positionen[0].bezeichnung.indexOf('<img src=x') , 0);
p('Preis daneben bleibt leer', spitz.positionen[0].preisCent, null);

/* ---------- Dateitypen ---------- */

p('JPEG erlaubt', B.istUnterstuetzt('image/jpeg'), true);
p('PDF erlaubt', B.istUnterstuetzt('application/pdf'), true);
p('Gross geschrieben erlaubt', B.istUnterstuetzt('IMAGE/PNG'), true);
p('Word nicht erlaubt', B.istUnterstuetzt('application/msword'), false);
p('leer nicht erlaubt', B.istUnterstuetzt(''), false);

/* ---------- Der Auftrag ans Modell ---------- */

const pr = B.prompt('');
p('Prompt fordert JSON', pr.indexOf('ausschließlich mit JSON') !== -1, true);
p('Prompt verbietet Rechnen', pr.indexOf('Rechne nicht') !== -1, true);
p('Prompt verbietet Erfinden', pr.indexOf('Erfinde nichts') !== -1, true);
p('Prompt trennt Garantie von Gewährleistung',
  pr.indexOf('gesetzliche Gewährleistung ist keine Garantie') !== -1, true);
p('Prompt zaehlt die Kategorien auf', pr.indexOf('haushaltsgeraet') !== -1, true);
p('Herstellerbaustein wird angehaengt',
  B.prompt('Nimm die E-Nr.').indexOf('Nimm die E-Nr.') !== -1, true);

const a = B.anfrage('data:image/jpeg;base64,AAAA', '');
p('Anfrage nennt den Zweck', a.zweck, 'rechnung');
p('Anfrage ohne Zufall', a.temperature, 0);
p('Anfrage traegt das Bild',
  a.messages[1].content[1].image_url.url, 'data:image/jpeg;base64,AAAA');

/* ---------- Bericht ---------- */

const b = B.bericht(g, f);
p('Gefundenes benannt', b.gefunden.indexOf('Hersteller') !== -1, true);
p('Offenes benannt', b.offen.length >= 0, true);
p('ohne Ergebnis leerer Bericht', B.bericht(null, {}).gefunden, []);

/* ---------- Versandkauf ohne Lieferdatum ---------- */
/* Die Thalia-Rechnung vom 16.12.2026: Das einzige Datum darauf
   ist das Rechnungsdatum, und die Zeile "Liefer- und
   Leistungsdatum gleich Rechnungsdatum" ist eine Pflichtangabe
   aus dem Steuerrecht, kein Lieferdatum. Das Paket kam Tage
   spaeter. Die Uebergabe bleibt auf dem Belegdatum stehen - ohne
   Datum laeuft gar keine Frist -, aber gesagt werden muss es. */
{
  const v = B.deuteAntwort(JSON.stringify({
    positionen: [{ bezeichnung: 'Braun IRT 6520', preisText: '42,49 EUR', menge: 1 }],
    verkaeufer: 'Thalia Bücher GmbH',
    kaufdatumText: '16.12.2026', kaufdatumIso: '2026-12-16',
    lieferdatumText: null, bestelldatumText: null,
    versand: true, unsicher: []
  }));
  p('Uebergabe aus dem Belegdatum', v.kaufdatum, '2026-12-16');
  p('Versandhinweis steht da',
    v.unsicher.some((x) => /Versandkauf/.test(x)), true);
  p('und nennt die Gewaehrleistung',
    v.unsicher.some((x) => /Gewährleistung/.test(x)), true);

  /* Im Laden gekauft: kein Hinweis, da ist der Belegtag der Tag. */
  const laden = B.deuteAntwort(JSON.stringify({
    positionen: [{ bezeichnung: 'Braun IRT 6520', preisText: '42,49 EUR', menge: 1 }],
    kaufdatumText: '16.12.2026', kaufdatumIso: '2026-12-16',
    versand: false, unsicher: []
  }));
  p('im Laden kein Hinweis',
    laden.unsicher.some((x) => /Versandkauf/.test(x)), false);

  /* Steht ein echtes Lieferdatum da, ist nichts offen. */
  const mitDatum = B.deuteAntwort(JSON.stringify({
    positionen: [{ bezeichnung: 'Braun IRT 6520', preisText: '42,49 EUR', menge: 1 }],
    kaufdatumText: '16.12.2026', kaufdatumIso: '2026-12-16',
    lieferdatumText: '18.12.2026', lieferdatumIso: '2026-12-18',
    versand: true, unsicher: []
  }));
  p('mit Lieferdatum kein Hinweis',
    mitDatum.unsicher.some((x) => /Versandkauf/.test(x)), false);
  p('und die Lieferung gilt', mitDatum.kaufdatum, '2026-12-18');
}

/* Die Regel gegen den Standardsatz steht im Prompt - ohne sie
   liest das Modell die Steuerzeile als Lieferdatum. */
{
  const t = B.prompt('');
  p('Prompt warnt vor der Steuerzeile',
    /Leistungsdatum gleich Rechnungsdatum/.test(t), true);
  p('und fragt nach Versand', /"versand"/.test(t), true);
}

/* ---------- Dazugekaufte Garantieverlängerung ---------- */
{
  const m = B.laufzeitMonate;
  p('Laufzeiten', ['3J', '3 Jahre', '36 Monate', '5-Jahres-Schutz', 'PGARANTIE 3J EINMALPR.', '24 Mon.'].map(m),
    [36, 36, 36, 60, 36, 24]);
  p('keine Laufzeit', ['', null, 'bis 50 EUR', '99 Jahre', '1234 Monate', '0J', 'KBL 10521 M', '8,3 J'].map(m),
    [null, null, null, null, null, null, null, null]);

  const zwei = { positionen: [{ bezeichnung: 'Mixer' }, {}, { bezeichnung: 'Toaster' }],
    garantieverlaengerungen: [
      { bezeichnung: 'PlusGarantie', fuerPosition: 3, laufzeitText: '3J', anbieter: 'Muster Versicherung', vertragsnummer: 'V-1' },
      { bezeichnung: 'Schutzbrief', fuerPosition: null, laufzeitText: '24 Monate' }, {}] };
  const g = B.deuteAntwort(JSON.stringify(zwei));
  p('leere fallen weg', g.verlaengerungen.length, 2);
  p('leerer Posten verschiebt nichts', g.verlaengerungen[0].position, 1);
  p('beim Mixer keine', B.verlaengerungenFuer(g, 0).length, 0);
  p('beim Toaster die richtige', B.verlaengerungenFuer(g, 1).map(v => v.bezeichnung), ['PlusGarantie']);
  const eins = B.deuteAntwort(JSON.stringify({ positionen: [{ bezeichnung: 'Mixer' }],
    garantieverlaengerungen: [{ bezeichnung: 'Schutzbrief', laufzeitText: '24 Monate' }] }));
  p('ein Gerät: auch ohne Angabe eindeutig', B.verlaengerungenFuer(eins, 0).length, 1);
  p('ohne Feld keine', B.deuteAntwort('{"positionen":[]}').verlaengerungen, []);

  const a = B.alsAnspruch(g.verlaengerungen[0], '2026-12-31', 'd1');
  p('wird ein Anspruch', [a.art, a.gegenueber, a.dauerMonate, a.grundlage, a.belegDokumentId],
    ['garantieverlaengerung', { rolle: 'garantiegeber', name: 'Muster Versicherung' }, 36, 'PlusGarantie, Vertrag V-1', 'd1']);
  p('ohne Laufzeit oder Datum nicht geraten',
    [B.alsAnspruch({ bezeichnung: 'x', monate: null }, '2026-12-31'), B.alsAnspruch(g.verlaengerungen[0], '')], [null, null]);
}

console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
process.exit(fehler ? 1 : 0);
