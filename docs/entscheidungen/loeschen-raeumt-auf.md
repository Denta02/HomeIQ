## Löschen räumt die Belege mit ab

`Belege.aufraeumen` gab es von Anfang an, mit dem Kommentar
"Wird ein Gerät gelöscht, verschwinden seine Dokumenteinträge -
die Dateien blieben sonst für immer liegen". Aufgerufen hat es
niemand.

Die Folge war an vier Stellen dieselbe: Der Eintrag verschwand,
die Datei blieb in der IndexedDB liegen - unsichtbar, weil nichts
mehr auf sie zeigt, und unlöschbar, weil es keinen Weg zu ihr
gibt.

Dabei war es ausdrücklich versprochen. Der Abfragedialog sagt
"Damit verschwinden auch alle Fristen, Wartungen und Belege
dazu". Die Datenschutzerklärung sagt bei "Konto löschen" sogar
"Alle Daten auf diesem Gerät entfernen", und Google verlangt
genau das für den Play Store.

In Drive heilt sich das von selbst: Der nächste Abgleich wirft
Dateien ohne Dokumenteintrag in den Papierkorb (`weg` im Plan von
belege-drive.js). Nur lokal passierte nichts.

Die vier Stellen:

- Konto löschen (`App.zuruecksetzen`) - dort `aufraeumen([])`,
  also alles. Erst die Belege, dann der Datenstand: Andersherum
  wäre nach einem Abbruch dazwischen der Stand weg und die
  Dateien da, und ohne Stand weiß niemand mehr, zu wem sie
  gehörten.
- Alle Geräte löschen (Übersicht)
- Einzelnes Gerät löschen (Geräteakte) - abgewartet, bevor die
  Seite wechselt. Ein Seitenwechsel mitten in der Aufräumaktion
  bricht sie ab.
- Haushalt löschen (`App.haushaltLoeschen`)

`App.belegeAufraeumen()` ist dafür die eine Stelle. Sie sammelt
die bekannten Kennungen über `BelegeDrive.dokumenteAus` - über
ALLE Haushalte, nicht nur den gerade gewählten, sonst löscht ein
Aufräumen im einen Haushalt die Belege des anderen.

Die Funktion ist scharf: Eine leere Liste bekannter Kennungen
räumt alles ab. Deshalb läuft sie nur auf einem Datenstand, der
wirklich geladen wurde - nicht bei `zustand.defekt` und nicht,
wenn `objekte` fehlt. Auf einem beschädigten Stand wäre sie
Datenverlust statt Aufräumen. Dass gar kein Gerät mehr da ist,
ist dagegen kein Grund zu zögern: Genau dann soll alles weg.

Schlägt das Aufräumen fehl, scheitert das Löschen trotzdem nicht.
Das Gerät ist weg, und der nächste Löschvorgang räumt nach.

Eine Wache in umgebung.test.js hält fest, dass jede Seite, die
app.js lädt, auch belege-drive.js lädt. Fehlt der Sammler, löscht
die Seite weiter - nur die Dateien blieben liegen, ohne
Fehlermeldung. Das ist genau der Fehler, den dieser Beschluss
behebt, und er käme lautlos zurück.
