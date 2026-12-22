<!-- Eigene Datei statt Anhang an entscheidungen.md: Jeder Zweig,
     der ans Ende derselben Datei schreibt, kollidiert mit jedem
     anderen. Ein Beschluss, eine Datei. -->

## Nach der Uebernahme eines fremden Standes wird neu geladen

Nach "Stand von Drive laden" blieb die Oberflaeche auf dem alten
Stand stehen: In der Meldung stand "Uebernommen", auf dem
Bildschirm das Gegenteil. Die Daten waren im Speicher, aber
Haushalt, Geraeteliste, Fristen und Belege hingen noch an dem,
was beim Zeichnen gelesen worden war.

Neu laden ist hier ehrlicher, als an zwanzig Stellen nachzuziehen
und eine davon zu vergessen. Die Geraeteakte hat genau das
versucht - sie zog ihr eigenes Objekt nach, und alles Uebrige
blieb alt.

Geladen wird nur, wenn tatsaechlich andere Daten hereinkamen, also
bei "fern" und "zusammen". Bei "diesen Stand behalten" aendert
sich nichts; neu zu laden waere dort ein Flackern ohne Grund.

An einer Stelle, weil es drei Wege gibt, die dieselbe Wahl
stellen: der Dialog in der Uebersicht, der in der Geraeteakte und
"Laden" im Menue. Zwei davon haben von Anfang an neu geladen, der
dritte nicht - und genau der ist aufgefallen. App.nachUebernahme()
beantwortet die Frage jetzt fuer alle drei.
