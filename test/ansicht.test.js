'use strict';

/* Prüft, dass die einfache Ansicht wirklich weniger zeigt und
   die Einstellung einen Neustart überlebt. */
const fs = require('fs');
const P = require('path').join(__dirname, '..', 'public') + '/';
/* Die App startet jetzt leer. Für diese Prüfungen wird der
   Beispielbestand vorher in den Speicher gelegt. */
function beispieleEinlegen(lager) {
  const D = require('./beispiel.js');
  const objekt = JSON.parse(JSON.stringify(D.OBJEKT));
  objekt.schemaVersion = 1;
  objekt.gespeichert = new Date().toISOString();
  lager['homeiq:objekt'] = JSON.stringify(objekt);
  return lager;
}

function bau(lager) {
  const knoten = [];
  /* Nur was im gezeichneten HTML steht, gibt es auch. Sonst null,
     genau wie im Browser. */
  const statisch = ['huelle', 'ladefehler'];
  function mach(id){
    const huelle = knoten.find(x=>x._id==='huelle');
    const vorhanden = statisch.indexOf(id) !== -1 ||
      (huelle && huelle.innerHTML.indexOf('id="'+id+'"') !== -1);
    if (!vorhanden) return null;
    let k=knoten.find(x=>x._id===id);
    if(!k){k={_id:id,innerHTML:'',textContent:'',value:'',checked:false,hidden:false,style:{},open:false,
      className:'',addEventListener(){},setAttribute(){},getAttribute(){return null;},
      querySelectorAll(){return [];},querySelector(){return null;},focus(){},closest(){return null;},
      setSelectionRange(){},selectionStart:0}; knoten.push(k);}
    return k; }
  const win={localStorage:{getItem:k=>k in lager?lager[k]:null,setItem:(k,v)=>{lager[k]=String(v);},removeItem:k=>{delete lager[k];}},
    location:{search:'',reload(){}},setTimeout,clearTimeout,
    /* Was der Server kann, sagt der Server. Ohne diese Antwort
       bleibt der Scan aus – dann fehlten auch die Kästchen zum
       Nachtragen, und der Test prüfte eine Seite ohne sie. */
    fetch:(adresse)=>Promise.resolve({json:()=>Promise.resolve(
      adresse.indexOf('faehigkeiten')!==-1
        ? {ki:true,kiZwecke:['rechnung','typenschild'],kiLogin:false,version:'test'}
        : {})})};
  win.document={readyState:'complete',getElementById:mach,querySelectorAll:()=>[],querySelector:()=>null,addEventListener(){}};
  ['fristen','hersteller','selbsthilfe','intervalle','brennstoff','objekt','speicher','sync','drive','drive-web','belege','app','i18n','menue','belegleser','typenschild','uebernahme']
    .forEach(m=>new Function('window','module','document',fs.readFileSync(P+'js/'+m+'.js','utf8'))(win,{exports:{}},win.document));
  new Function('window','document',seitenSkript('geraeteakte.html'))(win,win.document);
  return {win, mach};
}

/* Die Seite enthält mehrere Inline-Blöcke (Client-ID, dann der
   App-Code). Gesucht ist der längste, nicht der erste. */
function seitenSkript(seite) {
  /* Der Code der Seite liegt seit der Content-Security-Policy in
     einer eigenen Datei und nicht mehr als <script> im HTML. */
  const nach = { 'index.html': 'seite-uebersicht.js',
                 'geraeteakte.html': 'seite-geraeteakte.js' };
  return fs.readFileSync(P + 'js/' + nach[seite], 'utf8');
}

let ok=0,fehler=0;
const p=(n,i,s)=>{ if(JSON.stringify(i)===JSON.stringify(s)) ok++;
  else {fehler++; console.log('FEHLER: '+n+'\n  ist:  '+JSON.stringify(i)+'\n  soll: '+JSON.stringify(s));} };

(async()=>{
  const lager=beispieleEinlegen({});

  /* Ohne gespeicherte Einstellung ist die einfache Ansicht die
     Vorgabe. Wer eine Akte oeffnet, will meist eines von drei
     Dingen wissen: wo gekauft, bis wann geschuetzt, wo die
     Rechnung liegt. */
  {
    const v=bau(lager);
    await new Promise(r=>setTimeout(r,60));
    const ohneEinstellung=v.mach('huelle').innerHTML;
    p('Vorgabe ist einfach', /data-reiter="wartung"/.test(ohneEinstellung), false);
    p('Vorgabe zeigt den Umschalter nach Alles',
      /data-ansicht="alles"/.test(ohneEinstellung), true);
  }

  await bau(lager).win.App.einstellungSetzen('ansicht','alles');
  const a=bau(lager);
  await new Promise(r=>setTimeout(r,60));
  const voll=a.mach('huelle').innerHTML;
  /* Die Abschnitte sind jetzt Reiter, kein <details> mit span im
     summary mehr. */
  p('volle Ansicht: Wartung da', /data-reiter="wartung"/.test(voll), true);
  p('volle Ansicht: Ansprueche da', /Gewährleistung und Garantie/.test(voll), true);
  p('volle Ansicht: Stoerungen da', /Störungen und Reparaturen/.test(voll), true);
  p('Umschalter da', /data-ansicht="einfach"/.test(voll), true);

  // Einstellung setzen und neu starten
  await a.win.App.einstellungSetzen('ansicht','einfach');
  p('Einstellung gespeichert', Object.keys(lager).includes('homeiq:einstellungen'), true);

  const b=bau(lager);
  await new Promise(r=>setTimeout(r,60));
  const einfach=b.mach('huelle').innerHTML;
  p('einfach: Wartung weg', /data-reiter="wartung"/.test(einfach), false);
  p('einfach: Ansprueche weg', /Gewährleistung und Garantie/.test(einfach), false);
  p('einfach: Stoerungen weg', /Störungen und Reparaturen/.test(einfach), false);
  p('einfach: Brennstoff weg', /Brennstoff<\/span>/.test(einfach), false);
  p('einfach: Gekauft da', /Gekauft/.test(einfach), true);
  /* Die drei Bloecke stehen jetzt als Reiter nebeneinander, nicht
     mehr als Ueberschriften untereinander. */
  p('einfach: Reiter Gekauft', /data-reiter="kauf"/.test(einfach), true);
  p('einfach: Reiter Dokumente', /data-reiter="dokumente"/.test(einfach), true);
  p('einfach: Reiter fuer den Anspruch',
    /data-reiter="schutz"/.test(einfach), true);
  p('einfach: der Anspruch heisst beim Namen',
    />Gewährleistung aus dem Kauf<\/button>/.test(einfach), true);
  p('einfach: Gekauft ist offen',
    /data-reiterteil="kauf"(?! hidden)/.test(einfach), true);
  p('einfach: die anderen sind verborgen',
    /data-reiterteil="dokumente" hidden/.test(einfach), true);
  /* Verborgen heisst da, nur unsichtbar: Die Textsuche des
     Browsers soll eine Rechnungsnummer hinter einem anderen
     Reiter finden. */
  p('einfach: verborgener Inhalt steht trotzdem im Dokument',
    /class="marke typenschild"/.test(einfach), true);
  p('einfach: keine doppelte Ueberschrift mehr',
    /Dokumente<\/h2>/.test(einfach), false);
  p('einfach: alle Arten sichtbar', /class="marke typenschild"/.test(einfach), true);
  p('einfach: Geraetename da', /Laptop Dell XPS 15/.test(einfach), true);
  p('einfach: Verkaeufer da', /Media Markt/.test(einfach), true);
  p('einfach: Umschalter bleibt', /data-ansicht="alles"/.test(einfach), true);
  p('einfach ist deutlich kuerzer', einfach.length < voll.length / 3, true);
  p('Hinweis auf Alles', /Über <b>Alles<\/b>/.test(einfach), true);

  p('einfach: Gewaehrleistung da', /Gewährleistung aus dem Kauf/.test(einfach), true);
  p('einfach: Enddatum da', /bis 15\.08\.2029/.test(einfach), true);
  p('einfach: Ansprechpartner da', /Verkäufer/.test(einfach), true);
  p('einfach: Restzeit da', /noch etwa/.test(einfach), true);

  p('einfach: Plus zum Hinzufuegen', /data-beleg-neu/.test(einfach), true);
  p('voll: Plus bei den Dokumenten', /data-beleg-neu/.test(voll), true);
  /* Die Demo-Dokumente sind nur Beschreibungen ohne hinterlegte Datei.
     Dann darf auch kein "öffnen" angeboten werden. */
  p('ohne Datei kein Oeffnen', /data-beleg-oeffnen/.test(voll), false);
  p('loeschen trotzdem moeglich', /data-loeschen-frage="beleg"/.test(voll), true);

  p('einfach: Werte anklickbar', /data-direkt="name"/.test(einfach), true);
  p('einfach: Hersteller anklickbar', /data-direkt="hersteller"/.test(einfach), true);
  p('einfach: Preis anklickbar', /data-direkt="preis"/.test(einfach), true);
  p('einfach: Hinweis zum Tippen', /Auf einen Wert tippen/.test(einfach), true);
  /* Beide Ansichten bearbeiten jetzt gleich: ein Klick auf den Wert. */
  p('voll: ebenfalls direkt bearbeitbar', /data-direkt="name"/.test(voll), true);
  p('voll: Kategorie als Auswahl', /data-direkt="kategorie"/.test(voll), true);
  p('voll: Nummern je Art', /data-direkt="nummer:/.test(voll), true);
  p('voll: keine Knopfreihe mehr', /data-ge-bearbeiten=/.test(voll), false);

  /* Nachträglich scannen: Wer ein Gerät von Hand erfasst hat und
     später Schild oder Rechnung findet, soll die Lücken nicht
     abtippen müssen. Die Kästchen stehen am gespeicherten Gerät,
     nicht in einem eigenen Bearbeiten-Modus – den gibt es dort
     bewusst nicht. */
  /* Die Reiterzeile mit allen Geräten ist weg: Sie wiederholte die
     Übersicht, nur schmaler und abgeschnitten, und schob bei vielen
     Geräten die Akte selbst aus dem Bild. Der Weg zurück bleibt. */
  p('voll: keine Geraeteleiste', /class="wahl"/.test(voll), false);
  p('einfach: keine Geraeteleiste', /class="wahl"/.test(einfach), false);
  p('voll: kein toter Reiter-Griff', /data-geraet=/.test(voll), false);
  p('voll: Weg zurueck steht da', /class="zurueck"/.test(voll), true);
  p('einfach: Weg zurueck steht da', /class="zurueck"/.test(einfach), true);
  p('zurueck fuehrt zur Uebersicht', /href="index\.html"/.test(voll), true);
  /* Die Ansichtswahl benutzt dieselbe Knopfklasse und bleibt. */
  p('Ansichtswahl unberuehrt', /class="ansichtwahl"/.test(voll), true);

  /* Das Suchfeld stand ganz oben, filterte nur den Block
     "Dokumente" und versprach im Platzhalter eine Suche über das
     ganze Gerät. */
  p('voll: kein Suchfeld', /id="suche"/.test(voll), false);
  p('voll: kein irrefuehrender Platzhalter',
    /Seriennummer, Beleg, Bauteil/.test(voll), false);

  /* Der Stichtag steht jetzt dort, wo seine Wirkung sichtbar ist. */
  p('voll: Stichtag im Fristenblock',
    voll.indexOf('id="stichtag"') > voll.indexOf('Gewährleistung und Garantie'), true);
  p('voll: Stichtag beschriftet', /Fristen prüfen zum/.test(voll), true);
  p('voll: alte Zeile weg', /Stichtag frei wählbar/.test(voll), false);

  /* Leere optionale Nummern bekommen ihre Zeile: Sie ist der
     einzige Weg, sie an einem gespeicherten Gerät nachzutragen.
     Das erste Beispielgerät ist ein Dell – dessen Schema führt
     Service-Tag und Express-Servicecode, beide ohne Wert. */
  p('voll: leere Nummer hat eine Zeile', /<dt>Service-Tag<\/dt>/.test(voll), true);
  p('voll: und ist antippbar', /data-direkt="nummer:service_tag"/.test(voll), true);
  p('voll: auch die zweite leere',
    /data-direkt="nummer:express_servicecode"/.test(voll), true);

  /* Die Kaesten "Angaben vom Foto ergaenzen" standen oben am
     Schild und sahen dort aus wie eine zweite Art, einen Beleg
     anzuhaengen. Sie sind nicht weg - sie stehen jetzt im Reiter
     Dokumente. Der Unterschied zum Anhaengen: Hier wird die Datei
     gelesen und fuellt Felder. */
  p('voll: Scan-Kaesten noch da', /class="nachtrag"/.test(voll), true);
  p('und zwar im Reiter Dokumente',
    voll.indexOf('class="nachtrag"') >
      voll.indexOf('data-reiterteil="dokumente"'), true);
  p('nicht mehr oben am Schild',
    voll.indexOf('class="nachtrag"') > voll.indexOf('class="paare"'), true);
  p('voll: Bild wie in einfach', /data-bild-neu/.test(voll), true);
  p('voll: Reiter fuer Dokumente', /data-reiter="dokumente"/.test(voll), true);
  p('voll: Ansprueche offen, Rest verborgen',
    /data-reiterteil="dokumente" hidden/.test(voll), true);
  p('voll: Schild fotografieren', /Schild fotografieren/.test(voll), true);
  p('voll: Rechnung scannen', /Rechnung scannen/.test(voll), true);
  p('voll: Dateifeld fuer das Schild', /id="ge_schilddatei"/.test(voll), true);
  p('voll: Dateifeld fuer die Rechnung', /id="ge_rechnungdatei"/.test(voll), true);
  /* Und weiterhin kein zweiter Weg zum selben Ziel. */
  p('voll: immer noch keine Knopfreihe', /data-ge-bearbeiten=/.test(voll), false);

  p('einfach: Beleg loeschbar', /data-loeschen-frage="beleg"/.test(einfach), true);
  p('einfach: keine Knopfreihe mehr', /data-ge-bearbeiten=/.test(einfach), false);
  p('einfach: Löschen in der Kopfzeile', /class="wegknopf"/.test(einfach), true);
  /* Handbuch steht als Zeile im Typenschild, in beiden Ansichten */
  p('einfach: Handbuchzeile', />Handbuch<\/dt>/.test(einfach), true);
  p('voll: Handbuchzeile', />Handbuch<\/dt>/.test(voll), true);
  p('einfach: Handbuch hochladbar', /data-beleg-neu="handbuch"/.test(einfach), true);
  p('voll: Handbuch hochladbar', /data-beleg-neu="handbuch"/.test(voll), true);
  p('einfach: Rechnungen getrennt', /data-beleg-neu="rechnung"/.test(einfach), true);
  p('einfach: Nummer klar benannt', /Serien- oder Typennummer/.test(einfach), true);
  p('kein Alles-löschen in der Akte', /data-zuruecksetzen/.test(voll), false);
  p('voll: Löschen in der Kopfzeile', /class="wegknopf"/.test(voll), true);
  p('voll: Kopfzeile vorhanden', /class="schildkopf"/.test(voll), true);
  p('Löschen nicht sofort scharf', /data-loeschen-ja/.test(voll), false);

  /* Auswahl des gezeigten Anspruchs: ganzes Gerät schlägt Bauteil,
     danach entscheidet die längste Laufzeit. */
  const F = require(P + 'js/fristen.js');
  function waehle(ansprueche, stichtag) {
    const k = [];
    ansprueche.forEach(a => { if (a.aktiv === false) return;
      try { k.push({a, auskunft: F.anspruchsAuskunft(a, stichtag, 30)}); } catch(e){} });
    if (!k.length) return null;
    const ganz = k.filter(x => x.a.bezug !== 'bauteil');
    const pool = ganz.length ? ganz : k;
    return pool.reduce((x,y) => y.auskunft.ende > x.auskunft.ende ? y : x);
  }
  const A = (id,bezug,beginn,dauer,aktiv) => ({id, art:'gewaehrleistung_kauf', bezug,
    bauteil: bezug==='bauteil' ? 'Akku' : '', aktiv,
    gegenueber:{rolle:'verkaeufer',name:'X'}, beginn, beginnKey:'uebergabe',
    dauerMonate:dauer, endeManuell:null, verlaengerungen:[]});

  p('ganzes Geraet schlaegt laengeres Bauteil',
    waehle([A('g','geraet','2026-01-01',12,true), A('b','bauteil','2026-01-01',60,true)],'2026-06-01').a.id, 'g');
  p('unter gleichen laengste Laufzeit',
    waehle([A('k','geraet','2026-01-01',12,true), A('l','geraet','2026-01-01',36,true)],'2026-06-01').a.id, 'l');
  p('nur Bauteil wird gezeigt',
    waehle([A('b','bauteil','2026-01-01',24,true)],'2026-06-01').a.id, 'b');
  p('inaktive zaehlen nicht',
    waehle([A('g','geraet','2026-01-01',12,false), A('b','bauteil','2026-01-01',24,true)],'2026-06-01').a.id, 'b');
  p('ohne Anspruch kein Block', waehle([], '2026-06-01'), null);
  p('kaputter Anspruch wird uebersprungen',
    waehle([{id:'x',art:'gewaehrleistung_kauf',bezug:'geraet',aktiv:true,
      gegenueber:{rolle:'verkaeufer',name:'X'},beginn:'',dauerMonate:12,verlaengerungen:[]}],'2026-06-01'), null);

    /* ---- Gerätebild ---- */
  {
    /* Ohne Bild gibt es nur den Knopf - und keinen leeren Rahmen,
       der aussieht, als waere etwas kaputt. */
    p('Knopf zum Aufnehmen', /data-bild-neu/.test(einfach), true);
    p('ohne Bild kein img', /class="geraetebildchen"|data-bild="/.test(einfach), false);
    p('ohne Bild kein Entfernen', /data-bild-weg/.test(einfach), false);
    /* Ohne capture: Sonst oeffnet Android sofort die Kamera und
       die Galerie ist weg - wie bei VehicleIQ bleibt beides. */
    p('Dateifeld nimmt Bilder', /id="ge_bilddatei"[^>]*accept="image\/\*"/.test(einfach), true);
    p('und erzwingt die Kamera nicht',
      /id="ge_bilddatei"[^>]*capture=/.test(einfach), false);
  }

  {
    /* Mit Bild: das img steht da, aber ohne Adresse - die wird
       nach dem Zeichnen nachgereicht, damit die Seite nicht auf
       die Datenbank wartet. */
    const lager2 = beispieleEinlegen({});
    const roh = JSON.parse(lager2['homeiq:objekt']);
    /* Die Beispieldaten liegen im alten Schema 1: ein Haushalt,
       Geraete direkt daneben. Die Migration macht daraus beim
       Laden Schema 2. */
    const g0 = (roh.objekte ? roh.objekte[0].geraete : roh.geraete)[0];
    g0.bildId = 'dok_bild_1';
    g0.dokumente = (g0.dokumente || []).concat([{ id: 'dok_bild_1', titel: 'Gerätebild',
      typ: 'bild', dateiname: 'b.jpg', mime: 'image/jpeg', groesseBytes: 1000,
      driveFileId: null, ocrText: '', bezug: { art: 'geraet', id: g0.id }, erstellt: '' }]);
    lager2['homeiq:objekt'] = JSON.stringify(roh);

    const c = bau(lager2);
    await new Promise(r => setTimeout(r, 60));
    const mitBild = c.mach('huelle').innerHTML;
    p('Bild im Kopf', /data-bild="dok_bild_1"/.test(mitBild), true);
    p('noch ohne Adresse', /data-bild="dok_bild_1"[^>]*src=/.test(mitBild), false);
    p('und verborgen, bis es da ist', /data-bild="dok_bild_1"[^>]*hidden/.test(mitBild), true);
    p('Knopf heisst jetzt ersetzen', />Bild ersetzen</.test(mitBild), true);
    p('und es laesst sich entfernen', /data-bild-weg/.test(mitBild), true);
    /* Oben im Kopf und unten in der Liste waere dieselbe Sache
       zweimal, mit zwei Wegen, sie zu loeschen. */
    p('nicht noch einmal in den Dokumenten',
      /marke bild/.test(mitBild), false);
  }

console.log('\n'+ok+' bestanden, '+fehler+' fehlgeschlagen');
  process.exit(fehler?1:0);
})();
