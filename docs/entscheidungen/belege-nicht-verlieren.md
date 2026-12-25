## Ein leerer Stand löscht keine Belege

Am 25.12.2026, 19:51:38 bis 19:51:45, wanderten acht Dateien in
den Papierkorb: sieben Rechnungen und ein 8-MB-Handbuch. Eine pro
Sekunde, ohne Zutun.

Hergang: Eine frisch installierte Android-App hatte sich gerade
angemeldet. Ihr lokaler Stand war noch leer. Der Belegabgleich
lief los, fragte Drive nach den Belegen, fand acht Dateien und
kein einziges Dokument, zu dem sie gehören könnten - und tat, was
in `plan()` steht: Was kein Dokument hat, ist verwaist und kommt
weg.

Die Regel selbst ist richtig. Wer ein Gerät löscht, will seine
Rechnungen nicht für immer in Drive liegen haben. Falsch war, sie
auf einen Stand anzuwenden, der nichts weiß.

### Zwei Bremsen

**In `belege-drive.js`:** Kennt der Stand kein einziges Dokument,
wird in Drive nichts gelöscht. Dann ist nicht zu unterscheiden, ob
dort wirklich nichts mehr gebraucht wird oder ob der Stand nur
noch nicht da ist. Von zwei möglichen Irrtümern ist "eine Datei zu
viel behalten" der harmlose. Was überzählig ist, verschwindet beim
nächsten Abgleich, sobald es wieder Dokumente gibt.

**In `app.js`:** Der Abgleich startet gar nicht erst, wenn der
Stand beschädigt oder ohne Gerät ist. Das spart den Weg und
schützt dieselbe Stelle ein zweites Mal - die untere Bremse bleibt
trotzdem, weil `BelegeDrive.abgleichen` auch von woanders
aufgerufen werden kann.

### Warum der Papierkorb die richtige Wahl war

Entschieden am 23.12. in bruecke-belege.md: löschen heißt in den
Papierkorb legen, nicht endgültig entfernen. Ohne diese
Entscheidung wären die acht Dateien weg gewesen. So waren sie
dreißig Tage lang zurückholbar und nach zwei Klicks wieder da.

### Was noch fehlt

Ein Abgleich, der etwas löscht, sollte es sagen. Heute zählt er
nur (`entfernt`), und niemand zeigt die Zahl an. Die Meldung
"3 Belege aus Drive entfernt" hätte den Fehler in derselben
Sekunde sichtbar gemacht, in der er passiert ist, statt zwei
Stunden später.
