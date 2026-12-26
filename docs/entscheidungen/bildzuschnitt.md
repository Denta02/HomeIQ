## Zuschnitt, wie bei VehicleIQ

Ohne Zuschnitt entscheidet die Darstellung, was vom Bild zu sehen
ist - in der Liste die Mitte eines Quadrats, in der Akte die
oberen 220 Pixel. Bei einem Hochformat ist das selten das, was
gemeint war. VehicleIQ schneidet Fahrzeugbilder deshalb auf
960×480 zu, mit Schieben und Zoomen in einem eigenen Fenster.

### Quadratisch, nicht breit

VehicleIQs Karte zeigt ein breites Band, darum 2:1. Hier steht in
der Liste ein quadratisches Bildchen und in der Akte dasselbe
größer. Ein breiter Ausschnitt müsste für die Liste noch einmal
beschnitten werden - und dann bestimmte doch wieder die
Darstellung, was zu sehen ist. Mit einem Quadrat sieht man
überall genau das, was man zugeschnitten hat.

1024×1024 bei Güte 0,82. Das sind ein paar hundert Kilobyte statt
vier Megabyte, und es ist für jedes Bild dieselbe Größe - auch
das zählt, wenn es über die Brücke nach Android und von dort nach
Drive geht.

### Die Rechnung steht für sich

`kleinsterZoom`, `begrenzen`, `zoomenUm`, `anfangsLage` sind reine
Funktionen und einzeln geprüft. Das Fenster drumherum - Leinwand,
Finger, Knöpfe - lässt sich hier nicht prüfen; die Mathematik
dahinter schon, und dort sitzen die Fehler, die man nicht sieht:

- **Keine Lücke.** Unter den kleinsten Zoom geht es nicht, und
  geschoben wird nur, solange das Bild den Rahmen noch füllt.
  Sonst blitzte an einer Kante der Hintergrund durch.
- **Der Punkt unter dem Finger bleibt liegen.** Beim Aufziehen
  mit zwei Fingern wandert sonst die Stelle weg, die man gerade
  festhält, und man schiebt ewig hinterher.
- **Nach oben gedeckelt**, sechsfach. Weiter gezoomt sieht man
  nur noch Pixel.

### Abbrechen heißt nicht "kein Bild"

Bricht jemand den Zuschnitt ab, oder kann der Browser das Bild
nicht lesen - HEIC auf manchen Geräten -, kommt `null` zurück.
Dann wird wie bisher nur verkleinert und das Bild trotzdem
übernommen. Ein Abbruch im Zuschnitt soll nicht bedeuten, dass
gar kein Bild geht.

Esc schließt das Fenster. Eines über allem, das sich nicht mit
der Tastatur schließen lässt, ist eine Falle.

### Eine Notlösung für beide

Der Zuschnitt benutzt dieselbe `leinwandAlsBlob` wie das
Verkleinern - mit dem Umweg über `toDataURL` für die
Android-WebViews, in denen `toBlob` schweigt. Diesen Umweg
zweimal zu schreiben hieße, ihn einmal zu vergessen.
