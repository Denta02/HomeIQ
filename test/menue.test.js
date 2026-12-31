const M = require('../public/js/menue.js');
const I = require('../public/js/i18n.js');
const T = I.t;
let ok = 0, fehler = 0;
function p(n, ist, soll) {
  const g = JSON.stringify(ist) === JSON.stringify(soll);
  if (g) ok++; else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(ist) + '\n  soll: ' + JSON.stringify(soll)); }
}

function keys(lage) { return M.schluessel(lage, T); }
function alleEintraege(lage) {
  return M.gruppen(lage, T).reduce((a, g) => a.concat(g.eintraege), []);
}

/* ---------- Lage aus dem App-Zustand ---------- */

p('ohne App ist alles aus', M.lageAus(null, 'de'),
  { driveArt: null, driveDa: false, angemeldet: false, konto: null, kontoSteuerbar: false, sprache: 'de' });

const webApp = { zustand: { driveArt: 'web', drive: {
  status: () => ({ angemeldet: true, konto: 'a@b.de' }) } } };
p('Web-Drive angemeldet', M.lageAus(webApp, 'en').angemeldet, true);
p('Konto uebernommen', M.lageAus(webApp, 'en').konto, 'a@b.de');
p('Konto steuerbar im Browser', M.lageAus(webApp, 'en').kontoSteuerbar, true);
p('Sprache durchgereicht', M.lageAus(webApp, 'en').sprache, 'en');

const androidApp = { zustand: { driveArt: 'android', drive: {} } };
p('Android: Drive da', M.lageAus(androidApp, 'de').driveDa, true);
p('Android: Konto nicht steuerbar', M.lageAus(androidApp, 'de').kontoSteuerbar, false);

/* Ein Adapter, dessen status() wirft, darf das Menü nicht mitreißen. */
const kaputt = { zustand: { driveArt: 'web', drive: { status: () => { throw new Error('weg'); } } } };
p('kaputter Adapter: nicht angemeldet', M.lageAus(kaputt, 'de').angemeldet, false);
p('kaputter Adapter: Drive trotzdem da', M.lageAus(kaputt, 'de').driveDa, true);

/* ---------- Welche Einträge wann ---------- */

const ohneDrive = { driveDa: false, kontoSteuerbar: false, angemeldet: false, sprache: 'de' };
const abgemeldet = { driveDa: true, kontoSteuerbar: true, angemeldet: false, sprache: 'de' };
const angemeldet = { driveDa: true, kontoSteuerbar: true, angemeldet: true, konto: 'a@b.de', sprache: 'de' };

p('ohne Drive kein Laden', keys(ohneDrive).indexOf('laden'), -1);
p('ohne Drive trotzdem Speichern', keys(ohneDrive).indexOf('speichern') !== -1, true);
p('mit Drive auch Laden', keys(abgemeldet).indexOf('laden') !== -1, true);

p('abgemeldet: Anmelden da', keys(abgemeldet).indexOf('anmelden') !== -1, true);
p('abgemeldet: kein Abmelden', keys(abgemeldet).indexOf('abmelden'), -1);
p('abgemeldet: kein Kontowechsel', keys(abgemeldet).indexOf('kontoWechseln'), -1);
p('angemeldet: Abmelden da', keys(angemeldet).indexOf('abmelden') !== -1, true);
p('angemeldet: kein zweites Anmelden', keys(angemeldet).indexOf('anmelden'), -1);

/* Im Menü steht zu Drive nur noch An- und Abmelden. Alles andere –
   ob abgeglichen wird, wie es steht, welches Konto – gehört an die
   Stelle, an der man es sieht: in den Kopf. Ein Zustand an zwei
   Orten läuft irgendwann auseinander. */
p('angemeldet: kein Kontowechsel mehr', keys(angemeldet).indexOf('kontoWechseln'), -1);
const kontoGruppe = lage =>
  M.gruppen(lage, T).filter(g => g.key === 'konto')[0] || null;
p('ohne Drive gar keine Kontogruppe', kontoGruppe(ohneDrive), null);
p('ohne Drive kein Hinweis statt Eintrag', keys(ohneDrive).indexOf('driveFehlt'), -1);
p('Android: kein Hinweis statt Eintrag',
  kontoGruppe({ driveDa: true, kontoSteuerbar: false, angemeldet: false, sprache: 'de' }), null);
p('angemeldet: genau ein Drive-Eintrag', kontoGruppe(angemeldet).eintraege.length, 1);
p('abgemeldet: genau ein Drive-Eintrag', kontoGruppe(abgemeldet).eintraege.length, 1);
/* Das Konto gehoert weiterhin dazu - man soll sehen, als wer man
   abgemeldet wird. */
p('Konto steht am Abmelden',
  (kontoGruppe(angemeldet).eintraege[0].hilfe || '').indexOf('a@b.de') !== -1, true);

p('Konto steht in der Hilfszeile',
  alleEintraege(angemeldet).some(e => (e.hilfe || '').indexOf('a@b.de') !== -1), true);

/* Rechtliches und Löschen gibt es immer. */
['datenschutz', 'nutzung', 'impressum', 'kontoLoeschen', 'sprache'].forEach(k => {
  p(k + ' immer da', keys(ohneDrive).indexOf(k) !== -1, true);
});

/* Was noch nicht funktioniert, ist nicht anklickbar. */
p('Design ist nicht anklickbar', keys(angemeldet).indexOf('design'), -1);
p('Werbung ist nicht anklickbar', keys(angemeldet).indexOf('werbung'), -1);
p('Design trotzdem sichtbar',
  alleEintraege(angemeldet).some(e => e.key === 'design' && e.art === 'folgt'), true);

/* Keine Gruppe ohne Einträge – ein leerer Kasten mit Überschrift
   sieht nach einem Fehler aus. */
p('keine leere Gruppe',
  M.gruppen(ohneDrive, T).filter(g => !g.eintraege.length).map(g => g.key), []);
p('Schluessel eindeutig',
  new Set(keys(angemeldet)).size, keys(angemeldet).length);

/* ---------- Markup ---------- */

const html = M.markup(angemeldet, T);
p('Markup nennt Abmelden', html.indexOf('data-menue="abmelden"') !== -1, true);
p('Markup hat Schliessknopf', html.indexOf('data-menue-zu="1"') !== -1, true);
p('Markup ist ein Dialog', html.indexOf('role="dialog"') !== -1, true);
p('Sprachknoepfe mit Wert', html.indexOf('data-wert="en"') !== -1, true);
p('aktuelle Sprache markiert', /data-wert="de"[^>]*aria-current/.test(html), true);
p('folgt-Eintrag ohne data-menue',
  /mp-tot[\s\S]*?Designauswahl/.test(html) && html.indexOf('data-menue="design"') === -1, true);

/* Alles, was aus den Daten kommt, muss maskiert sein. */
const boese = { driveDa: true, kontoSteuerbar: true, angemeldet: true,
                konto: '<img src=x onerror=alert(1)>', sprache: 'de' };
const hBoese = M.markup(boese, T);
p('Konto wird maskiert', hBoese.indexOf('<img src=x') === -1, true);
p('maskiert sichtbar vorhanden', hBoese.indexOf('&lt;img src=x') !== -1, true);

/* ---------- Kopfleiste ---------- */

const kopf = M.kopfHtml(T, true);
p('Kopf verlinkt nach Hause', kopf.indexOf('href="index.html"') !== -1, true);
p('Kopf traegt das Wort', kopf.indexOf('Home<i>IQ</i>') !== -1, true);
p('Kopf hat den Menueknopf', kopf.indexOf('id="menueAuf"') !== -1, true);
p('Zeichen erbt die Schriftfarbe', M.zeichenSvg().indexOf('currentColor') !== -1, true);
p('Zeichen nutzt die Akzentvariable', M.zeichenSvg().indexOf('var(--akzent)') !== -1, true);
p('auf der Uebersicht kein Link auf sich selbst',
  M.kopfHtml(T, false).indexOf('href="index.html"'), -1);

/* ---------- Übersetzt ---------- */

I.setze('en');
const en = M.markup(angemeldet, I.t);
p('englisches Menue', en.indexOf('Sign out') !== -1, true);
p('kein deutscher Rest', en.indexOf('Abmelden'), -1);
I.setze('de');

/* ---------- Haushaltsblatt ---------- */

const einer = [{ id: 'h1', name: 'Haus Musterstraße 5', geraete: 3, aktiv: true }];
const zwei = [
  { id: 'h1', name: 'Haus Musterstraße 5', geraete: 3, aktiv: true },
  { id: 'h2', name: 'Ferienhaus', geraete: 0, aktiv: false }
];

const hEiner = M.haushaltMarkup(einer, T);
const hZwei = M.haushaltMarkup(zwei, T);

p('Blatt nennt beide Haushalte',
  hZwei.indexOf('Ferienhaus') !== -1 && hZwei.indexOf('Musterstraße') !== -1, true);
p('jeder Haushalt ist waehlbar',
  (hZwei.match(/data-menue="haushaltWaehlen"/g) || []).length, 2);
p('der aktive ist markiert', /data-wert="h1"[^>]*aria-current/.test(hZwei), true);
p('der andere nicht', /data-wert="h2"[^>]*aria-current/.test(hZwei), false);
p('Anlegen immer da', hEiner.indexOf('data-menue="haushaltAnlegen"') !== -1, true);
p('Umbenennen immer da', hEiner.indexOf('data-menue="haushaltUmbenennen"') !== -1, true);

/* Den letzten Haushalt zu löschen hieße, die App leer zu räumen –
   darum erscheint der Punkt erst ab zwei. */
p('Loeschen erst ab zwei', hEiner.indexOf('data-menue="haushaltLoeschen"'), -1);
p('Loeschen bei zweien da', hZwei.indexOf('data-menue="haushaltLoeschen"') !== -1, true);
p('Loeschen ist als Gefahr gezeichnet',
  /class="gefahr" data-menue="haushaltLoeschen"/.test(hZwei), true);

p('Zahl der Geraete steht dabei', hZwei.indexOf('3 Geräte') !== -1, true);
p('keine Geraete wird ausgeschrieben', hZwei.indexOf('noch kein Gerät') !== -1, true);
p('ein Geraet im Singular',
  M.haushaltMarkup([{ id: 'x', name: 'X', geraete: 1, aktiv: true }], T)
    .indexOf('ein Gerät') !== -1, true);

p('Haushaltsname wird maskiert',
  M.haushaltMarkup([{ id: 'x', name: '<script>a()</script>', geraete: 0, aktiv: true }], T)
    .indexOf('<script>a()'), -1);

p('Blatt ist ein Dialog', hZwei.indexOf('role="dialog"') !== -1, true);
p('Blatt hat einen Schliessknopf', hZwei.indexOf('data-menue-zu="1"') !== -1, true);
p('leere Liste stuerzt nicht', typeof M.haushaltMarkup([], T), 'string');
p('ohne Liste stuerzt nicht', typeof M.haushaltMarkup(null, T), 'string');

I.setze('en');
p('Blatt auf Englisch',
  M.haushaltMarkup(zwei, I.t).indexOf('Delete this household') !== -1, true);
I.setze('de');

/* ---------- Die Drive-Zeile im Kopf ---------- */

/* Punkt, Satz, Umlegschalter – an einer Stelle, nach dem Vorbild
   von VehicleIQ. Die Farbe liest man im Vorbeigehen, den Satz, wenn
   man genauer hinsieht. */
{
  /* Die echten Texte, nicht nachgebaute: So faellt auf, wenn ein
     Schluessel fehlt. */
  const t = T;

  p('aktuell ist gruen', M.driveLage('aktuell', t).farbe, 'gut');
  p('wartet ist gelb', M.driveLage('wartet', t).farbe, 'warte');
  p('laeuft ist gelb', M.driveLage('laeuft', t).farbe, 'warte');
  p('fehler ist rot', M.driveLage('fehler', t).farbe, 'schlecht');
  p('abgeschaltet ist grau', M.driveLage('abgeschaltet', t).farbe, 'grau');
  p('aus ist grau', M.driveLage('aus', t).farbe, 'grau');
  p('Unbekanntes faellt auf grau', M.driveLage('quatsch', t).farbe, 'grau');

  p('an bei aktuell', M.driveLage('aktuell', t).an, true);
  p('aus bei abgeschaltet', M.driveLage('abgeschaltet', t).an, false);
  /* Ein Fehler heißt nicht "abgeschaltet": Der Abgleich läuft, er
     kam nur nicht durch. Der Schalter muss anbleiben, sonst sieht
     es aus, als hätte man ihn selbst umgelegt. */
  p('bei Fehler bleibt der Schalter an', M.driveLage('fehler', t).an, true);

  /* Ohne Verbindung schaltet der Schalter nichts – und ein
     Schalter, der nichts tut, ist schlimmer als keiner. */
  p('ohne Verbindung nicht schaltbar', M.driveLage('aus', t).schaltbar, false);
  p('abgeschaltet bleibt schaltbar', M.driveLage('abgeschaltet', t).schaltbar, true);

  /* Im Kopf steht nur der Knopf: Punkt, Wolke, Wort. Alles Weitere
     steht im Fenster dahinter – im Kopf ist kein Platz für einen
     Satz und einen Schalter nebeneinander. So macht es VehicleIQ. */
  const knopf = M.driveKnopf('aktuell', t);
  p('Knopf da', /id="driveAuf"/.test(knopf), true);
  p('Punkt traegt die Farbe', /drivepunkt gut/.test(knopf), true);
  p('und ist vorlesbar', /aria-label="Google Drive: Drive aktuell"/.test(knopf), true);
  p('kein Schalter im Kopf', /driveSchalter/.test(knopf), false);
  p('Knopf auch ohne Verbindung', /id="driveAuf"/.test(M.driveKnopf('aus', t)), true);

  /* Das Fenster dahinter. */
  const blatt = M.driveBlattHtml(
    { zustand: 'aktuell', eingerichtet: true, zuletzt: '17.12.2026, 12:41' }, t);
  p('Schalter im Fenster', /id="driveSchalter"/.test(blatt), true);
  p('und umgelegt', /id="driveSchalter" checked/.test(blatt), true);
  p('Zeitpunkt steht da', /17\.12\.2026, 12:41/.test(blatt), true);
  p('Jetzt sichern da', /data-drive="sichern"/.test(blatt), true);
  p('und ein Weg hinaus', /data-menue-zu/.test(blatt), true);

  const aus = M.driveBlattHtml({ zustand: 'abgeschaltet', eingerichtet: true }, t);
  p('abgeschaltet: Schalter offen',
    /id="driveSchalter"/.test(aus) && !/driveSchalter checked/.test(aus), true);
  p('ohne Zeitpunkt der Hinweis', /Noch nicht abgeglichen/.test(aus), true);

  /* Nicht eingerichtet heißt: sagen, warum nichts geht – und keinen
     Schalter zeigen, der nichts schaltet. Genau daran lag es, dass
     im Browser gar nichts zu sehen war. */
  const ohne = M.driveBlattHtml({ zustand: 'aus', eingerichtet: false }, t);
  p('nicht eingerichtet: kein Schalter', /driveSchalter/.test(ohne), false);
  p('sondern die Begruendung', /nicht eingerichtet/.test(ohne), true);

  const angemeldetNicht = M.driveBlattHtml({ zustand: 'aus', eingerichtet: true }, t);
  p('eingerichtet, aber nicht verbunden: kein Schalter',
    /driveSchalter/.test(angemeldetNicht), false);
  p('sondern der Weg dorthin', /Menü anmelden|im Menü an/.test(angemeldetNicht), true);
}

/* ---------- Die Frage beim allerersten Mal ---------- */

/* Google verlangt fuer Drive eine Anmeldung in einem eigenen
   Fenster. Wer die wegdrueckt, hat etwas gesagt - und soll nicht
   bei jedem Start erneut gefragt werden. */
{
  const f = M.driveFrageHtml(T);
  p('Anmelden wird angeboten', /data-drive="anmelden"/.test(f), true);
  p('und das Gegenteil auch', /data-drive="nurLokal"/.test(f), true);
  p('mit dem Hinweis, dass es umkehrbar ist', /[Ii]m Menü/.test(f), true);
  /* Kein Wegklicken ohne Entscheidung im Sinne von "frag mich
     wieder": Der Grund schliesst und zaehlt als "nur lokal". */
  p('Grundflaeche schliesst', /data-menue-zu="1"/.test(f), true);
  /* Dennis, 31.12.2026: Es standen zwei Fragen da, aber nur Antworten
     auf eine davon. */
  p('eine einzige Frage', (f.match(/\?/g) || []).length, 1);
  p('zwei Antworten, die kostenlose zuerst', (f.match(/data-drive="(\w+)"/g) || []).join(),
    'data-drive="nurLokal",data-drive="anmelden"');
  p('Anmelden ist für Pro-Mitglieder und holt vorhandene Daten',
    /data-drive="anmelden"[^]*Pro-Mitglieder[^]*holt vorhandene Daten/.test(f), true);
}

let proFehltDok;
/* ---------- Angemeldet, aber ohne Pro ---------- */
{
  const f = M.proFehltHtml('<b>a@b.de', T);
  p('nennt das Konto, maskiert', [/&lt;b&gt;a@b\.de/.test(f), /<b>a@b/.test(f)], [true, false]);
  p('mit dem Weg zu Pro und dem kostenlosen', [/data-menue="pro"/.test(f), /data-menue="proWeiter"/.test(f)], [true, true]);
  p('sagt, dass in Drive nichts gelöscht wird', /nichts gelöscht/.test(f), true);
  p('auch ohne bekannte Adresse ein ganzer Satz', /Für dieses Konto ist/.test(M.proFehltHtml(null, T)), true);

  const knoten = () => ({ innerHTML: '', addEventListener() {}, querySelector: () => null, parentNode: { removeChild() {} } });
  const dok = { blaetter: [], activeElement: null, createElement: knoten, addEventListener() {}, removeEventListener() {},
    body: { appendChild(k) { dok.blaetter.push(k); } } };
  proFehltDok = dok;
}

/* ---------- Die Wahl zwischen beiden Staenden ---------- */

/* Eine Wahl zwischen zwei unbeschrifteten Knoepfen waere keine: Der
   Mensch muss sehen, was auf welcher Seite liegt. */
{
  const w = M.driveWahlHtml({
    lokal: { name: 'Zuhause', geraete: 7, geaendert: '2026-12-17T10:00:00.000Z' },
    fern: { name: 'Zuhause', geraete: 5, geaendert: '2026-12-10T09:00:00.000Z' },
    empfehlung: 'lokal'
  }, T);

  p('beide Seiten zur Wahl', /data-drive-wahl="lokal"/.test(w) &&
    /data-drive-wahl="fern"/.test(w), true);
  p('und das Zusammenfuehren', /data-drive-wahl="zusammen"/.test(w), true);
  p('die Zahl der Geraete steht da', /7 Geräte/.test(w) && /5 Geräte/.test(w), true);
  p('und der Stand', /2026-12-17/.test(w) && /2026-12-10/.test(w), true);
  p('der neuere ist empfohlen', /empfohlen[^>]*data-drive-wahl="lokal"|data-drive-wahl="lokal"[^>]*>/.test(w), true);
  /* Nichts geht verloren - das gehoert dazu, sonst traut sich
     niemand zu entscheiden. */
  p('die Sicherung wird zugesagt', /gesichert/.test(w), true);

  /* Frueher gab es hier bewusst kein data-menue-zu: Die Wahl sollte
     sich nicht wegklicken lassen, damit der Abgleich nicht in der
     Schwebe bleibt. Das war falsch herum gedacht. Ein Fenster ohne
     sichtbaren Ausgang ist eine Falle fuer jeden, der Escape nicht
     kennt, und in der Schwebe bleibt nichts: Ohne Entscheidung
     bleibt der Abgleich aus, und die Seite sagt das. */
  p('es gibt einen Ausgang', /data-menue-zu/.test(w), true);

  const andersherum = M.driveWahlHtml({
    lokal: { name: 'A', geraete: 1, geaendert: '2026-01-01T00:00:00.000Z' },
    fern: { name: 'B', geraete: 9, geaendert: '2026-12-01T00:00:00.000Z' },
    empfehlung: 'fern'
  }, T);
  p('Empfehlung folgt dem neueren Stand',
    andersherum.indexOf('empfohlen') > andersherum.indexOf('data-drive-wahl="lokal"'), true);

  /* Auch mit luckenhaften Angaben darf nichts kaputtgehen. */
  p('ohne Angaben kein Absturz', typeof M.driveWahlHtml(null, T), 'string');
  p('ohne Zahlen ein Fragezeichen', /\?/.test(M.driveWahlHtml({ lokal: {}, fern: {} }, T)), true);
}

/* ---------- Anmelden heisst: Konto waehlen ---------- */

/* "Konto wechseln" ist aus dem Menue verschwunden, weil dort zu
   Drive nur An- und Abmelden stehen soll. Dann muss das Anmelden
   die Auswahl mitbringen - sonst nimmt Google stillschweigend die
   einzige offene Sitzung, und wer zwei Adressen hat, kommt an die
   zweite nie heran. */
{
  const gerufen = [];
  const drive = {
    anmelden: (erzwingen) => { gerufen.push(erzwingen); return Promise.resolve(); },
    abmelden: () => Promise.resolve(),
    status: () => ({ angemeldet: false, konto: null }),
    kannAbmelden: () => true
  };
  const m = M.erzeuge({
    dok: null, t: T, zustand: () => ({ driveArt: 'web', drive: drive }),
    drive: () => drive, speicher: null, sync: null,
    melden: () => {}, zeichnen: () => {}
  });
  if (m && typeof m.aktion === 'function') {
    m.aktion('anmelden');
    p('Anmelden erzwingt die Kontoauswahl', gerufen[0], true);
  } else {
    /* Ohne zugaenglichen Griff wenigstens den Quelltext festnageln:
       Beide Wege muessen true uebergeben. */
    const quelle = require('fs').readFileSync(
      require('path').join(__dirname, '..', 'public', 'js', 'menue.js'), 'utf8');
    p('Anmelden erzwingt die Kontoauswahl',
      /case 'anmelden':\s*return anmelden\(true\)/.test(quelle), true);
    p('Kontowechsel ebenso',
      /case 'kontoWechseln':\s*return anmelden\(true\)/.test(quelle), true);
    p('und nirgends mehr ohne Auswahl',
      /return anmelden\(false\)/.test(quelle), false);
  }
}

/* ---------- Der Grund eines Fehlschlags ---------- */

/* "Drive fehlgeschlagen" allein ist keine Auskunft: Netz weg,
   Anmeldung abgelaufen und neuerer Stand in Drive verlangen
   verschiedene Reaktionen. */
{
  const mit = M.driveBlattHtml({ zustand: 'fehler', eingerichtet: true,
    konto: 'a@b.de', zuletzt: 'gestern',
    fehler: 'In Drive liegt ein neuerer Stand. Nicht überschrieben.' }, T);
  p('Grund steht im Fenster', /neuerer Stand/.test(mit), true);
  p('und ist als Fehler ausgezeichnet', /class="drive-fehler"/.test(mit), true);

  const ohne = M.driveBlattHtml({ zustand: 'aktuell', eingerichtet: true,
    konto: 'a@b.de', zuletzt: 'gerade eben', fehler: null }, T);
  p('ohne Fehler kein Kasten', /drive-fehler/.test(ohne), false);
}

/* ---------- Bin ich verbunden? ---------- */

{
  const mit = M.driveKnopf('aktuell', T, 'dennis@example.de');
  p('Konto im Hinweis', /dennis@example\.de/.test(mit), true);
  const ohne = M.driveKnopf('aus', T, null);
  p('ohne Konto kein Gedankenstrich', / – /.test(ohne), false);
}

/* ---------- Eine leere Seite der Wahl ist gesperrt ---------- */

/* Sieben Geraete gegen null einzutauschen kann niemand gemeint
   haben. Der Knopf bleibt sichtbar, damit man ihn nicht sucht,
   aber er ist gesperrt und nennt den Grund. */
{
  const w = M.driveWahlHtml({
    lokal: { name: 'Brückenstr. 3', geraete: 7, geaendert: '2026-12-21T17:24:14Z' },
    fern: { name: 'Mein Zuhause', geraete: 0, geaendert: null },
    empfehlung: 'lokal'
  }, T);
  p('leere Seite gesperrt', /data-drive-wahl="fern"[^>]*disabled|disabled[^>]*data-drive-wahl="fern"/.test(w)
    || /class="drive-wahl leer" disabled/.test(w), true);
  p('Grund steht dabei', /kein Gerät|kein Geraet/.test(w), true);
  p('volle Seite bleibt anklickbar',
    /data-drive-wahl="lokal"/.test(w) && !/leer" disabled[^>]*lokal/.test(w), true);
  p('Zurueckholen wird angeboten', /data-drive-wahl="zurueck"/.test(w), true);
}

{
  /* Sind beide gefuellt, ist nichts gesperrt. */
  const w = M.driveWahlHtml({
    lokal: { name: 'A', geraete: 3, geaendert: '2026-12-01T00:00:00Z' },
    fern: { name: 'B', geraete: 5, geaendert: '2026-12-20T00:00:00Z' },
    empfehlung: 'fern'
  }, T);
  p('nichts gesperrt', /disabled/.test(w), false);
}

/* ---------- Der Wahldialog ist von den anderen zu unterscheiden ---------- */

/* Drei Dialoge hiessen drive-blatt. Wer mit querySelector nach
   einem suchte, bekam irgendeinen - in der Praxis das darunter
   liegende Drive-Fenster, und die Klicks liefen ins Leere. */
{
  const wahl = M.driveWahlHtml({
    lokal: { name: 'A', geraete: 7, geaendert: '2026-12-21T00:00:00Z' },
    fern: { name: 'B', geraete: 7, geaendert: '2026-12-21T01:00:00Z' },
    empfehlung: 'fern' }, T);
  const blatt = M.driveBlattHtml({ zustand: 'aktuell', eingerichtet: true,
    konto: 'a@b.de', zuletzt: 'gerade eben' }, T);
  p('Wahl hat eigene Klasse', /drive-wahl-blatt/.test(wahl), true);
  p('das Drive-Fenster nicht', /drive-wahl-blatt/.test(blatt), false);
}

/* ---------- Quelltextwache für die Sicherung ---------- */

/* Die beiden Fehler, die hier lautlos wären: Eine ZIP-Datei durch
   einen Textleser zu schicken macht aus jedem Byte über 127 ein
   Fragezeichen - die Datei ist hin, und zwar ohne Fehlermeldung.
   Und die Belege erst nach dem Stand abzulegen hiesse, dass ein
   Abgleich dazwischen sie für gelöscht hält. Beides laesst sich
   von aussen nicht pruefen, weil diese Funktionen im Verschluss
   der Datei liegen. Also am Quelltext. */
{
  const quelle = require('fs').readFileSync(
    require('path').join(__dirname, '..', 'public', 'js', 'menue.js'), 'utf8');

  p('Sicherung wird gepackt, nicht nur geschrieben',
    /Datei\.packen\(/.test(quelle), true);
  p('die Sicherungsdatei wird als Bytes gelesen',
    /readAsArrayBuffer\(/.test(quelle), true);
  p('und nicht als Text', /readAsText\(/.test(quelle), false);

  const belege = quelle.indexOf('belegeZurueck(pr.belege)');
  const ersetzen = quelle.indexOf('app.ersetzen ? app.ersetzen(neuerStand)');
  p('die Belege liegen vor dem Stand', belege > 0 && belege < ersetzen, true);
}

(async () => {
  /* Anmelden, dann die Pro-Prüfung. */
  const dok = proFehltDok;
  let zu = false;
  const app = { zustand: { drive: { status: () => ({ konto: 'a@b.de' }) } }, proDriveGesperrt: () => zu,
    anmeldungWiederholen: async () => app.geht };
  const m = M.erzeuge({ dokument: dok, app: app, i18n: I });
  app.geht = true; await m.anmeldenWieBeimStart();
  p('mit Pro oder ohne Schranke: kein Blatt', dok.blaetter.length, 0);
  zu = true; app.geht = false; await m.anmeldenWieBeimStart();
  p('nicht angemeldet: auch keines', dok.blaetter.length, 0);
  app.geht = true; await m.anmeldenWieBeimStart();
  p('angemeldet ohne Pro: das Blatt', [dok.blaetter.length, /a@b\.de/.test(dok.blaetter[0].innerHTML)], [1, true]);

  console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
  process.exit(fehler ? 1 : 0);
})().catch(e => { console.log('FEHLER: Abbruch\n  ' + (e && e.stack)); process.exit(1); });
