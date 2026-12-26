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

## Was der Abgleich mit VehicleIQ gebracht hat

Zwei Unterschiede, beide nicht sichtbar, beide wichtig.

**`toBlob` antwortet auf Android nicht immer.** In VehicleIQ steht
an der Stelle ein Kommentar: "liefert in manchen Android-WebViews
nichts — Rückruf bleibt aus oder null". HomeIQs `bild.js` hatte
weder Notlösung noch Zeitlimit. Der Fall "null" wäre glimpflich
ausgegangen (das Original bliebe), der Fall "gar keine Antwort"
nicht: Das Versprechen bliebe für immer offen, und in der
Oberfläche stünde ewig "Bild wird gespeichert".

Jetzt wie dort: erst `toBlob`, bei leerem Ergebnis `toDataURL`,
und nach zweieinhalb Sekunden ohne Antwort ebenfalls `toDataURL`.
Kommt auch dabei nichts heraus, bleibt das Original - verkleinert
ist schön, kein Beleg ist schlimm.

Das galt für Belege genauso. Die Lücke war also älter als dieses
Bild und hätte uns irgendwann ohne erkennbaren Grund getroffen.

**Kein `capture="environment"`.** Das öffnet auf Android sofort
die Kamera und nimmt die Galerie weg. Wer das Foto vom Hersteller
oder ein vorhandenes Bild nehmen will, käme nicht mehr daran.
VehicleIQ lässt beides zu; der gewöhnliche Dateidialog bietet die
Kamera als eine Möglichkeit unter mehreren.

Beim Typenschild bleibt `capture` stehen: Dort steht man vor dem
Gerät und fotografiert.

## Was VehicleIQ hat und hier (noch) fehlt

Einen Zuschnitt. Dort wird jedes Fahrzeugbild auf 960×480
zugeschnitten, mit Schieben und Zoomen in einem eigenen Fenster.
Das gibt überall gleich hohe Karten und kleine, berechenbare
Dateien.

Hier übernimmt das vorerst die Darstellung: In der Liste schneidet
`object-fit: cover` auf ein Quadrat zu, in der Akte begrenzt
`max-height` die Höhe. Das sieht in den meisten Fällen gleich aus
- nur bestimmt der Mensch den Ausschnitt nicht selbst, und ein
Hochformat zeigt in der Liste seine Mitte statt dessen, was
gemeint war.
