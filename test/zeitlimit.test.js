'use strict';

/** Prüft das Zeitlimit: endet, lässt durch, und zählt nicht doppelt. */

const path = require('path');
const Z = require(path.join(__dirname, '..', 'public', 'js', 'zeitlimit.js'));

let ok = 0, fehler = 0;
const p = (n, i, s) => {
  if (JSON.stringify(i) === JSON.stringify(s)) ok++;
  else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(i) +
    '\n  soll: ' + JSON.stringify(s)); }
};

function uhr() {
  let t = 0, n = 1;
  const a = new Map();
  return {
    setTimeout: (fn, ms) => { const k = n++; a.set(k, { fn, um: t + ms }); return k; },
    clearTimeout: (k) => a.delete(k),
    lauf(ms) {
      const ziel = t + ms;
      for (;;) {
        let k = null, f = Infinity;
        a.forEach((x, s) => { if (x.um <= ziel && x.um < f) { f = x.um; k = s; } });
        if (k === null) break;
        const x = a.get(k); a.delete(k); t = x.um; x.fn();
      }
      t = ziel;
    },
    offen: () => a.size
  };
}

(async () => {
  {
    /* Was rechtzeitig kommt, kommt durch. */
    const u = uhr();
    const v = Z.um(Promise.resolve('da'), 1000, 'Drive', u);
    p('Wert durchgereicht', await v, 'da');
    u.lauf(5000);
    p('und die Uhr ist abgeraeumt', u.offen(), 0);
  }

  {
    /* Ein Fehler bleibt ein Fehler, kein Zeitlimit. */
    const u = uhr();
    let gefangen = null;
    try { await Z.um(Promise.reject(new Error('kaputt')), 1000, 'Drive', u); }
    catch (e) { gefangen = e; }
    p('Fehler kommt an', gefangen.message, 'kaputt');
    p('und ist kein Zeitlimit', !!gefangen.zeitlimit, false);
  }

  {
    /* Was nie antwortet, endet trotzdem - das ist der ganze Zweck.
       Vorher blieb der Ladebalken ewig oben stehen. */
    const u = uhr();
    let gefangen = null;
    const v = Z.um(new Promise(() => {}), 20000, 'Drive', u)
      .catch((e) => { gefangen = e; });
    u.lauf(19000);
    p('vorher noch nicht', gefangen, null);
    u.lauf(2000);
    await v;
    p('danach abgebrochen', !!gefangen, true);
    p('als Zeitlimit erkennbar', gefangen.zeitlimit, true);
    p('und es steht dran, wer', /Drive/.test(gefangen.message), true);
    p('samt Dauer', /20 Sekunden/.test(gefangen.message), true);
  }

  {
    /* Eine Antwort nach dem Limit zaehlt nicht mehr: Der Aufrufer
       hat seine schon bekommen, und zwei Antworten auf dieselbe
       Frage sind schlimmer als eine spaete. */
    const u = uhr();
    let loesen;
    let ausgang = [];
    Z.um(new Promise((f) => { loesen = f; }), 1000, 'Drive', u)
      .then((w) => ausgang.push(['gut', w]), (e) => ausgang.push(['schlecht', e.zeitlimit]));
    u.lauf(1500);
    loesen('zu spaet');
    await new Promise((f) => setTimeout(f, 0));
    p('nur ein Ausgang', ausgang.length, 1);
    p('und zwar das Zeitlimit', ausgang[0], ['schlecht', true]);
  }

  {
    /* Ohne Limit (0 oder null) bleibt alles wie vorher. */
    p('Limit 0 laesst durch', await Z.um(Promise.resolve('x'), 0, 'X', uhr()), 'x');
  }

  console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
  process.exit(fehler ? 1 : 0);
})();
