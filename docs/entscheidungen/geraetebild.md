## Ein Bild vom Gerät

Wer fünf Geräte hat, erkennt die Heizung am Bild, bevor er den
Namen gelesen hat. VehicleIQ hat das für Fahrzeuge; hier ist es
für Geräte.

### Abgelegt wie ein Beleg

Das Bild ist ein Dokument vom Typ `bild` in `geraet.dokumente`,
der Blob liegt im Belegspeicher, und `geraet.bildId` zeigt darauf.

Das ist keine Sparsamkeit, sondern der Grund, warum es
funktioniert. Vier Dinge gibt es damit umsonst:

- Der Belegabgleich trägt es nach Drive und holt es auf einem
  zweiten Gerät wieder - ohne eine Zeile Zusatz.
- Das Aufräumen beim Löschen eines Geräts nimmt es mit.
- Die Sicherung packt es in die ZIP.
- Der Schutz gegen verwaiste Dateien in Drive gilt auch dafür.

Ein eigener Bildspeicher daneben hätte jede dieser vier Stellen
ein zweites Mal gebraucht - und jede wäre eine Gelegenheit
gewesen, sie beim nächsten Umbau zu vergessen.

In der Dokumentliste taucht es trotzdem nicht auf: Oben im Kopf
und unten als Zeile wäre dieselbe Sache zweimal, mit zwei Wegen,
sie zu löschen.

### Nachgereicht, nicht abgewartet

Gezeichnet wird ohne Bild: `<img data-bild="…" hidden>` ohne
Adresse. Nach dem Zeichnen holt `Geraetebild` die Blobs und setzt
die Adressen ein. Auf die Datenbank zu warten, bevor etwas
dasteht, wäre genau der Fehler, den wir beim Start schon einmal
gemacht haben.

Die Adressen werden gemerkt. Beim Tippen im Suchfeld wird die
Liste bei jedem Buchstaben neu gezeichnet; ohne diese Buchführung
entstünde jedes Mal eine neue Adresse, und keine davon gäbe der
Browser je wieder frei.

Geräte ohne Bild bekommen keinen Platzhalter. Eine Reihe grauer
Kästen sähe aus, als fehlte überall etwas.

### Verkleinert

Wie bei den Belegen, auf 1280 Pixel Kantenlänge. Ein Foto vom
Telefon hat leicht vier Megabyte; als Base64 wären das über fünf,
und die gingen bei jedem Abgleich durch die Leitung - auf Android
zusätzlich durch die Brücke.

Das alte Bild wird erst gelöscht, wenn das neue steht. Scheitert
das Speichern, ist das bisherige noch da.
