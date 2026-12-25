## Grosse Belege gehen nicht durch die Seite

Ein Beleg, der in der App aus Drive angesehen werden soll, nahm
diesen Weg: Java lädt ihn herunter, macht daraus Base64-Text, schiebt
den per `evaluateJavascript` in die WebView, die Seite macht wieder
Bytes daraus, legt sie im Belegspeicher ab, holt sie als Blob zurück
und reicht sie über die Brücke wieder an Java, das sie in den
Zwischenspeicher schreibt und dem Betrachter des Geräts übergibt.

Beim Handbuch des Fernsehers sind das 8,6 MB Datei und 11,5 MB Text,
der unterwegs mehrfach im Speicher liegt - allein die Antwortzeile
für `evaluateJavascript` ist noch einmal so gross wie der Text
selbst, und als UTF-16 im Java-Speicher das Doppelte davon. Die
Obergrenze stand bei 12 MB; das Handbuch lag knapp darunter und hat
es damit gerade so durch die Tür geschafft, oder eben nicht.

Für etwas, das am Ende ohnehin nur als Datei beim Betrachter landet,
ist dieser Weg Unfug. `belegAusDriveOeffnen` geht direkt:
herunterladen, in den Zwischenspeicher, anzeigen. Die Seite erfährt
nur, ob es geklappt hat.

Die Seite entscheidet nach Grösse, ab 2 MB direkt. Darunter bleibt es
beim alten Weg, und das mit Absicht: Dort landet der Beleg im
Belegspeicher und ist danach auch ohne Netz da. Beim direkten Weg ist
er es nicht - das ist der Preis, und bei einem Handbuch, das man
einmal im Jahr aufschlägt, ist er richtig bezahlt.

Kennt die App die Methode nicht - eine ältere Fassung, die jemand
noch installiert hat -, ist `belegAusDriveOeffnen` nicht vorhanden,
und die Seite nimmt wie bisher den Weg über den Belegspeicher.
