## HEIC wird umgewandelt, bevor die Seite es sieht

Ein iPhone-Foto ist HEIC, und manche Android-Kameras liefern es
ebenfalls. Android kann das seit Pie entschlüsseln, die WebView
nicht. In der Seite heißt das: Das Bild lädt nicht, lässt sich
nicht verkleinern, nicht zuschneiden, nicht anzeigen. Gespeichert
würde eine Datei, die niemand je zu sehen bekommt - und das
Schlimmste daran ist, dass nichts danach aussieht wie ein Fehler.

### In der Dateiauswahl, nicht in der Seite

Die App öffnet die Dateiauswahl selbst (`onShowFileChooser`).
Damit kommt das Ergebnis zuerst durch Java, und dort steht ein
Entschlüsseler bereit. Ist die gewählte Datei HEIC oder HEIF,
wird sie in ein JPEG im Zwischenspeicher umgewandelt und dessen
Adresse an die WebView gegeben. Die Seite bekommt ein JPEG wie
jedes andere und erfährt von alldem nichts.

In der Seite ginge es nur mit einer fremden Bibliothek, und das
Projekt hat bewusst keine.

### Speicher

Ein 48-Megapixel-Foto wäre als Bitmap fast 200 Megabyte, und
daran stirbt die App, bevor sie etwas umwandeln kann. Darum erst
nur die Maße lesen (`inJustDecodeBounds`), dann mit
`inSampleSize` auf höchstens 3000 Punkte lange Kante - mehr als
genug, um später Kleingedrucktes zu lesen, und ein Bruchteil des
Speichers.

Die Umwandlung läuft auf einem eigenen Faden. Auf dem Hauptfaden
stünde die Oberfläche still, und bei einem großen Bild sichtbar
lange.

Geht etwas schief, kommt die Datei unverändert zurück. Dann ist
das Bild zwar unsichtbar, aber nicht verloren.

### Im Browser

Dort bleibt HEIC unlesbar - das lässt sich ohne Bibliothek nicht
ändern. Es wird trotzdem gespeichert und abgeglichen, nur nicht
angezeigt: Ein `<img>`, das nicht lädt, verbirgt sich jetzt
selbst, statt einen kaputten Rahmen stehen zu lassen. Betroffen
sind nur Bilder, die vor dieser Änderung auf dem Telefon
entstanden sind.
