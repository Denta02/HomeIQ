<!-- Eigene Datei statt Anhang an entscheidungen.md: Jeder Zweig,
     der ans Ende derselben Datei schreibt, kollidiert mit jedem
     anderen. Ein Beschluss, eine Datei. -->

## Daten als Datei sichern und zuruecklesen

Wie in VehicleIQs Webfassung. Ein Weg aus der App heraus, der ohne
Google auskommt: Wer kein Konto will, hatte bisher gar keine
Sicherung, und wer eines hat, bekommt eine Kopie, die auch dann
noch da ist, wenn an Drive etwas schiefgeht.

Beim Sichern zuerst der Dateiauswahl-Dialog des Systems
(showSaveFilePicker), wenn der Browser ihn kennt - dann landet die
Datei dort, wo der Mensch sie haben will, und nicht in
"Downloads". Sonst der gewoehnliche Weg ueber einen Verweis. Ein
Abbruch im Dialog ist kein Fehler; alles andere faellt auf den
zweiten Weg zurueck.

Die Belege sind NICHT in der Datei. Fotos, Rechnungen und
Handbuecher liegen in der IndexedDB und in Drive; sie ins JSON zu
schreiben hiesse, eine 40-MB-Textdatei zu erzeugen, die kein
Mensch mehr oeffnet. Die Oberflaeche sagt das beim Sichern, statt
es den Menschen beim Zuruecklesen herausfinden zu lassen.

Geprueft wird vor dem Uebernehmen, nicht danach. Eine Datei, die
man erst einspielt und dann als untauglich erkennt, hat den alten
Stand schon ueberschrieben. Gefragt wird mit Zahlen - "3 Haushalte
mit 12 Geraeten" sagt mehr als "wirklich fortfahren?".

Ersetzen, nicht zusammenfuehren: Wer eine Sicherung einspielt,
will den Stand von damals und keine Mischung aus damals und heute.

Der neue Zeitstempel ist der Kern, und VehicleIQ loest es genauso:
Ohne ihn haelt der Abgleich die Sicherung fuer alt und
ueberschreibt sie beim naechsten Start mit dem, was in Drive
liegt. Darum wird nach dem Einspielen sofort hochgeladen.
