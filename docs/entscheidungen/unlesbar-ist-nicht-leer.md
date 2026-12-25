## "Ich kann es nicht lesen" ist nicht "da ist nichts"

Am 25.12.2026 um 20:37 hat eine frisch installierte App sieben
Geräte in Drive überschrieben. Der Weg dorthin:

1. Eine ältere Fassung hatte die Hülle von `laden` nach Drive
   geschrieben - `{daten:{…}, gefunden, migriert, defekt, fehler}`
   statt des Standes selbst. Dagegen steht seit dem Umbau
   "Hülle statt Stand" ein doppeltes Netz; die Datei von 19:35 lag
   aber schon dort.
2. Diese Datei ist gültiges JSON und ein Objekt. Beide Prüfungen im
   Drive-Adapter ließen sie durch.
3. `istLeer` fand darin keine `objekte` und sagte: leer.
4. Die frische App war auch leer. Zwei leere Seiten, also griff die
   Regel "beide leer, die neuere gewinnt" - und neuer war die
   Installation von 20:37.
5. Sie lud ihren leeren Haushalt hoch. Die sieben Geräte lagen ab
   da nur noch in Drives Versionsverlauf.

Jede einzelne Regel war richtig. Der Fehler sitzt eine Ebene
darunter: Ein Inhalt, den HomeIQ nicht lesen kann, wurde behandelt
wie ein Inhalt, der nichts enthält. Das Erste verlangt Vorsicht,
das Zweite erlaubt Überschreiben. Diese Unterscheidung hat gefehlt.

`brauchbarerFern` trifft sie jetzt, an beiden Stellen, die etwas
aus Drive annehmen - beim Start und beim Einschalten. Was weder
`objekte` (Schema 2) noch `geraete` (Schema 1) hat, ist kein
Datenstand: Dann wird nichts übernommen, nichts hochgeladen, und
der Mensch liest, wo er nachsehen muss. Ein alter Stand bleibt
lesbar, dafür gibt es die Migration.

### Was daran allgemein ist

Es ist derselbe Fehler wie beim Belegverlust vier Stunden zuvor:
Eine Seite wusste zu wenig und hat aus Unwissen gehandelt, statt
anzuhalten. Beim Löschen hieß das "ich kenne keine Belege, also
sind die da drüben verwaist", hier "ich verstehe die Datei nicht,
also ist sie leer". Wo HomeIQ etwas nicht weiß, darf es nichts
wegnehmen.
