## Lokal zuerst, Drive hinterher

Der Start wartete der Reihe nach auf: Belegspeicher, Anmeldung
(auf Android bis zu fünf Sekunden Zeitlimit) und den Download aus
Drive. Erst danach bekam die Seite ihre Daten. Bei zwei Seiten
heißt das: Jeder Weg von der Übersicht in ein Gerät wartet auf das
Netz, bevor das erste Pixel steht. Auf dem Telefon war das die
"Trägheit", über die sich niemand beschweren konnte, weil nichts
kaputt war - es dauerte nur.

Die Daten liegen lokal, in Millisekunden erreichbar. Der Abgleich
entscheidet nur, ob woanders etwas Neueres liegt, und das darf man
erfahren, während man schon liest.

`App.starten()` kommt jetzt zurück, sobald der lokale Stand da
ist. Der Abgleich läuft danach weiter; kommt aus Drive etwas
anderes, wird die Seite neu geladen, wie nach jeder Übernahme.
Kommt dasselbe, merkt niemand etwas - und das ist der Normalfall.

### Die Fallen, die dabei aufgegangen sind

**Den Stand nicht unter der Oberfläche austauschen.** Zwischen dem
Start und dem Ende des Abgleichs hat jemand die Seite in der Hand.
Wer in dieser Sekunde einen Haushalt anlegt, arbeitet am Objekt in
`zustand.bestand` - ein `zustand.bestand = r.daten` tauscht es
unter ihm aus, und der Haushalt ist nicht kaputt, sondern
verschwunden. Also: Nur bei wirklich anderem Inhalt wird getauscht.

**Gegen jetzt vergleichen, nicht gegen damals.** Eine beim Start
gemerkte Fassung ist dasselbe Objekt, das die Oberfläche inzwischen
verändert hat. Ein Vergleich damit vergliche etwas mit sich selbst.

**Gleich alt heißt verlieren.** Beide Zeitstempel können auf
dieselbe Millisekunde fallen, wenn Anlegen und Abgleich sich
kreuzen. Genau dort ging in der Erprobung ein frisch angelegter
Haushalt verloren. Darum `<=` und nicht `<`: Bei Gleichstand gilt,
was die Oberfläche hält.

**Der Schalter erst ganz am Ende.** `abgleichLaeuft` sagt "der
Abgleich ist durch", und das gilt erst, wenn auch die Übernahme
entschieden ist. Früher umgelegt lädt er andere ein, auf einen
Zustand zu bauen, der sich gleich noch ändert - zwei Tests sind
genau daran unzuverlässig geworden, mal grün, mal rot.

Die Ersteinrichtung bleibt im schnellen Teil: Das leere Zuhause
festzuschreiben ist ein lokaler Schreibvorgang, er dauert nichts,
und bis er durch wäre, liefe die erste Änderung ins Nichts.
