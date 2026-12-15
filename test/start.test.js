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
    const huelle = knoten.find(x=>x._id==='huelle');
    const vorhanden = statisch.indexOf(id) !== -1 ||
      (huelle && huelle.innerHTML.indexOf('id="'+id+'"') !== -1);
    if (!vorhanden) return null;
    let k=knoten.find(x=>x._id===id);
    if(!k){k={_id:id,innerHTML:'',textContent:'',value:'',checked:false,hidden:false,style:{},open:false,
      className:'',addEventListener(){},setAttribute(){},getAttribute(){return null;},
      querySelectorAll(){return[];},querySelector(){return null;},focus(){},closest(){return null;},
      setSelectionRange(){},selectionStart:0,files:[],disabled:false};knoten.push(k);}
    return k;
  }
  const win={localStorage:{getItem:k=>k in lager?lager[k]:null,setItem:(k,v)=>{lager[k]=String(v);},removeItem:k=>{delete lager[k];}},
    location:{search:suche||'',reload(){},href:''},setTimeout,clearTimeout,prompt:()=>null};
  win.document={readyState:'complete',getElementById:mach,querySelectorAll:()=>[],querySelector:()=>null,addEventListener(){}};
  ['fristen','hersteller','selbsthilfe','intervalle','brennstoff','objekt','speicher','sync','drive','drive-web','belege','app','i18n','menue','belegleser','typenschild','belegleser']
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
  p('Gebäude nur als Zeile', /class="ort"/.test(voll), true);
  p('keine Ampel mehr', /class="ampel"/.test(voll), false);
  /* Der Verbrauch steht jetzt als Kennzahl rechts in der Gerätekarte. */
  p('Verbrauch als Kennzahl', /class="kennzahl"/.test(voll), true);
  p('Verbrauch je Jahr', /\/ Jahr/.test(voll), true);
  p('Fristbalken je Gerät', /class="schiene"/.test(voll), true);
  p('Alle Geräte löschen unter der Liste', /id="alleFrage"/.test(voll), true);
  p('nicht sofort scharf', /id="alleJa"/.test(voll), false);
  p('alter Knopf verschwunden', /id="leeren"/.test(voll), false);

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

  console.log('\n'+ok+' bestanden, '+fehler+' fehlgeschlagen');
  process.exit(fehler?1:0);
})();
