<!-- Eigene Datei statt Anhang an entscheidungen.md: Jeder Zweig,
     der ans Ende derselben Datei schreibt, kollidiert mit jedem
     anderen. Ein Beschluss, eine Datei. -->

## Gescannte Belege: angemeldet bleiben, sofort sichern

Stand 31.12.2026. Zwei Fehler, die Dennis an einem Gerät gefunden hat.

**"Angemeldet", und der Scan verlangt trotzdem eine Anmeldung.**
Android legt das Zugangstoken nur beim Anmelden in die Seite, und es
lebt eine Stunde. Das Konto bleibt angemeldet, deshalb stand es so im
Menü. Jetzt holt die App vor jeder Anfrage an den eigenen Server ein
frisches Token (`App.tokenBesorgen`, `driveTokenHolen` der Brücke),
ohne Fenster. Gelingt das nicht, zählt das gemerkte. Im Browser bleibt
es beim Alten: Dort gibt Google ohne Fenster keines her.

Gelingt es trotz Anmeldung nicht, nennt die App den Grund statt
"Keine Anmeldung.": Der half niemandem, der angemeldet war.

**Der gescannte Beleg blieb auf dem Gerät liegen.** Von Hand angehängte
Fotos gingen sofort nach Drive, die Rechnung und das Typenschild aus
dem Scan nicht, und es stand nirgends. Jetzt gehen sie nach dem
Speichern hinauf. Der Vermerk "liegt nur auf diesem Gerät" wird vorher
gesetzt und fällt erst weg, wenn die Datei oben ist. Beim allerersten
Gerät wartet der Wechsel zur Übersicht darauf, höchstens acht
Sekunden.

Der grüne Punkt neben der Wolke sagt nur etwas über die Gerätedaten,
nicht über die Belege. Was bei denen fehlt, steht in der Übersicht.
