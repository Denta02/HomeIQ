## Die Hülle von laden() landete in Drive

Gefunden beim ersten Android-Test am 25.12.2026. In Drive stand:

    {"daten":{...,"objekte":[...]},"gefunden":true,"migriert":[],
     "defekt":false,"fehler":null}

Das ist nicht der Datenstand, sondern das Rückgabeobjekt von
`speicher.laden()`. In `sofortSchreiben()` stand:

    speicher.laden(name).then(function (jetztStand) {
      if (jetztStand) offenerStand = jetztStand;

`jetztStand` ist die Hülle, nicht der Stand darin. Richtig ist
`ergebnis.daten`.

### Warum es so lange unentdeckt blieb

Dieser Zweig läuft nur, wenn KEINE Änderung offen ist. Im Browser
ist das selten: `sofortSchreiben` wird beim Verlassen der Seite
gerufen, und wer eine Seite verlässt, hat meist etwas geändert.
Auf Android ruft `onPause` es bei jedem Wechsel in den
Hintergrund - also ständig, und meist ohne offene Änderung.

Der Test dazu gab es schon. Seine Speicher-Attrappe lieferte den
Stand aber nackt zurück statt in der Hülle, und damit prüfte er
die falsche Annahme mit. Die Attrappe ist jetzt wie das Original.

### Was es angerichtet hat

Eine Datei, in der `objekte` eine Ebene zu tief liegt. Jedes
Gerät, das sie liest, findet kein einziges Gerät - und bietet an,
den eigenen Stand gegen diesen "leeren" einzutauschen. Hätte in
Drive ein echter Stand gelegen, hätte diese Datei ihn ersetzt:
Beim Hochladen wird `geaendert` aus den Daten gelesen, und das
fehlt der Hülle oben, also galt die Uhrzeit des Geräts - damit
sieht sie immer neuer aus als alles andere.

### Zwei Netze

1. `sofortSchreiben` nimmt `ergebnis.daten`.
2. `schreiben` lädt nichts hoch, was wie die Hülle aussieht, und
   verwirft es. Nicht aufheben: Was die Prüfung einmal nicht
   besteht, besteht sie auch beim nächsten Versuch nicht, und eine
   Warteschlange, die sich nie leert, blockiert jede spätere echte
   Änderung.

Geprüft wird auf die Hülle, nicht auf die Form eines gültigen
Standes: Welche Felder ein Stand hat, entscheidet die Anwendung,
nicht dieses Modul.

## Zwei leere Seiten sind keine Frage

Dabei fiel das Zweite auf: Zwei frische Installationen legen jede
ihr eigenes "Mein Zuhause" an, mit verschiedenen Kennungen. Hat
keine davon ein Gerät, unterscheiden sich die Stände trotzdem -
und es kam die Auswahl, die zweimal "0 Geräte" anbietet.

Jetzt gewinnt der neuere, ohne Frage. Zu verlieren ist nichts.
Beide Seiten müssen dafür als Stand erkennbar sein (`objekte` ist
eine Liste): "ich kenne die Form nicht" ist kein Grund, eine Frage
zu unterdrücken.
