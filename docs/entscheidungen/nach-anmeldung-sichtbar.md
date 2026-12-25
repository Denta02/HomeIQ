## Nach der Anmeldung sieht man nichts

Gefunden beim Einrichten eines zweiten Geräts am 25.12.2026:
frische Installation, anmelden, der Abgleich läuft durch - und auf
dem Bildschirm steht weiter "Noch kein Gerät erfasst". Erst ein
Neustart der App zeigte, dass alles da ist.

Die Ursache ist dieselbe wie beim Laden über die Rückfrage: Kommt
ein anderer Stand in den Speicher, hält die Oberfläche noch den
alten in der Hand - Haushalt, Liste, Fristen, alles von vorhin.
Dafür gibt es `App.nachUebernahme`, und der Weg über die
Rückfrage ruft es auch.

Der Weg über die Anmeldung rief es nicht. Und ohne Rückfrage ist
gerade der häufigste Fall: Auf dem frischen Gerät steht lokal
nichts, in Drive steht alles - da wird nicht gefragt, sondern
übernommen (siehe abgleichlogik.md). Also genau dann, wenn das
Neuladen am nötigsten ist, fehlte es.

Welcher Stand gilt, sagt `sync.einschalten` in `quelle`, mit
denselben Worten wie bei der Rückfrage. Alles, was nicht erkennbar
von hier stammt, gilt als übernommen: Lieber einmal zu viel neu
laden als einmal zu wenig. Ein Neuladen kostet einen Augenblick,
ein veralteter Bildschirm kostet Vertrauen.

## "Nicht angemeldet" ist kein Fehler

Dieselbe Installation begrüßte ihren Besitzer mit einem roten
Kasten: "Drive beim Start nicht erreichbar: Kein angemeldetes
Konto." Nicht erreichbar klingt nach kaputt. Dabei war nichts
kaputt - es hatte sich nur noch niemand angemeldet, und ein Klick
behebt das.

`sync.js` kann das unterscheiden: Trägt der Fehler
`nichtAngemeldet`, zeigt es die Anmeldezeile statt des roten
Kastens. Der Webadapter setzt das seit jeher. Über die Brücke kam
es nicht an, weil dort nur Text ankommt.

Jetzt gibt es dafür den Grund `anmeldung`, den Android dem Text
voranstellt; der Adapter macht daraus `nichtAngemeldet`.

`berechtigung` bleibt davon getrennt: Da ist jemand angemeldet,
hat aber nicht zugestimmt. Das ist eine andere Lage und braucht
eine andere Antwort.
