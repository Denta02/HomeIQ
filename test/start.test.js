'use strict';

/* Prüft: leerer Start, Gerät anlegen, Beispieldaten, alles löschen */
const fs=require('fs');
const P=require('path').join(__dirname,'..','public')+'/';
function seitenSkript(seite) {
  /* Der Code der Seite liegt seit der Content-Security-Policy in
     einer eigenen Datei und nicht mehr als <script> im HTML. */
  const nach = { 'index.html': 'seite-uebersicht.js',
                 'geraeteakte.html': 'seite-geraeteakte.js' };
  return fs.readFileSync(P + 'js/' + nach[seite], 'utf8');
}
function bau(lager, suche){
  const knoten=[];
  /* Ein Element gibt es nur, wenn seine Kennung im gezeichneten HTML
     wirklich vorkommt. Vorher lieferte die Attrappe für jede Kennung
     ein Element – dadurch blieb ein echter Absturz unentdeckt, weil
     der Browser dort null liefert. */
  const statisch = ['huelle', 'ladefehler'];
  function mach(id){
    /* Gesucht wird in allem, was gezeichnet wurde - nicht nur in der
       Huelle. Seiten frischen einzelne Kaesten auf, ohne die Huelle
       neu zu schreiben; ein Knopf darin ist genauso da. */
    const vorhanden = statisch.indexOf(id) !== -1 ||
      knoten.some(x => String(x.innerHTML).indexOf('id="'+id+'"') !== -1);
    if (!vorhanden) return null;
    let k=knoten.find(x=>x._id===id);
    if(!k){k={_id:id,innerHTML:'',textContent:'',value:'',checked:false,hidden:false,style:{},open:false,
      className:'',_griffe:{},
      /* Gemerkt, nicht verschluckt: Sonst liesse sich nicht pruefen,
         ob die Seite auf eine Eingabe ueberhaupt reagiert. */
      addEventListener(art,fn){(this._griffe[art]=this._griffe[art]||[]).push(fn);},
      loese(art,e){(this._griffe[art]||[]).forEach(fn=>fn.call(this,e||{target:this}));},
      setAttribute(){},getAttribute(){return null;},
      querySelectorAll(){return[];},querySelector(){return null;},focus(){},closest(){return null;},
      setSelectionRange(){},selectionStart:0,files:[],disabled:false};knoten.push(k);}
    return k;
  }
  const win={localStorage:{getItem:k=>k in lager?lager[k]:null,setItem:(k,v)=>{lager[k]=String(v);},removeItem:k=>{delete lager[k];}},
    location:{search:suche||'',reload(){},href:''},setTimeout,clearTimeout,prompt:()=>null};
  win.document={readyState:'complete',getElementById:mach,querySelectorAll:()=>[],querySelector:()=>null,addEventListener(){}};
  ['fristen','hersteller','selbsthilfe','intervalle','brennstoff','objekt','speicher','sync','drive','drive-web','belege','app','i18n','menue','belegleser','typenschild','uebernahme']
   .forEach(m=>new Function('window','module','document',fs.readFileSync(P+'js/'+m+'.js','utf8'))(win,{exports:{}},win.document));
  return {win,mach};
}
let ok=0,fehler=0;
const p=(n,i,s)=>{if(JSON.stringify(i)===JSON.stringify(s))ok++;
  else{fehler++;console.log('FEHLER: '+n+'\n  ist:  '+JSON.stringify(i)+'\n  soll: '+JSON.stringify(s));}};

(async()=>{
  /* Leerer erster Start */
  const lager={};
  const a=bau(lager);
  new Function('window','document',seitenSkript('index.html'))(a.win,a.win.document);
  await new Promise(r=>setTimeout(r,80));
  const leer=a.mach('huelle').innerHTML;
  p('kein Demobestand', /Laptop Dell/.test(leer), false);
  p('Aufforderung statt Meldung', /Noch kein Gerät erfasst/.test(leer), true);
  p('Gerät anlegen erreichbar', /geraeteakte\.html\?neu=1/.test(leer), true);
  p('kein Angebot für Beispieldaten', /id="beispiele"/.test(leer), false);
  p('kein Brennpunkt ohne Geräte', /class="brennpunkt/.test(leer), false);
  p('gespeichert', Object.keys(lager).includes('homeiq:objekt'), true);

  /* Die App bringt keine Beispieldaten mit */
  p('kein Lader in der App', typeof a.win.App.demodatenLaden, 'undefined');

  /* Für die zweite Sitzung werden Geräte wie von Hand angelegt */
  const Beispiel=require('./beispiel.js');
  const stand=JSON.parse(lager['homeiq:objekt']);
  stand.objekte[0].geraete=JSON.parse(JSON.stringify(Beispiel.OBJEKT.geraete));
  lager['homeiq:objekt']=JSON.stringify(stand);

  /* Zweiter Start mit Bestand */
  const b=bau(lager);
  new Function('window','document',seitenSkript('index.html'))(b.win,b.win.document);
  await new Promise(r=>setTimeout(r,80));
  const voll=b.mach('huelle').innerHTML;
  p('Geräte sichtbar', /Laptop Dell XPS 15/.test(voll), true);
  p('Heizung sichtbar', /Ölheizung/.test(voll), true);
  p('Brennpunkt da', /class="brennpunkt/.test(voll), true);
  p('Plus neben Geräte', /class="plus"/.test(voll), true);
  /* Bei zwei Geräten gibt es nichts zu suchen. */
  p('kein Suchfeld bei kurzer Liste', /id="geraetSuche"/.test(voll), false);
  p('Gebäude nur als Zeile', /class="ort"/.test(voll), true);
  p('keine Ampel mehr', /class="ampel"/.test(voll), false);
  /* Der Verbrauch steht jetzt als Kennzahl rechts in der Gerätekarte. */
  p('Verbrauch als Kennzahl', /class="kennzahl"/.test(voll), true);
  p('Verbrauch je Jahr', /\/ Jahr/.test(voll), true);
  p('Fristbalken je Gerät', /class="schiene"/.test(voll), true);
  p('Alle Geräte löschen unter der Liste', /id="alleFrage"/.test(voll), true);
  p('nicht sofort scharf', /id="alleJa"/.test(voll), false);
  p('alter Knopf verschwunden', /id="leeren"/.test(voll), false);

  /* Was nur auf diesem Geraet liegt, gehoert gesagt.
     --------------------------------------------------------
     Drei Kaufbelege lagen drei Wochen lang auf genau einem
     Geraet, ohne dass es jemand merkte: Die App zeigte sie an,
     also schien alles in Ordnung. Sichtbar wurde es erst, als
     jemand in Drive nachzaehlte. */
  p('ohne Rueckstand kein Hinweis', /class="rueckstand"/.test(voll), false);

  /* "Anstehend" - also alles, was weder offen noch dringend ist -
     beginnt zugeklappt. Beim Oeffnen der App soll der Bildschirm
     frei sein fuer das, was zaehlt; die Zahl im Kopf sagt, ob
     sich das Aufklappen lohnt. */
  if (/id="anstehend"/.test(voll)) {
    p('Anstehend ist ein Dropdown', /<details class="anstehend"/.test(voll), true);
    p('und zu', /id="anstehend" open/.test(voll), false);
    p('mit Zahl im Kopf', /class="azahl"/.test(voll), true);
  } else {
    /* Gibt es etwas Offenes, steht es offen da - dafuer ist es
       offen. Dann gibt es kein Dropdown, und das ist richtig. */
    p('Offenes steht offen da', /uebersicht.agenda|class="agenda"/.test(voll), true);
  }

  p('kein Löschen je Karte', /data-loeschen="/.test(voll), false);


  /* Abgelaufene Ansprüche sind kein Handlungsbedarf */
  p('Bilanz nennt zu erledigen', /zu erledigen/.test(voll), true);
  p('Bilanz nennt abgelaufen', /abgelaufen<\/span>/.test(voll), true);
  p('nicht mehr überfällig gezählt', /überfällig<\/span>/.test(voll), false);

  /* Geräteakte ohne Gerät */
  const lager2={};
  const c=bau(lager2,'?neu=1');
  new Function('window','document',seitenSkript('geraeteakte.html'))(c.win,c.win.document);
  await new Promise(r=>setTimeout(r,80));
  const akte=c.mach('huelle').innerHTML;
  p('Formular statt leerer Akte', /Neues Gerät/.test(akte), true);
  p('keine Reiter bei null Geräten', /class="reiter/.test(akte), false);
  p('Rückweg zur Übersicht', /href="index\.html"/.test(akte), true);

  
/* ---------- Suchfeld in der Übersicht ---------- */

/* Es erscheint erst, wenn die Liste lang genug wird, um
   unübersichtlich zu sein – und filtert dann nach dem Namen. */
{
  const Beispiel = require('./beispiel.js');
  const lager = {};
  const stand = { schemaVersion: 2, geaendert: '2026-12-16T00:00:00.000Z',
    objekte: [JSON.parse(JSON.stringify(Beispiel.OBJEKT))] };
  const vorlage = stand.objekte[0].geraete[0];
  ['Waschmaschine Bosch', 'Spülmaschine Siemens', 'Xiaomi TV S Pro',
    'Xiaomi Sound Play', 'APPLE iPhone 15'].forEach(function (n, i) {
    const k = JSON.parse(JSON.stringify(vorlage));
    k.id = 'such_' + i; k.name = n;
    stand.objekte[0].geraete.push(k);
  });
  lager['homeiq:objekt'] = JSON.stringify(stand);
  lager['homeiq:einstellungen'] = JSON.stringify({ ansicht: 'voll', schemaVersion: 2 });

  const c = bau(lager);
  new Function('window', 'document', seitenSkript('index.html'))(c.win, c.win.document);
  await new Promise(r => setTimeout(r, 80));
  const lang = c.mach('huelle').innerHTML;

  p('Suchfeld bei langer Liste', /id="geraetSuche"/.test(lang), true);

  /* Nach Namen sortiert.
     --------------------------------------------------------
     Vorher standen die Geraete in der Reihenfolge, in der sie
     angelegt wurden. Die kennt nur, wer dabei war; wer ein
     Geraet sucht, geht nach dem Namen. Die Namen oben sind
     absichtlich durcheinander eingetragen - sonst wuerde der
     Test auch ohne Sortierung gruen. */
  {
    const namen = [];
    const re = /<span class="name">([^<]+)</g;
    let m;
    while ((m = re.exec(lang))) namen.push(m[1].trim());
    const sortiert = namen.slice().sort((a, b) =>
      a.localeCompare(b, 'de', { numeric: true, sensitivity: 'base' }));
    p('Geraeteliste steht alphabetisch', namen.join('|'), sortiert.join('|'));
    p('und enthaelt ueberhaupt Geraete', namen.length > 4, true);
  }
  p('Suchfeld ist ein Suchfeld', /type="search"/.test(lang), true);
  p('Suchfeld links vom Plus',
    lang.indexOf('id="geraetSuche"') < lang.indexOf('class="plus"'), true);
  p('Liste hat einen eigenen Kasten', /id="geraeteliste"/.test(lang), true);
  p('Kopf ist ansprechbar', /id="geraeteKopf"/.test(lang), true);
  p('alle sieben da', (lang.match(/class="zeile1"/g) || []).length, 7);
  p('Alle-löschen steht ungefiltert da', /id="alleFrage"/.test(lang), true);

  /* Tippen: Es soll nach jeder Eingabe filtern, nicht erst beim
     Verlassen des Feldes. */
  const feld = c.mach('geraetSuche');
  feld.value = 'xiaomi';
  feld.loese('input');
  const gefiltert = c.mach('geraeteliste').innerHTML;
  p('nur die Treffer', (gefiltert.match(/class="zeile1"/g) || []).length, 2);
  p('Xiaomi dabei', /Xiaomi TV S Pro/.test(gefiltert), true);
  p('Bosch nicht', /Waschmaschine Bosch/.test(gefiltert), false);
  p('Kopf zählt mit', /2 von 7|2 of 7/.test(c.mach('geraeteKopf').innerHTML), true);
  /* Unter einer gefilterten Liste hätte "alle 7 löschen" nichts zu
     suchen – daneben stehen drei. */
  p('Alle-löschen weg beim Filtern', /id="alleFrage"/.test(gefiltert), false);

  feld.value = 'olheiz';
  feld.loese('input');
  p('Umlaut ohne Umlaut', /Ölheizung/.test(c.mach('geraeteliste').innerHTML), true);

  feld.value = 'zzz';
  feld.loese('input');
  const nichts = c.mach('geraeteliste').innerHTML;
  p('kein Treffer: Hinweis', /class="suchleer"/.test(nichts), true);
  p('kein Treffer: keine Liste', /class="geraete"/.test(nichts), false);
  p('kein Treffer: Weg zurück', /id="sucheLeeren"/.test(nichts), true);

  c.mach('sucheLeeren').loese('click');
  p('zurückgesetzt zeigt alle',
    (c.mach('geraeteliste').innerHTML.match(/class="zeile1"/g) || []).length, 7);
}

/* ---------- Der Stichtag ist heute ---------- */

/* Hier stand ein fester Tag aus der Entwicklung, 2028-07-01. Er war
   nicht nur die Anzeige: Gegen ihn wurde jede Frist gerechnet, mit
   ihm jedes neue Dokument gestempelt, an ihm hing das Ankerdatum
   jeder neuen Wartungsaufgabe. */
{
  const quelle = require('fs').readFileSync(
    require('path').join(__dirname, '..', 'public', 'js', 'seite-geraeteakte.js'), 'utf8');
  p('kein fester Tag mehr im Quelltext', /stichtagStand = '20\d\d-/.test(quelle), false);
  p('Vorgabe ist heute', /var stichtagStand = heute\(\)/.test(quelle), true);
  /* Nicht toISOString(): Das rechnet nach UTC um und liefert in
     Deutschland nach Mitternacht noch den Vortag. */
  p('heute rechnet in Ortszeit',
    /function heute\(\)[\s\S]{0,400}getFullYear\(\)/.test(quelle), true);
  p('und nicht ueber UTC',
    /function heute\(\)[\s\S]{0,400}toISOString/.test(quelle), false);
}

console.log('\n'+ok+' bestanden, '+fehler+' fehlgeschlagen');
  process.exit(fehler?1:0);
})();
