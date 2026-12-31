const DA = require('../public/js/drive.js');
const Sync = require('../public/js/sync.js');
const S = require('../public/js/speicher.js');
let ok=0, fehler=0;
function p(n,ist,soll){const g=JSON.stringify(ist)===JSON.stringify(soll);
 if(g)ok++;else{fehler++;console.log('FEHLER: '+n+'\n  ist:  '+JSON.stringify(ist)+'\n  soll: '+JSON.stringify(soll));}}
async function wirft(n, fn, teil){
  try { await fn(); fehler++; console.log('FEHLER: '+n+' haette ablehnen muessen'); }
  catch(e){ if(teil && e.message.indexOf(teil)===-1){fehler++;console.log('FEHLER: '+n+' Text: '+e.message);} else ok++; }
}

function uhr(){
  let zeit=0; const geplant=[];
  return { setTimeoutFn:(fn,ms)=>{const t={fn,faellig:zeit+ms};geplant.push(t);return t;},
    clearTimeoutFn:(t)=>{const i=geplant.indexOf(t); if(i>=0)geplant.splice(i,1);},
    vor(ms){ zeit+=ms; geplant.filter(t=>t.faellig<=zeit).forEach(t=>{const i=geplant.indexOf(t); if(i>=0)geplant.splice(i,1); t.fn();}); },
    offen:()=>geplant.length };
}

/* Brueckenattrappe: merkt sich die Kennungen, antwortet auf Zuruf */
function bruecke(opts){
  const o=opts||{};
  return { rufe:[], statusJson: o.statusJson,
    driveLaden(k){ this.rufe.push(['laden',k]); if(o.wirft) throw new Error('Brücke kaputt'); },
    driveSichern(k,t){ this.rufe.push(['sichern',k,t]); if(o.wirft) throw new Error('Brücke kaputt'); },
    driveAnmelden(k){ this.rufe.push(['anmelden',k]); },
    driveStatus(){ if(o.statusWirft) throw new Error('nope'); return this.statusJson; } };
}

(async function(){

/* --- Laden --- */
{
  const u=uhr(), b=bruecke();
  const a=DA.erzeuge({bruecke:b, ...u, timeoutMs:1000});
  const versprechen=a.laden();
  p('Bruecke gerufen', b.rufe[0][0], 'laden');
  p('eine Anfrage offen', a.offeneAnfragen(), 1);
  a.antwort(b.rufe[0][1], JSON.stringify({name:'Haus'}), null);
  p('Objekt geliefert', (await versprechen).name, 'Haus');
  p('nichts mehr offen', a.offeneAnfragen(), 0);
  p('Timer aufgeraeumt', u.offen(), 0);
}

/* --- Leerer Stand --- */
{
  const u=uhr(), b=bruecke();
  const a=DA.erzeuge({bruecke:b, ...u});
  let v=a.laden(); a.antwort(b.rufe[0][1], null, null);
  p('null bei leerem Drive', await v, null);
  v=a.laden(); a.antwort(b.rufe[1][1], '', null);
  p('leerer String wie null', await v, null);
}

/* --- Kaputtes JSON aus Drive --- */
{
  const u=uhr(), b=bruecke();
  const a=DA.erzeuge({bruecke:b, ...u});
  const v=a.laden(); a.antwort(b.rufe[0][1], '{kaputt', null);
  await wirft('kaputtes JSON lehnt ab', ()=>v, 'kein gültiges JSON');
  const v2=a.laden(); a.antwort(b.rufe[1][1], '42', null);
  await wirft('Zahl ist kein Objekt', ()=>v2, 'kein Objekt');
}

/* --- Fehler von Android --- */
{
  const u=uhr(), b=bruecke();
  const a=DA.erzeuge({bruecke:b, ...u});
  const v=a.laden(); a.antwort(b.rufe[0][1], null, 'Kein Netz');
  await wirft('Fehler durchgereicht', ()=>v, 'Kein Netz');
}

/* --- Sichern --- */
{
  const u=uhr(), b=bruecke();
  const a=DA.erzeuge({bruecke:b, ...u});
  const v=a.sichern({name:'Haus'});
  p('JSON uebergeben', JSON.parse(b.rufe[0][2]).name, 'Haus');
  a.antwort(b.rufe[0][1], null, null);
  p('sichern aufgeloest', await v, true);
}

/* --- Zirkelbezug --- */
{
  const u=uhr(), b=bruecke();
  const a=DA.erzeuge({bruecke:b, ...u});
  const x={}; x.selbst=x;
  await wirft('Zirkel abgelehnt', ()=>a.sichern(x), 'JSON');
  p('keine Anfrage entstanden', b.rufe.length, 0);
}

/* --- Zeitueberschreitung --- */
{
  const u=uhr(), b=bruecke();
  const a=DA.erzeuge({bruecke:b, ...u, timeoutMs:5000});
  const v=a.laden();
  u.vor(5000);
  await wirft('Timeout', ()=>v, 'Zeitüberschreitung');
  p('Anfrage entfernt', a.offeneAnfragen(), 0);
  p('spaete Antwort verpufft', a.antwort(b.rufe[0][1], '{}', null), false);
}

/* --- Brueckenfehler beim Aufruf --- */
{
  const u=uhr(), b=bruecke({wirft:true});
  const a=DA.erzeuge({bruecke:b, ...u});
  await wirft('Wurf der Bruecke', ()=>a.laden(), 'abgelehnt');
  p('kein Leck', a.offeneAnfragen(), 0);
  p('kein Timer haengt', u.offen(), 0);
}

/* --- Keine Bruecke --- */
{
  const a=DA.erzeuge({bruecke:null});
  p('vorhanden false', a.vorhanden(), false);
  await wirft('laden ohne Bruecke', ()=>a.laden(), 'Keine Drive-Brücke');
  p('Status ohne Bruecke', a.status(), {angemeldet:false, konto:null, fehler:'Keine Brücke vorhanden.', bruecke:false});
}

/* --- Status --- */
{
  const a=DA.erzeuge({bruecke:bruecke({statusJson:'{"angemeldet":true,"konto":"a@b.de"}'})});
  p('angemeldet', a.status().angemeldet, true);
  p('Konto', a.status().konto, 'a@b.de');
  const a2=DA.erzeuge({bruecke:bruecke({statusJson:'{kaputt'})});
  p('kaputter Status faellt weich', a2.status().angemeldet, false);
  p('Grund genannt', a2.status().fehler.indexOf('unlesbar')!==-1, true);
  const a3=DA.erzeuge({bruecke:bruecke({statusWirft:true})});
  p('werfender Status faellt weich', a3.status().angemeldet, false);
}

/* --- Abbrechen --- */
{
  const u=uhr(), b=bruecke();
  const a=DA.erzeuge({bruecke:b, ...u});
  const v1=a.laden(), v2=a.laden();
  p('zwei offen', a.offeneAnfragen(), 2);
  a.abbrechen('Abgemeldet');
  await wirft('erste abgebrochen', ()=>v1, 'Abgemeldet');
  await wirft('zweite abgebrochen', ()=>v2, 'Abgemeldet');
  p('alles weg', a.offeneAnfragen(), 0);
  p('Timer weg', u.offen(), 0);
}

/* --- Globale Registrierung --- */
{
  const b=bruecke(); const ziel={};
  const a=DA.erzeuge({bruecke:b, ...uhr()});
  p('registriert', DA.registriereGlobal(a, ziel), true);
  const v=a.laden();
  ziel.HomeIQ.driveAntwort(b.rufe[0][1], '{"name":"Ueber global"}', null);
  p('ueber globalen Weg', (await v).name, 'Ueber global');
}

/* --- Zusammenspiel mit sync.js --- */
{
  const u=uhr(), b=bruecke();
  const a=DA.erzeuge({bruecke:b, ...u, timeoutMs:0});
  const sp=S.erzeuge(S.speicherImRam(),'t:');
  const sy=Sync.erzeuge({speicher:sp, drive:a, name:'objekt',
    zusammenfuehren:S.zusammenfuehren, setTimeoutFn:u.setTimeoutFn,
    clearTimeoutFn:u.clearTimeoutFn, verzoegerungMs:100, jetzt:()=>1});

  await sy.aenderung({name:'Haus', geraete:[]});
  p('lokal sofort', (await sp.laden('objekt')).daten.name, 'Haus');
  u.vor(100);
  await Promise.resolve();
  p('Upload angestossen', b.rufe.filter(r=>r[0]==='sichern').length, 1);
  a.antwort(b.rufe.find(r=>r[0]==='sichern')[1], null, null);
  for(let i=0;i<5;i++) await Promise.resolve();
  p('Sync meldet aktuell', sy.zustand().drive, 'aktuell');
  p('Vermerk geschlossen', (await sy.vermerkLesen()).offen, false);
}

/* ---------- Abmelden ueber die Bruecke ---------- */

/* Neu im Vertrag mit Android, nach dem Vorbild von VehicleIQ
   (AndroidDrive.kontoAbmelden). Aeltere App-Versionen kennen es
   nicht - dann soll es scheitern und sagen warum, statt
   stillschweigend nichts zu tun. Ein Abmelden, das aussieht, als
   haette es geklappt, waere schlimmer: Man glaubt, man sei
   abgemeldet. */
{
  const rufe = [];
  const voll = {
    driveLaden(k) {}, driveSichern(k, t) {},
    driveStatus() { return JSON.stringify({ angemeldet: true, konto: 'a@b.de' }); },
    driveAnmelden(k) {},
    driveAbmelden(k) { rufe.push(k); }
  };
  const a = DA.erzeuge({ bruecke: voll });
  p('kann abmelden', a.kannAbmelden(), true);
  const lauf = a.abmelden();
  p('Bruecke wurde gerufen', rufe.length, 1);
  a.antwort(rufe[0], null, null);
  await lauf.then(() => p('und loest auf', true, true),
    () => p('und loest auf', 'abgelehnt', true));

  const alt = {
    driveLaden(k) {}, driveSichern(k, t) {},
    driveStatus() { return JSON.stringify({ angemeldet: true }); },
    driveAnmelden(k) {}
  };
  const b = DA.erzeuge({ bruecke: alt });
  p('alte Bruecke kann es nicht', b.kannAbmelden(), false);
  await b.abmelden().then(
    () => p('und meldet nicht still ab', 'durchgelassen', 'abgelehnt'),
    (e) => {
      p('sondern scheitert', /nicht abmelden/.test(e.message), true);
      /* Und sagt, wo es doch geht. */
      p('mit einem Ausweg', /Google-Einstellungen/.test(e.message), true);
    });
}

/* ---------- Belege über die Brücke ---------- */

{
  /* Der Vertrag im Kopf von drive.js nannte die vier Beleg-Methoden
     seit jeher, angeboten wurden sie nicht. Im WebView blieb
     plattform().belege damit falsch und kein Beleg ging nach Drive. */
  const rufe = [];
  const bruecke = {
    driveLaden(k) {}, driveSichern(k, t) {},
    driveStatus() { return JSON.stringify({ angemeldet: true }); },
    driveAnmelden(k) {},
    driveBelegListe(k) { rufe.push(['liste', k]); },
    driveBelegSichern(k, id, b64, mime, name) { rufe.push(['sichern', k, id, b64, mime, name]); },
    driveBelegHolen(k, driveId) { rufe.push(['holen', k, driveId]); },
    driveBelegEntfernen(k, driveId) { rufe.push(['weg', k, driveId]); }
  };
  const a = DA.erzeuge({ bruecke: bruecke });

  p('bietet die Liste an', typeof a.belegListe, 'function');
  p('bietet Sichern an', typeof a.belegSichern, 'function');

  const liste = a.belegListe();
  a.antwort(rufe[0][1], JSON.stringify([
    { driveId: 'd1', beleg: 'b1', name: 'Rechnung.pdf', groesseBytes: 120 }]), null);
  await liste.then((l) => {
    p('Liste kommt an', l.length, 1);
    p('mit der Drive-Kennung', l[0].driveId, 'd1');
  }, (e) => p('Liste kommt an', 'abgelehnt: ' + e.message, 1));

  /* Kennung kommt als nackter Text zurueck, nicht als JSON - genau
     daran waere der alte Antwortweg gescheitert. */
  rufe.length = 0;
  const hoch = a.belegSichern('b7', 'PDF-Inhalt', { mime: 'application/pdf', dateiname: 'Heizung.pdf' });
  await new Promise((f) => setTimeout(f, 0));   // alsBase64 ist ein Promise
  p('Bruecke bekam den Beleg', rufe[0][0], 'sichern');
  p('mit der Belegkennung', rufe[0][2], 'b7');
  p('als base64', rufe[0][3], Buffer.from('PDF-Inhalt').toString('base64'));
  p('mit dem Typ', rufe[0][4], 'application/pdf');
  p('und dem Namen', rufe[0][5], 'Heizung.pdf');
  a.antwort(rufe[0][1], 'drive-id-99', null);
  await hoch.then((id) => p('Drive-Kennung kommt zurueck', id, 'drive-id-99'),
    (e) => p('Drive-Kennung kommt zurueck', 'abgelehnt: ' + e.message, 'drive-id-99'));

  /* Und zurueck: aus der Daten-URI wird wieder eine Datei mit Typ. */
  rufe.length = 0;
  const runter = a.belegHolen('d1');
  p('Brücke bekam die Drive-Kennung', rufe[0][2], 'd1');
  a.antwort(rufe[0][1], 'data:application/pdf;base64,' + Buffer.from('Hallo').toString('base64'), null);
  await runter.then(async (datei) => {
    p('kommt als Datei', typeof datei.arrayBuffer, 'function');
    p('mit dem richtigen Typ', datei.type, 'application/pdf');
    p('und dem Inhalt', Buffer.from(await datei.arrayBuffer()).toString(), 'Hallo');
  }, (e) => p('kommt als Datei', 'abgelehnt: ' + e.message, 'function'));

  /* Eine kaputte Antwort darf nicht als leerer Beleg durchgehen:
     sonst gilt die Datei als verschwunden und wird neu hochgeladen. */
  rufe.length = 0;
  const kaputt = a.belegHolen('d2');
  a.antwort(rufe[0][1], 'das ist keine Daten-URI', null);
  await kaputt.then(() => p('kaputte Antwort faellt auf', 'durchgelassen', 'abgelehnt'),
    (e) => p('kaputte Antwort faellt auf', /unlesbar/.test(e.message), true));

  rufe.length = 0;
  const weg = a.belegEntfernen('d1');
  a.antwort(rufe[0][1], null, null);
  await weg.then(() => p('Entfernen meldet Erfolg', true, true),
    () => p('Entfernen meldet Erfolg', 'abgelehnt', true));
}

{
  /* Aeltere App auf demselben Server: Die Oberfläche fragt, statt
     an einem Knopf zu scheitern, den die Bruecke nicht kennt. */
  const alt = {
    driveLaden(k) {}, driveSichern(k, t) {},
    driveStatus() { return JSON.stringify({ angemeldet: true }); },
    driveAnmelden(k) {}
  };
  const b = DA.erzeuge({ bruecke: alt });
  p('ohne Bruecke keine Liste', !!b.belegListe, false);
  await b.belegSichern('b1', 'x', {}).then(
    () => p('und kein stilles Sichern', 'durchgelassen', 'abgelehnt'),
    (e) => p('und kein stilles Sichern', /keine Belege sichern/.test(e.message), true));
}

/* ---------- Gruende, die mehr sind als ein Fehlertext ---------- */

{
  const rufe = [];
  const bruecke = {
    driveLaden(k) { rufe.push(k); }, driveSichern(k, t) { rufe.push(k); },
    driveStatus() { return '{}'; }, driveAnmelden(k) {}
  };
  const a = DA.erzeuge({ bruecke: bruecke });

  /* sync.js zeigt bei grund 'neuer' "wartet" statt Rot. Ohne den
     Grund wurde auf Android aus einer verhinderten Ueberschreibung
     eine rote Meldung - nichts war kaputt, etwas war verhindert. */
  const eins = a.sichern({ objekte: [] });
  a.antwort(rufe[0], null, 'neuer: In Drive liegt ein neuerer Stand. Nicht ueberschrieben.');
  await eins.then(() => p('neuer faellt auf', 'durchgelassen', 'abgelehnt'), (e) => {
    p('Grund kommt an', e.grund, 'neuer');
    p('Text ohne Vorsatz', /^In Drive/.test(e.message), true);
  });

  rufe.length = 0;
  const zwei = a.laden();
  a.antwort(rufe[0], null, 'berechtigung: Zugriff auf Drive fehlt.');
  await zwei.then(() => p('berechtigung faellt auf', 'durchgelassen', 'abgelehnt'),
    (e) => p('auch die Berechtigung', e.grund, 'berechtigung'));

  /* Ein gewoehnlicher Text bleibt ein gewoehnlicher Text - auch
     einer mit Doppelpunkt. */
  /* "Niemand ist angemeldet" ist kein Fehler, sondern ein Zustand.
     sync.js zeigt dafuer die Anmeldezeile statt eines roten
     Kastens - aber nur, wenn nichtAngemeldet gesetzt ist. Ueber die
     Bruecke kam es nicht an, und eine frisch installierte App
     begruesste ihren Besitzer mit "Drive beim Start nicht
     erreichbar". */
  rufe.length = 0;
  const vier = a.laden();
  a.antwort(rufe[0], null, 'anmeldung: Kein angemeldetes Konto.');
  await vier.then(() => p('nicht angemeldet faellt auf', 'durchgelassen', 'abgelehnt'), (e) => {
    p('als Zustand erkannt', e.nichtAngemeldet, true);
    p('mit eigenem Grund', e.grund, 'anmeldung');
    p('und lesbarem Text', e.message, 'Kein angemeldetes Konto.');
  });

  /* Eine fehlende Berechtigung ist etwas anderes: Da ist jemand
     angemeldet, hat aber nicht zugestimmt. */
  rufe.length = 0;
  const fuenf = a.laden();
  a.antwort(rufe[0], null, 'berechtigung: Zugriff fehlt.');
  await fuenf.then(() => {}, (e) =>
    p('Berechtigung ist nicht dasselbe', !!e.nichtAngemeldet, false));

  rufe.length = 0;
  const drei = a.laden();
  a.antwort(rufe[0], null, 'Fehler 500: Drive antwortet nicht');
  await drei.then(() => p('Text faellt auf', 'durchgelassen', 'abgelehnt'), (e) => {
    p('ohne erfundenen Grund', e.grund, undefined);
    p('und ungekuerzt', e.message, 'Fehler 500: Drive antwortet nicht');
  });
}

/* ---------- Erinnerungen ---------- */

{
  const gesetzt = [];
  const a = DA.erzeuge({ bruecke: {
    driveLaden(k) {}, driveSichern(k, t) {}, driveStatus() { return '{}'; },
    driveAnmelden(k) {},
    erinnerungenSetzen(json) { gesetzt.push(json); }
  } });

  a.erinnerungenSetzen([{ id: 'ans_1', titel: 'Gewährleistung endet',
    text: 'Xiaomi TV · 06.12.2028', faellig: '2028-12-06', vorlauf: 30 }]);
  p('die Liste geht als JSON hinueber', JSON.parse(gesetzt[0])[0].faellig, '2028-12-06');
  p('mit dem Vorlauf', JSON.parse(gesetzt[0])[0].vorlauf, 30);

  /* Ohne Rueckfrage und ohne Antwort: Die Seite kann daran nichts
     reparieren und nichts anzeigen. */
  a.erinnerungenSetzen([]);
  p('auch die leere Liste geht durch', gesetzt[1], '[]');

  /* Eine Bruecke, die eine Ausnahme wirft, darf das Speichern nicht
     mitreissen. */
  const b = DA.erzeuge({ bruecke: {
    driveLaden(k) {}, driveSichern(k, t) {}, driveStatus() { return '{}'; },
    driveAnmelden(k) {},
    erinnerungenSetzen() { throw new Error('kaputt'); }
  } });
  let geworfen = false;
  try { b.erinnerungenSetzen([]); } catch (e) { geworfen = true; }
  p('ein Fehler der App bleibt dort', geworfen, false);

  const alt = DA.erzeuge({ bruecke: {
    driveLaden(k) {}, driveSichern(k, t) {}, driveStatus() { return '{}'; },
    driveAnmelden(k) {} } });
  p('aeltere App bietet es nicht an', !!alt.erinnerungenSetzen, false);
}

/* ---------- Beleg anzeigen ---------- */

{
  /* In der App geht kein window.open: Eine WebView hat kein
     zweites Fenster, und eine blob:-Adresse kann sie an keine
     andere App weiterreichen. Der Klick lief auf Android ins
     Leere - ohne Fehler, ohne Hinweis. */
  const rufe = [];
  const a = DA.erzeuge({ bruecke: {
    driveLaden(k) {}, driveSichern(k, t) {}, driveStatus() { return '{}'; },
    driveAnmelden(k) {},
    belegOeffnen(k, b64, mime, name) { rufe.push([k, b64, mime, name]); }
  } });

  const offen = a.belegOeffnen('PDF-Inhalt', 'application/pdf', 'Rechnung.pdf');
  await new Promise((f) => setTimeout(f, 0));
  p('die Datei geht als base64 hinueber', rufe[0][1],
    Buffer.from('PDF-Inhalt').toString('base64'));
  p('mit dem Typ', rufe[0][2], 'application/pdf');
  p('und dem Namen', rufe[0][3], 'Rechnung.pdf');
  a.antwort(rufe[0][0], null, null);
  await offen.then(() => p('und meldet Erfolg', true, true),
    () => p('und meldet Erfolg', 'abgelehnt', true));

  /* Kein Betrachter auf dem Geraet: Das muss die Seite erfahren,
     sonst steht der Mensch vor einem Knopf, der nichts tut. */
  rufe.length = 0;
  const zweit = a.belegOeffnen('x', 'application/pdf', 'R.pdf');
  await new Promise((f) => setTimeout(f, 0));
  a.antwort(rufe[0][0], null, 'Auf diesem Gerät ist keine App, die das öffnen kann.');
  await zweit.then(() => p('Fehler kommt an', 'durchgelassen', 'abgelehnt'),
    (e) => p('Fehler kommt an', /keine App/.test(e.message), true));

  const alt = DA.erzeuge({ bruecke: {
    driveLaden(k) {}, driveSichern(k, t) {}, driveStatus() { return '{}'; },
    driveAnmelden(k) {} } });
  p('aeltere App bietet es nicht an', !!alt.belegOeffnen, false);
}

{
  /* Grosse Belege gehen gar nicht erst durch die Seite: Die Brücke
     bekommt nur die Kennung, Android laedt selbst und zeigt an. */
  const rufe = [];
  const a = DA.erzeuge({ bruecke: {
    driveLaden(k) {}, driveSichern(k, t) {}, driveStatus() { return '{}'; },
    driveAnmelden(k) {},
    belegAusDriveOeffnen(k, id, mime, name) { rufe.push([k, id, mime, name]); }
  } });

  const offen = a.belegAusDriveOeffnen('dr-7', 'application/pdf', 'Handbuch.pdf');
  await new Promise((f) => setTimeout(f, 0));
  p('nur die Kennung hinueber', rufe[0][1], 'dr-7');
  p('mit dem Typ', rufe[0][2], 'application/pdf');
  p('und dem Namen', rufe[0][3], 'Handbuch.pdf');
  a.antwort(rufe[0][0], null, null);
  await offen.then(() => p('meldet Erfolg', true, true),
    () => p('meldet Erfolg', 'abgelehnt', true));

  /* Und der Fehler von drueben kommt an, statt still zu versickern. */
  rufe.length = 0;
  const zweit = a.belegAusDriveOeffnen('weg', 'application/pdf', 'R.pdf');
  await new Promise((f) => setTimeout(f, 0));
  a.antwort(rufe[0][0], null, 'Der Beleg ließ sich nicht aus Drive holen: 404');
  await zweit.then(() => p('Fehler kommt an', 'durchgelassen', 'abgelehnt'),
    (e) => p('Fehler kommt an', /aus Drive/.test(e.message), true));
}

{
  /* Eine aeltere App ohne diese Methode: Die Seite nimmt dann den
     Weg ueber den Belegspeicher, also darf hier nichts stehen. */
  const alt2 = DA.erzeuge({ bruecke: {
    driveLaden(k) {}, driveSichern(k, t) {}, driveStatus() { return '{}'; },
    driveAnmelden(k) {} } });
  p('aeltere App bietet auch das nicht an', !!alt2.belegAusDriveOeffnen, false);
}

/* --- Fenster geschlossen oder Störung? --- */
{
  const b = { driveLaden(k) {}, driveSichern(k, t) {}, driveStatus() { return '{}'; },
    driveAnmelden(k) { this.k = k; } };
  const mit = async (antwort) => {
    const a = DA.erzeuge({ bruecke: b });
    const r = a.anmelden().then(() => null, e => e);
    a.antwort(b.k, null, antwort);
    return r;
  };
  p('geschlossen erkannt', (await mit('Anmeldung abgebrochen.')).abgebrochen, true);
  p('Zugriff verweigert auch', (await mit('berechtigung: Ohne Zugriff')).abgebrochen, true);
  p('Netzfehler nicht', !!(await mit('netz: weg')).abgebrochen, false);

  const fristen = [];
  const c = DA.erzeuge({ bruecke: b, setTimeoutFn: (fn, ms) => { fristen.push(ms); return 1; }, clearTimeoutFn() {} });
  c.anmelden().catch(() => {}); c.laden().catch(() => {});
  p('Zeit zum Anmelden, sonst dreißig Sekunden', fristen, [120000, 30000]);
}

/* ---------- Startfrage nach einer Installation ---------- */
{
  /* Android spielt nach einer Neuinstallation Daten und Konto zurück.
     Bis die Frage beantwortet ist, gilt trotzdem: nicht angemeldet. */
  const rufe = []; let offen = true;
  const bruecke = {
    startfrageOffen: () => offen, startfrageErledigt: () => { offen = false; },
    driveStatus: () => '{"angemeldet":true,"konto":"a@b.de"}', driveAngemeldetAls: () => 'a@b.de'
  };
  ['driveLaden', 'driveSichern', 'driveAnmelden', 'driveAbmelden', 'driveTokenHolen', 'driveBelegListe',
    'driveBelegSichern', 'driveBelegHolen', 'driveBelegEntfernen', 'driveBelegUmbenennen',
    'belegOeffnen', 'belegAusDriveOeffnen'].forEach((n) => { bruecke[n] = (k) => { rufe.push(n); setTimeout(() => a.antwort(k, null, null), 0); }; });
  const a = DA.erzeuge({ bruecke: bruecke });
  const wie = (v) => v.then(() => 'ging', (e) => e.nichtAngemeldet ? 'nicht angemeldet' : 'anders: ' + e.message);

  p('offen: gilt als nicht angemeldet', [a.status().angemeldet, a.status().konto, a.angemeldetAls()], [false, null, null]);
  const alle = [a.laden(), a.sichern({}), a.tokenHolen(), a.belegListe(), a.belegSichern('b', 'x', {}),
    a.belegHolen('d'), a.belegEntfernen('d'), a.belegUmbenennen('d', 'n'), a.belegAusDriveOeffnen('d', '', '')];
  p('offen: nichts geht zu Drive', await Promise.all(alle.map(wie)), alle.map(() => 'nicht angemeldet'));
  p('und die Brücke wurde nicht einmal gerufen', rufe, []);
  p('ein Beleg vom Gerät lässt sich ansehen', await wie(a.belegOeffnen('x', 'text/plain', 'n')), 'ging');
  p('Abmelden geht und beantwortet nichts', [await wie(a.abmelden()), offen], ['ging', true]);

  p('Anmelden ist eine Antwort', [await wie(a.anmelden()), offen], ['ging', false]);
  p('danach zählt das Konto', [a.status().angemeldet, a.status().konto, a.angemeldetAls()], [true, 'a@b.de', 'a@b.de']);
  p('und Drive ist frei', await wie(a.laden()), 'ging');
}
{
  /* Ältere App ohne diese Methoden, und eine, die daran scheitert:
     alles wie bisher. */
  const alt = { driveLaden() {}, driveSichern() {}, driveStatus: () => '{"angemeldet":true}' };
  const a = DA.erzeuge({ bruecke: alt });
  p('ältere App: keine offene Frage', [a.startfrageOffen(), a.status().angemeldet], [false, true]);
  a.startfrageErledigt();
  const b = DA.erzeuge({ bruecke: Object.assign({}, alt, { startfrageOffen() { throw new Error('weg'); } }) });
  p('Fehler in der Brücke sperrt niemanden aus', [b.startfrageOffen(), b.status().angemeldet], [false, true]);
}

console.log('\n'+ok+' bestanden, '+fehler+' fehlgeschlagen');
process.exit(fehler?1:0);
})();
