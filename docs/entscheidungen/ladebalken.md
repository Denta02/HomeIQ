## Ein Streifen für die Zwischenzeiten

Bis zum 26.12.2026 war in HomeIQ jede Wartezeit stumm. Nach der
Anmeldung stand die Seite da, der Abgleich lief dahinter, und
niemand konnte "es lädt noch" von "fertig, es gab nichts" oder
"hängt" unterscheiden - die Menschen nicht, und wir bei der
Fehlersuche auch nicht. Ein ganzer Abend ist daran vergangen.

Ein dünner Streifen am oberen Rand, 3 Pixel, solange etwas läuft.
Kein Ladebildschirm: Der Start soll schnell bleiben, und die Seite
bedienbar.

### Die drei Entscheidungen, die daran hängen

**Zählen, nicht schalten.** Abgleich, Belege und eine KI-Anfrage
können gleichzeitig laufen. Ein An/Aus wäre beim ersten `aus`
falsch. Jeder Anmeldende bekommt eine Marke und gibt sie zurück;
der Streifen geht, wenn die letzte zurück ist. Dieselbe Marke
zweimal zurückzugeben zählt einmal - sonst verschwindet er,
während noch etwas läuft.

**Erst nach 180 Millisekunden zeigen.** Was schneller durch ist,
lässt nichts aufblitzen. Ein Balken, der bei jedem Tastendruck
zuckt, ist schlimmer als keiner.

**Dann mindestens 400 Millisekunden bleiben.** Wer ihn gesehen
hat, soll ihn nicht sofort wieder verschwinden sehen; das liest
sich als Fehler, nicht als Erfolg.

### Wo er hängt

- Abgleich mit Drive und Belegabgleich (`app.js`)
- Beleg aus Drive holen, Beleg aufnehmen (`seite-geraeteakte.js`)
- alle vier KI-Funktionen, über `kiSenden` - sie gehen alle durch
  dieselbe Tür
- "Jetzt sichern", "Anmelden", Abgleich ein- und ausschalten
- Seitenwechsel Übersicht ↔ Geräteakte

Der Seitenwechsel ist der einzige, der nie ausgeschaltet wird: Die
Seite ist gleich weg, und die neue bringt ihren eigenen Streifen
mit. Der Streifen kommt dabei beim Tippen, nicht erst drüben -
zwischen Klick und erstem Pixel liegt das Laden des Dokuments und
eine halbe Million Zeichen JavaScript.

### Ohne Bewegung

Bei `prefers-reduced-motion` bleibt ein ruhiger Streifen stehen,
statt zu wandern. Ihn ganz wegzulassen wäre falsch: Wer
Animationen abschaltet, will keine Bewegung - nicht weniger
Auskunft.
