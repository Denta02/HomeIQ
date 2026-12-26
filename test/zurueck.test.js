'use strict';

/** Prüft die Zurück-Taste: Was geht zu, und wann macht Android weiter? */

const path = require('path');
const Z = require(path.join(__dirname, '..', 'public', 'js', 'zurueck.js'));

let ok = 0, fehler = 0;
const p = (n, i, s) => {
  if (JSON.stringify(i) === JSON.stringify(s)) ok++;
  else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(i) +
    '\n  soll: ' + JSON.stringify(s)); }
};

{
  /* Niemand angemeldet: Android macht weiter, also eine Seite
     zurueck oder die App zu. */
  const z = Z.erzeuge({ fenster: {} });
  p('nichts offen, nichts verbraucht', z.zurueck(), false);
}

{
  /* Ein offenes Blatt verbraucht den Druck. */
  let zu = 0;
  const z = Z.erzeuge({ fenster: {} });
  z.anmelden(() => { zu++; return true; });
  p('verbraucht', z.zurueck(), true);
  p('und hat zugemacht', zu, 1);
}

{
  /* Ein Helfer, bei dem nichts offen ist, gibt weiter. */
  const z = Z.erzeuge({ fenster: {} });
  z.anmelden(() => false);
  p('gibt weiter', z.zurueck(), false);
}

{
  /* Zuletzt angemeldet heisst zuerst gefragt: Was spaeter aufging,
     liegt oben und geht zuerst zu. Sonst schliesst ein Zurueck das
     Menue, waehrend darueber noch ein Formular steht. */
  const reihe = [];
  const z = Z.erzeuge({ fenster: {} });
  z.anmelden(() => { reihe.push('unten'); return true; });
  z.anmelden(() => { reihe.push('oben'); return true; });
  z.zurueck();
  p('der obere zuerst', reihe, ['oben']);
}

{
  /* Nur einer pro Druck: Zwei Blaetter brauchen zwei Male Zurueck. */
  let a = true, b = true;
  const z = Z.erzeuge({ fenster: {} });
  z.anmelden(() => { if (!a) return false; a = false; return true; });
  z.anmelden(() => { if (!b) return false; b = false; return true; });
  p('erster Druck', z.zurueck(), true);
  p('zweiter Druck', z.zurueck(), true);
  p('dritter geht an Android', z.zurueck(), false);
}

{
  /* Ein Helfer, der wirft, darf die Taste nicht lahmlegen - sonst
     liesse sich die App nicht mehr schliessen, und niemand wuesste
     warum. */
  const stillerWarner = console.warn;
  console.warn = () => {};
  const z = Z.erzeuge({ fenster: {} });
  z.anmelden(() => { throw new Error('kaputt'); });
  z.anmelden(() => true);
  p('der naechste kommt dran', z.zurueck(), true);
  console.warn = stillerWarner;
}

{
  /* Und die Anmeldung bei Android. */
  const w = {};
  const z = Z.erzeuge({ fenster: w });
  p('angemeldet', z.registriereGlobal(), true);
  p('erreichbar', typeof w.HomeIQ.zurueck, 'function');
  z.anmelden(() => true);
  p('und ruft durch', w.HomeIQ.zurueck(), true);
}

{
  /* Neben driveAntwort, nicht an seiner Stelle. */
  const w = { HomeIQ: { driveAntwort: function () { return 'da'; } } };
  Z.erzeuge({ fenster: w }).registriereGlobal();
  p('driveAntwort bleibt', w.HomeIQ.driveAntwort(), 'da');
  p('zurueck kommt dazu', typeof w.HomeIQ.zurueck, 'function');
}

{
  /* Unsinn wird nicht angemeldet. */
  const z = Z.erzeuge({ fenster: {} });
  z.anmelden(null);
  z.anmelden('kein Helfer');
  p('nichts angenommen', z.anzahl(), 0);
  p('und kein Absturz', z.zurueck(), false);
}

console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
process.exit(fehler ? 1 : 0);
