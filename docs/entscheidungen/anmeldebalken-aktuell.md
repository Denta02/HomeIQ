## Ein Hinweis, der nicht verschwindet, ist eine Falschaussage

Auf der Übersicht steht ein Balken, wenn der Abgleich eingeschaltet
ist, die Anmeldung aber fehlt: "Der Abgleich ist eingeschaltet,
aber die Anmeldung als … ist abgelaufen." Richtig und nützlich -
bis die Anmeldung wieder da ist.

Die Webfassung meldet sich beim Start still neu an. Danach wurde
der Drive-Knopf im Kopf nachgezogen, der Balken blieb stehen. Wer
sich gerade angemeldet hat und liest, seine Anmeldung sei
abgelaufen, glaubt eher dem Satz als dem grünen Punkt daneben - und
meldet sich noch einmal an.

Der Grund war eine bewusste Entscheidung an anderer Stelle: Der
Horcher auf den Drive-Zustand zeichnet die Seite **nicht** neu,
weil beim Tippen im Suchfeld die Schreibmarke verloren ginge. Er
tauscht gezielt einzelne Stücke aus - bisher den Knopf im Kopf und
das Drive-Fenster. Der Balken war keines davon, obwohl er dasselbe
sagt wie der Knopf, nur in Worten.

Jetzt steht er in einer festen Hülle und wird genauso nachgezogen,
und nur dann, wenn sich sein Inhalt wirklich geändert hat.

### Was dabei noch zum Vorschein kam

`driveVerdrahten()` hängt die Horcher an die Knöpfe. Gegen doppeltes
Verdrahten war nur der erste Knopf geschützt - über ein Merkmal am
Knoten selbst. Für die übrigen ging es gut, solange nur das
Drive-Fenster neu gezeichnet wurde: Dessen Knöpfe sind jedes Mal
neue Knoten, und ein neuer Knoten hat keinen alten Horcher.

Der Umlegschalter im Kopf ist das nicht. Dort wäre jeder weitere
Aufruf ein zweiter Horcher gewesen: ein Klick, zwei Umlegungen, und
der Abgleich stünde wieder da, wo er war. Aufgefallen ist es nur,
weil der Balken mich zwang, `driveVerdrahten()` ein weiteres Mal
aufzurufen. Der Schutz gilt jetzt für alle vier.

### Was hier nicht geprüft ist

`seite-uebersicht.js` und `seite-geraeteakte.js` haben keinen
Testaufbau - sie brauchen ein Dokument, und das Projekt hat
bewusst keine Fremdbibliotheken. Diese Änderung ist durch Lesen
geprüft, nicht durch einen Testlauf.
