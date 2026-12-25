## Belege bei Bedarf holen, und sagen was war

Zwei Befunde vom 25.12.2026, abends, dieselbe Ursache: Der
Belegabgleich arbeitet im Stillen, und die Oberfläche erzählt
Geschichten, die sie nicht kennt.

### "Die Datei zu diesem Beleg ist nicht auffindbar"

Dazu stand: "Sie wurde eventuell auf einem anderen Gerät
aufgenommen." Beides war falsch. Die Datei lag in Drive, aufgenommen
wurde sie auf genau diesem Konto, und ihre Kennung stand im
Datensatz - `driveFileId`, vom Abgleich bei jedem Hoch- und
Runterladen hineingeschrieben.

`belegOeffnen` hat nur im lokalen Speicher nachgesehen. Fehlte die
Datei dort, war Schluss. Auf einem frisch eingerichteten Gerät ist
das aber der Normalfall und kein Sonderfall: Dort liegt zuerst gar
kein Beleg lokal, und der Abgleich braucht für acht Dateien samt
einem 8-MB-Handbuch seine Zeit. Wer in dieser Zeit tippt, wurde
weggeschickt.

`BelegeDrive.nachladen` holt jetzt einen einzelnen Beleg auf
Zuruf: lokal nachsehen, sonst aus Drive, ablegen, zeigen. Die
Gründe, warum es nicht geht, sind benannt und werden auch so
gesagt - "zum Nachladen aus Drive anmelden" ist etwas anderes als
"die Datei gibt es nicht", und "zu groß für die Übertragung" ist
wieder etwas anderes. Keiner dieser Sätze beruhigt; alle drei
stimmen.

### Ein Abgleich, der schweigt, ist nicht unauffällig

`abgleichen` zählt seit jeher: `geladen`, `hochgeladen`, `entfernt`,
`verwaist`, `nichtGeloescht`, `fehler`. Gezeigt wurde davon genau
eines - die verwaisten. Alles andere lief ins Leere, Fehler
eingeschlossen.

Das hat an einem Abend zweimal Zeit gekostet. Beim Belegverlust um
19:51 wäre "8 Belege in Drive entfernt" der Satz gewesen, der sofort
alles erklärt hätte; niemand hätte erst im Papierkorb nachsehen
müssen. Eine Stunde später suchten wir eine Datei, deren Übertragung
mit einem gezählten, aber stummen Fehler gescheitert war - zwei
Konsolen-Abfragen und zwanzig Minuten, um etwas zu erfahren, das die
App bereits wusste.

Die Übersicht sagt es jetzt in einem Satz.
