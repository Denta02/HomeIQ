## Ein leeres Gerät führt nie

Am 25.12.2026 hat dreimal ein leerer Stand einen vollen in Drive
überschrieben. Dreimal eine andere unmittelbare Ursache, dreimal
derselbe Fehler darunter.

Eine frisch installierte App denkt sich beim Start ein leeres "Mein
Zuhause" aus. Das ist richtig so - ohne Haushalt gibt es nichts
anzulegen. Falsch war, was danach passierte: Dieses erfundene
Zuhause trägt den Zeitstempel von eben, und damit gewinnt es jeden
Vergleich gegen sieben Geräte von vor einer Stunde.

Drei Stellen haben das zugelassen:

**`App.starten` hat es hochgeladen.** Beim ersten Start wurde das
leere Zuhause mit `sync.aenderung` festgeschrieben - und das
schreibt lokal *und* plant den Upload. Solange die Anmeldung beim
ersten Start nicht funktionierte, fiel das nicht auf: Ohne Konto
scheiterte der Upload. Seit sie funktioniert, lief er los und war
schneller als der Abgleich, der eine Sekunde später in Drive
nachgesehen hätte. Jetzt wird nur noch lokal geschrieben. Nach
Drive geht dieses Zuhause erst, wenn jemand sein erstes Gerät
anlegt.

**Der Hintergrundabgleich hat es verteidigt.** Der Zeitstempel-
Schutz dort ist für den Fall gedacht, dass jemand tippt, während
Drive antwortet - dann darf der Stand aus Drive die Eingabe nicht
löschen. Beim ersten Start gibt es aber nichts zu verteidigen.
`geaendertSeitStart` unterscheidet das jetzt: Hat niemand etwas
angefasst, gilt, was der Abgleich entschieden hat.

**`sync.starten` hat es führen lassen.** Das ist die eigentliche
Stelle. `zusammenfuehren` entscheidet nach Zeitstempel. Beim
Einschalten des Abgleichs gilt längst die Regel "eine Seite ist
leer, die volle gewinnt" - beim Start fehlte sie. Sie steht jetzt
auch dort.

### Woher die Regel kommt

VehicleIQ macht es seit jeher so: `if (lokal > 0 && lokal >=
inDrive)` - ein Gerät gewinnt nur, wenn es selbst schon etwas
gespeichert hat. Es muss sich das Überschreiben verdienen. Dieselbe
Regel, nur anders geschrieben.

Wer absichtlich alles löscht, ist davon nicht betroffen: Diese
Änderung geht sofort nach Drive, danach sind beide Seiten leer.
"Leer gegen voll" heißt immer: Hier fehlt etwas, dort nicht.
