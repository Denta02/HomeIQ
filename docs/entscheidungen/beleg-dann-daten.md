<!-- Eigene Datei statt Anhang an entscheidungen.md: Jeder Zweig,
     der ans Ende derselben Datei schreibt, kollidiert mit jedem
     anderen. Ein Beschluss, eine Datei. -->

## Erst der Beleg, dann die Daten

Stand 31.12.2026. Anlass: Ein Typenschild aus der Galerie lag als
`32586.jpg` in Drive und stand in den Gerätedaten dort weiter als "noch
nicht hochgeladen".

**Ein Weg hinauf.** Dennis' Einwand war, dass es zwei Wege gab und nur
"Jetzt sichern" die Namensregel kannte. Beide benutzen jetzt
`dateiHinauf` in `belege-drive.js`.

**Nach dem Anlegen läuft trotzdem nicht "Jetzt sichern".** Das liest die
ganze Belegliste, lädt Fehlendes herunter und legt Unbekanntes in den
Papierkorb. Beim Anlegen geht weiterhin nur die eine Datei hinauf.

**Die Daten warten auf den Beleg.** `sync.anhalten()` hält den geplanten
Upload auf, bis der Beleg oben ist oder gescheitert ist, höchstens 30
Sekunden. Lokal gespeichert ist sofort. Vorher gingen die Daten zuerst,
und Kennung und Vermerk wurden nur technisch nachgetragen: ohne neuen
Zeitstempel, und einen gleich alten Stand überspringt Drive.

**Was bleibt.** Wird die App in diesen Sekunden weggelegt oder gelingt
der Upload erst später, stimmt der Vermerk in Drive erst mit der nächsten
Änderung. Verloren geht nichts: Die Datei trägt ihre Belegkennung selbst.
