## Die Sicherung nimmt die Belege mit

Zuerst stand in der Sicherungsdatei nur der Datenstand. Das war
vertretbar, solange die Belege jedes Loeschen ueberlebten, weil
niemand sie aufraeumte. Seit das Loeschen wirklich loescht
(loeschen-raeumt-auf.md), waere eine Sicherung ohne Belege eine,
nach deren Einspielen die Geraete dastehen und die Rechnungen
fehlen.

Darum eine ZIP-Datei:

    daten.json              der Datenstand
    belege.json             welche Datei zu welchem Dokument gehoert
    belege/Rechnung.pdf     die Dateien, unter ihren eigenen Namen
    liesmich.txt            was das hier ist

### Warum ZIP und nicht alles ins JSON

Base64 in der JSON-Datei waere einfacher zu bauen. Aber aus einem
8-MB-Handbuch werden 11 MB Text, und die Datei laesst sich
ausserhalb von HomeIQ nicht mehr ansehen. Eine Sicherung, in die
man hineinsehen kann, ist mehr wert: Wer eine einzelne Rechnung
sucht, findet sie im Explorer.

### Warum ohne Komprimierung

Fotos und PDFs sind bereits komprimiert; ein zweiter Durchgang
holt nichts heraus und kostet nur Zeit. Nur die JSON-Datei bliebe
groesser als noetig, und die ist der kleinste Teil. Gelesen werden
beide Verfahren - wer seine Sicherung unter Windows neu packt,
soll sie zurueckspielen koennen.

### Warum ein eigener ZIP-Schreiber

Der Rest von HomeIQ kommt ohne Fremdcode aus. Eine Bibliothek fuer
eine Datei waere eine Abhaengigkeit, die bei jedem Update
mitgepflegt werden will. Was fehlt, fehlt bewusst: Zip64 (ab
4 GB), Verschluesselung, Mehrteiligkeit. Nichts davon entsteht bei
einer HomeIQ-Sicherung, und ungenutzter Code altert schlecht.

Geprueft wird gegen fremde Werkzeuge, nicht nur gegen sich selbst:
Im Test steht eine Datei, die Python gepackt hat - komprimiert,
mit Ordnereintrag. Wer nur seine eigenen Dateien zuruechliest,
prueft seinen eigenen Fehler mit.

### Die Zuordnung steht daneben, nicht im Namen

`belege/Rechnung Heizung.pdf` und nicht `belege/dok_1766...pdf`,
damit die Datei im Explorer etwas sagt. Welche Datei zu welchem
Eintrag gehoert, steht in `belege.json`.

Zwei Rechnungen duerfen gleich heissen - im selben Ordner nicht.
Die zweite bekommt eine Zahl, wie es jedes Betriebssystem tut.
Ohne das ueberschriebe die eine die andere, und beim Zuruecklesen
hinge an zwei Geraeten dasselbe Dokument.

Fehlt `belege.json` - weil jemand das Archiv selbst
zusammengestellt hat -, werden die Dateien ueber ihre Namen
zugeordnet, aber nur wo diese eindeutig sind. Lieber ein Beleg zu
wenig als einer am falschen Geraet.

### Reihenfolge beim Einspielen

Erst die Belege, dann der Stand. Andersherum stuende zwischen
beiden Schritten ein Stand, dessen Dateien noch fehlen - und ein
Abgleich, der genau dann liefe, hielte sie fuer geloescht und
wuerde sie aus Drive werfen.

Einer nach dem anderen, nicht alle auf einmal: Zwanzig Fotos
gleichzeitig in die IndexedDB zu schieben laesst auf schwachen
Geraeten den Speicher ueberlaufen, und dann ist keines da.
Scheitert einer, geht es weiter - halb eingespielt und niemand
weiss wie weit, ist der schlechteste aller Zustaende.

### Was eine Wache im Test festhaelt

Zwei Fehler waeren hier lautlos, und beide liegen im Verschluss
von menue.js, wo kein Test hinkommt. Also am Quelltext geprueft:

- Eine ZIP-Datei durch einen Textleser zu schicken macht aus jedem
  Byte ueber 127 ein Fragezeichen. Die Datei ist hin, ohne
  Fehlermeldung. Darum `readAsArrayBuffer` und nicht `readAsText`.
- Die Belege muessen vor dem Stand abgelegt werden (siehe oben).

### Alte Dateien

JSON-Sicherungen von vorher bleiben lesbar. Wer eine von letzter
Woche hat, soll sie einspielen koennen.
