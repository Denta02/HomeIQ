'use strict';

/**
 * Prüft den Belegabgleich gegen einen Speicher und ein Drive aus
 * Attrappen. Beide verhalten sich wie die echten: der Speicher gibt
 * Einträge mit `inhalt`, Drive kennt seine Dateien über
 * appProperties.beleg.
 */

const path = require('path');
const BD = require(path.join(__dirname, '..', 'public', 'js', 'belege-drive.js'));

let ok = 0, fehler = 0;
const p = (n, i, s) => {
  if (JSON.stringify(i) === JSON.stringify(s)) ok++;
  else { fehler++; console.log('FEHLER: ' + n + '\n  ist:  ' + JSON.stringify(i) +
    '\n  soll: ' + JSON.stringify(s)); }
};

/* ---------- Attrappen ---------- */

function speicher(eintraege) {
  const d = {};
  (eintraege || []).forEach((e) => { d[e.id] = e; });
  return {
    _d: d,
    liste: () => Promise.resolve(Object.keys(d).map((k) => d[k])),
    holen: (id) => Promise.resolve(d[id] || null),
    ablegen: (id, inhalt, a) => {
      d[id] = Object.assign({ id, inhalt }, a || {});
      return Promise.resolve({ erfolg: true, id });
    }
  };
}

function driveAttrappe(dateien, fehlerBei) {
  const liste = (dateien || []).slice();
  const tat = { hoch: [], runter: [], weg: [], namenHoch: [], namen: [] };
  return {
    _tat: tat,
    _liste: liste,
    belegListe: () => Promise.resolve(liste.slice()),
    belegSichern: (belegId, inhalt, angaben) => {
      if (fehlerBei === belegId) return Promise.reject(new Error('Upload ging schief'));
      tat.hoch.push(belegId);
      /* Der Name wird mitgeschrieben: Seit dem 29.12.2026 kommt er
         aus dem Geraet, nicht aus der angehaengten Datei. */
      tat.namenHoch.push((angaben && angaben.dateiname) || null);
      const id = 'dr-' + belegId;
      liste.push({ driveId: id, beleg: belegId, name: (angaben && angaben.dateiname) || null });
      return Promise.resolve(id);
    },
    belegHolen: (driveId) => {
      tat.runter.push(driveId);
      return Promise.resolve('inhalt von ' + driveId);
    },
    belegEntfernen: (driveId) => {
      tat.weg.push(driveId);
      return Promise.resolve(true);
    }
  };
}

function standMit(dokumente) {
  return {
    schemaVersion: 2,
    objekte: [{ id: 'o1', name: 'Zuhause', geraete: [{ id: 'g1', dokumente: dokumente }] }]
  };
}

(async () => {

/* ---------- Dokumente einsammeln ---------- */
{
  const stand = {
    objekte: [
      { geraete: [{ dokumente: [{ id: 'a' }, { id: 'b' }] }, { dokumente: [{ id: 'c' }] }] },
      { geraete: [{ dokumente: [{ id: 'b' }] }] }   /* dasselbe an zwei Geräten */
    ]
  };
  p('alle Dokumente', BD.dokumenteAus(stand).map((d) => d.id), ['a', 'b', 'c']);
  p('leerer Stand', BD.dokumenteAus(null), []);
  p('Objekt ohne Geräte', BD.dokumenteAus({ objekte: [{}] }), []);
  p('Dokument ohne Kennung zählt nicht',
    BD.dokumenteAus({ objekte: [{ geraete: [{ dokumente: [{ titel: 'x' }] }] }] }), []);
}

/* ---------- Der Plan ---------- */
{
  const dok = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const pl = BD.plan(dok, ['a', 'b'], [{ driveId: 'dr-b', beleg: 'b' },
                                       { driveId: 'dr-c', beleg: 'c' }]);
  p('a muss hoch', pl.hoch.map((d) => d.id), ['a']);
  p('c muss runter', pl.runter.map((x) => x.dokument.id), ['c']);
  p('b bleibt in Ruhe', pl.hoch.concat(pl.runter).some((x) =>
    (x.id || x.dokument.id) === 'b'), false);
  p('nichts verwaist', pl.verwaist, []);
  p('nichts wegzuräumen', pl.weg, []);
}

{
  /* Eine Datei in Drive, zu der es kein Dokument mehr gibt: das
     Gerät wurde gelöscht. */
  const pl = BD.plan([{ id: 'a' }], ['a'],
    [{ driveId: 'dr-a', beleg: 'a' }, { driveId: 'dr-alt', beleg: 'weg' }]);
  p('verwaiste Drive-Datei erkannt', pl.weg, ['dr-alt']);
}

{
  /* Nirgends vorhanden: wird benannt, nicht stillschweigend
     verschluckt. */
  const pl = BD.plan([{ id: 'x' }], [], []);
  p('verwaistes Dokument benannt', pl.verwaist.map((d) => d.id), ['x']);
  p('nicht als Download missverstanden', pl.runter.length, 0);
}

/* ---------- Der Abgleich ---------- */
{
  /* Erster Abgleich: alles Lokale geht hoch, die Kennungen landen
     im Datensatz. */
  const dok = [{ id: 'a', dateiname: 'rechnung.pdf', mime: 'application/pdf', driveFileId: null }];
  const stand = standMit(dok);
  const dr = driveAttrappe([]);
  const e = await BD.abgleichen({ belege: speicher([{ id: 'a', inhalt: 'PDF' }]),
    drive: dr, stand: stand });
  p('einer hochgeladen', e.hochgeladen, 1);
  p('ohne Fehler', e.fehler, []);
  p('Kennung im Datensatz', dok[0].driveFileId, 'dr-a');
  p('Stand muss gespeichert werden', e.standGeaendert, true);
}

{
  /* Zweites Gerät: die Datei liegt in Drive, hier nicht. */
  const dok = [{ id: 'a', dateiname: 'rechnung.pdf', mime: 'application/pdf' }];
  const stand = standMit(dok);
  const sp = speicher([]);
  const e = await BD.abgleichen({ belege: sp,
    drive: driveAttrappe([{ driveId: 'dr-a', beleg: 'a' }]), stand: stand });
  p('einer geladen', e.geladen, 1);
  p('liegt jetzt lokal', sp._d.a.inhalt, 'inhalt von dr-a');
  p('Dateiname übernommen', sp._d.a.dateiname, 'rechnung.pdf');
  p('Kennung nachgetragen', dok[0].driveFileId, 'dr-a');
}

{
  /* Gerät gelöscht: die verwaiste Drive-Datei kommt in den
     Papierkorb - aber nur, solange der Stand ueberhaupt noch
     Dokumente kennt. */
  const stand = standMit([{ id: 'a', driveFileId: 'dr-a' }]);
  const dr = driveAttrappe([
    { driveId: 'dr-a', beleg: 'a' },
    { driveId: 'dr-alt', beleg: 'weg' }
  ]);
  const e = await BD.abgleichen({
    belege: speicher([{ id: 'a', inhalt: 'x' }]), drive: dr, stand: stand });
  p('in den Papierkorb gelegt', dr._tat.weg, ['dr-alt']);
  p('gezählt', e.entfernt, 1);
}

{
  /* Die Bremse, die am 25.12.2026 gefehlt hat.

     Eine frisch installierte App hatte sich angemeldet, ihr Stand
     war noch leer - und dieser Abgleich fand in Drive acht
     Dateien, zu denen es kein Dokument gab. Also warf er sie weg,
     eine pro Sekunde.

     Kennt der Stand kein einziges Dokument, wird in Drive nichts
     geloescht: Dann ist nicht zu unterscheiden, ob dort wirklich
     nichts mehr gebraucht wird oder ob der Stand nur noch nicht da
     ist. Von zwei moeglichen Irrtuemern ist "eine Datei zu viel
     behalten" der harmlose. */
  const stand = standMit([]);
  const dr = driveAttrappe([
    { driveId: 'dr-1', beleg: 'a' },
    { driveId: 'dr-2', beleg: 'b' }
  ]);
  const e = await BD.abgleichen({ belege: speicher([]), drive: dr, stand: stand });
  p('ohne Dokumente wird nichts geloescht', dr._tat.weg, []);
  p('nichts entfernt', e.entfernt, 0);
  p('aber benannt', e.nichtGeloescht, 2);

  /* Und sobald wieder ein Dokument da ist, wird aufgeraeumt. */
  const stand2 = standMit([{ id: 'a', driveFileId: 'dr-1' }]);
  const dr2 = driveAttrappe([
    { driveId: 'dr-1', beleg: 'a' },
    { driveId: 'dr-2', beleg: 'b' }
  ]);
  const e2 = await BD.abgleichen({
    belege: speicher([{ id: 'a', inhalt: 'x' }]), drive: dr2, stand: stand2 });
  p('spaeter doch', dr2._tat.weg, ['dr-2']);
  p('und dann gezaehlt', e2.entfernt, 1);
}

{
  /* Nichts zu tun heißt: keine einzige Schreibanfrage. */
  const stand = standMit([{ id: 'a', driveFileId: 'dr-a' }]);
  const dr = driveAttrappe([{ driveId: 'dr-a', beleg: 'a' }]);
  const e = await BD.abgleichen({ belege: speicher([{ id: 'a', inhalt: 'x' }]),
    drive: dr, stand: stand });
  p('nichts hochgeladen', dr._tat.hoch, []);
  p('nichts geladen', dr._tat.runter, []);
  p('nichts entfernt', dr._tat.weg, []);
  p('Stand unveraendert', e.standGeaendert, false);
}

{
  /* Ein Fehlschlag bricht nicht alles ab: der zweite Beleg geht
     trotzdem hoch. */
  const stand = standMit([{ id: 'a' }, { id: 'b' }]);
  const dr = driveAttrappe([], 'a');
  const e = await BD.abgleichen({
    belege: speicher([{ id: 'a', inhalt: 'x' }, { id: 'b', inhalt: 'y' }]),
    drive: dr, stand: stand });
  p('der zweite kam durch', dr._tat.hoch, ['b']);
  p('der erste ist als Fehler vermerkt', e.fehler.length, 1);
  p('und zwar mit Grund', /Upload ging schief/.test(e.fehler[0]), true);
}

{
  /* Zwischen Liste und Zugriff verschwunden: kein Absturz, kein
     falscher Erfolg. */
  const stand = standMit([{ id: 'a' }]);
  const sp = speicher([{ id: 'a', inhalt: 'x' }]);
  sp.holen = () => Promise.resolve(null);
  const dr = driveAttrappe([]);
  const e = await BD.abgleichen({ belege: sp, drive: dr, stand: stand });
  p('nichts hochgeladen', dr._tat.hoch, []);
  p('nicht als Erfolg gezaehlt', e.hochgeladen, 0);
}

{
  /* Ohne Drive oder Speicher wird nichts versucht. */
  const e = await BD.abgleichen({ belege: null, drive: null, stand: standMit([]) });
  p('sauber abgelehnt', e.fehler.length, 1);
}

/* ─── Einzelnen Beleg bei Bedarf nachholen ───────────────────── */

{
  /* Der Normalfall auf einem frisch eingerichteten Geraet: Der
     Datensatz kennt die Datei, lokal liegt sie nicht. */
  const sp = speicher([]);
  const dr = {
    status: () => ({ angemeldet: true }),
    belegHolen: (dId) => Promise.resolve(dId === 'dr1' ? 'inhalt-aus-drive' : null)
  };
  const r = await BD.nachladen({ belege: sp, drive: dr, dokument: {
    id: 'a', driveFileId: 'dr1', dateiname: 'r.pdf', mime: 'application/pdf' } });
  p('geholt', r.erfolg, true);
  p('und da', r.eintrag.inhalt, 'inhalt-aus-drive');
  p('auch fuer das naechste Mal', (await sp.holen('a')).inhalt, 'inhalt-aus-drive');
  p('mit Dateiname', (await sp.holen('a')).dateiname, 'r.pdf');
}

{
  /* Wer nicht angemeldet ist, soll das lesen - und nicht, die Datei
     sei "eventuell auf einem anderen Geraet aufgenommen worden". */
  const dr = { status: () => ({ angemeldet: false }), belegHolen: () => Promise.resolve('x') };
  const r = await BD.nachladen({ belege: speicher([]), drive: dr,
    dokument: { id: 'a', driveFileId: 'dr1' } });
  p('nicht angemeldet benannt', r.grund, 'nichtAngemeldet');
}

{
  /* Ohne Kennung im Datensatz gibt es nichts anzufordern. */
  const dr = { status: () => ({ angemeldet: true }), belegHolen: () => Promise.resolve('x') };
  const r = await BD.nachladen({ belege: speicher([]), drive: dr, dokument: { id: 'a' } });
  p('keine Kennung', r.grund, 'keineKennung');
}

{
  /* Der Fehler von der Gegenseite gehoert weitergereicht, nicht
     verschluckt: "Der Beleg ist zu gross fuer die Uebertragung" ist
     die Antwort, die den Abend am 25.12.2026 gekostet hat. */
  const dr = {
    status: () => ({ angemeldet: true }),
    belegHolen: () => Promise.reject(new Error('Der Beleg ist zu groß für die Übertragung.'))
  };
  const r = await BD.nachladen({ belege: speicher([]), drive: dr,
    dokument: { id: 'a', driveFileId: 'dr1' } });
  p('als Fehler', r.grund, 'fehler');
  p('mit dem echten Grund', /zu groß/.test(r.fehler), true);
}

{
  /* In Drive nicht mehr da: ein eigener Grund, kein Fehler. */
  const dr = { status: () => ({ angemeldet: true }), belegHolen: () => Promise.resolve(null) };
  const r = await BD.nachladen({ belege: speicher([]), drive: dr,
    dokument: { id: 'a', driveFileId: 'weg' } });
  p('nicht in Drive', r.grund, 'nichtInDrive');
}

{
  /* Ein voller Speicher darf nicht als Erfolg durchgehen. */
  const sp = speicher([]);
  sp.ablegen = () => Promise.resolve({ erfolg: false, fehler: 'Der Speicher ist voll.' });
  const dr = { status: () => ({ angemeldet: true }), belegHolen: () => Promise.resolve('x') };
  const r = await BD.nachladen({ belege: sp, drive: dr,
    dokument: { id: 'a', driveFileId: 'dr1' } });
  p('Speicher benannt', r.grund, 'speicher');
  p('mit Grund', /voll/.test(r.fehler), true);
}

{
  /* Ohne alles: keine Ausnahme, ein Grund. */
  const r = await BD.nachladen({});
  p('nichts anzufordern', r.grund, 'nichtsAnzufordern');
}

/* ---------- Dateinamen in Drive ----------
   Dort lagen zwei Dateien namens "Rechnung Xiaomi TV.pdf" - eine
   fuer den Fernseher, eine fuer den Lautsprecher. Welche zu
   welchem Geraet gehoerte, sah man nur beim Oeffnen. */
{
  const dok = { id: 'a', typ: 'kaufbeleg', erstellt: '2026-12-27', mime: 'application/pdf' };
  const namen = { a: 'Lautsprecher – Kaufbeleg 27.12.2026.pdf' };

  const p1 = BD.plan([dok], ['a'],
    [{ driveId: 'dr-a', beleg: 'a', name: 'Rechnung Xiaomi TV.pdf' }], namen);
  p('falscher Name wird gemeldet', p1.umbenennen.length, 1);
  p('mit Ziel', p1.umbenennen[0].name, 'Lautsprecher – Kaufbeleg 27.12.2026.pdf');

  const p2 = BD.plan([dok], ['a'],
    [{ driveId: 'dr-a', beleg: 'a', name: 'Lautsprecher – Kaufbeleg 27.12.2026.pdf' }], namen);
  p('richtiger Name: nichts zu tun', p2.umbenennen.length, 0);

  /* Meldet die Bruecke keinen Namen (aeltere App-Fassung), wird
     nichts angefasst - sonst taufte jeder Abgleich alles um. */
  const p3 = BD.plan([dok], ['a'], [{ driveId: 'dr-a', beleg: 'a' }], namen);
  p('ohne gemeldeten Namen: Finger weg', p3.umbenennen.length, 0);

  /* Und ohne Namensliste gar nicht: Ein Aufrufer, der keine
     Namen kennt, soll nicht versehentlich alles umtaufen. */
  const p4 = BD.plan([dok], ['a'],
    [{ driveId: 'dr-a', beleg: 'a', name: 'Alt.pdf' }]);
  p('ohne Namensliste auch nicht', p4.umbenennen.length, 0);
}

{
  /* Im Ablauf: Der Name kommt aus dem Geraet, nicht aus der
     hochgeladenen Datei. */
  const sp = speicher([{ id: 'b', inhalt: 'bytes' }]);
  const dr = driveAttrappe([]);
  const stand = { objekte: [{ geraete: [{ name: 'Xiaomi Sound Play 18W',
    dokumente: [{ id: 'b', typ: 'kaufbeleg', erstellt: '2026-12-27',
      dateiname: 'Rechnung Xiaomi TV.pdf' }] }] }] };

  await BD.abgleichen({ belege: sp, drive: dr, stand: stand });
  p('hochgeladen unter sprechendem Namen', dr._tat.namenHoch[0],
    'Xiaomi Sound Play 18W – Kaufbeleg 27.12.2026.pdf');
}

{
  /* Altbestand wird umbenannt - ohne ein Byte zu uebertragen. */
  const sp = speicher([{ id: 'c', inhalt: 'bytes' }]);
  const dr = driveAttrappe([{ driveId: 'dr-c', beleg: 'c', name: 'SalesSlip-0.pdf' }]);
  dr._tat.namen = [];
  dr.belegUmbenennen = (id, name) => { dr._tat.namen.push(id + '=' + name); return Promise.resolve(true); };
  const stand = { objekte: [{ geraete: [{ name: 'BEKO Backofenset',
    dokumente: [{ id: 'c', typ: 'kaufbeleg', erstellt: '2026-12-27',
      mime: 'application/pdf', driveFileId: 'dr-c' }] }] }] };

  const r = await BD.abgleichen({ belege: sp, drive: dr, stand: stand });
  p('umbenannt', r.umbenannt, 1);
  p('richtig', dr._tat.namen[0], 'dr-c=BEKO Backofenset – Kaufbeleg 27.12.2026.pdf');
  p('nichts hochgeladen', dr._tat.hoch.length, 0);
  p('nichts geloescht', dr._tat.weg.length, 0);
}

{
  /* Kann die Bruecke es nicht, wird es stillschweigend
     uebersprungen: Ein falscher Name ist ein Schoenheitsfehler,
     kein Datenverlust. */
  const sp = speicher([{ id: 'd', inhalt: 'bytes' }]);
  const dr = driveAttrappe([{ driveId: 'dr-d', beleg: 'd', name: 'Alt.pdf' }]);
  delete dr.belegUmbenennen;
  const stand = { objekte: [{ geraete: [{ name: 'Drucker',
    dokumente: [{ id: 'd', typ: 'kaufbeleg', mime: 'application/pdf',
      driveFileId: 'dr-d' }] }] }] };

  const r = await BD.abgleichen({ belege: sp, drive: dr, stand: stand });
  p('nichts umbenannt', r.umbenannt, 0);
  p('und kein Fehler', r.fehler.length, 0);
}

/* ---------- Die Kennung heilen ----------
   Am 26.12.2026 gingen zehn Fotos nach Drive und die Kennungen
   dazu unterwegs verloren. Danach war der Fall "liegt hier und
   liegt dort" erreicht - und der hatte keinen Zweig. Also blieb
   driveFileId fuer immer leer, obwohl die Datei oben lag, und das
   zweite Geraet fand sie nicht. */
{
  const dok = { id: 'a', driveFileId: null };
  const p1 = BD.plan([dok], ['a'], [{ driveId: 'dr-a', beleg: 'a' }]);
  p('nichts hochzuladen', p1.hoch.length, 0);
  p('nichts herunterzuladen', p1.runter.length, 0);
  p('aber zu merken', p1.merken.map(x => x.driveId), ['dr-a']);
}

{
  /* Stimmt die Kennung schon, gibt es nichts zu tun - sonst
     meldete jeder Abgleich eine Aenderung und schriebe den
     ganzen Stand neu nach Drive. */
  const dok = { id: 'a', driveFileId: 'dr-a' };
  const p2 = BD.plan([dok], ['a'], [{ driveId: 'dr-a', beleg: 'a' }]);
  p('nichts zu merken', p2.merken.length, 0);
}

{
  /* Und im Ablauf: ohne eine einzige Uebertragung. */
  const sp = speicher([{ id: 'a', inhalt: 'bytes' }]);
  const dr = driveAttrappe([{ driveId: 'dr-a', beleg: 'a' }]);
  const stand = { objekte: [{ geraete: [{ dokumente: [{ id: 'a', driveFileId: null }] }] }] };

  const r = await BD.abgleichen({ belege: sp, drive: dr, stand: stand });
  p('nichts hochgeladen', r.hochgeladen, 0);
  p('nichts geholt', r.geladen, 0);
  p('nichts geloescht', dr._tat.weg.length, 0);
  p('aber der Stand hat sich geaendert', r.standGeaendert, true);
  p('und die Kennung steht drin', stand.objekte[0].geraete[0].dokumente[0].driveFileId, 'dr-a');
}

{
  /* Die Kennungen kommen zusaetzlich als Liste zurueck.
     Ein Abgleich mit zehn Dateien dauert eine halbe Minute; in
     dieser Zeit kann der Datenabgleich den ganzen Stand
     austauschen. Dann zeigen die Dokumente hier ins Leere, und
     wer speichert, braucht die Kennungen ohne den Verweis. */
  const sp = speicher([{ id: 'b', inhalt: 'bytes' }]);
  const dr = driveAttrappe([]);
  const stand = { objekte: [{ geraete: [{ dokumente: [{ id: 'b' }] }] }] };

  const r = await BD.abgleichen({ belege: sp, drive: dr, stand: stand });
  p('hochgeladen', r.hochgeladen, 1);
  p('Kennung auch als Liste', r.kennungen, [{ id: 'b', driveFileId: 'dr-b' }]);
}

/* ---------- nachladen ohne Kennung ----------
   Der Fall vom 26.12.2026: Am Telefon ging das Handbuch auf, im
   Browser nicht - die Dateien lagen in Drive, nur kannte dieser
   Rechner ihre Kennungen noch nicht. */
{
  const sp = speicher([]);
  const dok = { id: 'a', dateiname: 'a.jpg' };
  const dr = {
    status: () => ({ angemeldet: true }),
    belegSuchen: (id) => Promise.resolve(id === 'a' ? 'dr-a' : null),
    belegHolen: (driveId) => Promise.resolve('inhalt von ' + driveId)
  };
  const r = await BD.nachladen({ belege: sp, drive: dr, dokument: dok });
  p('ohne Kennung trotzdem geholt', r.erfolg, true);
  p('Kennung gesucht und gefunden', dok.driveFileId, 'dr-a');
  p('Inhalt ist da', r.eintrag.inhalt, 'inhalt von dr-a');
}

{
  /* Ohne Suchfunktion tut es die Liste: Die Zuordnung steht an der
     Datei, nicht im Namen. */
  const sp = speicher([]);
  const dok = { id: 'b' };
  const dr = {
    status: () => ({ angemeldet: true }),
    belegListe: () => Promise.resolve([
      { driveId: 'dr-x', beleg: 'x' }, { driveId: 'dr-b', beleg: 'b' }
    ]),
    belegHolen: (driveId) => Promise.resolve('inhalt von ' + driveId)
  };
  const r = await BD.nachladen({ belege: sp, drive: dr, dokument: dok });
  p('über die Liste gefunden', r.erfolg, true);
  p('die richtige Datei', dok.driveFileId, 'dr-b');
}

{
  /* Wirklich nirgends: Dann stimmt die Meldung auch. */
  const dr = {
    status: () => ({ angemeldet: true }),
    belegSuchen: () => Promise.resolve(null),
    belegHolen: () => Promise.resolve('darf nie laufen')
  };
  const r = await BD.nachladen({ belege: speicher([]), drive: dr,
    dokument: { id: 'weg' } });
  p('nichts gefunden bleibt nichts gefunden', r.grund, 'keineKennung');
}

/* ---------- hochladen: ein Beleg sofort nach Drive ---------- */
{
  const sp = speicher([{ id: 'n1', inhalt: 'bytes', mime: 'image/jpeg' }]);
  const dr = driveAttrappe([]);
  dr.status = () => ({ angemeldet: true });
  const dok = { id: 'n1', dateiname: 'seite1.jpg', mime: 'image/jpeg' };

  const r = await BD.hochladen({ belege: sp, drive: dr, dokument: dok });
  p('hochgeladen', r.erfolg, true);
  p('genau eine Datei', dr._tat.hoch.length, 1);
  p('Kennung im Datensatz', dok.driveFileId, 'dr-n1');
  p('der Stand hat sich geändert', r.standGeaendert, true);
  p('nichts gelöscht', dr._tat.weg.length, 0);
}

{
  /* 31.12.2026: Ein Foto aus der Galerie lag als "32586.jpg" in Drive.
     Beide Wege müssen dieselbe Datei gleich nennen. */
  const mach = () => {
    const dr = driveAttrappe([]); dr.status = () => ({ angemeldet: true });
    const dok = { id: 'ts', typ: 'typenschild', erstellt: '2026-12-16', mime: 'image/jpeg' };
    return { dr, dok, stand: { objekte: [{ geraete: [{ name: 'Testgerät ', dokumente: [dok] }] }] },
      sp: speicher([{ id: 'ts', inhalt: 'x', dateiname: '32586.jpg', mime: 'image/jpeg' }]) };
  };
  const eins = mach(), alle = mach();
  await BD.hochladen({ belege: eins.sp, drive: eins.dr, dokument: eins.dok, stand: eins.stand });
  await BD.abgleichen({ belege: alle.sp, drive: alle.dr, stand: alle.stand });
  p('sofort hochgeladen unter dem richtigen Namen', eins.dr._tat.namenHoch, ['Testgerät – Typenschild 16.12.2026.jpg']);
  p('und genauso wie bei "Jetzt sichern"', alle.dr._tat.namenHoch, eins.dr._tat.namenHoch);

  const ohne = mach();
  await BD.hochladen({ belege: ohne.sp, drive: ohne.dr, dokument: ohne.dok });
  p('Gerät unbekannt: Art und Datum statt des rohen Namens', ohne.dr._tat.namenHoch, ['Typenschild 16.12.2026.jpg']);
}

{
  /* Was schon oben liegt, wird nicht zweimal gesendet - sonst
     stünde in Drive eine zweite Fassung desselben Fotos. */
  const sp = speicher([{ id: 'n2', inhalt: 'bytes' }]);
  const dr = driveAttrappe([]);
  dr.status = () => ({ angemeldet: true });
  const dok = { id: 'n2', driveFileId: 'dr-alt' };

  const r = await BD.hochladen({ belege: sp, drive: dr, dokument: dok });
  p('gilt als erledigt', r.erfolg, true);
  p('mit Grund', r.grund, 'schonDort');
  p('nichts gesendet', dr._tat.hoch.length, 0);
  p('Stand unverändert', r.standGeaendert, false);
}

{
  /* Nicht angemeldet: kein Fehler, nur nichts zu tun. Das Foto
     liegt lokal und geht beim nächsten Abgleich mit. */
  const dr = driveAttrappe([]);
  dr.status = () => ({ angemeldet: false });
  const r = await BD.hochladen({ belege: speicher([{ id: 'n3', inhalt: 'x' }]),
    drive: dr, dokument: { id: 'n3' } });
  p('nicht angemeldet benannt', r.grund, 'nichtAngemeldet');
  p('und nichts gesendet', dr._tat.hoch.length, 0);
}

{
  /* Die Datei ist lokal nicht (mehr) da. */
  const dr = driveAttrappe([]);
  dr.status = () => ({ angemeldet: true });
  const r = await BD.hochladen({ belege: speicher([]), drive: dr,
    dokument: { id: 'fehlt' } });
  p('nicht lokal benannt', r.grund, 'nichtLokal');
}

{
  /* Geht das Senden schief, bleibt es eine Meldung, keine Ausnahme:
     Der Beleg ist lokal gespeichert, der Abgleich holt ihn nach. */
  const dr = driveAttrappe([], 'n4');
  dr.status = () => ({ angemeldet: true });
  const dok = { id: 'n4' };
  const r = await BD.hochladen({ belege: speicher([{ id: 'n4', inhalt: 'x' }]),
    drive: dr, dokument: dok });
  p('Fehler gemeldet', r.grund, 'fehler');
  p('mit Text', /schief/.test(r.fehler), true);
  p('keine falsche Kennung im Datensatz', dok.driveFileId, undefined);
}

{
  const r = await BD.hochladen({});
  p('ohne alles: ein Grund', r.grund, 'nichtsZuSenden');
}

/* ---------- Sofort wegräumen beim Löschen ---------- */
/* Angelegt wurde immer gleich hochgeladen, geloescht aber nur
   lokal: Die Datei in Drive blieb bis zum naechsten vollen
   Abgleich liegen, den jemand von Hand anstossen musste. */

{
  const dr = driveAttrappe([
    { driveId: 'dr-a', beleg: 'a' },
    { driveId: 'dr-b', beleg: 'b' },
    { driveId: 'dr-c', beleg: 'c' }
  ]);
  const e = await BD.wegraeumen({ drive: dr,
    dokumente: [{ id: 'a', driveFileId: 'dr-a' }] });
  p('mit Kennung: die Datei ist weg', dr._tat.weg, ['dr-a']);
  p('und nur die', e.entfernt, 1);
  p('ohne Fehler', e.fehler, []);
}

{
  /* Der Fall vom Testgeraet am 29.12.2026: Die Dateien lagen in
     Drive, im Datenstand stand keine driveFileId. Ohne den zweiten
     Weg ueber die Belegliste bliebe genau diese Datei liegen. */
  const dr = driveAttrappe([
    { driveId: 'dr-a', beleg: 'a' },
    { driveId: 'dr-b', beleg: 'b' }
  ]);
  const e = await BD.wegraeumen({ drive: dr,
    dokumente: [{ id: 'a', driveFileId: null }] });
  p('ohne Kennung: ueber die Belegliste gefunden', dr._tat.weg, ['dr-a']);
  p('und entfernt', e.entfernt, 1);
}

{
  /* Beides gemischt, und dieselbe Datei nicht zweimal. */
  const dr = driveAttrappe([
    { driveId: 'dr-a', beleg: 'a' },
    { driveId: 'dr-b', beleg: 'b' },
    { driveId: 'dr-c', beleg: 'c' }
  ]);
  const e = await BD.wegraeumen({ drive: dr, dokumente: [
    { id: 'a', driveFileId: 'dr-a' },
    { id: 'b' }
  ] });
  p('beide Wege zusammen', dr._tat.weg.slice().sort(), ['dr-a', 'dr-b']);
  p('c bleibt unangetastet', dr._tat.weg.indexOf('dr-c'), -1);
  p('zwei entfernt', e.entfernt, 2);
}

{
  /* Diese Funktion darf nichts loeschen, was nicht genannt wurde -
     die Massenloeschung vom 25.12.2026 ist hier nicht moeglich. */
  const dr = driveAttrappe([
    { driveId: 'dr-a', beleg: 'a' },
    { driveId: 'dr-b', beleg: 'b' }
  ]);
  const e = await BD.wegraeumen({ drive: dr, dokumente: [] });
  p('leere Liste loescht nichts', dr._tat.weg, []);
  p('und meldet nichts', e.entfernt, 0);
  const e2 = await BD.wegraeumen({ drive: dr, dokumente: [{ id: 'unbekannt' }] });
  p('ein unbekanntes Dokument auch nicht', dr._tat.weg, []);
  p('und meldet nichts', e2.entfernt, 0);
}

{
  /* Steht die Kennung im Dokument, braucht es keine Abfrage. */
  let gefragt = 0;
  const dr = driveAttrappe([{ driveId: 'dr-a', beleg: 'a' }]);
  const echteListe = dr.belegListe;
  dr.belegListe = () => { gefragt++; return echteListe(); };
  await BD.wegraeumen({ drive: dr, dokumente: [{ id: 'a', driveFileId: 'dr-a' }] });
  p('keine Belegliste noetig', gefragt, 0);
  await BD.wegraeumen({ drive: dr, dokumente: [{ id: 'a' }] });
  p('ohne Kennung schon', gefragt, 1);
}

{
  /* Ein gelöschtes Gerät ist gelöscht, auch wenn Drive klemmt. */
  const dr = driveAttrappe([{ driveId: 'dr-a', beleg: 'a' }]);
  dr.belegEntfernen = () => Promise.reject(new Error('Drive mault'));
  const e = await BD.wegraeumen({ drive: dr,
    dokumente: [{ id: 'a', driveFileId: 'dr-a' }] });
  p('der Fehler wird gemeldet', /mault/.test(e.fehler.join('|')), true);
  p('und nichts als entfernt gezaehlt', e.entfernt, 0);
}

{
  const e = await BD.wegraeumen({});
  p('ohne alles: kein Absturz', e.entfernt, 0);
}

console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
process.exit(fehler ? 1 : 0);
})();
