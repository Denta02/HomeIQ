<!-- Eigene Datei statt Anhang an entscheidungen.md: Jeder Zweig,
     der ans Ende derselben Datei schreibt, kollidiert mit jedem
     anderen. Ein Beschluss, eine Datei. -->

## Die Startfrage kommt nach jeder Installation

Stand 31.12.2026. Ergänzt `erster-start-fragt-nach.md`.

Dennis hat die App neu installiert, und "Willkommen bei HomeIQ" kam
nicht. Android sichert App-Daten im Google-Konto und spielt sie bei
jeder Installation zurück, noch vor dem ersten Öffnen. Damit war auch
die alte Antwort wieder da.

VehicleIQ merkt sich `firstStart` in `settings.xml`, und diese Datei ist
von der Sicherung ausgenommen. HomeIQ macht es jetzt genauso: Die
Brücke bietet `startfrageOffen()` und `startfrageErledigt()`.

- **Solange die Frage offen ist, gilt niemand als angemeldet.** Die
  Sperre sitzt in `drive.js`, denn dort kommt jeder Weg nach Drive
  vorbei. Belege, die auf dem Gerät liegen, lassen sich ansehen.
- **Ja** gleicht ab. Ist das Konto noch da, ohne Google-Fenster. War
  der Abgleich vor der Neuinstallation aus, wird er eingeschaltet, und
  bei zwei verschiedenen Ständen wird gefragt, welcher gilt.
- **Nein** heißt offline und meldet ein zurückgespieltes Konto ab.
  Sonst gingen neue Belege trotzdem nach Drive. Die zurückgespielten
  Daten bleiben auf dem Gerät.
- **Weggetippt** ist keine Entscheidung: Ruhe für diese Sitzung, der
  nächste Start fragt wieder, und bis dahin wird nicht abgeglichen.
- **Anmelden über einen anderen Knopf** beantwortet die Frage auch.

Beim ersten Update auf diese Fassung fragt die App einmal, auch ohne
Neuinstallation: Der Vermerk fehlt dort noch.

Die Android-Sicherung bleibt an. Wer offline arbeitet, hätte sonst nach
einer Neuinstallation nichts mehr. Ältere App-Fassungen kennen die
beiden Methoden nicht; dort bleibt alles wie bisher.
