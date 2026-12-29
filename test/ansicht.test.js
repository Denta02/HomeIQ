'use strict';

/* Prüft die Geräteakte: eine Ansicht, fünf Felder in der
   Funktionsleiste am unteren Rand.

   Bis zum 27.12.2026 gab es hier zwei Ansichten, "einfach" und
   "alles", mit einem Umschalter und einer gespeicherten
   Einstellung. Die Trennung ist weg: Die Leiste macht die
   Abschnitte erreichbar, ohne dass dafür etwas ausgeblendet
   werden muss. */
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

  const a=bau(lager);
  await new Promise(r=>setTimeout(r,60));
  const voll=a.mach('huelle').innerHTML;

  /* ---- Die Funktionsleiste ---- */
  /* Reiter in einer Zeile wurden mit jedem Abschnitt enger; fünf
     Wörter nebeneinander passen auf keinem Telefon. Unten ist
     Platz, und der Daumen kommt hin. */
  p('Leiste da', /class="funktionsleiste"/.test(voll), true);
  p('fünf Felder', (voll.match(/data-feld="/g)||[]).length, 5);
  ['ansprueche','wartung','stoerungen','dokumente','brennstoff'].forEach(f=>{
    p('Feld '+f, new RegExp('data-feld="'+f+'"').test(voll), true);
  });
  p('jedes mit Sinnbild', (voll.match(/class="leistenknopf/g)||[]).length, 5);
  /* Brennstoff steht auch an einem Laptop. Eine Leiste, die je
     nach Gerät die Plätze tauscht, zwingt zum Lesen - der Daumen
     soll treffen, ohne hinzusehen. */
  p('Brennstoff auch ohne Lieferungen',
    /Dieses Gerät verbraucht keinen Brennstoff/.test(voll), true);
  /* Ein leerer Abschnitt ist keine Fehlermeldung, sondern eine
     Einladung: Er sagt, was hier hingehört und wie es
     hereinkommt. */
  p('mit Zeichnung', /class="leerstelle"/.test(voll), true);
  p('und mit einem Weg hinein', /Alle Angaben bearbeiten/.test(voll), true);

  /* Offen steht beim Öffnen das Feld Dokumente: Rechnung,
     Handbuch und Garantiekarte sind das, wofür die Akte am
     häufigsten aufgeschlagen wird. */
  p('Dokumente stehen offen', /data-feldteil="dokumente"(?! hidden)/.test(voll), true);
  p('die anderen verborgen', /data-feldteil="ansprueche" hidden/.test(voll), true);
  /* Verborgen heisst da, nur unsichtbar: Die Textsuche des
     Browsers soll eine Rechnungsnummer hinter einem anderen Feld
     finden. */
  /* Geprueft wird an einem wirklich verborgenen Abschnitt.
     Vorher stand hier eine Farbplakette aus den Dokumenten -
     die liegen aber offen, der Test belegte also nichts. */
  p('verborgener Inhalt steht trotzdem im Dokument',
    /data-feldteil="ansprueche" hidden[^>]*>[\s\S]{200,}/.test(voll), true);
  p('der offene Abschnitt hat eine Überschrift',
    /class="feldkopf">Dokumente</.test(voll), true);

  /* ---- Der Umschalter ist weg ---- */
  p('kein Umschalter mehr', /data-ansicht=/.test(voll), false);
  p('keine Ansichtswahl', /class="ansichtwahl"/.test(voll), false);
  p('kein Hinweis auf Alles', /Über <b>Alles<\/b>/.test(voll), false);
  p('keine alten Reiter', /data-reiter=/.test(voll), false);

  /* Was vorher nur in "alles" stand, steht jetzt immer da. */
  p('Wartung da', /data-feld="wartung"/.test(voll), true);
  p('Ansprueche da', /Gewährleistung und Garantie/.test(voll), true);
  p('Stoerungen da', /Störungen und Reparaturen/.test(voll), true);
  p('Geraetename da', /Laptop Dell XPS 15/.test(voll), true);
  p('Verkaeufer da', /Media Markt/.test(voll), true);
  /* Das Enddatum steht als Frist, nicht mehr als "bis ..." im
     Fliesstext der einfachen Ansicht. */
  p('Enddatum da', /class="datum">15\.08\.2029</.test(voll), true);
  p('Restzeit da', /noch etwa/.test(voll), true);

  p('Plus bei den Dokumenten', /data-beleg-neu/.test(voll), true);
  /* Die Demo-Dokumente sind nur Beschreibungen ohne hinterlegte Datei.
     Dann darf auch kein "öffnen" angeboten werden. */
  p('ohne Datei kein Oeffnen', /data-beleg-oeffnen/.test(voll), false);
  /* Handlungen zeigt nur die angetippte Zeile. Geschlossen ist
     jede Zeile ein Griff - das ist der Weg zu "öffnen" und
     "löschen". */
  p('jede Zeile ist ein Griff', /data-dok-auf="/.test(voll), true);
  p('und zeigt zu nichts an', /data-loeschen-frage="beleg"/.test(voll), false);

  p('Werte anklickbar', /data-direkt="name"/.test(voll), true);
  p('Hersteller anklickbar', /data-direkt="hersteller"/.test(voll), true);
  p('Preis anklickbar', /data-direkt="preis"/.test(voll), true);
  p('Hinweis zum Tippen', /Auf einen Wert tippen/.test(voll), true);
  p('Kategorie als Auswahl', /data-direkt="kategorie"/.test(voll), true);
  p('Nummern je Art', /data-direkt="nummer:/.test(voll), true);
  p('keine Knopfreihe mehr', /data-ge-bearbeiten=/.test(voll), false);

  /* Nachträglich scannen: Wer ein Gerät von Hand erfasst hat und
     später Schild oder Rechnung findet, soll die Lücken nicht
     abtippen müssen. Die Kästchen stehen am gespeicherten Gerät,
     nicht in einem eigenen Bearbeiten-Modus – den gibt es dort
     bewusst nicht. */
  /* Die Reiterzeile mit allen Geräten ist weg: Sie wiederholte die
     Übersicht, nur schmaler und abgeschnitten, und schob bei vielen
     Geräten die Akte selbst aus dem Bild. Der Weg zurück bleibt. */
  p('voll: keine Geraeteleiste', /class="wahl"/.test(voll), false);
  p('voll: kein toter Reiter-Griff', /data-geraet=/.test(voll), false);
  p('voll: Weg zurueck steht da', /class="zurueck"/.test(voll), true);
  p('zurueck fuehrt zur Uebersicht', /href="index\.html"/.test(voll), true);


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
  p('und zwar im Feld Dokumente',
    voll.indexOf('class="nachtrag"') >
      voll.indexOf('data-feldteil="dokumente"'), true);
  p('nicht mehr oben am Schild',
    voll.indexOf('class="nachtrag"') > voll.indexOf('class="paare"'), true);
  p('voll: Feld fuer Dokumente', /data-feld="dokumente"/.test(voll), true);

  p('voll: Schild fotografieren', /Schild fotografieren/.test(voll), true);
  p('voll: Rechnung scannen', /Rechnung scannen/.test(voll), true);
  p('voll: Dateifeld fuer das Schild', /id="ge_schilddatei"/.test(voll), true);
  p('voll: Dateifeld fuer die Rechnung', /id="ge_rechnungdatei"/.test(voll), true);
  /* Und weiterhin kein zweiter Weg zum selben Ziel. */
  p('voll: immer noch keine Knopfreihe', /data-ge-bearbeiten=/.test(voll), false);

  /* Das Handbuch stand bis zum 27.12.2026 als Zeile in den
     Stammdaten, zwischen Preis und Notiz. Dort war es ein
     Fremdkoerper: Die Stammdaten sind Werte zum Ablesen, hier
     hingen vier Knoepfe und ein Verweis. Ein Handbuch ist ein
     Dokument - also steht es bei den Dokumenten. */
  p('keine Handbuchzeile in den Stammdaten', />Handbuch<\/dt>/.test(voll), false);
  p('sondern ein Kasten bei den Dokumenten',
    /class="handbuchkasten"/.test(voll), true);
  p('voll: Handbuch hochladbar', /data-beleg-neu="handbuch"/.test(voll), true);
  p('und die Suche ist mitgewandert', /data-hb-suchen/.test(voll), true);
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
    p('Knopf zum Aufnehmen', /data-bild-neu/.test(voll), true);
    p('ohne Bild kein img', /data-bild="/.test(voll), false);
    p('ohne Bild kein Entfernen', /data-bild-weg/.test(voll), false);
    /* Ohne capture: Sonst oeffnet Android sofort die Kamera und
       die Galerie ist weg - wie bei VehicleIQ bleibt beides. */
    p('Dateifeld nimmt Bilder', /id="ge_bilddatei"[^>]*accept="image\/\*"/.test(voll), true);
    p('und erzwingt die Kamera nicht',
      /id="ge_bilddatei"[^>]*capture=/.test(voll), false);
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
