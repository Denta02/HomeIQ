<!-- Eigene Datei statt Anhang an entscheidungen.md: Jeder
     Zweig, der ans Ende derselben Datei schreibt, kollidiert
     mit jedem anderen. Ein Beschluss, eine Datei. -->

## Der Abgleich haengt am Lebenszyklus der Seite

Aus VehicleIQ uebernommen (siehe docs/vehicleiq-vorbild.md, Punkte
1, 2 und 4). Drei Momente, die HomeIQ bisher verschlafen hat:

Beim Verlassen der Seite wird gesichert, und der Abgleich erfaehrt
es. Ein Upload, den der Browser dabei abbricht, wirft genauso wie
ein Verbindungsabbruch - ohne Statuscode. Ob das ein Fehler war,
weiss nur, wer weiss, ob gerade jemand die Seite verlaesst. Ohne
diese Unterscheidung wird der Mensch beim naechsten Start mit einem
roten Kasten empfangen, obwohl nichts kaputt ist.

Beim Wegschalten des Tabs wird gesichert. Auf dem Telefon ist das
oft der letzte Moment, in dem die Seite noch Rechenzeit bekommt.

Kommt die Verbindung zurueck oder kehrt der Mensch zum Tab
zurueck, wird ein offener Stand nachgeholt. Sonst liegt er da, bis
jemand die App neu startet.

nachholen() ohne offenen Vermerk tut nichts. Der Aufruf kommt bei
jedem Tabwechsel und muss gefahrlos sein.

Die Erkennung sitzt unten: drive-web markiert einen Fehler ohne
Statuscode als `netz`. Dort wird benannt, nicht geurteilt - die
Entscheidung, ob das ein Fehler ist, faellt in sync.js, wo bekannt
ist, ob die Seite gerade verlassen wird.
