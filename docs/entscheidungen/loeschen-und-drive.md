## Eine Löschung hält nur, wenn sie Drive erreicht

Beim Abgleich werden beide Seiten zusammengeführt, und ein Gerät,
das nur noch in Drive steht, bleibt dabei erhalten
(`zusammenfuehren` in speicher.js nimmt beide Listen auf). Einen
Vermerk "das war Absicht" gibt es nicht. Wer also löscht, während
die Löschung Drive nicht erreicht, bekommt sie beim nächsten
Abgleich zurück.

Gefragt wird dabei nicht immer, und das ist der Teil, der
überrascht:

| Lage | Was passiert | Dialog? |
|---|---|---|
| Seitenstart, Abgleich an | immer zusammengeführt | nein |
| Einschalten, beide Seiten haben Geräte und unterscheiden sich | Auswahl | **ja** |
| Einschalten, hier kein Gerät, in Drive welche | Drive gewinnt | nein |
| Einschalten, in Drive kein Gerät, hier welche | lokal gewinnt | nein |

Die dritte Zeile ist genau der Fall nach "Alle Geräte löschen".
Dass dort nicht gefragt wird, ist Absicht und hat einen Preis
gehabt: Die Frage mit der leeren Seite als Wahl kostete am
21.12.2026 sieben erfasste Geräte (siehe abgleichlogik.md). Die
Regel bleibt richtig. Also muss die Warnung VOR das Löschen, nicht
die Frage danach.

### Der Hinweis

`App.loeschHindernis()` sagt, ob die Löschung ankommt:
`'abgeschaltet'`, `'anmeldung'`, `'fehler'` oder `null`. Er steht
in der Abfrage, vor dem Ja-Knopf - wer es hinterher erfährt, hat
schon geklickt und kann es nicht zurücknehmen.

Wer nie verbunden war, bekommt keinen Hinweis: Dort liegt nichts,
was zurückkommen könnte, und eine Warnung über Drive wäre nur
Lärm. Bei `wartet` und `laeuft` auch nicht - dann ist der Weg nach
Drive gerade offen.

Eigene Klasse `loeschwarnung`, nicht `warnung` oder `wegwarnung`:
Beide gibt es in der Geräteakte schon, mit anderer Bedeutung. Das
Rot dort steht für das, was beim Löschen verschwindet. Hier
verschwindet nichts - hier bleibt etwas, und zwar in Drive.

### Konto löschen trennt das Gerät

Dasselbe traf "Konto löschen", nur schlimmer: Der Datenstand war
weg, der Schalter stand aber weiter auf "an" und das Konto war
noch hinterlegt. Beim Neuladen ist der lokale Stand leer, also
gewinnt Drive ohne Rückfrage - der Mensch löscht und sieht
Sekunden später alles wieder. Die Datenschutzerklärung verspricht
dort "Alle Daten auf diesem Gerät entfernen", und Google verlangt
das für den Play Store.

Darum schaltet `zuruecksetzen()` zuerst den Abgleich ab und meldet
das Gerät von Drive ab, und löscht erst dann. In dieser
Reihenfolge, weil ein Abbruch dazwischen sonst genau den
schlechten Zustand hinterlässt: gelöscht und trotzdem verbunden.
Abgeschaltet und nicht gelöscht ist der harmlosere Halbzustand.

Scheitert das Trennen, wird trotzdem gelöscht. Ein Gerät, auf dem
die Daten bleiben, weil das Abmelden hakte, wäre das schlechtere
Ergebnis.

Was in Drive liegt, bleibt liegen. Das ist kein Versehen: Dort
löscht die Konto-Löschen-Seite, und genau so steht es in der
Datenschutzerklärung.
