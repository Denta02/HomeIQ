'use strict';

/**
 * Prüft die Startschicht gegen eine localStorage-Attrappe:
 * Erstaufbau, Änderung, Neustart, Zurücksetzen.
 */

const fs = require('fs');
const P = require('path').join(__dirname, '..', 'public') + '/';

function fenster(lager) {
  const win = {
    localStorage: {
      getItem: k => (k in lager ? lager[k] : null),
      setItem: (k,v) => { lager[k] = String(v); },
      removeItem: k => { delete lager[k]; }
    },
    setTimeout, clearTimeout, document: { addEventListener(){} }
  };
  ['fristen','hersteller','selbsthilfe','intervalle','brennstoff','objekt',
   'speicher','sync','drive','drive-web','belege','belegname','belege-drive','erinnerungen','app',
   'i18n','menue','belegleser','typenschild'].forEach(m => {
    new Function('window','module','document',
      fs.readFileSync(P+'js/'+m+'.js','utf8'))(win, {exports:{}}, win.document);
  });
  return win;
}

(async () => {
  const lager = {};
  let ok=0, fehler=0;
  /* Seit der Start lokal zuerst zeichnet, laeuft der Abgleich noch,
     wenn starten() zurueckkommt. Wer danach am Zustand dreht, muss
     abwarten - sonst prueft der Test eine Sekunde, die es im
     Gebrauch nicht gibt. */
  const ruhe = async (w) => {
    for (let i = 0; i < 200 && w.App.zustand.abgleichLaeuft; i++) {
      await new Promise((f) => setTimeout(f, 5));
    }
  };

  const p=(n,i,s)=>{ if(JSON.stringify(i)===JSON.stringify(s)) ok++;
    else {fehler++; console.log('FEHLER: '+n+'\n  ist:  '+JSON.stringify(i)+'\n  soll: '+JSON.stringify(s));} };

  // Sitzung 1: Start mit leerem Speicher -> leeres Zuhause
  const w1 = fenster(lager);
  const z1 = await w1.App.starten();
  p('leerer Anfangsbestand', z1.objekt.geraete.length, 0);
  p('Vorgabename', z1.objekt.name, 'Mein Zuhause');
  p('in den Speicher geschrieben', Object.keys(lager).includes('homeiq:objekt'), true);

  // Ein Gerät anlegen, wie es die Oberfläche tut
  const Beispiel = require('./beispiel.js');
  z1.objekt.geraete = JSON.parse(JSON.stringify(Beispiel.OBJEKT.geraete));
  await w1.App.speichern();
  p('zwei Geraete angelegt', z1.objekt.geraete.length, 2);

  // Änderung: Erledigung an einer Aufgabe
  const laptop = z1.objekt.geraete[0];
  laptop.aufgaben[0].erledigungen.push({ id:'erl_neu', datum:'2028-06-01', ausfuehrender:'selbst' });
  const r = await w1.App.speichern();
  p('Speichern erfolgreich', r.erfolg, true);

  // Sitzung 2: frischer Start, gleicher Speicher
  const w2 = fenster(lager);
  const z2 = await w2.App.starten();
  p('Erledigung ueberlebt',
    z2.objekt.geraete[0].aufgaben[0].erledigungen.some(e=>e.id==='erl_neu'), true);
  p('Lieferungen unveraendert', z2.objekt.geraete[1].lieferungen.length, 4);

  // Lieferung ergaenzen
  z2.objekt.geraete[1].lieferungen.push({ id:'lf_neu', datum:'2027-03-01', einheit:'liter',
    mengeHundertstel: 200000, gesamtCent: 190000, volltankung:true, lieferant:'Test' });
  await w2.App.speichern();

  const w3 = fenster(lager);
  const z3 = await w3.App.starten();
  p('Lieferung ueberlebt', z3.objekt.geraete[1].lieferungen.length, 5);
  p('Verbrauch rechnet weiter',
    w3.Brennstoff.verbrauchSpanne(z3.objekt.geraete[1].lieferungen,
      w3.Fristen.istGueltigesDatum, w3.Fristen.tageZwischen).belastbar, true);

  // Zuruecksetzen
  await w3.App.zuruecksetzen();
  p('Speicher geleert', lager['homeiq:objekt'], undefined);
  const w4 = fenster(lager);
  const z4 = await w4.App.starten();
  p('nach dem Leeren ohne Geraete', z4.objekt.geraete.length, 0);
  p('frischer Vorgabename', z4.objekt.name, 'Mein Zuhause');

  /* ---------- Haushalte ---------- */
  {
    const lagerH = {};
    const wh = fenster(lagerH);
    const zh = await wh.App.starten();
    p('ein Haushalt am Anfang', wh.App.haushalte().length, 1);
    p('der erste ist aktiv', wh.App.haushalte()[0].aktiv, true);
    p('Bestand haelt die Liste', zh.bestand.objekte.length, 1);
    p('objekt zeigt in die Liste', zh.objekt === zh.bestand.objekte[0], true);

    const zweiter = await wh.App.haushaltAnlegen('Ferienhaus');
    p('zwei Haushalte', wh.App.haushalte().length, 2);
    p('der neue ist aktiv', zweiter.id, zh.objekt.id);
    p('neuer Haushalt leer', zweiter.geraete.length, 0);
    p('gemerkt fuer den naechsten Start',
      JSON.parse(lagerH['homeiq:einstellungen']).haushalt, zweiter.id);

    /* Ein Gerät gehört in genau einen Haushalt. */
    zweiter.geraete.push({ id:'g_fh', name:'Rasenmäher', geaendert:'2027-01-01T00:00:00Z' });
    await wh.App.speichern();
    const erster = wh.App.haushalte().filter(h => !h.aktiv)[0];
    p('nur der neue hat das Geraet', wh.App.haushalte().map(h=>h.geraete).sort(), [0,1]);

    /* Wechseln, umbenennen, wiederfinden */
    await wh.App.haushaltWechseln(erster.id);
    p('gewechselt', wh.App.zustand.objekt.id, erster.id);
    p('anderer Haushalt ohne das Geraet', wh.App.zustand.objekt.geraete.length, 0);
    await wh.App.haushaltUmbenennen(erster.id, '  Stadtwohnung  ');
    p('umbenannt und beschnitten', wh.App.zustand.objekt.name, 'Stadtwohnung');
    p('leerer Name faellt auf die Vorgabe',
      (await wh.App.haushaltUmbenennen(erster.id, '   ')).name, 'Mein Zuhause');

    p('Geraet im anderen Haushalt gefunden',
      wh.App.haushaltFuerGeraet('g_fh').id, zweiter.id);
    p('unbekanntes Geraet nirgends', wh.App.haushaltFuerGeraet('gibtsnicht'), null);

    /* Neustart: beides ist da, der zuletzt gewaehlte ist offen */
    const wh2 = fenster(lagerH);
    const zh2 = await wh2.App.starten();
    p('beide Haushalte ueberleben', zh2.bestand.objekte.length, 2);
    p('zuletzt gewaehlter ist offen', zh2.objekt.id, erster.id);
    p('das Geraet ist noch im anderen',
      wh2.App.haushaltFuerGeraet('g_fh').geraete.length, 1);

    /* Loeschen */
    await wh2.App.haushaltWechseln(zweiter.id);
    p('zu loeschenden gewaehlt', wh2.App.zustand.objekt.id, zweiter.id);
    p('geloescht', await wh2.App.haushaltLoeschen(zweiter.id), true);
    p('einer bleibt', wh2.App.haushalte().length, 1);
    p('der verbliebene ist offen', wh2.App.zustand.objekt.id, erster.id);
    p('Geraet ist mit weg', wh2.App.haushaltFuerGeraet('g_fh'), null);
    p('unbekannte id loescht nichts', await wh2.App.haushaltLoeschen('gibtsnicht'), false);

    /* Der letzte Haushalt laesst sich loeschen, aber es bleibt einer:
       eine App ohne Haushalt haette keinen Ort fuers erste Geraet. */
    await wh2.App.haushaltLoeschen(erster.id);
    p('nie ganz ohne Haushalt', wh2.App.haushalte().length, 1);
    p('der neue ist leer', wh2.App.zustand.objekt.geraete.length, 0);

    /* Eine veraltete Kennung in den Einstellungen darf nicht leer starten */
    lagerH['homeiq:einstellungen'] = JSON.stringify({ haushalt: 'weg_damit' });
    const wh3 = fenster(lagerH);
    const zh3 = await wh3.App.starten();
    p('unbekannte Kennung faellt auf den ersten', zh3.objekt, zh3.bestand.objekte[0]);
  }

  /* Ein alter Stand aus Version 1 wird beim Start migriert. */
  {
    const altLager = { 'homeiq:objekt': JSON.stringify({
      schemaVersion: 1, id: 'obj_alt', name: 'Altes Haus',
      geaendert: '2026-05-01T10:00:00Z',
      geraete: [{ id: 'g1', name: 'Waschmaschine', geaendert: '2026-05-01T10:00:00Z' }]
    }) };
    const wa = fenster(altLager);
    const za = await wa.App.starten();
    p('alter Stand wird ein Haushalt', za.bestand.objekte.length, 1);
    p('Name uebernommen', za.objekt.name, 'Altes Haus');
    p('Geraet uebernommen', za.objekt.geraete.length, 1);
    p('weiterer Haushalt laesst sich anlegen',
      (await wa.App.haushaltAnlegen('Zweitwohnung')) !== null, true);
    p('danach zwei', wa.App.haushalte().length, 2);
  }

  // Lagetext
  p('Lagetext nennt Speicher', w4.App.lageText().indexOf('lokal gespeichert')!==-1, true);
  /* Der Drive-Zustand steht nicht mehr hier, sondern in der Zeile
     mit dem Punkt und dem Schalter. Ein Zustand an zwei Orten lief
     auseinander: "Drive wartet" neben "Drive aktuell", weil dieser
     Text nur beim Neuzeichnen entsteht und jene Zeile am Abgleich
     haengt. */
  p('Lagetext nennt Drive nicht mehr', w4.App.lageText().indexOf('Drive')!==-1, false);
  p('aber weiterhin beschaedigte Daten und Belege',
    typeof w4.App.lageText(), 'string');

    /* --- Anmeldung beim Start nachholen --- */

  /* Wer schon einmal angemeldet war und den Abgleich eingeschaltet
     hat, soll die App oeffnen und verbunden sein. Zugriffstoken
     leben eine Stunde, der Abgleich soll ueber Tage laufen. */
  function driveFalle(o) {
    const t = { still: 0, laut: 0 };
    return {
      _t: t,
      status: () => ({ angemeldet: !!o.angemeldet, konto: o.konto || null,
        verbunden: o.verbunden !== undefined ? o.verbunden : !!o.konto }),
      stillAnmelden: () => { t.still++; return Promise.resolve(!!o.stillKlappt); },
      anmelden: () => { t.laut++; return o.lautKlappt === false
        ? Promise.reject(new Error('blockiert')) : Promise.resolve(true); }
    };
  }

  {
    const w = fenster({});
    await w.App.starten();
    const dr = driveFalle({ konto: 'a@b.de', stillKlappt: true });
    w.App.zustand.drive = dr;
    w.App.zustand.sync.schalterLesen = () => Promise.resolve(true);
    p('still geklappt', await w.App.anmeldungNachholen(), true);
    p('leise versucht', dr._t.still, 1);
    p('kein Fenster noetig', dr._t.laut, 0);
  }

  {
    const w = fenster({});
    await w.App.starten();
    const dr = driveFalle({ konto: 'a@b.de', stillKlappt: false });
    w.App.zustand.drive = dr;
    w.App.zustand.sync.schalterLesen = () => Promise.resolve(true);
    p('dann eben mit Fenster', await w.App.anmeldungNachholen(), true);
    p('erst leise', dr._t.still, 1);
    p('dann laut', dr._t.laut, 1);
  }

  {
    /* Blockiert der Browser das Fenster, bleibt es eben aus. Kein
       Absturz, kein Fehler - der Schalter bleibt der Weg. */
    const w = fenster({});
    await w.App.starten();
    const dr = driveFalle({ konto: 'a@b.de', stillKlappt: false, lautKlappt: false });
    w.App.zustand.drive = dr;
    w.App.zustand.sync.schalterLesen = () => Promise.resolve(true);
    p('still gescheitert, nicht geplatzt', await w.App.anmeldungNachholen(), false);
  }

  {
    /* Wer nie angemeldet war, bekommt beim Oeffnen nichts vorgesetzt. */
    const w = fenster({});
    await w.App.starten();
    const dr = driveFalle({ konto: null });
    w.App.zustand.drive = dr;
    w.App.zustand.sync.schalterLesen = () => Promise.resolve(true);
    p('nie angemeldet: nichts', await w.App.anmeldungNachholen(), false);
    p('nicht einmal leise', dr._t.still, 0);
  }

  {
    /* In der App aber schon: Der erste Start nach einer
       Neuinstallation ist genau der Moment, in dem gefragt werden
       muss. Ohne sie legt das Telefon still eine zweite,
       leere Datenhaltung an - am 25.12.2026 hat das sieben Geraete
       in Drive ueberschrieben. */
    const w = fenster({});
    await w.App.starten();
    w.HomeIQBruecke = { driveStatus: () => '{"angemeldet":false}' };
    const dr = driveFalle({ konto: null });
    w.App.zustand.drive = dr;
    w.App.zustand.sync.schalterLesen = () => Promise.resolve(true);
    /* Seit dem 31.12.2026 stellt erst die Seite ihre Frage. */
    p('frische App: kein Google-Fenster aus dem Nichts',
      [await w.App.anmeldungNachholen(), dr._t.laut + dr._t.still], [false, 0]);
    await w.App.einstellungSetzen('driveGefragt', 'anmelden');
    p('nach dem Ja wird angemeldet', await w.App.anmeldungNachholen(), true);
    p('und zwar mit Fenster', dr._t.laut, 1);
    delete w.HomeIQBruecke;
  }

  {
    /* "Nur auf diesem Geraet" gilt auch dort: Der Schalter wird vor
       dem Fenster gelesen, nicht danach. */
    const w = fenster({});
    await w.App.starten();
    w.HomeIQBruecke = { driveStatus: () => '{"angemeldet":false}' };
    const dr = driveFalle({ konto: null });
    w.App.zustand.drive = dr;
    w.App.zustand.sync.schalterLesen = () => Promise.resolve(false);
    p('frische App, aber abgewaehlt', await w.App.anmeldungNachholen(), false);
    p('kein Fenster', dr._t.laut + dr._t.still, 0);
    delete w.HomeIQBruecke;
  }

  {
    /* "Nur auf diesem Geraet" wird respektiert - und zwar nach dem
       gespeicherten Schalter, nicht nach der Vorgabe. Diese
       Funktion laeuft vor beimStart; istAktiv() stuende dort noch
       auf "an" und wuerde doch ein Fenster oeffnen. */
    const w = fenster({});
    await w.App.starten();
    const dr = driveFalle({ konto: 'a@b.de', stillKlappt: true });
    w.App.zustand.drive = dr;
    w.App.zustand.sync.schalterLesen = () => Promise.resolve(false);
    p('abgeschaltet bleibt abgeschaltet', await w.App.anmeldungNachholen(), false);
    p('nichts versucht', dr._t.still + dr._t.laut, 0);
  }

    {
    /* Ohne Adresse, aber mit Vermerk: Es wird nachgeholt. Die
       Adresse haengt an einem zweiten Aufruf, der scheitern darf. */
    const w = fenster({});
    await w.App.starten();
    const dr = driveFalle({ konto: null, verbunden: true, stillKlappt: true });
    w.App.zustand.drive = dr;
    w.App.zustand.sync.schalterLesen = () => Promise.resolve(true);
    p('Vermerk reicht', await w.App.anmeldungNachholen(), true);
    p('leise versucht', dr._t.still, 1);
  }

    /* --- Anmeldefenster geschlossen --- */

  /* Dennis, 31.12.2026: Wird das Fenster geschlossen, soll gefragt
     werden, ob offline weitergearbeitet wird - und nicht immer wieder
     das Fenster aufgehen. */
  const sitzung = () => { const l = {}; return { l, getItem: k => k in l ? l[k] : null,
    setItem: (k, v) => { l[k] = String(v); }, removeItem: k => { delete l[k]; } }; };
  const zuFalle = (o) => { const t = { laut: 0, an: false, zu: true };
    return { _t: t, status: () => ({ angemeldet: t.an, konto: 'a@b.de', verbunden: true }),
      laden: async () => null, sichern: async () => {},
      anmelden: () => { t.laut++; if (!t.zu) { t.an = true; return Promise.resolve(true); }
        const e = new Error(o && o.stoerung ? 'kein Netz' : 'Anmeldung abgebrochen.');
        if (!(o && o.stoerung)) e.abgebrochen = true; return Promise.reject(e); } }; };
  async function seite(dr, sz) {
    const w = fenster({}); w.sessionStorage = sz;
    await w.App.starten();
    while (w.App.zustand.abgleichLaeuft) await new Promise(r => setTimeout(r, 1));
    w.App.zustand.drive = dr;
    return w;
  }
  {
    const sz = sitzung(), dr = zuFalle();
    const w = await seite(dr, sz);
    w.App.zustand.sync.schalterLesen = () => Promise.resolve(true);
    await w.App.anmeldungNachholen();
    let gefragt = 0;
    w.App.beiAnmeldeAbbruch(() => { gefragt++; });
    p('Abbruch vor dem Anmelden der Seite geht nicht verloren', gefragt, 1);

    const w2 = await seite(dr, sz);
    w2.App.zustand.sync.schalterLesen = () => Promise.resolve(true);
    await w2.App.anmeldungNachholen();
    p('nächste Seite: kein zweites Fenster', dr._t.laut, 1);

    w2.App.beiAnmeldeAbbruch(() => { gefragt++; });
    p('und keine zweite Frage', gefragt, 1);
    await w2.App.anmeldungWiederholen();
    p('wieder geschlossen: wieder gefragt', [dr._t.laut, gefragt], [2, 2]);

    dr._t.zu = false;
    p('doch angemeldet', await w2.App.anmeldungWiederholen(), true);
    p('danach ist der Vermerk weg', Object.keys(sz.l).length, 0);
  }
  {
    const w = await seite(zuFalle(), sitzung());
    await w.App.offlineArbeiten();
    p('offline: Abgleich ist aus', w.App.zustand.sync.istAktiv(), false);
    p('und bleibt es beim nächsten Start', await w.App.zustand.sync.schalterLesen(), false);
    const neu = zuFalle(); w.App.zustand.drive = neu; w.sessionStorage = sitzung();
    await w.App.anmeldungNachholen();
    p('auch in einer neuen Sitzung kein Fenster', neu._t.laut, 0);
  }
  {
    const sz = sitzung(), w = await seite(zuFalle({ stoerung: true }), sz);
    w.App.zustand.sync.schalterLesen = () => Promise.resolve(true);
    let gefragt = 0; w.App.beiAnmeldeAbbruch(() => { gefragt++; });
    await w.App.anmeldungNachholen();
    p('eine Störung ist kein Abbruch', [gefragt, Object.keys(sz.l).length], [0, 0]);
  }

  /* Neuinstallation mit zurückgespielten Daten: `driveGefragt` und
     der Schalter kommen aus der Android-Sicherung und zählen nicht. */
  {
    const w = await seite(null, sitzung());
    const t = { offen: true, laut: 0, ab: 0, abGeht: true };
    w.HomeIQBruecke = {};
    w.App.zustand.drive = { startfrageOffen: () => t.offen, startfrageErledigt: () => { t.offen = false; },
      status: () => ({ angemeldet: false, konto: null }), laden: async () => null, sichern: async () => {},
      anmelden: async () => { t.laut++; },
      abmelden: () => { t.ab++; return t.abGeht ? Promise.resolve(true) : Promise.reject(new Error('nein')); } };
    await w.App.einstellungSetzen('driveGefragt', 'anmelden');
    p('offene Startfrage: kein Google-Fenster trotz alter Antwort',
      [await w.App.anmeldungNachholen(), t.laut], [false, 0]);

    t.abGeht = false;
    await w.App.offlineArbeiten();
    p('Nein, aber Abmelden scheitert: Drive bleibt zu, es wird wieder gefragt', [t.ab, t.offen], [1, true]);
    t.abGeht = true;
    await w.App.offlineArbeiten();
    p('Nein: abgemeldet und beantwortet', [t.ab, t.offen, w.App.zustand.sync.istAktiv(),
      await w.App.einstellungLesen('driveGefragt', null)], [2, false, false, 'nurLokal']);
    await w.App.offlineArbeiten();
    p('ohne offene Frage meldet "offline" niemanden ab', t.ab, 2);
    delete w.HomeIQBruecke;
  }

    /* --- Die Plattformfrage an einer Stelle --- */

  /* VehicleIQ beantwortet sie in jeder Drive-Funktion neu. Das ist
     verlaesslich, aber man muss daran denken - beim Belegabgleich
     hat HomeIQ es nur zufaellig richtig gemacht. */
  {
    const w = fenster({});
    await w.App.starten();
    const pl = w.App.plattform();
    p('kennt die Art', typeof pl.art, 'object');
    p('nennt den Webabgleich', typeof pl.webAbgleich, 'boolean');
    p('nennt die Belege', typeof pl.belege, 'boolean');
  }

  {
    /* Android: Die Webschicht gleicht nicht selbst ab. */
    const w = fenster({});
    await w.App.starten();
    w.App.zustand.driveArt = 'android';
    w.App.zustand.drive = { status: () => ({ angemeldet: true }) };
    const pl = w.App.plattform();
    p('android erkannt', pl.android, true);
    p('kein Webabgleich', pl.webAbgleich, false);
    p('keine Belege ohne Bruecke', pl.belege, false);
  }

  {
    /* Eine Bruecke, die Belege kann, wird auch so gemeldet. */
    const w = fenster({});
    await w.App.starten();
    w.App.zustand.driveArt = 'android';
    w.App.zustand.drive = { status: () => ({}), belegListe: () => Promise.resolve([]) };
    p('Belege moeglich', w.App.plattform().belege, true);
  }

    /* --- Neu laden, wenn andere Daten hereinkamen --- */

  /* Nach "Stand von Drive laden" blieb die Oberflaeche auf dem alten
     Stand stehen: Meldung "Uebernommen", Bildschirm unveraendert.
     Drei Wege stellen dieselbe Wahl, zwei haben neu geladen. */
  {
    const w = fenster({});
    await w.App.starten();
    let geladen = 0;
    w.location = { reload: () => { geladen++; } };
    p('Drive laden laedt neu', w.App.nachUebernahme('fern', { quelle: 'Drive übernommen' }), true);
    p('und zwar wirklich', geladen, 1);
    p('zusammenfuehren auch', w.App.nachUebernahme('zusammen', { quelle: 'zusammengeführt' }), true);
    p('lokal behalten nicht', w.App.nachUebernahme('lokal', { quelle: 'lokal behalten' }), false);
    p('nach einem Fehler nicht', w.App.nachUebernahme('fern', { fehler: 'ging nicht' }), false);
    p('ohne Ergebnis nicht', w.App.nachUebernahme('fern', null), false);
    p('insgesamt zweimal geladen', geladen, 2);
  }

  /* ---------- Löschen räumt die Belege mit ab ---------- */

  /* `Belege.aufraeumen` gab es von Anfang an und niemand rief es auf:
     Wer ein Gerät löschte, löschte seinen Eintrag, die Fotos und
     Rechnungen blieben unsichtbar in der IndexedDB liegen. */
  {
    const datei = (groesse) => ({ size: groesse, type: 'image/jpeg' });
    const w = fenster({});
    const z = await w.App.starten();
    z.objekt.geraete = [
      { id: 'g1', name: 'Heizung', dokumente: [{ id: 'd1', dateiname: 'a.jpg' }] },
      { id: 'g2', name: 'Waschmaschine', dokumente: [{ id: 'd2', dateiname: 'b.jpg' }] }
    ];
    await w.App.speichern();
    await z.belege.ablegen('d1', datei(1000));
    await z.belege.ablegen('d2', datei(2000));
    await z.belege.ablegen('d_alt', datei(3000));   // nie beschrieben

    p('nichts fehlt vorher', (await z.belege.liste()).length, 3);

    const r1 = await w.App.belegeAufraeumen();
    p('die verwaiste Datei faellt weg', r1.entfernt, 1);
    p('und meldet ihre Groesse', r1.bytes, 3000);
    p('die beschriebenen bleiben',
      (await z.belege.liste()).map(x => x.id).sort(), ['d1', 'd2']);

    // Ein Gerät löschen
    z.objekt.geraete = z.objekt.geraete.filter(g => g.id !== 'g1');
    await w.App.speichern();
    const r2 = await w.App.belegeAufraeumen();
    p('die Datei des Geraets geht mit', r2.entfernt, 1);
    p('nur die andere bleibt', (await z.belege.liste()).map(x => x.id), ['d2']);

    // Alle Geräte löschen
    z.objekt.geraete = [];
    await w.App.speichern();
    p('dann ist nichts mehr da', (await w.App.belegeAufraeumen()).entfernt, 1);
    p('wirklich nichts', (await z.belege.liste()).length, 0);
  }

  /* Diese Funktion ist scharf: Eine leere Liste raeumt alles ab.
     Auf einem Stand, der nicht geladen werden konnte, waere das
     Datenverlust statt Aufraeumen. */
  {
    const datei = (groesse) => ({ size: groesse, type: 'image/jpeg' });
    const w = fenster({});
    const z = await w.App.starten();
    await z.belege.ablegen('d1', datei(1000));

    z.defekt = true;
    p('beschaedigter Stand raeumt nichts', (await w.App.belegeAufraeumen()).entfernt, 0);
    z.defekt = false;

    const echt = z.bestand;
    z.bestand = { schemaVersion: 2 };               // objekte fehlt
    p('Stand ohne objekte raeumt nichts', (await w.App.belegeAufraeumen()).entfernt, 0);
    z.bestand = null;
    p('gar kein Stand raeumt nichts', (await w.App.belegeAufraeumen()).entfernt, 0);
    z.bestand = echt;

    p('die Datei liegt noch da', (await z.belege.liste()).length, 1);
  }

  /* "Konto löschen" verspricht in der Datenschutzerklärung "alle
     Daten auf diesem Gerät" - und liess bisher jedes Foto liegen. */
  {
    const datei = (groesse) => ({ size: groesse, type: 'image/jpeg' });
    const eigenes = {};
    const w = fenster(eigenes);
    const z = await w.App.starten();
    z.objekt.geraete = [{ id: 'g1', name: 'Heizung',
      dokumente: [{ id: 'd1', dateiname: 'a.jpg' }] }];
    await w.App.speichern();
    await z.belege.ablegen('d1', datei(1000));
    await z.belege.ablegen('d2', datei(2000));

    await w.App.zuruecksetzen();
    p('der Datenstand ist weg', eigenes['homeiq:objekt'], undefined);
    p('und auch jeder Beleg', (await z.belege.liste()).length, 0);
  }

  /* ---------- Erreicht das Löschen auch Drive? ---------- */

  /* Eine Löschung hält nur, wenn sie Drive erreicht: Beim nächsten
     Abgleich wird zusammengeführt, und ein Geraet, das nur noch
     dort steht, bleibt dabei erhalten. Steht hier gar nichts mehr,
     gewinnt Drive sogar ohne Rueckfrage. Also muss die Warnung vor
     dem Loeschen stehen. */
  {
    const w = fenster({});
    await w.App.starten();
    const z = w.App.zustand;

    function lage(drive, zusatz) {
      z.drive = Object.assign({ status: () => ({ verbunden: true, konto: 'a@b.de' }) },
        zusatz || {});
      z.sync = { zustand: () => Object.assign({ drive: drive }, (zusatz || {}).lage || {}) };
    }

    lage('aktuell');
    p('verbunden: keine Warnung', w.App.loeschHindernis(), null);
    lage('wartet');
    p('wartet: keine Warnung', w.App.loeschHindernis(), null);
    lage('laeuft');
    p('laeuft: keine Warnung', w.App.loeschHindernis(), null);

    lage('abgeschaltet');
    p('Schalter aus: Warnung', w.App.loeschHindernis(), 'abgeschaltet');
    lage('fehler');
    p('Drive unerreichbar: Warnung', w.App.loeschHindernis(), 'fehler');

    /* Nicht angemeldet sieht wie "abgeschaltet" aus, ist aber
       etwas anderes - und der Weg heraus ist ein anderer. */
    z.drive = { status: () => ({ verbunden: true }) };
    z.sync = { zustand: () => ({ drive: 'abgeschaltet', anmeldungFehlt: true }) };
    p('nicht angemeldet: eigener Grund', w.App.loeschHindernis(), 'anmeldung');

    /* Wer nie verbunden war, hat dort nichts liegen. Eine Warnung
       ueber Drive waere nur Laerm. */
    z.drive = { status: () => ({ verbunden: false, konto: null }) };
    z.sync = { zustand: () => ({ drive: 'abgeschaltet' }) };
    p('nie verbunden: keine Warnung', w.App.loeschHindernis(), null);

    z.drive = null;
    p('gar kein Drive: keine Warnung', w.App.loeschHindernis(), null);
  }

  /* ---------- Konto löschen trennt das Gerät ---------- */

  /* Sonst holt sich das Geraet beim naechsten Start alles aus Drive
     zurueck: Der Schalter stand weiter auf "an", das Konto war noch
     hinterlegt, und bei leerem lokalem Stand gewinnt Drive ohne
     Rueckfrage. Der Mensch loescht und sieht Sekunden spaeter alles
     wieder. */
  {
    const eigenes = {};
    const w = fenster(eigenes);
    const z = await w.App.starten();
    z.objekt.geraete = [{ id: 'g1', name: 'Heizung',
      dokumente: [{ id: 'd1', dateiname: 'a.jpg' }] }];
    await w.App.speichern();
    await z.belege.ablegen('d1', { size: 1000, type: 'image/jpeg' });

    const getan = [];
    const echterSync = z.sync;
    z.sync = { zustand: () => ({ drive: 'aktuell' }),
      abschalten: () => { getan.push('abgeschaltet'); return Promise.resolve(); } };
    z.drive = { status: () => ({ verbunden: true }),
      abmelden: () => { getan.push('abgemeldet'); return Promise.resolve(); } };

    await w.App.zuruecksetzen();

    p('der Abgleich wird abgeschaltet', getan.includes('abgeschaltet'), true);
    p('und das Geraet abgemeldet', getan.includes('abgemeldet'), true);
    p('erst trennen, dann loeschen', getan[0], 'abgeschaltet');
    p('der Datenstand ist weg', eigenes['homeiq:objekt'], undefined);
    p('und jeder Beleg', (await z.belege.liste()).length, 0);
    z.sync = echterSync;
  }

  {
    /* Scheitert das Trennen, wird trotzdem geloescht. Ein Geraet,
       auf dem die Daten bleiben, weil das Abmelden hakte, waere das
       schlechtere Ergebnis. */
    const eigenes = {};
    const w = fenster(eigenes);
    const z = await w.App.starten();
    z.objekt.geraete = [{ id: 'g1', name: 'Heizung' }];
    await w.App.speichern();

    z.sync = { zustand: () => ({ drive: 'aktuell' }),
      abschalten: () => Promise.reject(new Error('geht gerade nicht')) };
    z.drive = { status: () => ({ verbunden: true }),
      abmelden: () => Promise.reject(new Error('auch nicht')) };

    await w.App.zuruecksetzen();
    p('geloescht wird trotzdem', eigenes['homeiq:objekt'], undefined);
  }

  /* ---------- Erinnerungen gehen an die App ---------- */

  {
    const gesetzt = [];
    const w = fenster({});
    const z = await w.App.starten();
    await ruhe(w);
    z.drive = { status: () => ({ angemeldet: true }),
      erinnerungenSetzen: (l) => gesetzt.push(l) };

    z.objekt.geraete = [{ id: 'g1', name: 'Xiaomi TV', aufgaben: [], ansprueche: [{
      id: 'ans_1', art: 'gewaehrleistung_kauf', beginn: '2026-12-06',
      dauerMonate: 24, aktiv: true }] }];
    await w.App.speichern();

    p('die Liste geht hinueber', gesetzt.length >= 1, true);
    const letzte = gesetzt[gesetzt.length - 1];
    p('mit dem Anspruch', letzte.length, 1);
    p('und dem Enddatum', letzte[0].faellig, '2028-12-06');

    /* Zweimal dasselbe heisst nicht zweimal planen: Die Liste geht
       bei jedem Speichern hinueber, die Alarme sollen aber nicht
       bei jedem Tastendruck neu gestellt werden. */
    const vorher = gesetzt.length;
    await w.App.speichern();
    p('unveraendert wird nicht neu gesetzt', gesetzt.length, vorher);

    z.objekt.geraete[0].ansprueche[0].dauerMonate = 36;
    await w.App.speichern();
    p('nach einer Aenderung schon', gesetzt.length, vorher + 1);
    p('mit dem neuen Datum', gesetzt[gesetzt.length - 1][0].faellig, '2029-12-06');
  }

  {
    /* Ohne Bruecke passiert nichts - im Browser gibt es keine
       Benachrichtigung, die Tage spaeter noch kommt. */
    const w = fenster({});
    const z = await w.App.starten();
    await ruhe(w);
    z.drive = { status: () => ({ angemeldet: true }) };
    z.objekt.geraete = [{ id: 'g1', name: 'TV', aufgaben: [], ansprueche: [] }];
    let geworfen = null;
    try { await w.App.speichern(); } catch (e) { geworfen = e; }
    p('ohne Bruecke klaglos', geworfen, null);
  }

  /* ---------- Kein Belegabgleich auf einem leeren Stand ---------- */

  {
    /* Die erste Bremse, vor dem Weg nach Drive. Am 25.12.2026 hat
       sich eine frisch installierte App angemeldet und den
       Belegabgleich gestartet, waehrend ihr Stand noch leer war -
       acht Belege landeten im Papierkorb. */
    const w = fenster({});
    const z = await w.App.starten();
    await ruhe(w);
    let gefragt = 0;
    z.driveArt = 'android';
    z.drive = {
      status: () => ({ angemeldet: true }),
      belegListe: () => { gefragt++; return Promise.resolve([]); }
    };

    z.objekt.geraete = [];
    const r = await w.App.belegeAbgleichen();
    p('leerer Stand: gar nicht erst anfangen', gefragt, 0);
    p('und nichts entfernt', r.entfernt, 0);

    z.defekt = true;
    z.objekt.geraete = [{ id: 'g1', name: 'TV', dokumente: [] }];
    await w.App.belegeAbgleichen();
    p('beschaedigter Stand auch nicht', gefragt, 0);
    z.defekt = false;

    /* Mit Geraeten laeuft er wieder. */
    await w.App.belegeAbgleichen();
    p('mit Geraeten laeuft er', gefragt, 1);
  }

  /* ---------- Ein neuer Beleg geht sofort hinauf ---------- */

  {
    /* Bis zum 26.12.2026 wartete jedes Foto auf einen Knopfdruck
       in der Uebersicht. Bis dahin lag es auf genau einem Geraet:
       Auf dem zweiten standen die Seiten in der Liste - die Daten
       gehen von selbst - und beim Antippen kam "Die Datei zu
       diesem Beleg ist nicht auffindbar". */
    const w = fenster({});
    const z = await w.App.starten();
    await ruhe(w);

    const hoch = [];
    z.driveArt = 'android';
    z.drive = {
      status: () => ({ angemeldet: true }),
      belegListe: () => Promise.resolve([]),
      belegSichern: (id) => { hoch.push(id); return Promise.resolve('dr-' + id); }
    };
    await z.belege.ablegen('dok_1', 'bytes', { dateiname: 's1.jpg', mime: 'image/jpeg' });

    const dok = { id: 'dok_1', dateiname: 's1.jpg', mime: 'image/jpeg' };
    const r = await w.App.belegHochladen(dok);
    p('sofort hochgeladen', r.erfolg, true);
    p('genau diese eine Datei', hoch.join(','), 'dok_1');
    p('Kennung gemerkt', dok.driveFileId, 'dr-dok_1');

    /* Nichts gelistet und nichts geloescht: Aufraeumen heisst
       entscheiden, was niemand mehr braucht, und das kann mitten
       im Anlegen eines Geraets niemand beurteilen. */
    p('kein zweites Senden', (await w.App.belegHochladen(dok)).grund, 'schonDort');
    p('und wirklich nur einmal gesendet', hoch.length, 1);
  }

  /* ---------- Liegengebliebene Belege ---------- */

  {
    /* Wer im Heizungskeller ohne Netz eine Rechnung fotografiert,
       hat sie danach auf genau einem Geraet - und die App zeigt
       sie an, als waere alles in Ordnung. Versucht hat es bis zum
       29.12.2026 niemand ein zweites Mal. */
    const w = fenster({});
    const z = await w.App.starten();
    await ruhe(w);

    let scheitert = true;
    z.driveArt = 'android';
    z.objekt.geraete = [{ id: 'g1', dokumente: [{ id: 'dok_k', typ: 'kaufbeleg' }] }];
    await z.belege.ablegen('dok_k', 'bytes', { dateiname: 'r.pdf' });
    z.drive = {
      status: () => ({ angemeldet: true }),
      belegListe: () => Promise.resolve([]),
      belegSichern: () => scheitert
        ? Promise.reject(new Error('kein Netz'))
        : Promise.resolve('dr-k')
    };

    const dok = z.objekt.geraete[0].dokumente[0];
    await w.App.belegHochladen(dok);
    p('der Fehlschlag ist vermerkt', w.App.offeneBelege().length, 1);
    p('und zwar am Dokument', !!dok.hochOffen, true);

    /* Beim naechsten Anlass - nicht beim Start, der soll kurz
       bleiben. */
    scheitert = false;
    const bericht = await w.App.offeneNachholen();
    p('nachgeholt', bericht.geschafft, 1);
    p('nichts bleibt offen', w.App.offeneBelege().length, 0);
    p('und die Kennung steht', dok.driveFileId, 'dr-k');
  }

  {
    /* Die Info nach dem Laden einer Sicherung geht erst weg, wenn der
       Belegabgleich wirklich lief. */
    const w = fenster({});
    const z = await w.App.starten();
    await ruhe(w);
    const info = () => w.App.einstellungLesen('geladen', null);
    await w.App.einstellungSetzen('geladen', { geraete: 1 });
    z.driveArt = 'android';
    z.objekt.geraete = [{ id: 'g1', dokumente: [{ id: 'dok_i', typ: 'bild' }] }];
    await z.belege.ablegen('dok_i', 'x', {});
    let an = false, kaputt = true;
    z.drive = { status: () => ({ angemeldet: an }), belegListe: () => Promise.resolve([]),
      belegSichern: () => kaputt ? Promise.reject(new Error('kein Netz')) : Promise.resolve('dr') };
    await w.App.belegeAbgleichen();
    p('nicht angemeldet: Die Info bleibt', !!(await info()), true);
    an = true; await w.App.belegeAbgleichen();
    p('mit Fehlern auch', !!(await info()), true);
    kaputt = false; await w.App.belegeAbgleichen();
    p('nach dem Abgleich ist sie weg', await info(), null);
  }

  /* 31.12.2026: Nach einer Neuinstallation stand "1 Beleg liegt nur auf
     diesem Gerät", und der Knopf tat nichts. Die Datei lag gar nicht
     hier, sondern in Drive. */
  const verlegt = async (fern, o) => {
    const w = fenster({});
    const z = await w.App.starten();
    await ruhe(w);
    const t = { hoch: 0, geholt: 0 };
    z.driveArt = 'android';
    z.objekt.geraete = [{ id: 'g1', dokumente: [{ id: 'dok_v', typ: 'typenschild', hochOffen: true }] }];
    z.drive = { status: () => ({ angemeldet: true }),
      belegListe: () => o && o.stoerung ? Promise.reject(new Error('kein Netz')) : Promise.resolve(fern),
      belegSichern: () => { t.hoch++; return Promise.resolve('dr-v'); },
      belegHolen: () => { t.geholt++; return Promise.resolve('foto'); } };
    return { w, t, dok: z.objekt.geraete[0].dokumente[0] };
  };
  {
    const { w, t, dok } = await verlegt([{ driveId: 'dr-v', beleg: 'dok_v' }]);
    p('fehlt hier, statt nur hier zu liegen', await w.App.offeneLage(), { hier: 0, fehlt: 1 });
    p('wird aus Drive geholt', await w.App.offeneNachholen(), { versucht: 1, geschafft: 0, geholt: 1, fehlt: 0 });
    p('nichts hochgeladen, eine Datei geholt', [t.hoch, t.geholt], [0, 1]);
    p('danach ist nichts mehr offen, und die Kennung steht',
      [await w.App.offeneLage(), dok.driveFileId, 'hochOffen' in dok], [{ hier: 0, fehlt: 0 }, 'dr-v', false]);
    p('und die Datei liegt hier', !!(await w.App.zustand.belege.holen('dok_v')).inhalt, true);
  }
  {
    const { w, dok } = await verlegt([]);
    p('weder hier noch in Drive', await w.App.offeneNachholen(), { versucht: 1, geschafft: 0, geholt: 0, fehlt: 1 });
    p('der Vermerk bleibt: Ein anderes Gerät hat ihn vielleicht', dok.hochOffen, true);
  }
  {
    const { w, dok } = await verlegt([], { stoerung: true });
    p('kein Netz heißt nicht "nirgends"', await w.App.offeneNachholen(), { versucht: 1, geschafft: 0, geholt: 0, fehlt: 0 });
    p('und der Vermerk bleibt', dok.hochOffen, true);
  }
  {
    const { w } = await verlegt([]);
    await w.App.zustand.belege.ablegen('dok_v', 'foto', {});
    p('liegt er wirklich hier, zählt er als hier', await w.App.offeneLage(), { hier: 1, fehlt: 0 });
  }

  {
    /* Ohne Drive-Anbindung oder ohne Datei ist nichts
       liegengeblieben - das sind Zustaende, keine Fehlschlaege.
       Sonst meldete die Uebersicht einen Rueckstand, den es nicht
       gibt. */
    const w = fenster({});
    const z = await w.App.starten();
    await ruhe(w);
    z.objekt.geraete = [{ id: 'g1', dokumente: [{ id: 'dok_n', typ: 'kaufbeleg' }] }];

    await w.App.belegHochladen(z.objekt.geraete[0].dokumente[0]);
    p('kein Vermerk ohne Drive', w.App.offeneBelege().length, 0);
  }

  /* ---------- Kennungen ueberleben den Austausch des Standes ---------- */

  {
    /* Zehn Dateien dauern eine halbe Minute. In dieser Zeit kann
       der Datenabgleich zustand.bestand gegen eine frisch aus
       Drive gelesene Fassung tauschen. Dann zeigen die Dokumente,
       die der Belegabgleich in der Hand haelt, ins Leere - und
       die Kennungen waeren still verloren. Genau so sind am
       26.12.2026 zehn Stueck verschwunden, waehrend die Dateien
       oben ankamen. */
    const w = fenster({});
    const z = await w.App.starten();
    await ruhe(w);

    z.driveArt = 'android';
    z.objekt.geraete = [{ id: 'g1', dokumente: [{ id: 'dok_x', typ: 'kaufbeleg' }] }];
    await z.belege.ablegen('dok_x', 'bytes', { dateiname: 'r.pdf' });

    z.drive = {
      status: () => ({ angemeldet: true }),
      belegListe: () => Promise.resolve([]),
      belegSichern: () => {
        /* Mitten im Hochladen tauscht der Datenabgleich den Stand:
           dieselben Daten, aber frisch aus Drive gelesen, also
           andere Objekte. */
        z.bestand = JSON.parse(JSON.stringify(z.bestand));
        return Promise.resolve('dr-neu');
      }
    };

    await w.App.belegeAbgleichen();
    const dok = w.App.zustand.bestand.objekte
      .reduce((a, o) => a.concat(o.geraete || []), [])
      .reduce((a, g) => a.concat(g.dokumente || []), [])
      .filter(d => d.id === 'dok_x')[0];
    p('die Kennung steht im Stand, der gilt', dok && dok.driveFileId, 'dr-neu');
  }

  /* ---------- Ein Bild, das nur in Drive liegt ---------- */

  {
    /* Das Geraetebild entsteht auf dem Telefon. Im Browser lag es
       nie im Belegspeicher - und blieb unsichtbar, obwohl die
       Datei in Drive liegt. Belege kannten diesen Weg seit je;
       ein Bild ist nichts anderes als ein Dokument der Art
       "bild". */
    const w = fenster({});
    const z = await w.App.starten();
    await ruhe(w);

    let geholt = [];
    z.driveArt = 'android';
    z.drive = {
      status: () => ({ angemeldet: true }),
      belegListe: () => Promise.resolve([{ driveId: 'dr-bild', beleg: 'dok_b' }]),
      belegHolen: (driveId) => { geholt.push(driveId); return Promise.resolve('BILDBYTES'); }
    };
    z.objekt.geraete = [{ id: 'g1', name: 'TV', bildId: 'dok_b', dokumente: [
      { id: 'dok_b', typ: 'bild', dateiname: 'b.jpg', mime: 'image/jpeg' }
    ] }];

    const inhalt = await w.App.belegBesorgen('dok_b');
    p('Bild aus Drive geholt', inhalt, 'BILDBYTES');
    p('ueber die richtige Datei', geholt.join(','), 'dr-bild');

    /* Jetzt liegt es lokal - der zweite Blick geht nicht mehr
       nach Drive. */
    const nochmal = await w.App.belegBesorgen('dok_b');
    p('beim zweiten Mal lokal', nochmal, 'BILDBYTES');
    p('und kein zweiter Weg nach Drive', geholt.length, 1);
  }

  {
    /* Ohne Anmeldung kein Weg nach Drive - und keine Ausnahme. */
    const w = fenster({});
    const z = await w.App.starten();
    await ruhe(w);
    let gefragt = 0;
    z.driveArt = 'android';
    z.drive = {
      status: () => ({ angemeldet: false }),
      belegListe: () => { gefragt++; return Promise.resolve([]); },
      belegHolen: () => { gefragt++; return Promise.resolve('x'); }
    };
    z.objekt.geraete = [{ id: 'g1', dokumente: [{ id: 'dok_c', typ: 'bild' }] }];
    p('nicht angemeldet: nichts', await w.App.belegBesorgen('dok_c'), null);
    p('und nichts gefragt', gefragt, 0);

    /* Eine Kennung, die in keinem Datensatz steht, gibt es nicht. */
    z.drive.status = () => ({ angemeldet: true });
    p('unbekannte Kennung: nichts', await w.App.belegBesorgen('gibtsnicht'), null);
  }

  {
    /* Ohne Anmeldung oder auf einem beschaedigten Stand bleibt es
       still - der Beleg liegt lokal, der Abgleich nimmt ihn mit. */
    const w = fenster({});
    const z = await w.App.starten();
    await ruhe(w);
    let gefragt = 0;
    z.driveArt = 'android';
    z.drive = {
      status: () => ({ angemeldet: false }),
      belegListe: () => Promise.resolve([]),
      belegSichern: () => { gefragt++; return Promise.resolve('x'); }
    };
    const a = await w.App.belegHochladen({ id: 'dok_9' });
    p('nicht angemeldet: nichts gesendet', gefragt, 0);
    p('und kein Fehler geworfen', a.erfolg, false);

    z.drive.status = () => ({ angemeldet: true });
    z.defekt = true;
    await w.App.belegHochladen({ id: 'dok_9' });
    p('beschaedigter Stand auch nicht', gefragt, 0);
  }

  /* ---------- Lokal zuerst, Drive hinterher ---------- */

  {
    /* Die Zusage in einem Satz: Die Seite steht, auch wenn Drive
       nie antwortet. Vorher wartete jeder Seitenwechsel auf
       Anmeldung und Download, bevor das erste Pixel kam. */
    const lager = {};
    {
      const vor = fenster(lager);
      const z = await vor.App.starten();
      z.objekt.name = 'Brückenstr. 3';
      z.objekt.geraete = [{ id: 'g1', name: 'Heizung' }];
      await vor.App.speichern();
    }

    const w = fenster(lager);
    /* Ein Drive, das nie antwortet. */
    w.App.zustand.drive = {
      status: () => ({ angemeldet: true, konto: 'a@b.de' }),
      laden: () => new Promise(() => { }),
      sichern: () => new Promise(() => { })
    };
    w.App.zustand.driveArt = 'web';

    const fertig = await Promise.race([
      w.App.starten(),
      new Promise((f) => setTimeout(() => f('zu langsam'), 400))
    ]);

    p('der Start wartet nicht auf Drive', fertig === 'zu langsam', false);
    p('und bringt die Daten mit', fertig.objekt && fertig.objekt.name, 'Brückenstr. 3');
    p('samt Geraeten', fertig.objekt.geraete.length, 1);
    p('der Abgleich laeuft noch', fertig.abgleichLaeuft, true);
  }

  {
    /* Der Hintergrundabgleich darf den Stand nicht unter der
       Oberflaeche austauschen. Wer in dieser Sekunde einen
       Haushalt anlegt, soll ihn behalten. */
    const lager = {};
    const w = fenster(lager);
    let antworten;
    w.App.zustand.drive = {
      status: () => ({ angemeldet: true, konto: 'a@b.de' }),
      laden: () => new Promise((f) => { antworten = f; }),
      sichern: () => Promise.resolve({ erfolg: true })
    };
    w.App.zustand.driveArt = 'web';

    const z = await w.App.starten();
    const zweiter = await w.App.haushaltAnlegen('Ferienhaus');
    p('zwei Haushalte angelegt', w.App.haushalte().length, 2);

    /* Jetzt antwortet Drive - mit dem alten Stand von vorhin. */
    if (antworten) antworten(null);
    /* Auf den Zustand warten, nicht auf die Uhr: Eine feste Pause
       macht den Test mal gruen und mal rot, und dann glaubt ihm
       niemand mehr. */
    for (let i = 0; i < 200 && z.abgleichLaeuft; i++) {
      await new Promise((f) => setTimeout(f, 5));
    }
    p('der Abgleich ist durch', z.abgleichLaeuft, false);

    p('der neue Haushalt ueberlebt', w.App.haushalte().length, 2);
    p('und ist noch auffindbar',
      w.App.haushalte().some(h => h.id === zweiter.id), true);
  }

  {
    /* Der 25.12.2026, 22:23, als Test.
       ---------------------------------------------------------
       Frisch installierte App: lokal nichts, in Drive sieben
       Geraete. Die Anmeldung klappt, der Abgleich laeuft an. Was
       dabei NICHT passieren darf: dass das leere "Mein Zuhause",
       das die App sich beim Start selbst ausgedacht hat, nach
       Drive geht - und dass es den Stand aus Drive verdraengt,
       bloss weil sein Zeitstempel juenger ist. Beides ist an
       diesem Abend passiert. */
    const lager = {};
    const w = fenster(lager);
    const inDrive = {
      schemaVersion: 2,
      geaendert: '2026-12-25T19:35:00.000Z',
      objekte: [{ id: 'o1', name: 'Mein Zuhause', geaendert: '2026-12-25T19:35:00.000Z',
                  geraete: [{ id: 'g1', name: 'Waschmaschine' },
                            { id: 'g2', name: 'Heizung' }] }]
    };
    let geschrieben = null;
    let antworten;
    w.App.zustand.drive = {
      status: () => ({ angemeldet: true, konto: 'a@b.de' }),
      laden: () => new Promise((f) => { antworten = f; }),
      sichern: (o) => { geschrieben = o; return Promise.resolve({ erfolg: true }); }
    };
    w.App.zustand.driveArt = 'web';

    const z = await w.App.starten();
    p('die Seite steht sofort', !!z.bestand, true);
    p('mit dem erfundenen Zuhause', z.objekt.geraete.length, 0);
    p('und das ging nicht nach Drive', geschrieben, null);

    /* Jetzt erst antwortet Drive - wie an jenem Abend, Sekunden
       nach der Anmeldung. Abgewartet wird, bis der Abgleich
       ueberhaupt gefragt hat. */
    for (let i = 0; i < 200 && !antworten; i++) {
      await new Promise((f) => setTimeout(f, 5));
    }
    p('der Abgleich hat Drive gefragt', typeof antworten, 'function');
    antworten(inDrive);
    for (let i = 0; i < 400 && z.abgleichLaeuft; i++) {
      await new Promise((f) => setTimeout(f, 5));
    }
    p('der Abgleich ist durch', z.abgleichLaeuft, false);
    p('die Geraete sind da', z.bestand.objekte[0].geraete.length, 2);
    p('und zwar die aus Drive', z.bestand.objekte[0].geraete[0].name, 'Waschmaschine');
    p('nichts Leeres nach Drive geschickt',
      !geschrieben || (geschrieben.objekte && geschrieben.objekte[0].geraete.length > 0), true);
  }

  {
    /* Die Gegenprobe, damit der Schutz von vorhin nicht faellt:
       Wer waehrend des Abgleichs etwas anlegt, behaelt es - auch
       wenn Drive danach mit einem aelteren Stand kommt. */
    const lager = {};
    const w = fenster(lager);
    let antworten;
    w.App.zustand.drive = {
      status: () => ({ angemeldet: true, konto: 'a@b.de' }),
      laden: () => new Promise((f) => { antworten = f; }),
      sichern: () => Promise.resolve({ erfolg: true })
    };
    w.App.zustand.driveArt = 'web';

    const z = await w.App.starten();
    const meins = await w.App.haushaltAnlegen('Ferienhaus');
    for (let i = 0; i < 200 && !antworten; i++) {
      await new Promise((f) => setTimeout(f, 5));
    }
    antworten({ schemaVersion: 2, geaendert: '2020-01-01T00:00:00.000Z',
      objekte: [{ id: 'alt', name: 'Uralt', geraete: [] }] });
    for (let i = 0; i < 400 && z.abgleichLaeuft; i++) {
      await new Promise((f) => setTimeout(f, 5));
    }
    p('das Angelegte bleibt',
      w.App.haushalte().some(h => h.id === meins.id), true);
  }

  {
    /* Die Adresse des eigenen Servers.
       Im Browser relativ: Die Seite kommt von dort, und ein lokaler
       Server soll sich selbst fragen und nicht die Wolke. */
    const w = fenster({});
    p('ohne Bruecke relativ', w.App.serverUrl('api/ki'), 'api/ki');

    w.HOMEIQ_SERVER = 'https://beispiel.run.app';
    p('mit Adresse, aber ohne Bruecke: trotzdem relativ',
      w.App.serverUrl('api/ki'), 'api/ki');

    /* In der App absolut - dort liegt die Oberflaeche unter
       appassets.androidplatform.net, und 'api/ki' zeigt ins Leere. */
    w.HomeIQBruecke = { driveStatus: () => '{}' };
    p('in der App absolut', w.App.serverUrl('api/ki'),
      'https://beispiel.run.app/api/ki');
    p('auch mit fuehrendem Schraegstrich', w.App.serverUrl('/api/ki'),
      'https://beispiel.run.app/api/ki');

    w.HOMEIQ_SERVER = 'https://beispiel.run.app/';
    p('und mit Schraegstrich am Ende kein doppelter',
      w.App.serverUrl('api/ki'), 'https://beispiel.run.app/api/ki');

    /* Eine aeltere APK ohne hinterlegte Adresse faellt auf relativ
       zurueck - dann fehlt die KI wie bisher, aber nichts bricht. */
    w.HOMEIQ_SERVER = '';
    p('ohne Adresse relativ', w.App.serverUrl('api/ki'), 'api/ki');
    delete w.HomeIQBruecke;
  }

  console.log('\n'+ok+' bestanden, '+fehler+' fehlgeschlagen');
  process.exit(fehler?1:0);
})();
