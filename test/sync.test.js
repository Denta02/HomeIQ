const Sync = require('../public/js/sync.js');
const S = require('../public/js/speicher.js');
let ok=0, fehler=0;
function p(n,ist,soll){const g=JSON.stringify(ist)===JSON.stringify(soll);
 if(g)ok++;else{fehler++;console.log('FEHLER: '+n+'\n  ist:  '+JSON.stringify(ist)+'\n  soll: '+JSON.stringify(soll));}}

/* Steuerbare Uhr und Timer */
function umgebung(){
  let zeit = 1000000;
  const geplant = [];
  return {
    jetzt: ()=>zeit,
    vor: (ms)=>{ zeit += ms; },
    setTimeoutFn: (fn, ms)=>{ const id={fn, faellig: zeit+ms}; geplant.push(id); return id; },
    clearTimeoutFn: (id)=>{ const i=geplant.indexOf(id); if(i>=0) geplant.splice(i,1); },
    // alle faelligen Timer feuern und Promises durchlaufen lassen
    async lauf(ms){
      zeit += (ms||0);
      for(let runde=0; runde<10; runde++){
        const dran = geplant.filter(t=>t.faellig<=zeit);
        dran.forEach(t=>{ const i=geplant.indexOf(t); if(i>=0) geplant.splice(i,1); t.fn(); });
        await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
      }
    },
    offeneTimer: ()=>geplant.length
  };
}

function driveAttrappe(opts){
  const o = opts||{};
  return {
    stand: o.stand!==undefined ? o.stand : null,
    schreibVersuche: 0,
    fehlerRest: o.fehlerRest||0,
    ladeFehler: o.ladeFehler||false,
    laden(){ return this.ladeFehler ? Promise.reject(new Error('offline')) : Promise.resolve(this.stand); },
    sichern(obj){
      this.schreibVersuche++;
      if(this.fehlerRest>0){ this.fehlerRest--; return Promise.reject(new Error('offline')); }
      this.stand = JSON.parse(JSON.stringify(obj));
      return Promise.resolve();
    }
  };
}

function bau(opts){
  const u = umgebung();
  const back = S.speicherImRam();
  const sp = S.erzeuge(back,'t:');
  const dr = (opts&&opts.drive!==undefined) ? opts.drive : driveAttrappe();
  const sy = Sync.erzeuge({
    speicher: sp, drive: dr, name:'objekt',
    zusammenfuehren: S.zusammenfuehren,
    jetzt: u.jetzt, setTimeoutFn: u.setTimeoutFn, clearTimeoutFn: u.clearTimeoutFn,
    verzoegerungMs: 1500, maxWarteMs: 10000, versuche: 3, backoffMs: 2000
  });
  return {u, back, sp, dr, sy};
}

(async function(){

/* --- Lokal wird sofort geschrieben --- */
{
  const {sp, sy, dr} = bau();
  await sy.aenderung({name:'Haus', geraete:[]});
  p('lokal sofort da', (await sp.laden('objekt')).daten.name, 'Haus');
  p('Drive noch nicht', dr.schreibVersuche, 0);
  p('Zustand wartet', sy.zustand().drive, 'wartet');
  p('Vermerk offen', (await sy.vermerkLesen()).offen, true);
}

/* --- Drive nach der Verzoegerung --- */
{
  const {u, sy, dr} = bau();
  sy.aenderung({name:'Haus', geraete:[]});
  await u.lauf(1500);
  p('Drive geschrieben', dr.schreibVersuche, 1);
  p('Drive-Stand da', dr.stand.name, 'Haus');
  p('Zustand aktuell', sy.zustand().drive, 'aktuell');
  p('Vermerk geschlossen', (await sy.vermerkLesen()).offen, false);
  p('nichts mehr offen', sy.offen(), false);
}

/* --- Buendelung: viele Aenderungen, ein Upload --- */
{
  const {u, sy, dr} = bau();
  for(let i=0;i<10;i++){ sy.aenderung({name:'Stand '+i, geraete:[]}); u.vor(100); }
  await u.lauf(1500);
  p('nur ein Upload', dr.schreibVersuche, 1);
  p('letzter Stand gewinnt', dr.stand.name, 'Stand 9');
}

/* --- maxWarteMs: Dauertipper wird trotzdem geschrieben --- */
{
  const {u, sy, dr} = bau();
  sy.aenderung({name:'A', geraete:[]});
  for(let i=0;i<12;i++){ u.vor(1000); sy.aenderung({name:'B'+i, geraete:[]}); }
  await u.lauf(0);
  p('spaetestens nach maxWarteMs', dr.schreibVersuche >= 1, true);
}

/* --- Wiederholung bei Fehlern --- */
{
  const {u, sy, dr} = bau({drive: driveAttrappe({fehlerRest:2})});
  sy.aenderung({name:'Haus', geraete:[]});
  await u.lauf(1500);
  p('erster Versuch scheitert', sy.zustand().drive, 'wartet');
  await u.lauf(2000);
  await u.lauf(4000);
  p('dritter Versuch klappt', dr.schreibVersuche, 3);
  p('danach aktuell', sy.zustand().drive, 'aktuell');
  p('Vermerk geschlossen', (await sy.vermerkLesen()).offen, false);
}

/* --- Aufgeben nach drei Versuchen, Vermerk bleibt --- */
{
  const {u, sy, dr} = bau({drive: driveAttrappe({fehlerRest:99})});
  sy.aenderung({name:'Haus', geraete:[]});
  await u.lauf(1500); await u.lauf(2000); await u.lauf(4000); await u.lauf(8000);
  p('drei Versuche', dr.schreibVersuche, 3);
  p('Zustand Fehler', sy.zustand().drive, 'fehler');
  p('Vermerk bleibt offen', (await sy.vermerkLesen()).offen, true);
  p('Fehlertext da', typeof sy.zustand().letzterFehler, 'string');
}

/* --- Der wichtige Fall: Neustart mit offenem Vermerk --- */
{
  const u = umgebung();
  const back = S.speicherImRam();
  const sp = S.erzeuge(back,'t:');
  const dr = driveAttrappe({fehlerRest:99});
  /* sync.js sieht die Daten als undurchsichtiges Paket an – nur beim
     Zusammenfuehren und Beschreiben schaut es hinein. Dort stehen
     die Stuecke in der echten Form (objekte: [...]); anderswo im
     Test genuegt ein beliebiges Paket. */
  const mach = () => Sync.erzeuge({speicher:sp, drive:dr, name:'objekt',
    zusammenfuehren:S.zusammenfuehren, jetzt:u.jetzt,
    setTimeoutFn:u.setTimeoutFn, clearTimeoutFn:u.clearTimeoutFn, versuche:1, backoffMs:100});

  // Sitzung 1: lokal neu, Drive scheitert
  const s1 = mach();
  s1.aenderung({geaendert:'2026-09-10T10:00:00Z', objekte:[
    {id:'h1', name:'Neu lokal', geaendert:'2026-09-10T10:00:00Z',
     geraete:[{id:'a', name:'A neu', geaendert:'2026-09-10T10:00:00Z'}]}]});
  await u.lauf(1500);
  p('Drive leer geblieben', dr.stand, null);
  p('Vermerk offen nach Absturz', (await s1.vermerkLesen()).offen, true);

  // In Drive liegt ein AELTERER Stand
  dr.stand = {geaendert:'2026-09-01T10:00:00Z', objekte:[
    {id:'h1', name:'Alt aus Drive', geaendert:'2026-09-01T10:00:00Z',
     geraete:[{id:'a', name:'A alt', geaendert:'2026-09-01T10:00:00Z'}]}]};
  dr.fehlerRest = 0;

  // Sitzung 2: Start
  const s2 = mach();
  const r = await s2.beimStart();
  p('lokal fuehrt bei offenem Vermerk', r.quelle, 'lokal führend (offener Stand)');
  p('neuerer lokaler Stand bleibt',
    r.daten.objekte[0].geraete.find(g=>g.id==='a').name, 'A neu');
  p('Vermerk wird gemeldet', r.offenerVermerk, true);
  await u.lauf(0);
  p('wird sofort nachgeschrieben', dr.stand.objekte[0].geraete[0].name, 'A neu');
  p('danach geschlossen', (await s2.vermerkLesen()).offen, false);
}

/* --- Start ohne offenen Vermerk: Drive kann fuehren --- */
{
  const {u, sy, dr} = bau();
  dr.stand = {name:'Aus Drive', geaendert:'2026-09-20T10:00:00Z', geraete:[]};
  const r = await sy.beimStart({name:'Vorgabe', geaendert:'2026-09-01T10:00:00Z', geraete:[]});
  p('Drive fuehrt', r.daten.name, 'Aus Drive');
  /* Hiess frueher "fern fuehrend". Ohne offenen Vermerk wird der
     Stand aus Drive jetzt ganz uebernommen statt zusammengefuehrt
     - nur so kommt auch an, was dort geloescht wurde. */
  p('Quelle benannt', r.quelle, 'fern (ganz übernommen)');
  p('kein offener Vermerk', r.offenerVermerk, false);
}

/* --- Start ohne Netz --- */
{
  const {sy, dr, sp} = bau({drive: driveAttrappe({ladeFehler:true})});
  await sp.sichern('objekt', {name:'Lokal', geraete:[]});
  const r = await sy.beimStart();
  p('laeuft mit lokalem Stand weiter', r.daten.name, 'Lokal');
  p('Quelle nennt den Grund', r.quelle.indexOf('nicht erreichbar') !== -1, true);
  p('Zustand Fehler', sy.zustand().drive, 'fehler');
}

/* --- Ohne Drive konfiguriert --- */
{
  const {sy, sp} = bau({drive: null});
  await sy.aenderung({name:'Nur lokal', geraete:[]});
  p('lokal gespeichert', (await sp.laden('objekt')).daten.name, 'Nur lokal');
  p('Drive aus', sy.zustand().drive, 'aus');
  const r = await sy.beimStart();
  p('Start ohne Drive', r.quelle, 'nur lokal');
}

/* --- Aenderung waehrend des Uploads geht nicht verloren --- */
{
  const u = umgebung();
  const sp = S.erzeuge(S.speicherImRam(),'t:');
  let freigabe;
  const dr = { stand:null, schreibVersuche:0,
    laden:()=>Promise.resolve(null),
    sichern(obj){ this.schreibVersuche++; const kopie=JSON.parse(JSON.stringify(obj));
      return new Promise(res=>{ freigabe = ()=>{ this.stand=kopie; res(); }; }); } };
  const sy = Sync.erzeuge({speicher:sp, drive:dr, name:'objekt',
    zusammenfuehren:S.zusammenfuehren, jetzt:u.jetzt,
    setTimeoutFn:u.setTimeoutFn, clearTimeoutFn:u.clearTimeoutFn, verzoegerungMs:100, backoffMs:100});

  sy.aenderung({name:'Erst', geraete:[]});
  await u.lauf(100);
  p('Upload laeuft', sy.zustand().drive, 'laeuft');
  sy.aenderung({name:'Zweit', geraete:[]});   // waehrend des Uploads
  freigabe();
  await u.lauf(0);
  p('zweiter Upload eingeplant', sy.zustand().drive !== 'aktuell', true);
  await u.lauf(200);
  p('zweiter Upload gestartet', dr.schreibVersuche, 2);
  freigabe();               // die Attrappe haelt jeden Upload fest
  await u.lauf(0);
  p('letzter Stand in Drive', dr.stand.name, 'Zweit');
  p('am Ende aktuell', sy.zustand().drive, 'aktuell');
  p('nichts mehr offen', sy.offen(), false);
}

/* --- Horcher --- */
{
  const {u, sy} = bau();
  const gesehen = [];
  const ab = sy.abonnieren(z=>gesehen.push(z.drive));
  sy.aenderung({name:'X', geraete:[]});
  await u.lauf(1500);
  p('Horcher hat gemeldet', gesehen.length > 1, true);
  p('Endzustand aktuell', gesehen[gesehen.length-1], 'aktuell');
  ab();
  const vorher = gesehen.length;
  sy.aenderung({name:'Y', geraete:[]});
  p('nach Abmeldung still', gesehen.length, vorher);
}

/* --- Kaputter Horcher stoppt nichts --- */
{
  const {u, sy, dr} = bau();
  sy.abonnieren(()=>{ throw new Error('kaputt'); });
  sy.aenderung({name:'X', geraete:[]});
  await u.lauf(1500);
  p('Upload trotzdem erfolgt', dr.schreibVersuche, 1);
}

/* --- sofortSchreiben --- */
{
  const {u, sy, dr} = bau();
  sy.aenderung({name:'X', geraete:[]});
  await sy.sofortSchreiben();
  await u.lauf(0);
  p('ohne Warten geschrieben', dr.schreibVersuche, 1);
  p('keine Timer offen', u.offeneTimer(), 0);
}

/* --- Leere Aenderung --- */
{
  const {sy} = bau();
  p('null abgelehnt', (await sy.aenderung(null)).erfolg, false);
}

/* --- Planung erfolgt synchron, nicht erst nach dem lokalen Schreiben --- */
{
  const {u, sy, dr} = bau();
  sy.aenderung({name:'Ohne Warten', geraete:[]});   // bewusst kein await
  await u.lauf(1500);
  p('Upload trotz fehlendem await', dr.schreibVersuche, 1);
  p('richtiger Stand', dr.stand.name, 'Ohne Warten');
}

/* --- Fehler beim lokalen Speichern wird nicht als Drive-Fehler gemeldet --- */
{
  const u = umgebung();
  const voll = { _d:{}, getItem(k){return this._d[k]||null;},
    setItem(k,v){ if(k.indexOf('probe')===-1 && v.length>150){const e=new Error('quota'); e.name='QuotaExceededError'; throw e;} this._d[k]=v; },
    removeItem(k){delete this._d[k];} };
  const sp = S.erzeuge(voll,'v:');
  const dr = driveAttrappe();
  const sy = Sync.erzeuge({speicher:sp, drive:dr, name:'objekt',
    zusammenfuehren:S.zusammenfuehren, jetzt:u.jetzt,
    setTimeoutFn:u.setTimeoutFn, clearTimeoutFn:u.clearTimeoutFn, verzoegerungMs:100});
  const r = await sy.aenderung({name:'x'.repeat(200), geraete:[]});
  p('lokales Speichern scheitert', r.erfolg, false);
  p('als lokaler Fehler gefuehrt', sy.zustand().lokal, 'fehler');
  p('nicht als Drive-Fehler', sy.zustand().drive !== 'fehler', true);
  p('Fehlertext nennt den Speicher', sy.zustand().letzterFehler.indexOf('Speicher') !== -1, true);
}


/* --- Abgleich abschalten und wieder einschalten --- */
{
  const {u, sy, sp, dr} = bau();
  await sy.aenderung({name:'Vor dem Abschalten', geraete:[]});
  await u.lauf(1500);
  p('zuerst in Drive', dr.stand.name, 'Vor dem Abschalten');

  p('ist aktiv', sy.istAktiv(), true);
  await sy.abschalten();
  p('nicht mehr aktiv', sy.istAktiv(), false);
  p('Zustand abgeschaltet', sy.zustand().drive, 'abgeschaltet');
  p('Warnung nennt den Verlust', sy.warnungAbschalten().indexOf('nicht gesichert') !== -1, true);

  const vorher = dr.schreibVersuche;
  await sy.aenderung({name:'Nur lokal', geraete:[]});
  await u.lauf(5000);
  p('kein Upload mehr', dr.schreibVersuche, vorher);
  p('lokal trotzdem gespeichert', (await sp.laden('objekt')).daten.name, 'Nur lokal');
  p('Drive unveraendert', dr.stand.name, 'Vor dem Abschalten');
}

/* --- Wiedereinschalten mit Konflikt --- */
{
  const {u, sy, sp, dr} = bau();
  await sy.aenderung({name:'Start', geraete:[{id:'a', name:'A', geaendert:'2026-01-01T10:00:00Z'}]});
  await u.lauf(1500);
  await sy.abschalten();

  /* Beide Seiten laufen auseinander */
  await sp.sichern('objekt', {geaendert:'2026-03-01T10:00:00Z', objekte:[
    {id:'h1', name:'Lokal neuer', geaendert:'2026-03-01T10:00:00Z',
     geraete:[{id:'a', name:'A lokal', geaendert:'2026-03-01T10:00:00Z'},
              {id:'b', name:'B nur lokal', geaendert:'2026-03-01T10:00:00Z'}]}]});
  dr.stand = {geaendert:'2026-04-01T10:00:00Z', objekte:[
    {id:'h1', name:'Fern neuer', geaendert:'2026-04-01T10:00:00Z',
     geraete:[{id:'a', name:'A fern', geaendert:'2026-04-01T10:00:00Z'},
              {id:'c', name:'C nur fern', geaendert:'2026-04-01T10:00:00Z'}]}]};

  const frage = await sy.einschalten();
  p('Entscheidung noetig', frage.entscheidungNoetig, true);
  p('noch nicht aktiv', sy.istAktiv(), false);
  p('lokal beschrieben', frage.lokal.geraete, 2);
  p('fern beschrieben', frage.fern.geraete, 2);
  p('Eintraege gezaehlt', frage.lokal.eintraege, 0);
  p('Empfehlung ist der neuere', frage.empfehlung, 'fern');
  p('nichts geschrieben',
    (await sp.laden('objekt')).daten.objekte[0].name, 'Lokal neuer');

  const r = await sy.entscheidung('fern');
  p('jetzt aktiv', sy.istAktiv(), true);
  p('Drive uebernommen', r.daten.objekte[0].name, 'Fern neuer');
  p('lokal ersetzt',
    (await sp.laden('objekt')).daten.objekte[0].name, 'Fern neuer');
  p('Quelle benannt', r.quelle, 'Drive übernommen');
  await u.lauf(2000);
  p('kein Rueckschreiben noetig', dr.stand.objekte[0].name, 'Fern neuer');
}

/* --- Wiedereinschalten, lokal behalten --- */
{
  const {u, sy, sp, dr} = bau();
  await sy.aenderung({name:'Start', geraete:[]});
  await u.lauf(1500);
  await sy.abschalten();
  await sp.sichern('objekt', {name:'Lokal', geaendert:'2026-03-01T10:00:00Z', geraete:[]});
  dr.stand = {name:'Fern', geaendert:'2026-04-01T10:00:00Z', geraete:[]};

  await sy.einschalten();
  const r = await sy.entscheidung('lokal');
  p('lokal behalten', r.daten.name, 'Lokal');
  await u.lauf(2000);
  p('lokaler Stand nach Drive geschrieben', dr.stand.name, 'Lokal');
  p('danach aktuell', sy.zustand().drive, 'aktuell');
}

/* --- Zusammenfuehren als dritte Moeglichkeit --- */
{
  const {u, sy, sp, dr} = bau();
  await sy.aenderung({name:'Start', geraete:[]});
  await u.lauf(1500);
  await sy.abschalten();
  await sp.sichern('objekt', {geaendert:'2026-03-01T10:00:00Z', objekte:[
    {id:'h1', name:'Lokal', geaendert:'2026-03-01T10:00:00Z',
     geraete:[{id:'b', name:'B lokal', geaendert:'2026-03-01T10:00:00Z'}]}]});
  dr.stand = {geaendert:'2026-04-01T10:00:00Z', objekte:[
    {id:'h1', name:'Fern', geaendert:'2026-04-01T10:00:00Z',
     geraete:[{id:'c', name:'C fern', geaendert:'2026-04-01T10:00:00Z'}]},
    {id:'h2', name:'Nur in Drive', geaendert:'2026-04-01T10:00:00Z', geraete:[]}]};

  await sy.einschalten();
  const r = await sy.entscheidung('zusammen');
  p('beide Geraete erhalten',
    r.daten.objekte[0].geraete.map(g=>g.id).sort(), ['b','c']);
  /* Ein Haushalt, den es nur auf einer Seite gibt, darf beim
     Zusammenfuehren nicht verschwinden. */
  p('Haushalt nur aus Drive bleibt', r.daten.objekte.map(h=>h.id), ['h1','h2']);
  await u.lauf(2000);
  p('Ergebnis in Drive', dr.stand.objekte[0].geraete.length, 2);
}

/* --- Ohne Konflikt keine Rueckfrage --- */
{
  const {u, sy, sp, dr} = bau();
  await sy.aenderung({name:'Start', geraete:[]});
  await u.lauf(1500);
  await sy.abschalten();
  const r = await sy.einschalten();
  p('gleiche Staende ohne Frage', r.entscheidungNoetig, false);
  p('sofort aktiv', sy.istAktiv(), true);
  p('Begruendung genannt', r.begruendung.indexOf('gleich alt') !== -1, true);
}
{
  const {sy, dr} = bau();
  dr.stand = null;
  await sy.abschalten();
  const r = await sy.einschalten();
  p('leeres Drive ohne Frage', r.entscheidungNoetig, false);
  p('Begruendung leeres Drive', r.begruendung.indexOf('noch nichts') !== -1, true);
}

/* --- Drive beim Einschalten nicht erreichbar --- */
{
  const {sy} = bau({drive: driveAttrappe({ladeFehler:true})});
  await sy.abschalten();
  const r = await sy.einschalten();
  p('Fehler gemeldet', r.entscheidungNoetig, false);
  p('bleibt abgeschaltet', sy.istAktiv(), false);
  p('Fehlertext erklaert', r.fehler.indexOf('nicht erreichbar') !== -1, true);
}

/* --- Schalter ueberlebt den Neustart --- */
{
  const u = umgebung();
  const sp = S.erzeuge(S.speicherImRam(),'t:');
  const dr = driveAttrappe();
  const mach = () => Sync.erzeuge({speicher:sp, drive:dr, name:'objekt',
    zusammenfuehren:S.zusammenfuehren, jetzt:u.jetzt,
    setTimeoutFn:u.setTimeoutFn, clearTimeoutFn:u.clearTimeoutFn, verzoegerungMs:100});

  const s1 = mach();
  await s1.aenderung({name:'X', geraete:[]});
  await u.lauf(100);
  await s1.abschalten();

  const s2 = mach();
  const r = await s2.beimStart();
  p('nach Neustart weiter abgeschaltet', s2.istAktiv(), false);
  p('Quelle nennt den Grund', r.quelle, 'nur lokal (Abgleich abgeschaltet)');
  p('Zustand abgeschaltet', s2.zustand().drive, 'abgeschaltet');
  const vorher = dr.schreibVersuche;
  await s2.aenderung({name:'Y', geraete:[]});
  await u.lauf(5000);
  p('kein Upload nach Neustart', dr.schreibVersuche, vorher);
}


/* --- Sicherung des überschriebenen Standes --- */
{
  const {u, sy, sp, dr} = bau();
  await sy.aenderung({name:'Start', geraete:[]});
  await u.lauf(1500);
  await sy.abschalten();

  await sp.sichern('objekt', {name:'Lokal', geaendert:'2026-03-01T10:00:00Z',
    geraete:[{id:'b', name:'B lokal', geaendert:'2026-03-01T10:00:00Z'}]});
  dr.stand = {name:'Fern', geaendert:'2026-04-01T10:00:00Z',
    geraete:[{id:'c', name:'C fern', geaendert:'2026-04-01T10:00:00Z'}]};

  p('vorher keine Sicherung', await sy.sicherungLesen(), null);

  await sy.einschalten();
  const r = await sy.entscheidung('fern');
  p('Drive gilt jetzt', r.daten.name, 'Fern');
  p('Sicherung gemeldet', r.sicherung, 'lokal');

  const sicherung = await sy.sicherungLesen();
  p('Sicherung vorhanden', sicherung !== null, true);
  p('Sicherung ist der lokale Stand', sicherung.daten.name, 'Lokal');
  p('Quelle vermerkt', sicherung.quelle, 'lokal');
  p('Zeitpunkt vermerkt', typeof sicherung.zeit, 'string');

  /* Zurückholen */
  const zurueck = await sy.sicherungWiederherstellen();
  p('Zurueckholen klappt', zurueck.erfolg, true);
  p('alter Stand wieder da', zurueck.daten.name, 'Lokal');
  p('im Speicher angekommen', (await sp.laden('objekt')).daten.name, 'Lokal');
  p('Zeitstempel erneuert', zurueck.daten.geaendert !== '2026-03-01T10:00:00Z', true);

  /* Das Zurueckholen ist selbst umkehrbar */
  const wieder = await sy.sicherungLesen();
  p('neue Sicherung angelegt', wieder.daten.name, 'Fern');
  const nochmal = await sy.sicherungWiederherstellen();
  p('zweimal umkehrbar', nochmal.daten.name, 'Fern');

  await u.lauf(2000);
  p('nach Drive geschrieben', dr.stand.name, 'Fern');
}

/* --- Ohne echten Konflikt wird nichts gesichert --- */
{
  const {u, sy, dr} = bau();
  await sy.aenderung({name:'Start', geraete:[]});
  await u.lauf(1500);
  await sy.abschalten();
  const r = await sy.einschalten();
  p('kein Konflikt', r.entscheidungNoetig, false);
  p('keine Sicherung noetig', await sy.sicherungLesen(), null);
}

/* --- Ohne Sicherung lässt sich nichts zurückholen --- */
{
  const {sy} = bau();
  const r = await sy.sicherungWiederherstellen();
  p('nichts zurueckzuholen', r.erfolg, false);
  p('mit Begruendung', typeof r.fehler, 'string');
}

/* ---------- "Jetzt sichern" schreibt auch ohne offenen Stand ---------- */

/* Der geplante Abgleich schreibt nur Geaendertes - richtig, solange
   er von allein laeuft. Wer aber auf "Jetzt sichern" drueckt, will
   eine Sicherung und keine Auskunft, dass es gerade nichts zu tun
   gibt. */
{
  const geschrieben = [];
  const drive = {
    laden: () => Promise.resolve(null),
    sichern: (d) => { geschrieben.push(d); return Promise.resolve({ erfolg: true }); },
    status: () => ({ angemeldet: true, konto: 'a@b.de' })
  };
  const stand = { schemaVersion: 2, objekte: [{ id: 'h', name: 'Heim', geraete: [] }] };
  const sp = {
    /* Wie das echte speicher.laden: eine Huelle um den Stand. Die
       Attrappe gab frueher den Stand nackt zurueck - und deshalb
       fiel nicht auf, dass sofortSchreiben die ganze Huelle nach
       Drive schickte. */
    laden: () => Promise.resolve({ daten: stand, gefunden: true,
      migriert: [], defekt: false, fehler: null }),
    sichern: () => Promise.resolve({ erfolg: true }),
    einstellungLesen: () => Promise.resolve(null),
    einstellungSetzen: () => Promise.resolve()
  };
  const sy = Sync.erzeuge({ speicher: sp, drive: drive, name: 'objekt',
    zusammenfuehren: S.zusammenfuehren,
    setTimeoutFn: (f) => setTimeout(f, 0), clearTimeoutFn: clearTimeout });

  await sy.beimStart();
  await sy.sofortSchreiben();
  p('ohne offenen Stand wird trotzdem geschrieben', geschrieben.length, 1);
  p('und zwar der aktuelle Stand',
    geschrieben[0] && geschrieben[0].objekte[0].name, 'Heim');

  /* Der Kern: Was ankommt, ist der Stand und nicht die Huelle.
     Vorher lag in Drive {daten:{...},gefunden:true,...} - eine
     Datei, in der objekte eine Ebene zu tief steckt. Jedes Geraet,
     das sie liest, sieht null Geraete und bietet an, den eigenen
     Stand dagegen einzutauschen. */
  p('ohne die Huelle von laden()',
    geschrieben[0] && Object.prototype.hasOwnProperty.call(geschrieben[0], 'gefunden'), false);
  p('objekte liegt oben', Array.isArray(geschrieben[0] && geschrieben[0].objekte), true);
}

/* ---------- Zwei leere Seiten sind keine Frage ---------- */

{
  /* Zwei frische Installationen legen jede ihr eigenes
     "Mein Zuhause" an - verschiedene Kennungen, beide ohne Geraet.
     Gefragt wurde trotzdem, und die Auswahl zeigte zweimal
     "0 Geraete". Eine Frage, die man falsch beantworten kann,
     stellt man nur, wenn es etwas zu entscheiden gibt. */
  const lokal = { schemaVersion: 2, geaendert: '2026-12-25T19:11:00.000Z',
    objekte: [{ id: 'obj_a', name: 'Mein Zuhause', geraete: [] }] };
  const fern = { schemaVersion: 2, geaendert: '2026-12-25T19:32:00.000Z',
    objekte: [{ id: 'obj_b', name: 'Mein Zuhause', geraete: [] }] };

  const ablage = { objekt: lokal };
  const sp = {
    laden: (n) => Promise.resolve({ daten: ablage[n] || null, gefunden: !!ablage[n],
      migriert: [], defekt: false, fehler: null }),
    sichern: (n, d) => { ablage[n] = d; return Promise.resolve({ erfolg: true }); },
    einstellungLesen: () => Promise.resolve(null),
    einstellungSetzen: () => Promise.resolve()
  };
  const dr = { laden: () => Promise.resolve(fern), sichern: () => Promise.resolve({ erfolg: true }),
    status: () => ({ angemeldet: true, konto: 'a@b.de' }) };
  const sy = Sync.erzeuge({ speicher: sp, drive: dr, name: 'objekt',
    zusammenfuehren: S.zusammenfuehren,
    setTimeoutFn: (f) => setTimeout(f, 0), clearTimeoutFn: clearTimeout });

  const r = await sy.einschalten();
  p('es wird nicht gefragt', !!r.entscheidungNoetig, false);
  p('und begruendet', /beiden Seiten/.test(r.begruendung || ''), true);
  p('der neuere gilt', r.daten.objekte[0].id, 'obj_b');

  /* Mit Geraeten auf beiden Seiten bleibt die Frage bestehen - dort
     gibt es wirklich etwas zu entscheiden. */
  const sy2 = Sync.erzeuge({ speicher: {
      laden: (n) => Promise.resolve({ daten: { schemaVersion: 2,
        geaendert: '2026-12-25T19:11:00.000Z',
        objekte: [{ id: 'obj_a', geraete: [{ id: 'g1' }] }] }, gefunden: true }),
      sichern: () => Promise.resolve({ erfolg: true }),
      einstellungLesen: () => Promise.resolve(null),
      einstellungSetzen: () => Promise.resolve()
    }, drive: { laden: () => Promise.resolve({ schemaVersion: 2,
        geaendert: '2026-12-25T19:32:00.000Z',
        objekte: [{ id: 'obj_b', geraete: [{ id: 'g9' }] }] }),
      sichern: () => Promise.resolve({ erfolg: true }),
      status: () => ({ angemeldet: true, konto: 'a@b.de' }) },
    name: 'objekt', zusammenfuehren: S.zusammenfuehren,
    setTimeoutFn: (f) => setTimeout(f, 0), clearTimeoutFn: clearTimeout });

  const r2 = await sy2.einschalten();
  p('mit Geraeten wird weiter gefragt', !!r2.entscheidungNoetig, true);
}

/* ---------- Die Huelle kommt nicht nach Drive ---------- */

{
  /* Zweites Netz unter derselben Stelle: Egal, auf welchem Weg eine
     Huelle zum offenen Stand wird - hochgeladen wird sie nicht. */
  const geschrieben = [];
  const huelle = { daten: { schemaVersion: 2, objekte: [{ id: 'h', geraete: [] }] },
    gefunden: true, migriert: [], defekt: false, fehler: null };
  const sp = {
    laden: () => Promise.resolve(huelle),
    sichern: () => Promise.resolve({ erfolg: true }),
    einstellungLesen: () => Promise.resolve(null),
    einstellungSetzen: () => Promise.resolve()
  };
  const dr = {
    laden: () => Promise.resolve(null),
    sichern: (d) => { geschrieben.push(d); return Promise.resolve({ erfolg: true }); },
    status: () => ({ angemeldet: true, konto: 'a@b.de' })
  };
  const sy = Sync.erzeuge({ speicher: sp, drive: dr, name: 'objekt',
    zusammenfuehren: S.zusammenfuehren,
    setTimeoutFn: (f) => setTimeout(f, 0), clearTimeoutFn: clearTimeout });

  await sy.beimStart();
  geschrieben.length = 0;

  /* Eine Huelle ausdruecklich als Aenderung hineingeben. */
  await sy.aenderung(huelle);
  await new Promise((f) => setTimeout(f, 5));
  p('eine Huelle wird nicht hochgeladen', geschrieben.length, 0);

  /* Und die Warteschlange bleibt nicht verstopft: Der naechste
     echte Stand geht durch. */
  await sy.aenderung({ schemaVersion: 2, objekte: [{ id: 'h', name: 'Echt', geraete: [] }] });
  await new Promise((f) => setTimeout(f, 5));
  p('der naechste echte Stand geht durch', geschrieben.length, 1);
  p('und ist der richtige', geschrieben[0].objekte[0].name, 'Echt');
}

/* ---------- Leeres Drive darf nichts loeschen ---------- */

/* Die ausdrueckliche Forderung: Liegt in Drive nichts, bleibt der
   lokale Stand - und es wird gesagt. Ein Abgleich, der beim
   Einschalten die eigenen Daten gegen nichts eintauscht, waere der
   schlimmste denkbare Fehler dieser App. */
{
  const lokal = { schemaVersion: 2, geaendert: '2026-12-17T10:00:00.000Z',
    objekte: [{ id: 'h', name: 'Zuhause', geraete: [{ id: 'g1' }, { id: 'g2' }] }] };
  const ablage = { objekt: lokal };
  const sp = {
    laden: (n) => Promise.resolve({ daten: ablage[n] || null }),
    sichern: (n, d) => { ablage[n] = d; return Promise.resolve({ erfolg: true }); },
    einstellungLesen: () => Promise.resolve(null),
    einstellungSetzen: () => Promise.resolve()
  };
  const hochgeladen = [];
  const dr = {
    laden: () => Promise.resolve(null),              // Drive ist leer
    sichern: (d) => { hochgeladen.push(d); return Promise.resolve({ erfolg: true }); },
    status: () => ({ angemeldet: true })
  };
  const sy = Sync.erzeuge({ speicher: sp, drive: dr, name: 'objekt',
    zusammenfuehren: S.zusammenfuehren,
    setTimeoutFn: (f) => setTimeout(f, 0), clearTimeoutFn: clearTimeout });

  const r = await sy.einschalten();
  p('keine Wahl noetig', r.entscheidungNoetig, false);
  p('und es wird gesagt, warum', r.begruendung, 'In Drive liegt noch nichts.');
  p('die lokalen Geraete sind noch da', ablage.objekt.objekte[0].geraete.length, 2);
  p('und es wurde nichts geleert', ablage.objekt.objekte[0].name, 'Zuhause');

  /* Und ohne offene Wahl aendert entscheidung() nichts. */
  const e = await sy.entscheidung('fern');
  p('ohne offene Wahl passiert nichts', !!e.fehler, true);
  p('Geraete weiterhin da', ablage.objekt.objekte[0].geraete.length, 2);
}

{
  /* Umgekehrt: Lokal leer, in Drive liegt etwas - dann wird von dort
     geladen, ohne Rueckfrage. Da ist nichts zu verlieren. */
  const fern = { schemaVersion: 2, geaendert: '2026-12-17T10:00:00.000Z',
    objekte: [{ id: 'h', name: 'Von Drive', geraete: [{ id: 'g9' }] }] };
  const ablage = {};
  const sp = {
    laden: (n) => Promise.resolve({ daten: ablage[n] || null }),
    sichern: (n, d) => { ablage[n] = d; return Promise.resolve({ erfolg: true }); },
    einstellungLesen: () => Promise.resolve(null),
    einstellungSetzen: () => Promise.resolve()
  };
  const dr = { laden: () => Promise.resolve(fern),
    sichern: () => Promise.resolve({ erfolg: true }), status: () => ({ angemeldet: true }) };
  const sy = Sync.erzeuge({ speicher: sp, drive: dr, name: 'objekt',
    zusammenfuehren: S.zusammenfuehren,
    setTimeoutFn: (f) => setTimeout(f, 0), clearTimeoutFn: clearTimeout });

  const r = await sy.einschalten();
  p('ohne lokalen Stand keine Rueckfrage', r.entscheidungNoetig, false);
  p('und die Begruendung nennt es', r.begruendung, 'Lokal liegt noch nichts.');
  p('der Stand von Drive ist angekommen', ablage.objekt.objekte[0].name, 'Von Drive');
}

/* --- Nicht angemeldet ist kein Fehler --- */

/* Beim Start versucht die App still ein Token zu bekommen. Dass
   Google ohne Dialog keines hergibt, ist fuer jeden der Normalfall,
   der sich nie angemeldet hat. Ein roter Kasten waere dafuer die
   falsche Antwort - es ist nichts kaputt. */
{
  const ohne = () => {
    const e = new Error('Nicht bei Google angemeldet.');
    e.nichtAngemeldet = true;
    return Promise.reject(e);
  };
  const dr = driveAttrappe();
  dr.laden = ohne;
  const { sy } = bau({ drive: dr });
  const r = await sy.beimStart({ geaendert: '2026-12-01T00:00:00.000Z', objekte: [] });
  p('kein Fehlerzustand', sy.zustand().drive, 'abgeschaltet');
  p('kein roter Kasten', sy.zustand().letzterFehler, null);
  p('Grund benannt', r.quelle, 'nur lokal (nicht angemeldet)');
  p('lokale Daten unangetastet', !!r.daten, true);
}

{
  /* Der Verlust vom 25.12.2026, als Test.
     In Drive lag die Hülle von `laden` – gültiges JSON, aber kein
     Datenstand. Für `istLeer` sah sie aus wie "null Geräte", also
     fanden eine frische App und Drive zwei leere Seiten; die neuere
     gewann, und das war die frische App. Sieben Geräte wurden damit
     überschrieben. Niemals wieder. */
  const dr = driveAttrappe({ stand: {
    daten: { schemaVersion: 2, geaendert: '2026-12-25T19:35:00.000Z',
             objekte: [{ id: 'o1', name: 'Mein Zuhause',
                         geraete: [{ id: 'g1' }, { id: 'g2' }] }] },
    gefunden: true, migriert: false, defekt: false, fehler: null
  } });
  const { sy } = bau({ drive: dr });
  const frisch = { schemaVersion: 2, geaendert: '2026-12-25T20:37:00.000Z',
                   objekte: [{ id: 'neu', name: 'Mein Zuhause', geraete: [] }] };
  const r = await sy.beimStart(frisch);
  p('nichts übernommen', r.quelle, 'nur lokal (Drive unlesbar)');
  p('nichts hochgeladen', dr.schreibVersuche, 0);
  p('die fremde Datei steht noch', !!dr.stand.daten, true);
  p('mit ihren Geräten', dr.stand.daten.objekte[0].geraete.length, 2);
  p('und es steht dran, wo nachzusehen ist',
    /Versionen verwalten/.test(sy.zustand().letzterFehler), true);
}

{
  /* Derselbe Schutz, wenn jemand den Abgleich einschaltet. */
  const dr = driveAttrappe({ stand: { irgendwas: 'kein Datenstand' } });
  const { sy } = bau({ drive: dr });
  const r = await sy.einschalten({ schemaVersion: 2, geaendert: '2026-12-25T20:00:00.000Z',
                               objekte: [{ id: 'o', name: 'Haus', geraete: [{ id: 'g' }] }] });
  p('keine Wahl, sondern Halt', r.entscheidungNoetig, false);
  p('mit Begründung', /nicht lesen kann/.test(r.fehler), true);
  p('nichts überschrieben', dr.schreibVersuche, 0);
}

{
  /* Ein alter Stand aus Schema 1 ist lesbar, nur alt – der darf
     nicht in denselben Topf. */
  const dr = driveAttrappe({ stand: {
    name: 'Mein Zuhause', geaendert: '2026-12-25T19:00:00.000Z',
    geraete: [{ id: 'g1' }]
  } });
  const { sy } = bau({ drive: dr });
  const r = await sy.beimStart({ schemaVersion: 2, geaendert: '2026-12-25T18:00:00.000Z',
                                 objekte: [] });
  p('Schema 1 gilt als lesbar', r.quelle !== 'nur lokal (Drive unlesbar)', true);
}

{
  /* Ein echter Ausfall bleibt einer. */
  const dr = driveAttrappe();
  dr.laden = () => Promise.reject(new Error('Netz weg'));
  const { sy } = bau({ drive: dr });
  const r = await sy.beimStart({ geaendert: '2026-12-01T00:00:00.000Z', objekte: [] });
  p('Fehler bleibt Fehler', sy.zustand().drive, 'fehler');
  p('mit Grund', /Netz weg/.test(sy.zustand().letzterFehler), true);
  p('und eigener Quelle', r.quelle, 'nur lokal (Drive nicht erreichbar)');
}

{
  /* Beim Schreiben hilft Wiederholen nicht, wenn niemand angemeldet
     ist. Der Vermerk muss aber stehen bleiben, sonst geht der Stand
     verloren. */
  const dr = driveAttrappe();
  const { sy, u } = bau({ drive: dr });
  dr.sichern = () => {
    const e = new Error('Nicht bei Google angemeldet.');
    e.nichtAngemeldet = true;
    return Promise.reject(e);
  };
  await sy.aenderung({ name: 'Haus', geraete: [] });
  await u.lauf(2000);
  p('nicht wiederholt', sy.zustand().versuch, 0);
  p('kein Fehlerzustand', sy.zustand().drive, 'abgeschaltet');
  p('kein roter Kasten', sy.zustand().letzterFehler, null);
  p('Vermerk bleibt offen', (await sy.vermerkLesen()).offen, true);
}

/* --- Ein leerer Stand aus Drive darf nichts ueberschreiben --- */

/* Der Fall, der sieben erfasste Geraete gekostet hat: In Drive lag
   ein Stand - aber einer ohne ein einziges Geraet. Die alte Pruefung
   fragte nur, OB dort etwas liegt, nicht WAS. */
{
  const { sy, dr, sp, u } = bau();
  p('voll ist nicht leer',
    sy.istLeer({ objekte: [{ geraete: [{ id: 'g' }] }] }), false);
  p('ohne Geraete ist leer',
    sy.istLeer({ objekte: [{ id: 'o', name: 'Mein Zuhause', geraete: [] }] }), true);
  p('ohne Haushalte ist leer', sy.istLeer({ objekte: [] }), true);
  p('nichts ist leer', sy.istLeer(null), true);

  await sy.aenderung({ name: 'Start', geraete: [{ id: 'a', name: 'A' }] });
  await u.lauf(1500);
  await sy.abschalten();

  /* Lokal sieben Geraete, in Drive ein frischer leerer Stand. */
  await sp.sichern('objekt', { geaendert: '2026-12-21T17:24:14.184Z', objekte: [
    { id: 'h1', name: 'Brückenstr. 3', geaendert: '2026-12-21T17:22:53.680Z',
      geraete: [{ id: 'g1', name: 'Xiaomi TV' }, { id: 'g2', name: 'MacBook' }] }] });
  dr.stand = { geaendert: '2026-12-21T18:00:00.000Z', objekte: [
    { id: 'h9', name: 'Mein Zuhause', geaendert: '2026-12-21T18:00:00.000Z',
      geraete: [] }] };

  /* Gar keine Frage mehr: Es gibt nichts zu entscheiden, wenn eine
     Seite leer ist. Vorher wurde gefragt und die leere Seite stand
     als Wahl daneben - das hat die sieben Geraete gekostet. */
  const frage = await sy.einschalten();
  p('keine Frage noetig', !!frage.entscheidungNoetig, false);
  p('Grund benannt', frage.begruendung, 'In Drive steht kein Gerät.');
  p('nichts ueberschrieben',
    (await sp.laden('objekt')).daten.objekte[0].name, 'Brückenstr. 3');
  p('Geraete noch da',
    (await sp.laden('objekt')).daten.objekte[0].geraete.length, 2);
  p('und eingeschaltet ist er trotzdem', sy.istAktiv(), true);
}

{
  /* Umgekehrt: Dieses Geraet ist leer, in Drive steht etwas. Auch
     hier nichts zu entscheiden. */
  const { sy, dr, sp, u } = bau();
  await sy.aenderung({ name: 'Start', geraete: [{ id: 'a' }] });
  await u.lauf(1500);
  await sy.abschalten();

  await sp.sichern('objekt', { geaendert: '2026-12-21T10:00:00.000Z', objekte: [
    { id: 'h9', name: 'Mein Zuhause', geraete: [] }] });
  dr.stand = { geaendert: '2026-12-20T10:00:00.000Z', objekte: [
    { id: 'h1', name: 'Brückenstr. 3', geraete: [{ id: 'g1' }, { id: 'g2' }] }] };

  const frage = await sy.einschalten();
  p('auch hier keine Frage', !!frage.entscheidungNoetig, false);
  p('Drive gewinnt', (await sp.laden('objekt')).daten.objekte[0].name, 'Brückenstr. 3');
}

{
  /* Inhaltlich gleich, nur andere Zeitstempel: keine Frage. Das
     passiert nach jedem Geraetewechsel, und zweimal dasselbe zur
     Wahl zu stellen ist nur Verwirrung. */
  const { sy, dr, sp, u } = bau();
  await sy.aenderung({ name: 'Start', geraete: [{ id: 'a' }] });
  await u.lauf(1500);
  await sy.abschalten();

  const inhalt = [{ id: 'h1', name: 'Zuhause', geraete: [{ id: 'g1', name: 'A' }] }];
  await sp.sichern('objekt', { geaendert: '2026-12-01T00:00:00.000Z',
    objekte: JSON.parse(JSON.stringify(inhalt)) });
  dr.stand = { geaendert: '2026-12-20T00:00:00.000Z',
    objekte: JSON.parse(JSON.stringify(inhalt)) };

  const frage = await sy.einschalten();
  p('gleicher Inhalt, keine Frage', !!frage.entscheidungNoetig, false);
  p('Grund benannt', frage.begruendung, 'Beide Seiten sind inhaltlich gleich.');
}

{
  /* Ein echter Stand mit Geraeten wird weiterhin geladen, und das
     Zurueckholen bringt den ueberschriebenen zurueck - sonst waere
     das Versprechen im Dialog nichts wert. */
  const { sy, dr, sp, u } = bau();
  await sy.aenderung({ name: 'Start', geraete: [{ id: 'a', name: 'A' }] });
  await u.lauf(1500);
  await sy.abschalten();

  await sp.sichern('objekt', { geaendert: '2026-03-01T10:00:00Z', objekte: [
    { id: 'h1', name: 'Zuhause', geaendert: '2026-03-01T10:00:00Z',
      geraete: [{ id: 'g1', name: 'Meins' }] }] });
  dr.stand = { geaendert: '2026-04-01T10:00:00Z', objekte: [
    { id: 'h2', name: 'Anders', geaendert: '2026-04-01T10:00:00Z',
      geraete: [{ id: 'g2', name: 'Fremd' }] }] };

  await sy.einschalten();
  const genommen = await sy.entscheidung('fern');
  p('echter Stand wird geladen', genommen.quelle, 'Drive übernommen');

  const zurueck = await sy.sicherungWiederherstellen();
  p('Zurueckholen gelingt', zurueck.erfolg, true);
  p('und bringt den alten Stand', zurueck.daten.objekte[0].name, 'Zuhause');
  p('auch im Speicher',
    (await sp.laden('objekt')).daten.objekte[0].name, 'Zuhause');
}

/* --- Ein neuerer Stand in Drive ist Vorsicht, kein Fehler --- */
{
  const dr = driveAttrappe();
  const { sy, u } = bau({ drive: dr });
  dr.sichern = () => {
    const e = new Error('In Drive liegt ein neuerer Stand. Nicht überschrieben.');
    e.grund = 'neuer';
    return Promise.reject(e);
  };
  await sy.aenderung({ name: 'Haus', geraete: [{ id: 'g1' }] });
  await u.lauf(2000);
  p('kein Fehlerzustand', sy.zustand().drive, 'wartet');
  p('kein roter Kasten', sy.zustand().letzterFehler, null);
  p('aber vermerkt', sy.zustand().fremderStand, true);
  p('Vermerk bleibt offen', (await sy.vermerkLesen()).offen, true);
  p('nicht wiederholt', sy.zustand().versuch, 0);
}

/* --- Fehlende Anmeldung wird vermerkt, nicht verschwiegen --- */

/* "abgeschaltet" sieht aus wie eine Einstellung. Fehlt aber nur die
   Anmeldung, ist es ein Hindernis, das ein Klick behebt - und wer
   das nicht erfaehrt, wartet auf einen Abgleich, der nie kommt. */
{
  const ohne = () => {
    const e = new Error('Nicht bei Google angemeldet.');
    e.nichtAngemeldet = true;
    return Promise.reject(e);
  };
  const dr = driveAttrappe();
  dr.laden = ohne;
  const { sy } = bau({ drive: dr });
  await sy.beimStart({ geaendert: '2026-12-01T00:00:00.000Z', objekte: [] });
  p('als fehlende Anmeldung vermerkt', sy.zustand().anmeldungFehlt, true);
  p('kein roter Kasten', sy.zustand().letzterFehler, null);
}

{
  /* Und wieder weg, sobald es klappt. */
  const dr = driveAttrappe();
  const { sy, u } = bau({ drive: dr });
  await sy.aenderung({ name: 'Haus', geraete: [] });
  await u.lauf(2000);
  p('nach Erfolg nicht mehr gesetzt', !!sy.zustand().anmeldungFehlt, false);
}

/* --- Abbruch beim Verlassen ist kein Fehler --- */

/* Laedt jemand die Seite neu, waehrend ein Upload laeuft, bricht der
   Browser die Anfrage ab. fetch wirft dann genauso wie bei fehlender
   Verbindung. Das als Fehler zu vermerken hiesse, den Menschen beim
   naechsten Start mit einem roten Kasten zu empfangen. */
{
  const dr = driveAttrappe();
  const { sy, u } = bau({ drive: dr });
  dr.sichern = () => {
    const e = new Error('Failed to fetch');
    e.netz = true;
    return Promise.reject(e);
  };
  sy.seiteVerlassen();
  await sy.aenderung({ name: 'Haus', geraete: [{ id: 'g1' }] });
  await u.lauf(2000);
  p('kein Fehlerzustand', sy.zustand().drive, 'wartet');
  p('kein roter Kasten', sy.zustand().letzterFehler, null);
  p('Vermerk bleibt offen', (await sy.vermerkLesen()).offen, true);
  p('nicht wiederholt', sy.zustand().versuch, 0);
}

{
  /* Derselbe Fehler ohne Verlassen bleibt ein Fehler. */
  const dr = driveAttrappe();
  const { sy, u } = bau({ drive: dr });
  dr.sichern = () => {
    const e = new Error('Failed to fetch');
    e.netz = true;
    return Promise.reject(e);
  };
  await sy.aenderung({ name: 'Haus', geraete: [{ id: 'g1' }] });
  await u.lauf(60000);
  p('als Fehler vermerkt', /Failed to fetch/.test(sy.zustand().letzterFehler || ''), true);
}

/* --- Nachholen, wenn die Verbindung zurueckkommt --- */
{
  const dr = driveAttrappe();
  const { sy, u } = bau({ drive: dr });
  let scheitern = true;
  dr.sichern = (stand) => {
    if (scheitern) { const e = new Error('offline'); e.netz = true; return Promise.reject(e); }
    dr.stand = stand;
    return Promise.resolve(true);
  };
  await sy.aenderung({ name: 'Haus', geraete: [{ id: 'g1' }] });
  await u.lauf(60000);
  p('nicht oben angekommen', sy.zustand().drive !== 'aktuell', true);
  p('Vermerk offen', (await sy.vermerkLesen()).offen, true);

  scheitern = false;
  p('nachholen meldet Arbeit', await sy.nachholen(), true);
  await u.lauf(2000);
  p('jetzt oben', sy.zustand().drive, 'aktuell');
  p('Vermerk zu', (await sy.vermerkLesen()).offen, false);
}

{
  /* Ohne offenen Stand tut nachholen() nichts - der Aufruf ist
     gefahrlos, er kommt bei jedem Tabwechsel. */
  const { sy } = bau();
  p('nichts zu tun', await sy.nachholen(), false);
}

/* ─── Der Platzhalter beim ersten Start ──────────────────────── */

{
  /* Der 26.12.2026, 12:28, als Test.
     Frische App, lokal nur das erfundene leere "Mein Zuhause". Der
     Mensch tippt auf Anmelden, Google oeffnet die Kontoauswahl -
     eine eigene Activity, also geht die App in den Hintergrund,
     also sofortSchreiben(). Genau da ging der Platzhalter nach
     Drive und loeschte sieben Geraete. */
  const { sp, sy, dr } = bau();
  const platzhalter = { schemaVersion: 2, geaendert: '2026-12-26T12:28:00.000Z',
    objekte: [{ id: 'neu', name: 'Mein Zuhause', geraete: [] }] };
  await sp.sichern('objekt', platzhalter);
  sy.platzhalterSetzen(true);

  await sy.sofortSchreiben();
  p('nichts nach Drive', dr.schreibVersuche, 0);
  p('und Drive unangetastet', dr.stand, null);
}

{
  /* Die erste echte Aenderung hebt die Sperre auf - sonst waere die
     App fuer immer stumm. */
  const { sy, dr } = bau();
  sy.platzhalterSetzen(true);
  await sy.aenderung({ schemaVersion: 2,
    objekte: [{ id: 'o', name: 'Mein Zuhause', geraete: [{ id: 'g' }] }] });
  await sy.sofortSchreiben();
  p('jetzt geht es hoch', dr.schreibVersuche > 0, true);
  p('mit dem Geraet', dr.stand.objekte[0].geraete.length, 1);
}

{
  /* Ohne Platzhalter bleibt alles wie bisher. */
  const { sp, sy, dr } = bau();
  await sp.sichern('objekt', { schemaVersion: 2,
    objekte: [{ id: 'o', name: 'Haus', geraete: [{ id: 'g' }] }] });
  await sy.sofortSchreiben();
  p('normaler Stand geht hoch', dr.schreibVersuche > 0, true);
}

/* ─── Ein Lesen ist auch ein Abgleich ────────────────────────── */

{
  /* Der 26.12.2026, 18:30, als Test.
     Das Telefon liest beim Start aus Drive und hat nichts
     hochzuladen. Danach stand im Drive-Fenster "Noch nicht
     abgeglichen" - bei eingeschaltetem Schalter und angemeldetem
     Konto. Der Satz hat eine Stunde Suche an der falschen Stelle
     gekostet: Er sagte, es sei nie etwas gelaufen, und gemeint war,
     es sei nie etwas geschrieben worden. */
  const dr = driveAttrappe({ stand: {
    schemaVersion: 2, geaendert: '2026-12-26T17:19:30.884Z',
    objekte: [{ id: 'o1', name: 'Brückenstr. 3', geraete: [{ id: 'g1' }] }]
  } });
  const { sy } = bau({ drive: dr });
  await sy.beimStart({ schemaVersion: 2, geaendert: '2026-12-26T10:00:00.000Z',
    objekte: [{ id: 'o1', name: 'Brückenstr. 3', geraete: [{ id: 'g1' }] }] });

  const z = sy.zustand();
  p('gelesen zaehlt als Abgleich', !!z.letzterErfolg, true);
  p('nichts hochgeladen', dr.schreibVersuche, 0);
  p('und es steht dran, was dabei herauskam', !!z.letzteQuelle, true);
}

/* ─── Geloeschtes muss ankommen ──────────────────────────────── */

{
  /* Der 26.12.2026, 18:44, als Test.
     In der Webfassung wurde der Haushalt "Test" um 18:43 geloescht.
     Das Telefon glich um 18:44 ab, meldete "fern fuehrend" - und
     zeigte "Test" weiter an. Der Abgleich hatte die richtige Seite
     gewaehlt und trotzdem das Falsche getan: Eine Vereinigung nach
     Kennung kann nichts loeschen. */
  const { sp, sy, dr } = bau();
  await sp.sichern('objekt', { schemaVersion: 2, geaendert: '2026-12-26T17:40:00.000Z',
    objekte: [{ id: 'o1', name: 'Brückenstr. 3', geaendert: '2026-12-26T17:40:00.000Z',
                geraete: [] },
              { id: 'o2', name: 'Test', geaendert: '2026-12-26T17:19:03.978Z',
                geraete: [] }] });

  dr.stand = { schemaVersion: 2, geaendert: '2026-12-26T17:43:43.900Z',
    objekte: [{ id: 'o1', name: 'Brückenstr. 3',
                geaendert: '2026-12-26T17:43:43.900Z', geraete: [] }] };

  const r = await sy.beimStart();
  p('ganz uebernommen', r.quelle, 'fern (ganz übernommen)');
  p('"Test" ist weg', r.daten.objekte.map(function (o) { return o.name; }),
    ['Brückenstr. 3']);
}

{
  /* Die Gegenprobe: Wer etwas Eigenes offen hat, verliert es
     nicht. Dann wird weiter zusammengefuehrt - auch wenn dabei
     etwas zurueckkommt, das drueben geloescht wurde. Lieber ein
     Haushalt zu viel als die Arbeit von heute Nachmittag weg. */
  const { u, sy, dr } = bau({ schreibenSchlaegtFehl: true });
  await sy.aenderung({ schemaVersion: 2, geaendert: '2026-12-26T17:40:00.000Z',
    objekte: [{ id: 'o1', name: 'Hier getippt',
                geaendert: '2026-12-26T17:40:00.000Z', geraete: [] }] });
  await u.lauf(0);
  p('der Vermerk steht offen', (await sy.vermerkLesen()).offen, true);

  dr.schreibenSchlaegtFehl = false;
  dr.stand = { schemaVersion: 2, geaendert: '2026-12-26T17:43:43.900Z',
    objekte: [{ id: 'o2', name: 'Nur in Drive',
                geaendert: '2026-12-26T17:43:43.900Z', geraete: [] }] };
  const r = await sy.beimStart();
  p('nichts weggeworfen', r.daten.objekte.length, 2);
}

{
  /* Buchhaltung stellt die Uhr nicht vor.
     Der Belegabgleich traegt Drive-Kennungen nach. Das ist eine
     Aenderung an der Datei, aber keine am Inhalt - und machte das
     Telefon nach jedem Start neuer als alle anderen. Am 26.12.2026
     hiess es deshalb um 18:44 "lokal fuehrend", obwohl eine Stunde
     zuvor in der Webfassung gearbeitet worden war. */
  const { sy, dr } = bau();
  const stand = { schemaVersion: 2, geaendert: '2026-12-26T17:40:00.000Z',
    objekte: [{ id: 'o1', name: 'Haus', geraete: [] }] };
  await sy.aenderung(stand, { zeitBehalten: true });
  p('die Uhr steht still', stand.geaendert, '2026-12-26T17:40:00.000Z');

  await sy.aenderung(stand);
  p('eine echte Aenderung stellt sie',
    stand.geaendert !== '2026-12-26T17:40:00.000Z', true);
}

{
  /* Und ein Platzhalter bleibt einer: Wer nur Kennungen nachtraegt,
     hat noch keinen Haushalt angelegt. */
  const { sy, dr } = bau();
  sy.platzhalterSetzen(true);
  await sy.aenderung({ schemaVersion: 2, geaendert: '2026-12-26T17:40:00.000Z',
    objekte: [{ id: 'o1', name: 'Mein Zuhause', geraete: [] }] },
    { zeitBehalten: true });
  await sy.sofortSchreiben();
  p('nichts nach Drive', dr.schreibVersuche, 0);
}

/* --- Anhalten, solange ein Beleg hochgeht --- */
{
  const {u, sy, dr} = bau();
  const weiter = sy.anhalten(), zweiter = sy.anhalten();
  const stand = {name:'Haus', geraete:[], vermerk:true};
  await sy.aenderung(stand);
  await u.lauf(5000);
  p('angehalten: Daten warten auf den Beleg', dr.schreibVersuche, 0);
  p('und gelten als offen', [sy.offen(), (await sy.vermerkLesen()).offen], [true, true]);
  delete stand.vermerk; await sy.aenderung(stand, {zeitBehalten:true});
  weiter(); weiter(); await u.lauf(2000);
  p('zweimal freigeben zählt einmal, der andere hält noch', dr.schreibVersuche, 0);
  zweiter(); await u.lauf(2000);
  p('danach genau einmal, ohne Vermerk', [dr.schreibVersuche, 'vermerk' in dr.stand], [1, false]);
}
{
  const {u, sy, dr} = bau();
  sy.anhalten();
  await sy.aenderung({name:'Haus', geraete:[]});
  await sy.sofortSchreiben();
  p('Verlassen der Seite wartet nicht', dr.schreibVersuche, 1);
}
{
  const {u, sy, dr} = bau();
  sy.anhalten();
  await sy.aenderung({name:'Haus', geraete:[]});
  await u.lauf(1500); await u.lauf(20000);
  p('hängt der Beleg, warten die Daten', dr.schreibVersuche, 0);
  await u.lauf(10000); await u.lauf(10);
  p('aber höchstens eine halbe Minute', dr.schreibVersuche, 1);
}
{
  const {u, sy, dr} = bau();
  const weiter = sy.anhalten(); weiter(); await u.lauf(3000);
  p('ohne Änderung schreibt das Freigeben nichts', dr.schreibVersuche, 0);
  const w2 = sy.anhalten(); await sy.aenderung({name:'Haus', geraete:[]}); await sy.abschalten(); w2(); await u.lauf(3000);
  p('abgeschaltet bleibt abgeschaltet', dr.schreibVersuche, 0);
}

console.log('\n'+ok+' bestanden, '+fehler+' fehlgeschlagen');
process.exit(fehler?1:0);
})();
