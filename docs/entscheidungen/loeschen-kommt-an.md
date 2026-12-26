## Eine Vereinigung kann nichts löschen

Am 26.12.2026 um 18:43 wurde in der Webfassung der Haushalt "Test"
gelöscht. Um 18:44 glich das Telefon ab, meldete "fern führend" -
und zeigte "Test" weiter an. Der Abgleich hatte die richtige Seite
gewählt und trotzdem das Falsche getan.

`zusammenfuehren` vereinigt Haushalte und Geräte nach Kennung. Für
zwei Geräte, die unabhängig gearbeitet haben, ist das genau
richtig: Niemand verliert etwas. Für den gewöhnlichen Fall - nur
eine Seite hat gearbeitet - ist es falsch, denn eine Vereinigung
kennt kein Löschen. Was drüben entfernt wurde, kommt von hier
zurück, und zwar jedes Mal wieder.

Das ist nicht "der neue Stand kommt nicht an". Es ist schlimmer:
Der neue Stand kommt an, und das Alte bleibt trotzdem.

### Die Regel

Hat dieses Gerät nichts Eigenes offen (`vermerk.offen` ist falsch)
und ist Drive neuer, wird der Stand aus Drive **ganz** übernommen
statt zusammengeführt. Der lokale Stand ist dann nichts weiter als
eine ältere Abschrift von Drive, und eine ältere Abschrift hat
nichts zu verteidigen.

Nur in diese Richtung. Umgekehrt - lokal neuer, nichts offen -
bleibt es bei der Vereinigung: Dass die Uhr hier vorgeht, heißt
nicht, dass Drive nichts zu sagen hätte. Und wer etwas Offenes hat,
behält es ohnehin; dann kommt notfalls ein gelöschter Haushalt
zurück, aber niemandes Arbeit geht verloren. Von den beiden Fehlern
ist das der kleinere.

So hält es VehicleIQ auch, nur radikaler: Dort gewinnt immer eine
ganze Datei. Das geht dort, weil ein Fahrzeughalter eine Liste
pflegt. Haushalte werden auf zwei Geräten gepflegt - deshalb bleibt
die Zusammenführung für den Fall, für den sie gedacht war.

## Buchhaltung stellt die Uhr nicht vor

Dazu kam der Grund, warum dort überhaupt "lokal führend" stand,
obwohl eine Stunde zuvor in der Webfassung gearbeitet worden war.

Der Belegabgleich trägt Drive-Kennungen in den Datensatz ein. Das
ist eine Änderung an der Datei, aber keine am Inhalt - und setzte
trotzdem `geaendert` auf jetzt. Ein Telefon sah damit nach jedem
Start neuer aus als jedes andere Gerät, ohne dass irgendjemand
etwas getan hätte.

`aenderung(daten, { zeitBehalten: true })` lässt die Uhr stehen.
Ein Gerät, das nur nachträgt, gewinnt nicht. Und ein Platzhalter
bleibt dabei einer: Wer Kennungen nachträgt, hat noch keinen
Haushalt angelegt.
