<!-- Eigene Datei statt Anhang an entscheidungen.md: Jeder Zweig,
     der ans Ende derselben Datei schreibt, kollidiert mit jedem
     anderen. Ein Beschluss, eine Datei. -->

## Als Datei sichern und laden, auch in der Android-App

Stand 31.12.2026. Dennis: Das muss immer gehen, auch ohne Pro. Der
Abgleich gehört zu Pro, das Sichern von Hand nicht.

In der App ging es nicht. Eine WebView kennt keine Downloads: Der Klick
auf den Verweis verpuffte, und HomeIQ meldete "Gesichert". Beim Laden
öffnete sich die Bildauswahl, in der es keine Sicherung zu wählen gibt.

- **Sichern:** Die Seite packt die ZIP-Datei wie bisher und gibt sie der
  App in Stücken (`dateiTeil`), denn mit Handbüchern sind 50 MB schnell
  erreicht. Danach öffnet Android "Speichern unter" (`dateiSpeichern`),
  wie bei VehicleIQ.
- **Erfolg heißt, die Datei liegt.** Stimmt die Größe nicht, geht der
  Dialog gar nicht erst auf. Scheitert das Schreiben, wird die halbe
  Datei entfernt. Abbrechen wird gesagt und ist kein Fehler.
- **Laden:** Fragt die Seite nach ZIP oder JSON, zeigt Android Dateien
  statt Bilder. Ob es eine Sicherung ist, prüft die Seite vor dem
  Übernehmen.
- **Kein Konto, kein Pro, keine Berechtigung.** Auch solange die
  Startfrage offen ist.
- **Ältere App-Fassungen** sagen, dass sie es noch nicht können.

`homeiq_daten.json` aus Drive lässt sich ebenso einlesen. Das hilft, wenn
Pro abgelaufen ist und ein neues Handy da ist. Belege stecken in dieser
Datei nicht, nur in der ZIP-Sicherung.

**Nachtrag 31.12.2026, erster Versuch am Telefon.** Gespeichert wurde,
beim Laden stand "keine lesbare JSON-Datei". Dieser Satz kam nur, wenn
gar nichts ankam: Eine halbe oder beschädigte ZIP-Datei meldet sich
anders. Wahrscheinliche Ursache: Die WebView fragt den Anbieter nach der
Größe, und kennt er sie nicht, liest sie eine leere Datei.

- Die App holt die gewählte Datei jetzt selbst in ihren Zwischenspeicher
  und gibt der Seite diese Kopie.
- Nach dem Sichern liest sie das Geschriebene zurück und vergleicht. Nur
  dann heißt es "Gesichert".
- Scheitert das Laden, stehen Name und Größe der Datei dabei.
