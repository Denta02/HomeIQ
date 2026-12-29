/* Prüft die Namen der Belegdateien in Drive.

   Anlass: Dort lagen zwei Dateien namens "Rechnung Xiaomi TV.pdf"
   - eine für den Fernseher, eine für den Lautsprecher -, und
   welche zu welchem Gerät gehörte, sah man nur, indem man sie
   öffnete. */

const N = require('../public/js/belegname.js');

let ok = 0, fehler = 0;
function p(was, ist, soll) {
  if (ist === soll) { ok++; } else {
    fehler++;
    console.log('  FEHLER: ' + was + '\n  ist:  ' + JSON.stringify(ist) +
                '\n  soll: ' + JSON.stringify(soll));
  }
}

/* ---------- Der Normalfall ---------- */

p('Gerät, Art, Datum',
  N.dateinameFuer({ typ: 'kaufbeleg', erstellt: '2026-12-27',
    dateiname: 'Rechnung Xiaomi TV.pdf' }, 'Xiaomi Sound Play 18W (Purple)'),
  'Xiaomi Sound Play 18W (Purple) – Kaufbeleg 27.12.2026.pdf');

/* Das Gerät zuerst, weil Drive alphabetisch sortiert: So stehen
   die Belege eines Geräts beieinander. */
p('zwei Geräte, eine Rechnung - zwei unterscheidbare Namen',
  N.dateinameFuer({ typ: 'kaufbeleg', erstellt: '2026-12-27',
    dateiname: 'Rechnung Xiaomi TV.pdf' }, 'Xiaomi TV S Pro Mini LED 65'),
  'Xiaomi TV S Pro Mini LED 65 – Kaufbeleg 27.12.2026.pdf');

p('Seite einer Serie',
  N.dateinameFuer({ typ: 'handbuch', erstellt: '2026-12-27', seite: 2,
    mime: 'image/jpeg' }, 'BEKO Backofenset'),
  'BEKO Backofenset – Handbuch Seite 2 27.12.2026.jpg');

p('Gerätebild',
  N.dateinameFuer({ typ: 'bild', erstellt: '2026-12-27',
    dateiname: 'beleg_7873789648239000841.jpg' }, 'Xiaomi Sound Play'),
  'Xiaomi Sound Play – Gerätebild 27.12.2026.jpg');

/* ---------- Seitenzahl aus dem Titel ----------
   Acht Handbuchseiten stammen von vor der Serien-Funktion und
   haben kein Seitenfeld. Ohne Rueckgriff auf den Titel hiessen
   vier Aufnahmen desselben Handbuchs in Drive alle gleich - und
   genau das sollte der neue Name abstellen. */

p('Grossschreibung im Titel',
  N.dateinameFuer({ typ: 'handbuch', titel: 'SEITE 1', erstellt: '2026-12-26',
    mime: 'image/jpeg' }, 'Interaktives Video-Fernglas'),
  'Interaktives Video-Fernglas – Handbuch Seite 1 26.12.2026.jpg');

p('ohne Leerzeichen',
  N.dateinameFuer({ typ: 'handbuch', titel: 'Seite4', erstellt: '2026-12-26',
    mime: 'image/jpeg' }, 'Teleskop'),
  'Teleskop – Handbuch Seite 4 26.12.2026.jpg');

p('das Feld schlaegt den Titel', N.seiteVon({ seite: 2, titel: 'Seite 9' }), 2);

/* Jede Zahl im Titel zu nehmen waere zu gierig. */
p('Rechnung 2026 ist keine Seite', N.seiteVon({ titel: 'Rechnung 2026' }), 0);
p('kein Titel, keine Seite', N.seiteVon({}), 0);

/* ---------- Was fehlen darf ---------- */

p('ohne Gerät trotzdem ein Name',
  N.dateinameFuer({ typ: 'kaufbeleg', erstellt: '2026-12-27', mime: 'application/pdf' }, ''),
  'Kaufbeleg 27.12.2026.pdf');

p('ohne Datum',
  N.dateinameFuer({ typ: 'handbuch', mime: 'application/pdf' }, 'Drucker'),
  'Drucker – Handbuch.pdf');

p('unbekannte Art heißt Beleg',
  N.dateinameFuer({ typ: 'quatsch', erstellt: '2026-01-02', mime: 'image/png' }, 'Ding'),
  'Ding – Beleg 02.01.2026.png');

p('ohne alles', N.dateinameFuer({}, ''), 'Beleg');

/* ---------- Zeichen, die in keinen Dateinamen gehören ----------
   Der Schrägstrich trennt in jedem Dateisystem Verzeichnisse,
   der Rest ist unter Windows verboten. Drive selbst nähme sie,
   aber eine Datei, die sich nicht herunterladen lässt, nützt
   niemandem. */

p('Schrägstrich raus',
  N.dateinameFuer({ typ: 'kaufbeleg', mime: 'application/pdf' }, 'Herd/Backofen'),
  'Herd Backofen – Kaufbeleg.pdf');

p('Windows-Verbotenes raus',
  N.dateinameFuer({ typ: 'kaufbeleg', mime: 'application/pdf' }, 'A:B*C?D"E<F>G|H'),
  'A B C D E F G H – Kaufbeleg.pdf');

p('Zeilenumbruch raus',
  N.dateinameFuer({ typ: 'bild', mime: 'image/jpeg' }, 'Oben\nUnten'),
  'Oben Unten – Gerätebild.jpg');

/* Lange Gerätenamen werden am Gerät gekürzt, nicht am Ende:
   Art und Datum sind das, was unterscheidet. */
{
  const lang = 'BEKO BBSM12340X, Einbaubackofenset (Induktion, Energieklasse A, 72 Liter, Pyrolyse)';
  const name = N.dateinameFuer({ typ: 'kaufbeleg', erstellt: '2026-12-27',
    mime: 'application/pdf' }, lang);
  p('endet trotzdem mit Art und Datum', /– Kaufbeleg 27\.12\.2026\.pdf$/.test(name), true);
  p('und bleibt handlich', name.length <= 90, true);
}

/* ---------- Endung ---------- */

p('Endung aus dem alten Namen', N.endungVon('Rechnung.PDF', null), '.pdf');
p('sonst aus dem Dateityp', N.endungVon('', 'image/jpeg'), '.jpg');
p('HEIC bleibt HEIC', N.endungVon('', 'image/heic'), '.heic');
p('unbekannt: lieber keine', N.endungVon('', 'application/octet-stream'), '');
p('ein Punkt im Namen ist keine Endung', N.endungVon('Rechnung 12.2026', 'application/pdf'), '.pdf');

/* ---------- Umbenennen oder nicht ---------- */

p('gleicher Name: nichts tun', N.nameStimmt('A – Kaufbeleg.pdf', 'A – Kaufbeleg.pdf'), true);
p('anderer Name: umbenennen', N.nameStimmt('Rechnung.pdf', 'A – Kaufbeleg.pdf'), false);
p('fehlender Name: umbenennen', N.nameStimmt(null, 'A – Kaufbeleg.pdf'), false);

console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
process.exit(fehler ? 1 : 0);
