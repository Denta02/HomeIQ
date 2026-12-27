/* Prüft den Bildbetrachter: Erst alles sehen, dann hineingehen.

   Anlass war ein abfotografiertes Handbuch, das am Telefon nicht
   zu lesen war - der fremde Betrachter des Systems ließ nicht weit
   genug heran, also wurde dieselbe Seite in vier Teilen noch
   einmal fotografiert. */

const B = require('../public/js/betrachter.js');

let ok = 0, fehler = 0;
function p(was, ist, soll) {
  const gleich = JSON.stringify(ist) === JSON.stringify(soll);
  if (gleich) { ok++; } else {
    fehler++;
    console.log('  FEHLER: ' + was + '\n  ist:  ' + JSON.stringify(ist) +
                '\n  soll: ' + JSON.stringify(soll));
  }
}
function nah(was, ist, soll, genau) {
  const d = Math.abs(ist - soll);
  if (d <= (genau || 0.001)) { ok++; } else {
    fehler++;
    console.log('  FEHLER: ' + was + '\n  ist:  ' + ist + '\n  soll: ' + soll);
  }
}

/* ---------- Einpassen ---------- */

{
  /* Ein hochkantes Foto in einem querformatigen Rahmen: Die Höhe
     bestimmt den Maßstab, links und rechts bleibt Luft. Das ist
     der Unterschied zum Zuschnitt, wo das Bild den Rahmen füllen
     muss - hier soll die ganze Seite zu sehen sein. */
  const e = B.einpassen(1000, 2000, 800, 800);
  nah('Massstab nach der langen Kante', e.z, 0.4);
  nah('waagerecht mittig', e.x, (800 - 400) / 2);
  nah('senkrecht buendig', e.y, 0);
}

{
  /* Ein kleines Bild wird nicht aufgeblasen: Ein winziges
     Typenschild auf Vollbild gezogen ist unschaerfer, nicht
     lesbarer. */
  const e = B.einpassen(200, 100, 800, 800);
  p('kein Vergroessern', e.z, 1);
  nah('und mittig', e.x, 300);
  nah('auch senkrecht', e.y, 350);
}

p('ohne Masse keine Rechnung', B.einpassen(0, 0, 800, 800), { x: 0, y: 0, z: 1 });

/* ---------- Grenzen ---------- */

{
  /* Passt das Bild in den Rahmen, gibt es nichts zu schieben -
     egal was der Finger versucht. Sonst stuende es irgendwo. */
  const g = B.grenzen(-500, -500, 0.4, 1000, 2000, 800, 800);
  nah('waagerecht bleibt mittig', g.x, 200);
  nah('senkrecht bleibt bei 0', g.y, 0);
}

{
  /* Gezoomt darf geschoben werden, aber nicht ins Leere: Die
     Kante des Bildes bleibt am Rand des Rahmens. */
  const g = B.grenzen(999, 999, 2, 1000, 1000, 800, 800);
  p('nicht nach rechts heraus', g.x, 0);
  p('nicht nach unten heraus', g.y, 0);

  const h = B.grenzen(-9999, -9999, 2, 1000, 1000, 800, 800);
  p('und nicht nach links heraus', h.x, 800 - 2000);
  p('auch nicht nach oben', h.y, 800 - 2000);
}

/* ---------- Zoomen um einen Punkt ---------- */

{
  /* Die Stelle unter dem Finger bleibt stehen. Ohne das wandert
     der Bildpunkt weg und man schiebt hinterher. */
  const start = B.einpassen(1000, 1000, 800, 800);   // z = 0.8
  const vor = (400 - start.x) / start.z;             // Bildpunkt unter (400,400)
  const neu = B.zoomUm(start, 1.6, 400, 400, 1000, 1000, 800, 800);
  const nachher = (400 - neu.x) / neu.z;
  nah('der Punkt unter dem Finger bleibt', nachher, vor, 0.01);
}

{
  /* Acht Mal eingepasst ist Schluss. Mehr zu erlauben hiesse,
     Schaerfe zu versprechen, die nicht da ist. */
  const start = B.einpassen(1000, 1000, 800, 800);
  const weit = B.zoomUm(start, 999, 400, 400, 1000, 1000, 800, 800);
  nah('hoechstens achtfach', weit.z, start.z * B.MAX_FAKTOR);

  const klein = B.zoomUm(start, 0.0001, 400, 400, 1000, 1000, 800, 800);
  nah('und nie kleiner als eingepasst', klein.z, start.z);
}

/* ---------- Finger ---------- */

p('Abstand', B.fingerAbstand({ x: 0, y: 0 }, { x: 3, y: 4 }), 5);
p('Mitte', B.fingerMitte({ x: 0, y: 0 }, { x: 10, y: 20 }), { x: 5, y: 10 });

/* ---------- Der Ablauf ---------- */

{
  const b = B.erzeuge();
  b.rahmen(800, 800);
  const start = b.bild(1000, 2000);
  nah('faengt eingepasst an', start.z, 0.4);
  p('und gilt nicht als gezoomt', b.gezoomt(), false);

  /* Doppeltipp: zwei Stufen, mehr nicht. Ein Doppeltipp, der
     durch fuenf Stufen wandert, laesst den Menschen raten. */
  const rein = b.doppelTipp(400, 400);
  nah('Doppeltipp geht auf das Dreifache', rein.z, 0.4 * 3);
  p('jetzt ist gezoomt', b.gezoomt(), true);
  const raus = b.doppelTipp(400, 400);
  nah('und wieder heraus', raus.z, 0.4);
  p('und wieder nicht gezoomt', b.gezoomt(), false);
}

{
  /* Schieben wirkt nur, wenn etwas zu schieben da ist. */
  const b = B.erzeuge();
  b.rahmen(800, 800);
  b.bild(1000, 1000);
  b.doppelTipp(400, 400);          // z = 0.8 * 3 = 2.4
  const vorher = b.lage();
  b.schiebenStart(400, 400);
  const gezogen = b.schieben(300, 400);
  nah('nach links geschoben', gezogen.x, vorher.x - 100);
  p('senkrecht unveraendert', gezogen.y, vorher.y);

  b.schiebenEnde();
  const danach = b.schieben(100, 100);
  p('nach dem Loslassen bewegt sich nichts', danach, gezogen);
}

{
  /* Aufziehen mit zwei Fingern: doppelter Abstand, doppelter
     Massstab. */
  const b = B.erzeuge();
  b.rahmen(800, 800);
  const ein = b.bild(1000, 1000);
  b.kneifenStart({ x: 300, y: 400 }, { x: 500, y: 400 });
  const gross = b.kneifen({ x: 200, y: 400 }, { x: 600, y: 400 });
  nah('doppelter Abstand, doppelter Massstab', gross.z, ein.z * 2);

  b.kneifenEnde();
  const steht = b.kneifen({ x: 0, y: 400 }, { x: 800, y: 400 });
  p('nach dem Loslassen bleibt es stehen', steht, gross);
}

{
  /* Beim Drehen des Telefons wieder alles zeigen: Was vorher
     hochkant in der Mitte stand, laege quer woanders, und das
     Bild spraenge an eine Stelle, die niemand gewaehlt hat. */
  const b = B.erzeuge();
  b.rahmen(400, 800);
  b.bild(1000, 1000);
  b.doppelTipp(200, 400);
  p('gezoomt', b.gezoomt(), true);
  b.rahmen(800, 400);
  p('nach dem Drehen wieder eingepasst', b.gezoomt(), false);
}

console.log('\n' + ok + ' bestanden, ' + fehler + ' fehlgeschlagen');
process.exit(fehler ? 1 : 0);
