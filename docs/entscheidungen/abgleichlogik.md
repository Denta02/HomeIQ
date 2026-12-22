<!-- Eigene Datei statt Anhang an entscheidungen.md: Jeder
     Zweig, der ans Ende derselben Datei schreibt, kollidiert
     mit jedem anderen. Ein Beschluss, eine Datei. -->

## Abgleichlogik nach VehicleIQs Vorbild

Punkte 3, 5, 6 und 7 aus docs/vehicleiq-vorbild.md.

**Keine Frage, wenn es nichts zu entscheiden gibt.** Enthaelt eine
Seite kein einziges Geraet, gewinnt die volle Seite ohne
Rueckfrage. Vorher wurde gefragt und die leere Seite stand als
Wahl daneben - das hat sieben erfasste Geraete gekostet. Eine
Frage, die man falsch beantworten kann, stellt man nur, wenn es
wirklich etwas zu entscheiden gibt. Dasselbe gilt, wenn beide
Seiten inhaltlich uebereinstimmen und sich nur die Zeitstempel
unterscheiden - das ist nach jedem Geraetewechsel der Normalfall.

Verglichen werden dabei nur die Objekte, ohne ihre Zeitstempel.
Felder ausserhalb gehoeren nicht zum Inhalt. Laesst sich nicht
vergleichen, wird nicht behauptet, es sei dasselbe.

**"Neuer" ist Vorsicht, kein Fehler.** Hat ein anderes Geraet
inzwischen geschrieben, wird nicht ueberschrieben - das ist genau
das gewuenschte Verhalten. Rot waere das falsche Signal: Es ist
nichts kaputt, es ist etwas verhindert worden. Dafuer gibt es
jetzt lage.fremderStand; der Vermerk bleibt offen, und beim
naechsten Abgleich entscheidet sich, welcher Stand gilt.

**Nach dem Laden noch einmal nachsehen.** Zwischen dem Lesen am
Anfang und dem Zurueckschreiben liegt der Weg zu Drive und zurueck
- Sekunden, in denen jemand etwas eingetippt haben kann. Steht
lokal inzwischen ein anderer Stand, wird noch einmal
zusammengefuehrt statt ueberschrieben.

**Nicht hochladen, was schon oben ist.** Traegt die Datei in Drive
denselben Stand, kostet eine weitere Uebertragung Datenvolumen und
aendert nichts.
