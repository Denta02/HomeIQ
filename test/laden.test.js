'use strict';

/** Prüft den Ladebalken: Zählen, Verzug, Mindestdauer. */

const path = require('path');
const L = require(path.join(__dirname, '..', 'public', 'js', 'laden.js'));

let ok = 0, fehler = 0;
const p = (n, i, s) => {
  if (JSON.stringify(i) === JSON.stringify(s)) ok++;
  else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(i) +
    '\n  soll: ' + JSON.stringify(s)); }
};

/** Eine Uhr, die nur vorgeht, wenn man sie stellt. */
function uhr() {
  let t = 0, naechste = 1;
  const auftraege = new Map();
  return {
    jetzt: () => t,
    setTimeout: (fn, ms) => { const k = naechste++; auftraege.set(k, { fn, um: t + ms }); return k; },
    clearTimeout: (k) => auftraege.delete(k),
    lauf(ms) {
      const ziel = t + ms;
      for (;;) {
        let k = null, faellig = Infinity;
        auftraege.forEach((a, s) => { if (a.um <= ziel && a.um < faellig) { faellig = a.um; k = s; } });
        if (k === null) break;
        const a = auftraege.get(k);
        auftraege.delete(k);
        t = a.um;
        a.fn();
      }
      t = ziel;
    }
  };
}

function bau(o) {
  const u = uhr();
  const knoten = { className: '', klassen: new Set(), parentNode: null,
    classList: { add(k) { knoten.klassen.add(k); }, remove(k) { knoten.klassen.delete(k); } },
    setAttribute() {} };
  const dok = { body: { appendChild(k) { k.parentNode = dok.body; } },
    createElement: () => knoten };
  const l = L.erzeuge(Object.assign({ dokument: dok, jetzt: u.jetzt,
    setTimeout: u.setTimeout, clearTimeout: u.clearTimeout }, o || {}));
  return { u, l, knoten };
}

{
  /* Was schnell durch ist, blitzt nicht auf. Ein Balken, der bei
     jedem Tastendruck zuckt, ist schlimmer als keiner. */
  const { u, l, knoten } = bau();
  const m = l.an('kurz');
  u.lauf(80);
  l.aus(m);
  u.lauf(1000);
  p('nie sichtbar geworden', l.sichtbar(), false);
  p('und nichts am Knoten', knoten.klassen.has('an'), false);
}

{
  /* Was dauert, wird gezeigt - und bleibt dann eine Weile. */
  const { u, l, knoten } = bau();
  const m = l.an('lang');
  u.lauf(200);
  p('sichtbar', l.sichtbar(), true);
  p('Knoten angeschaltet', knoten.klassen.has('an'), true);

  l.aus(m);
  p('noch da, keine 50 ms nach dem Erscheinen', l.sichtbar(), true);
  u.lauf(400);
  p('danach weg', l.sichtbar(), false);
  p('Knoten aus', knoten.klassen.has('an'), false);
}

{
  /* Zählen, nicht schalten: Zwei Dinge laufen, eines endet - der
     Balken bleibt. */
  const { u, l } = bau();
  const a = l.an('abgleich'), b = l.an('belege');
  u.lauf(200);
  l.aus(a);
  p('einer offen, Balken bleibt', l.sichtbar(), true);
  p('offene Vorgaenge', l.offen(), 1);
  l.aus(b);
  u.lauf(500);
  p('jetzt weg', l.sichtbar(), false);
}

{
  /* Dieselbe Marke zweimal zurueck zaehlt einmal - sonst ginge der
     Balken, waehrend noch etwas laeuft. */
  const { u, l } = bau();
  const a = l.an(), b = l.an();
  u.lauf(200);
  l.aus(a); l.aus(a); l.aus(a);
  p('b haelt ihn', l.sichtbar(), true);
  p('einer offen', l.offen(), 1);
  l.aus(b);
  u.lauf(500);
  p('erst jetzt weg', l.sichtbar(), false);
}

{
  /* Faengt waehrend der Nachlaufzeit etwas Neues an, bleibt er
     einfach stehen - kein Flackern dazwischen. */
  const { u, l } = bau();
  const a = l.an();
  u.lauf(200);
  l.aus(a);
  u.lauf(100);           /* mitten im Nachlauf */
  const b = l.an();
  u.lauf(1000);
  p('durchgehend sichtbar', l.sichtbar(), true);
  l.aus(b);
  u.lauf(1000);
  p('und am Ende weg', l.sichtbar(), false);
}

{
  /* Eine unbekannte Marke richtet nichts an. */
  const { u, l } = bau();
  const a = l.an();
  u.lauf(200);
  l.aus(999);
  p('unbekannte Marke ignoriert', l.sichtbar(), true);
  l.aus(a);
  u.lauf(500);
  p('die echte zaehlt', l.sichtbar(), false);
}

{
  /* Das Netz darunter: Vergisst jemand seine Marke, geht der
     Balken trotzdem irgendwann aus. Einer, der nie endet,
     behauptet Arbeit, wo nichts mehr geschieht. */
  const stillerWarner2 = console.warn;
  console.warn = () => {};
  const { u, l } = bau({ hoechstens: 5000 });
  l.an('vergessen');
  u.lauf(300);
  p('erst sichtbar', l.sichtbar(), true);
  u.lauf(6000);
  p('dann von selbst aus', l.sichtbar(), false);
  p('und nichts mehr offen', l.offen(), 0);
  console.warn = stillerWarner2;
}

{
  /* Wer sich zurueckmeldet, loest das Netz wieder auf - sonst
     ginge ein spaeterer, langer Vorgang zu frueh aus. */
  const { u, l } = bau({ hoechstens: 5000 });
  const a = l.an();
  u.lauf(300);
  l.aus(a);
  u.lauf(1000);
  const b = l.an();
  u.lauf(4500);
  p('der neue laeuft weiter', l.sichtbar(), true);
  l.aus(b);
}

(async () => {
  {
    /* waehrend(): nimmt ein Versprechen ab, auch ein scheiterndes. */
    const { u, l } = bau();
    let aufloesen;
    const v = l.waehrend(new Promise((f) => { aufloesen = f; }), 'drive');
    u.lauf(200);
    p('laeuft', l.sichtbar(), true);
    aufloesen('fertig');
    p('Wert kommt durch', await v, 'fertig');
    p('nichts mehr offen', l.offen(), 0);
  }

  {
    const { u, l } = bau();
    let ablehnen;
    const v = l.waehrend(new Promise((_, a) => { ablehnen = a; }), 'drive');
    u.lauf(200);
    ablehnen(new Error('kaputt'));
    let gefangen = null;
    try { await v; } catch (e) { gefangen = e.message; }
    p('Fehler laeuft unveraendert weiter', gefangen, 'kaputt');
    p('und der Balken ist frei', l.offen(), 0);
  }

  {
    /* Die gemeinsame Instanz: Abgleich und Oberflaeche muessen
       denselben Balken meinen. */
    p('zweimal dasselbe', L.gemeinsam() === L.gemeinsam(), true);
  }

  console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
  process.exit(fehler ? 1 : 0);
})();
