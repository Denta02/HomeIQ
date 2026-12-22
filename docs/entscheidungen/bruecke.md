<!-- Eigene Datei statt Anhang an entscheidungen.md: Jeder
     Zweig, der ans Ende derselben Datei schreibt, kollidiert
     mit jedem anderen. Ein Beschluss, eine Datei. -->

## Brueckenvertrag erweitert, Plattformfrage an einer Stelle

Punkte 8 und 9 aus docs/vehicleiq-vorbild.md.

Der Vertrag kannte fuenf Methoden; VehicleIQs Bruecke hat rund
zwanzig. Ergaenzt sind die, die der Abgleich braucht:
driveJetztSichern, driveAngemeldetAls, driveTokenHolen und die vier
fuer Belege. Alles davon darf fehlen - `kann(name)` fragt die
Bruecke, statt zu raten, und eine aeltere App auf demselben Server
scheitert nicht an einem Knopf, den sie nicht bedienen kann.

driveTokenHolen ist der Schluessel fuer die KI-Anfragen. VehicleIQ
holt ihn nativ mit GoogleAuthUtil.getToken und schreibt ihn per
evaluateJavascript in den sessionStorage der WebView. Drei Dinge
sind dabei wesentlich und stehen im Vertrag: im Hintergrundfaden
holen, weil getToken blockiert; auf jedem Ausgang zurueckmelden,
auch im Fehlerfall; und den Wert maskieren.

Dazu die Warnung an derselben Stelle: GoogleAuthUtil liefert ein
Token der Android-Client-ID. Wer `aud` gegen eine einzige Kennung
prueft, sperrt Android aus.

**Die Plattformfrage** beantwortet jetzt App.plattform() - einmal,
mit benannten Eigenschaften statt verstreuter Vergleiche auf
driveArt. VehicleIQ fragt in jeder Drive-Funktion neu
(`if (window.AndroidDrive) return;`); das ist verlaesslich, aber
man muss daran denken, und beim Belegabgleich hatte HomeIQ es nur
zufaellig richtig.

Die Regel dahinter gilt unveraendert: Im WebView besitzt die
native Seite den Abgleich. Zwei Seiten, die beide synchronisieren,
ueberschreiben sich gegenseitig.
