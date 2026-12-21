# Getroffene Entscheidungen

Kurz notiert, damit später nachvollziehbar ist, warum etwas so ist.

## Daten

**Datum als String, nie als Date-Objekt.** `new Date("2026-03-01")` wird
als UTC gelesen und kann in westlichen Zeitzonen als 28.02. zurückkommen.
Monats- und Jahresarithmetik läuft deshalb rein ganzzahlig.

**Monatsklammerung auf den Monatsletzten.** 31.01. plus ein Monat ergibt
den 28.02. Das deckt sich mit § 188 Abs. 3 BGB.

**Geld in Cent, Mengen in Hundertsteln.** Keine Fließkommafehler in Summen.

**Berechnetes wird nicht gespeichert.** Fälligkeiten und Fristenden werden
bei jeder Anzeige neu gerechnet. Gespeicherte Werte laufen beim Abgleich
zwischen Geräten auseinander.

## Fristen

**Ansprüche sind eine Liste, kein Feld.** Nach einer Reparatur laufen
mehrere Ansprüche parallel, mit verschiedenen Fristen und verschiedenen
Ansprechpartnern.

**Jeder Herleitungsschritt trägt einen stabilen `key`.** Die Oberfläche
hängt Erklärtexte daran. Formulierungen dürfen sich ändern, Schlüssel nicht.

**`intervallBasis`:** `erledigung` zählt ab der letzten Erledigung,
`plan` hält ein festes Raster ab dem Ankerdatum. Ohne diese Unterscheidung
wandert eine jährliche Pflichtprüfung mit jeder Verspätung weiter nach hinten.

## Recht

**Geltungsbereich gehört an jeden Katalogeintrag.** Die zweijährliche
Feuerlöscherprüfung ist eine Arbeitsstättenregel, im Privathaushalt keine
Pflicht. § 60b GEG gilt erst ab sechs Einheiten. Ein Katalog ohne diese
Unterscheidung erzeugt erfundene Pflichten.

**`geprueft: false` bleibt sichtbar.** Nicht verifizierte Angaben werden
angezeigt, aber als vorläufig gekennzeichnet.

**Beim Anlegen zählt die Kaufart, nicht der Status.** Ein Gerät, das man
erfasst, ist immer "in Benutzung" – die Statusauswahl wäre dort eine
Pflichtentscheidung ohne Entscheidung. Stattdessen wird gefragt, ob neu
oder gebraucht gekauft wurde: daraus entsteht der erste Anspruch mit 24
oder 12 Monaten, beim Privatkauf gar keiner. Die Verkürzung bei
Gebrauchtware ist an eine ausdrückliche Vereinbarung geknüpft, deshalb
steht sie als Vorschlag mit sichtbarem Vorbehalt da, nicht als Regel.

**Das Modell steht nur an einer Stelle.** Es war sowohl ein eigenes Feld
als auch eine Nummernart im Standardschema. Entfernt wurde die
Nummernart, nicht das Feld – sonst hätten Geräte von Herstellern mit
eigenem Schema (Bosch: E-Nr., FD, Z-Nr.) gar kein Modellfeld mehr.

## Sicherheit

**Die Selbsthilfe-Sperre steht im Code, nicht im Prompt.** Prompts lassen
sich umformulieren, eine Fallunterscheidung nicht. Gas, feste Elektrik,
Kältemittel und Druckbehälter sind gesperrt.

**Notfallstichworte schlagen die Kategorie.** Bewusst grob: ein Fehlalarm
ist harmlos, ein übersehener Gasaustritt nicht.

## Gestaltung

**Dunkle Oberfläche mit Ebenen statt Schatten.** Grund, Karte, erhoben –
jede Fläche eine Stufe heller. Auf dunklem Untergrund ist ein Schatten
unsichtbar, Helligkeit übernimmt seine Aufgabe.

**Ein Akzent, Bernstein.** Rot, Gelb und Grün sind keine Akzente,
sondern Zustände, und werden ausschließlich dafür benutzt.

**Jede Frist bekommt einen Balken.** "Noch 13 Monate" sagt für sich
genommen nicht, ob das viel oder wenig ist. Der Balken zeigt den
verbrauchten Anteil der Laufzeit. Dafür liefert `objekt.js` zu jedem
Eintrag das Startdatum mit.

**Abgelaufen ist nicht überfällig.** Eine überfällige Wartung ist eine
Aufgabe, die man erledigen kann. Eine abgelaufene Gewährleistung ist
nur vorbei. Beides in einen Topf zu werfen erzeugte bei acht Geräten
die Zahl "6 überfällig", von denen vier nichts verlangten. Die Bilanz
zählt jetzt getrennt: zu erledigen, demnächst, abgelaufen.

**Zahlen in Tabellenziffern, rechtsbündig.** Das Auge vergleicht
Spalten, nicht Sätze.

**Farben und Abstände stehen in `public/css/homeiq.css`**, nicht
zweimal in den Seiten. Vorher hatte jede Seite ihre eigenen Werte und
sie liefen bei jeder Änderung weiter auseinander.

## Prüfen

**Die Gestaltung wird mitgeprüft, nicht nur das Verhalten.**
`test/gestaltung.test.js` misst jede Schriftfarbe gegen jede Fläche
nach WCAG, verbietet Transparenz auf Text, findet Klassennamen, die in
der gemeinsamen Datei und in einer Seite doppelt vergeben sind,
erkennt undefinierte Variablen und begrenzt fest eingetragene
Farbwerte. Anlass waren zwei Fehler, die kein Verhaltenstest finden
konnte: eine Schriftfarbe, die beim Wechsel auf Dunkel zu einem
dunklen Wert umgebogen wurde, und eine Klasse, die in beiden Dateien
existierte und einen Knopf verschoben hat.

**Die Oberfläche wird mit echten Klicks getestet**, nicht nur anhand
des erzeugten HTML. Ein Knopf, der seinen Zustand setzt, aber nirgends
gezeichnet wird, sieht in einer reinen HTML-Prüfung richtig aus und tut
trotzdem nichts – genau so war das Plus beim Handbuch kaputt.

**Die DOM-Attrappe liefert `null` für Elemente, die es nicht gibt.**
Eine Attrappe, die für jede Kennung ein Element erfindet, täuscht
Vertrauen vor: ein ungeprüfter Zugriff auf ein fehlendes Feld fällt
dort nie auf, im Browser dagegen sofort.

## Speichern

**Lokal zuerst, Drive danach.** localStorage kann nicht am Netz scheitern.
Der lokale Stand darf nie hinter Drive liegen.

**Offener Vermerk überlebt den Neustart.** Sonst überschreibt ein älterer
Drive-Stand beim nächsten Start die lokalen Änderungen.

**Löschen braucht `geloescht: true`.** Ein entfernter Eintrag und ein auf
dem anderen Gerät neu angelegter sind für den Abgleich nicht unterscheidbar.

**Beschädigte Daten werden beiseitegelegt, nicht überschrieben.**

**Die Speicher-Schnittstelle arbeitet mit Promises**, obwohl localStorage
synchron ist. Belege und Typenschildfotos werden in IndexedDB landen, und
das geht nur asynchron. Die Schnittstelle nimmt den Wechsel vorweg, damit
er später nur `speicher.js` betrifft und nicht jeden Aufrufer.

**Zugriffe auf denselben Schlüssel laufen nacheinander.** Zwei rasch
aufeinanderfolgende Änderungen könnten sich sonst überholen.

**Geplant wird der Drive-Upload, bevor auf das lokale Schreiben gewartet
wird.** Sonst hinge die Bündelung an einer Mikrotask-Reihenfolge. Die Regel
„lokal führt" bleibt gewahrt, weil der lokale Schreibvorgang bereits
angestoßen ist.

**Binärdaten gehören nie in das synchronisierte JSON.** Sonst lädt jede
Änderung an einer Wartungsaufgabe sämtliche Belege erneut nach Drive.
Vorgesehen sind zwei getrennte Speicher: Metadaten als ein Dokument,
Dokumente einzeln in IndexedDB, verknüpft über `id` und `driveFileId`.

**Der Abgleich lässt sich abschalten**, der Schalter wird lokal gemerkt
und nicht nach Drive übertragen. Beim Wiedereinschalten wird NICHT
automatisch zusammengeführt: während der Pause können beide Seiten
auseinandergelaufen sein, und welche gelten soll, kann nur der Mensch
entscheiden. Angeboten werden drei Wege – lokal behalten, Drive
übernehmen, zusammenführen. Der dritte ist nicht verlangt, aber meist
der richtige: wer auf dem Telefon eine Lieferung und am Rechner eine
Wartung eingetragen hat, verliert sonst eines von beidem.

**Der überschriebene Stand wird gesichert** und lässt sich zurückholen,
und das Zurückholen ist selbst umkehrbar. Aus VehicleIQ übernommen: eine
Entscheidung zwischen zwei Ständen trifft man selten in voller Kenntnis,
und ohne Rückholmöglichkeit ist ein Fehlgriff endgültig.

**Android bleibt ein schlanker Transport**, die Abgleichslogik liegt
einmal in `sync.js`. VehicleIQ macht es umgekehrt: dort besitzt Kotlin
den Abgleich und das Web-JS tritt zurück. Der Preis unserer Variante
ist, dass ohne laufenden WebView nicht synchronisiert wird. Der Gewinn:
eine Implementierung, eine Testbasis, identisches Verhalten auf beiden
Seiten.

**Der Stand liegt zusätzlich in `appProperties` der Drive-Datei**, nicht
nur im Inhalt. Aus VehicleIQ übernommen: so lässt sich vergleichen, ohne
die Datei herunterzuladen.

## Drive

**Scope `drive.appdata` oder `drive.file`**, beide von Google als
"Recommended, Non-sensitive" eingestuft: keine Verifizierung, kein
CASA-Assessment. `appdata` ist versteckt und app-eigen, wird aber gelöscht,
wenn der Nutzer die App aus seinem Drive entfernt. `drive.file` bleibt
sichtbar und damit als Sicherung robuster. Noch offen.

## Schale: Marke, Sprache, Menü

**Das Logo steht im Markup, nicht als Bild.** Das Zeichen wird von
`Menue.zeichenSvg()` als Inline-SVG erzeugt und erbt mit `currentColor`
die Schriftfarbe, die Balken kommen aus `var(--akzent)`. Ein `<img>`
hätte zwei Nachteile: es kennt die Designvariablen nicht, und es ist
beim ersten Zeichnen noch nicht da. `public/img/logo.svg` existiert
trotzdem – als Symbol für den Reiter und als Vorlage.

**Die Marke heißt im CSS `.logo`, nicht `.marke`.** In `geraeteakte.html`
bedeutet `.marke` seit jeher das Schildchen an einem Beleg
("Kaufbeleg", "Handbuch"). Zwei Bedeutungen unter einem Namen waren
schon einmal die Ursache eines falsch sitzenden Knopfes; der
Gestaltungstest findet solche Doppelungen jetzt selbst.

**Sichere Ränder: oben am Body, unten am Inhalt.** `env(safe-area-inset-*)`
wirkt nur mit `viewport-fit=cover` im Kopf der Seite – das prüft der
Gestaltungstest für jede Seite. Der untere Abstand steht bewusst in
`.huelle` und nicht im Body: als Body-Polsterung entsteht unter der
Seite ein Streifen, der beim Überscrollen aufblitzt.

**Sprache: ein Wörterbuch, Deutsch als Rückfall.** Fehlt ein englischer
Text, erscheint der deutsche; fehlt der Schlüssel ganz, erscheint der
Schlüssel. Sichtbar falsch ist besser als unsichtbar leer. Der Test
hält beide Wörterbücher deckungsgleich und vergleicht auch die
Platzhalter – ein `{n}`, das nur auf einer Seite steht, wäre ein Satz
mit fehlender Zahl.

**Datum und Zahlen hängen an der Sprache, nicht an der Zeitzone.**
Deutsch 01.03.2027 und 2 237, englisch 2027-03-01 und 2,237. Das
amerikanische 03/01/2027 wäre für die eine Hälfte der Leser der erste
März und für die andere der dritte Januar.

**Das Menü entscheidet in Daten, nicht im Markup.** `gruppen(lage, t)`
ist eine reine Funktion und liefert die Einträge als Liste; erst
`markup()` macht HTML daraus. Dadurch lässt sich prüfen, dass
"Abmelden" nicht erscheint, wenn niemand angemeldet ist, ohne eine
Seite zu bauen.

**Was noch nicht funktioniert, ist nicht anklickbar.** Designauswahl und
Werbeeinstellungen stehen als `folgt` im Menü, grau und ohne
`data-menue`. Ein Menüpunkt, der nichts tut, ist schlimmer als keiner.

**Ein Klick im Menü schließt es zuerst und handelt dann.** Sonst bleibt
die Rückmeldung hinter dem Fenster liegen, und bei der Anmeldung
schiebt sich Googles Dialog dahinter.

**"Laden" nimmt den Weg über `einschalten()` und `entscheidung('fern')`.**
Damit legt `sync.js` vorher eine Sicherung des lokalen Standes an.
Ein eigener, direkter Download hätte diese Sicherung umgangen – und
ein Fehlgriff auf "Laden" wäre endgültig.

**`anmelden(erzwingeAuswahl)` setzt `prompt: 'select_account'`.** Ohne
das führt "Konto wechseln" wortlos zurück auf dasselbe Konto. Das alte
Token wird vorher verworfen, damit ein Abbruch nicht so aussieht, als
sei das alte Konto neu angemeldet.

**Die PNG-Symbole werden erzeugt, aber eingecheckt.** `tools/symbole-bauen.js`
baut sie aus denselben Pfaden, aus denen auch das Menü das Zeichen
zeichnet. Das Werkzeug braucht Playwright – deshalb liegen die fertigen
Dateien im Projekt: der Build auf Cloud Run soll keinen Browser
installieren müssen, und ein fehlendes Symbol darf kein Ausrollen
verhindern.

**Das Zeichen steht an vier Stellen und wird verglichen.** `logo.svg`,
`app-icon.svg`, `Menue.zeichenSvg()` und das Werkzeug. Der
Gestaltungstest liest aus allen vieren die Pfaddaten und fordert, dass
sie gleich sind. Sonst zeigt die App irgendwann ein anderes Haus als
der Startbildschirm, und niemand merkt, welches das richtige war.

**Das maskierbare Symbol sitzt kleiner im Feld.** Android beschneidet
Adaptive Icons bis zum Kreis; nur die inneren 66 % sind sicher. Darum
füllt das Zeichen dort 52 % statt 78 %, der Grund läuft randlos bis zur
Kante und es gibt keinen Eckradius – den setzt das System selbst.

## Mehrere Haushalte

**Oben steht jetzt ein Bestand, kein Haushalt.** Gespeichert und
abgeglichen wird `{ schemaVersion: 2, geaendert, objekte: [ Haushalt, … ] }`.
Vorher stand der Haushalt selbst oben. Die Migration 1 → 2 wickelt den
alten Stand in eine Liste mit einem Eintrag.

**Die Migration prüft erst, ob überhaupt ein Haushalt vorliegt.** Sie
läuft über jeden geladenen Schlüssel, auch über die Einstellungen –
ohne diese Prüfung bekämen die eine `objekte`-Liste verpasst.

**`App.zustand.objekt` zeigt weiter auf einen einzelnen Haushalt**, als
Verweis in die Liste. Beide Seiten ändern unverändert `objekt.geraete`;
nur die Kopfzeile und das Menü wissen, dass es mehrere gibt. Ohne
diesen Verweis hätten rund dreitausend Zeilen Geräteakte angefasst
werden müssen.

**Welcher Haushalt offen ist, gehört in die Einstellungen, nicht in den
Abgleich.** Auf dem Telefon im Keller ist ein anderer gemeint als am
Rechner im Büro. Steht dort eine Kennung, die es nicht mehr gibt, gilt
der erste Haushalt – eine veraltete Einstellung darf die App nicht leer
starten lassen.

**Das Zusammenführen hat jetzt zwei Ebenen.** Haushalte werden über
ihre `id` einander zugeordnet und einzeln zusammengeführt, innerhalb
eines Haushalts gewinnt je Gerät der neuere Zeitstempel. Zuordnung über
die Position in der Liste hätte einen neuen Haushalt vom Telefon den
vom Rechner verdrängen lassen. Konflikte tragen seitdem `haushaltId`
und `haushaltName` – sonst stünde bei acht Geräten in drei Haushalten
nur "ersetzt".

**`App.speichern()` stempelt erst den Haushalt, dann den Bestand.** Ohne
den eigenen Zeitstempel je Haushalt könnte der Abgleich nicht
entscheiden, welcher von zwei Ständen desselben Haushalts neuer ist.

**Ein Geräteverweis sucht in allen Haushalten.** `geraeteakte.html?g=…`
wechselt den Haushalt, wenn das Gerät woanders liegt, statt wortlos das
erste Gerät des falschen zu zeigen.

**Der letzte Haushalt lässt sich löschen, aber es bleibt einer.** Eine
App ganz ohne Haushalt hätte keinen Ort für das erste Gerät. Im Blatt
erscheint "Diesen Haushalt löschen" deshalb erst ab zwei.

**Das Plus sitzt neben dem Namen, nicht in der Knopfreihe.** Es gehört
zum Haushalt. Sichtbar sind 26 px; ein unsichtbares `::after` macht
daraus ein Ziel von 38 px, ohne den Kopf auseinanderzuziehen.

## Rechnungen lesen

**Der Schlüssel fehlt, weil es keinen gibt.** Auf Cloud Run holt der
Dienst sein Zugriffstoken beim Metadatenserver und spricht als sein
eigenes Dienstkonto mit Vertex. Dadurch braucht `server.js` keine
einzige Abhängigkeit – das Projekt bleibt ohne Build-Schritt – und es
existiert kein Geheimnis, das irgendwo liegen und auslaufen könnte.
VehicleIQ nimmt `google-auth-library`; hier genügt ein HTTP-Aufruf.

**Die Vorgaberegion ist `eu`, nicht `europe-west1`.** Die
flash-lite-Modelle werden nur global und in den Multiregionen
`us`/`eu` ausgeliefert. Eine Einzelregion als Vorgabe führt zu
`Vertex HTTP 404: Publisher model not found` – was aussieht wie ein
falscher Modellname oder eine fehlende Berechtigung, aber keines von
beidem ist. `eu` hält die Verarbeitung dabei in der EU, was zur
Datenschutzseite passt.

**Das Modell rechnet nicht.** Es gibt zurück, was auf der Rechnung
steht – "1.899,00 €", "15.08.2026" –, und `belegleser.js` rechnet
daraus Cent und ISO-Datum. Ein Modell, das selbst `189900` bilden
soll, verrechnet sich irgendwann um eine Null, und das fällt niemandem
auf. Umgekehrt ist ein Parser prüfbar: 48 der Tests tun nichts
anderes.

**Zweideutiges bleibt leer.** `1,9` könnte 1,90 oder 19 sein,
`08/15/2026` ist je nach Land der 15. August oder der 8. Mai. Beides
wird verweigert und als unsicher gemeldet, statt geraten. Ein falsches
Kaufdatum verschiebt jede Frist am Gerät.

**Bei mehreren Geräten auf einer Rechnung wird gefragt.** Der teuerste
Posten ist nicht zwangsläufig der gemeinte. Die Auswahl steht über dem
Formular und baut es bei jedem Wechsel neu auf.

**Die Datei wird vor dem Lesen abgelegt.** Scheitert das Modell, ist
der Beleg trotzdem da – von beidem ist er das Wertvollere.

**Nichts wird gespeichert, bevor der Mensch speichert.** Das Ergebnis
füllt das Formular, mehr nicht. Darüber steht, was übernommen wurde,
was nicht gefunden wurde und was nachzusehen ist.

**Der Knopf erscheint nur, wenn der Server es kann.** Die Seite fragt
beim Start `/api/faehigkeiten`. Ein Knopf, der nur eine Fehlermeldung
bringt, gehört nicht auf die Seite.

**Der Endpunkt nimmt nur data:-URLs.** Eine freie Adresse im Bildfeld
wäre ein Weg, diesen Server beliebige Seiten abrufen zu lassen –
einschließlich des Metadatenservers, der die Zugriffstoken ausgibt.

## Globale Namen

**Jedes Modul trägt seinen Modulnamen in der Fabrik.** Im Browser
liegen alle Skripte im selben globalen Raum; zwei Dateien mit
derselben Bezeichnung auf oberster Ebene überschreiben einander
lautlos, zuletzt geladen gewinnt. Unter Node passiert das nicht, weil
jede Datei ihren eigenen Bereich hat – deshalb konnte kein Test es
sehen.

Gefunden wurde es beim Einbau des Rechnungsscans: `belegleser.js` und
`selbsthilfe.js` hatten beide ein `KATEGORIEN`, und das Lesen brach
mit "KATEGORIEN.join is not a function" ab. Die Suche danach förderte
einen zweiten, schlimmeren Fall zutage: `belege.js` und `speicher.js`
hatten beide ein `speicherImRam`, und beide riefen es zur Laufzeit
auf. Fällt IndexedDB aus, hätte der Belegspeicher die Ausweichlösung
aus `speicher.js` bekommen – mit einer völlig anderen Schnittstelle,
also genau dann kaputt, wenn die Ausweichlösung hätte retten sollen.

`test/umgebung.test.js` prüft das jetzt mechanisch, zusammen mit
allem anderen, was nur im Browser schiefgehen kann.

**Die Anmeldung fragt `openid email` mit ab.** Mit `drive.file` allein
nennt Google beim Prüfen eines Tokens keine Adresse – eine
Anmeldepflicht am KI-Endpunkt wäre damit nicht umsetzbar. Geprüft
wird nach dem Dialog trotzdem nur `drive.file`: das ist das Recht mit
eigenem Häkchen, das sich abwählen lässt. Würde gegen den ganzen
Scope-String geprüft, schlüge die Anmeldung fehl, obwohl Drive
erlaubt wurde.

**Die Anmeldepflicht wird vorher gesagt, nicht hinterher.** Verlangt
der Server ein Konto, steht an der Stelle des Scan-Knopfes der
Anmeldeknopf – niemand soll erst eine Rechnung fotografieren und dann
erfahren, dass es so nicht geht.

## Eingaben absichern

**Maskiert wird beim Anzeigen, nicht beim Speichern.** Die Daten
kommen aus mehreren Richtungen: getippt, aus einer Rechnung gelesen,
über den Drive-Abgleich von einem anderen Gerät. Wer am Eingang
säubert, sichert nur einen Eingang. Deshalb geht alles, was in die
Seite geschrieben wird, durch `esc()`, und die Daten bleiben
unverändert, wie sie sind.

**`esc()` kennt das Schema einer Adresse nicht.** Es maskiert spitze
Klammern und Anführungszeichen – `javascript:…` übersteht es
unbeschadet und wird zu einem Link, der beim Klick Code ausführt.
Genau dieser Fall lag vor: `adresseOrdnen()` wies ihn beim direkten
Bearbeiten ab, aber das große Geräteformular schrieb das Feld
ungeprüft weg, und angezeigt wurde es ohnehin roh. Jetzt prüft
`sichereAdresse()` unmittelbar vor dem Anzeigen, und das Formular
prüft wie der Direkteintrag. Steht dort etwas anderes als http(s),
erscheint der Wert als Text statt als Link – verschweigen wäre
schlechter, dann wunderte man sich, wo der Verweis hin ist.

**Das Modell darf nur Text liefern, keine Entscheidungen.** Kategorie
und Kaufart kommen aus einer festen Liste; was nicht darin steht,
wird verworfen. Preise und Daten rechnet `belegleser.js`, nicht das
Modell. Eine Rechnung, in die jemand Anweisungen für das Modell
hineingeschrieben hat, kann damit höchstens erreichen, dass in einem
Textfeld etwas Falsches steht – und das sieht man, bevor man
speichert.

**Der Preis wird abgelehnt, wenn nicht nur eine Zahl dasteht.** Alle
anderen Zeichen wegzuwerfen war bequem und falsch: aus
"ca. 1.899,00 EUR (UVP 2.199,00)" wurde ein Betrag von
1.899.002.199,00 €, und aus einer Zeile mit eingeschmuggeltem Text
irgendeine Zahl. Beides sah im Formular aus wie ein gelesener Preis.

**Felder aus der Antwort sind auf 300 Zeichen begrenzt**, Positionen
auf 40, Nummern auf 12. Kein Angriff auf die Seite, aber sonst füllt
eine entgleiste Antwort den lokalen Speicher.

**Auf dem Server gibt es keine Shell.** Kein `child_process`, kein
`eval`, kein `new Function`; die Antwort des Modells wird mit
`JSON.parse` gelesen. Es gibt keinen Weg von einer Eingabe zu einem
Kommando, weil es keine Stelle gibt, die Kommandos ausführt.

**`test/maskierung.test.js` zeichnet beide Seiten mit Angriffszeichen
in jedem Feld** und sieht das Ergebnis an. Geprüft wird, was
herauskommt, nicht wie es geschrieben wurde. Dazu eine Gegenprobe,
dass überhaupt gezeichnet wurde: ohne sie hätte eine Fehlerseite den
Test bestanden, denn in ihr steht keine Nutzlast.

## Zweite Verteidigungslinie: Content-Security-Policy

**Der Code jeder Seite liegt in einer eigenen Datei.** Er stand
früher als `<script>` im HTML. Ausgelagert ist er, weil
`script-src 'self'` sonst nicht ginge: mit `'unsafe-inline'` liefe
eingeschleustes `<script>` genauso wie der eigene Code, und die
ganze Zeile wäre Zierde. Das ging ohne Umbau, weil die Seiten keine
Inline-Eventhandler benutzen – `onclick=` kommt in keinem der
Markup-Strings vor, alles läuft über `addEventListener`.

**Gemessen, nicht angenommen.** Mit Policy: eingeschleustes
Inline-Script läuft nicht, ein `onerror`-Handler läuft nicht, der
Browser meldet vier Blockaden. Ohne Policy – auf einer Kopie
geprüft – laufen beide durch. Alle drei Seiten zeichnen unter der
Policy ohne einen einzigen Verstoß.

**`connect-src` ist die eigentliche Fessel.** Selbst wenn ein
Angreifer Code zur Ausführung brächte, dürfte der die Daten
nirgendwohin schicken: erlaubt sind nur der eigene Server und
Google für Anmeldung und Drive.

**`style-src` erlaubt Inline-CSS.** Die Fristbalken setzen ihre
Breite als `style`-Attribut. Inline-CSS kann keinen Code ausführen;
das ist die kleinere Lockerung, und sie hier zu schließen hieße,
Hunderte berechneter Breiten über Klassen abzubilden.

**Die Regel steht zweimal: als Kopfzeile und als `<meta>`.** Im
Android-WebView lädt die App ohne Server, dort kommt keine Kopfzeile
an. `frame-ancestors` fehlt im Meta-Tag, weil es dort wirkungslos
ist – dafür sorgt der Server.

**HSTS nur in der Cloud.** Lokal würde es den Entwicklungsserver
unerreichbar machen, sobald der Browser es sich gemerkt hat. Erkannt
wird das an `K_REVISION`, das Cloud Run selbst setzt.

**`/api/ki` prüft den Ursprung.** Schickt ein Browser eine Anfrage
von einer fremden Seite, steht das im `Origin`-Kopf. Ohne diesen
Kopf – curl, WebView – wird durchgelassen: dort gibt es keinen
fremden Absender, den man aussperren könnte. Das ist keine
Authentifizierung, sondern verhindert, dass eine fremde Seite im
Browser deiner Nutzer dein Kontingent verbraucht.

## Was ins Abbild gehört

**Der Dockerfile kopiert einzelne Dateien, nicht den Ordner.** Das
hält das Abbild klein und hält aus Versehen nichts Vertrauliches
darin. Der Preis: eine vergessene Zeile fällt beim Bauen nicht auf.
Das Abbild entsteht, der Container stürzt erst beim Start ab, und
Cloud Run meldet nur, dass die Überarbeitung nicht bereit wurde.

Genau das ist mit `ki.js` passiert. Der Build nach dem Merge schlug
fehl, obwohl alle 1431 Tests grün waren – weil kein Test etwas über
den Inhalt des Abbilds wusste.

**`test/abbild.test.js` baut den Inhalt nach und startet den Server
darin.** Kein Docker nötig, dieselbe Frage beantwortet: Er liest die
COPY-Zeilen, legt genau diese Dateien in einen leeren Ordner, startet
`node server.js` und fragt die Gesundheitsprüfung, die Startseite und
ein ausgelagertes Seitenskript ab. Gegengeprüft: ohne `COPY ki.js`
fällt der Test mit derselben Meldung, die Cloud Run gezeigt hat.

## Typenschild fotografieren

**Der Auftrag ans Modell kommt aus `hersteller.js`.** Dort steht seit
Langem je Marke, welche Nummernarten auf dem Schild zu erwarten sind
– bei Bosch E-Nr. und FD, bei Dell der Service-Tag – und dort steht
auch "Rate nicht". Diese Tabelle gab es vor dem ersten Modellaufruf;
sie war genau dafür gedacht.

**Das Modell darf Nummern lesen, aber nicht bestimmen, was sie
bedeuten.** Nennt es eine Art, die diese Marke gar nicht führt, wird
daraus `unbekannt` mit der Beschriftung vom Schild. Lieber ein Feld,
das man selbst einordnet, als eine Nummer unter falscher Überschrift
– eine falsch zugeordnete FD-Nummer führt zum falschen Ersatzteil.

**Was im Formular steht, gewinnt.** Wer den Hersteller selbst
eingetippt hat, hat ihn vermutlich richtig eingetippt. Das Foto füllt
nur, was leer ist; die Nummern ersetzen die gleichnamigen und lassen
von Hand eingetragene stehen.

**Das Kästchen steht neben den Feldern, nicht darüber.** Die Nummern
vom Schild abzutippen ist die lästigste Stelle beim Anlegen, und das
Foto ist der Weg daran vorbei. Wer die Felder sieht, soll im selben
Blick sehen, dass es auch anders geht. Unter 560 px rutscht es
darunter – für zwei Spalten ist dort kein Platz.

**Im Bericht stehen die Feldnamen, nicht die Schlüssel:** "E-Nr."
statt `e_nr`. Wer das Schild in der Hand hält, soll vergleichen
können, ohne zu übersetzen.

## Datum auf der Rechnung

**Der Auftrag nennt die Beschriftungen beim Namen.** "Rechnungsdatum",
"Belegdatum", "Bon vom", und: steht nur ein einziges Datum auf dem
Beleg, ist das das Belegdatum. Ohne diese Hinweise ließ das Modell
das Feld oft leer – und ohne Übergabedatum rechnet die App keine
einzige Frist.

**Welches Datum in welches Feld geht, steht ausdrücklich da** – im
Auftrag und in `docs/felder.md`. Übergabe ist das Lieferdatum, sonst
das Belegdatum; Vertragsschluss ist das Bestelldatum, sonst das
Belegdatum. Zahlungsdatum, Zahlungsziel, Leistungszeitraum und
Garantieende sind ausgeschlossen. Ohne diese Liste landete das
nächstbeste Datum im Formular, und auf vielen Belegen ist das
nächstbeste das Zahlungsdatum.

**Zwei Datumsfelder, weil zwei Fristen daran hängen.** Die
Gewährleistung läuft ab Übergabe (§ 438 Abs. 2 BGB), die
Zwölf-Monats-Verlängerung nach Nacherfüllung dagegen ab
Vertragsschluss (§ 475e Abs. 5 BGB). Ein gemeinsames Feld würde eine
der beiden Fristen falsch rechnen.

**Vertragsschluss bleibt leer, wenn er mit der Übergabe zusammenfällt.**
Er zählt nur dort, wo er abweicht – etwa bei Lieferung Wochen nach
der Bestellung. Sonst stünde zweimal dasselbe im Formular.

**Bei `06/12/2026` entscheidet das Modell, der Parser prüft nach.**
Ob das der 6. Dezember oder der 12. Juni ist, sagt nicht die Zahl,
sondern die Herkunft des Belegs – Sprache, Währung, Anschrift. Das
sieht das Modell, der Parser nicht. Also löst der Parser, was aus den
Zahlen allein entscheidbar ist (`15/08/2026` – 15 ist kein Monat),
und überlässt den Rest dem Modell. Dessen Lesart wird gegen den Druck
geprüft: Tag, Monat und Jahr müssen als Zahlen auf dem Beleg
vorkommen, sonst wird sie verworfen. So kann das Modell deuten, aber
nichts erfinden.

**Ein gedeutetes Datum wird gefüllt und gemeldet.** "06/12/2026 als
6. Dezember 2026 gelesen – bitte prüfen". Die Frist läuft los, und
wer es besser weiß, sieht sofort, wo nachzusehen ist. Das Feld leer
zu lassen wäre die schlechtere Hälfte: kein Datum heißt keine Frist.

**Ein fehlendes Datum wird ausdrücklich gemeldet**, nicht nur unter
"nicht gefunden" aufgezählt. Es ist der einzige Wert, ohne den die
App gar nichts rechnen kann.

## Nachträglich scannen

**Die Kästchen stehen am Gerät, nicht in einem Formular.** Für ein
gespeichertes Gerät wurde das volle Bearbeiten-Formular bewusst
entfernt: Geändert wird durch einen Klick auf den Wert, in beiden
Ansichten gleich. Den Scan über ein wiederbelebtes Formular zu
führen hätte diese Entscheidung rückgängig gemacht – zwei Wege zum
selben Ziel, die irgendwann auseinanderlaufen. Also schreibt der
Scan dorthin, wohin ein Klick auf den Wert auch schreibt: in das
gespeicherte Gerät.

**Nachträglich ersetzt das Foto, beim Anlegen gewinnt das Formular.**
Das sind nicht zwei Regeln, sondern eine: Was der Mensch gerade eben
selbst getippt hat, hat Vorrang; was vor Wochen gespeichert wurde,
nicht. Wer nachträglich fotografiert, tut es, weil er die Angaben
vom Foto will.

**Ersetzt wird benannt, nicht erfragt.** Eine Rückfrage pro Feld
wäre ein Dialog mit sechs Fragen, und am Ende tippt man doch. Der
Hinweis nennt alt und neu und sagt, wie man es richtigstellt – ein
Klick auf den Wert. Ohne diesen zweiten Teil wäre er eine Mitteilung
ohne Ausweg.

**Ein leeres Feld zu füllen ist keine Ersetzung.** Sonst stünde nach
jedem Scan eine Liste da, in der das eine wirklich Überschriebene
untergeht. Und was nicht gelesen wurde, löscht nichts: Ein Foto ohne
Preis entfernt keinen Preis, eine Nummer war vielleicht nur verdeckt.

**Der Schlüssel beim Zusammenführen von Nummern ist allein die Art.**
Vorher wurden vorhandene nach `art` geschlüsselt und gelesene nach
`art + beschriftung`. Die Schlüssel trafen sich nie, also ersetzte
eine gelesene E-Nr. die vorhandene nicht, sondern stand zweimal im
Datensatz. Beim Anlegen fiel das nicht auf, weil dort nichts
Vorhandenes ist – nachträglich wäre es der Normalfall gewesen.

**Die gescannte Datei wird in beiden Fällen angehängt.** Das Anhängen
stand nur im `neu`-Zweig des Speicherns. Ein nachträglicher Scan
hätte die Werte übernommen und die Datei herrenlos im Belegspeicher
liegen lassen, bis sie beim nächsten Aufräumen verschwindet.

## Die Geräteleiste ist weg

**Sie wiederholte die Übersicht, nur schlechter.** Über der Akte
stand eine Reiterzeile mit allen Geräten des Haushalts. Bei acht
Geräten wurde daraus eine waagerecht scrollende Knopfwand mit
abgeschnittenen Namen – und die Akte selbst, wegen der man die Seite
geöffnet hat, begann erst darunter.

**Der Weg zurück genügt.** Die Übersicht listet alle Geräte
vollständig, mit Namen, die nicht abgeschnitten sind, und sie ist
einen Klick entfernt. Zwei Wege zum selben Ziel, von denen einer der
schlechtere ist, sind einer zu viel.

**Was bleibt:** die Zeile „Zur Übersicht …" und die Ansichtswahl
(Einfach/Alles). Die Adresse `geraeteakte.html?g=<id>` wählt das
Gerät weiterhin; daran ändert sich nichts, die Übersicht verlinkt
schon immer so.

## Suchfeld in der Übersicht

**Es filtert nach dem Namen, und nur danach.** Der Name ist die
Zeile, unter der man ein Gerät kennt – nicht der Standort, nicht die
Kategorie. Wer „Arbeitszimmer" tippt, meint einen Raum und keine
Suche; dafür wäre eine andere Bedienung nötig als ein Feld, das
stillschweigend auch Räume trifft.

**Umlaute werden aufgelöst.** Wer auf dem Telefon schnell tippt,
schreibt „olheizung" und meint die Ölheizung. Ein Suchfeld, das
daran scheitert, ist keins. Gleiches gilt für ß.

**Mehrere Wörter wirken zusammen, nicht abwechselnd.** „viess heiz"
findet die „Ölheizung Viessmann", obwohl die Wörter dort anders
herum stehen. Wer tippt, weiß meist zwei Bruchstücke des Namens,
selten den Anfang.

**Nach jeder Eingabe wird nur die Liste neu gezeichnet.** Ein
vollständiges `zeichnen()` würde das Suchfeld ersetzen und damit die
Schreibmarke verlieren – mitten im Wort. Überschrift und Liste haben
dafür eigene Kennungen.

**Brennpunkt, Bilanz und Agenda filtern nicht mit.** Eine Frist, die
abläuft, läuft auch dann ab, wenn man gerade nach etwas anderem
sucht.

**Unter sechs Geräten gibt es das Feld nicht.** Bei drei Geräten
sucht niemand; das Feld wäre nur ein Kasten, der Platz kostet. Steht
etwas darin, bleibt es sichtbar – sonst verschwände es unter der
Hand, sobald die Suche alles wegfiltert.

**„Alle Geräte löschen" verschwindet, solange gefiltert wird.** Sonst
stünde unter einer Liste mit drei Geräten ein Knopf, der „alle 12
löschen" sagt.

## Handbuch suchen lassen

**Adressen kommen aus den Belegen, nie aus dem Antworttext.** Ein
Sprachmodell ohne Netzzugriff tippt überzeugende Adressen, die es
nicht gibt – eine Ziffer im Modellnamen daneben, und die Seite ist
weg. Darum läuft die Suche mit eingeschalteter Websuche, und
verwertet wird ausschließlich `groundingMetadata.groundingChunks`.
Was im Fließtext steht, wird vor der Anzeige herausgenommen: Der
Auftrag verbietet es zwar, aber ein Auftrag ist keine Garantie, und
eine getippte Adresse neben geprüften Funden lädt zum Abschreiben
ein.

**Die Belege sind Weiterleitungen und verfallen.** Sie zeigen auf
`vertexaisearch.cloud.google.com/grounding-api-redirect/…`;
gespeichert wären sie nach kurzer Zeit wertlos. Der Server folgt
ihnen, bis die echte Adresse dasteht.

**Dann wird abgerufen, nicht vermutet.** Antwortet die Seite? PDF
oder Seite? Wie groß? Damit steht beim Menschen eine Zeile wie
„bosch-home.de · PDF · 2,3 MB", bevor er klickt – und ein toter Link
taucht gar nicht erst auf.

**Eingetragen wird nichts von allein.** Dass eine PDF existiert,
heißt nicht, dass sie zu genau diesem Modell gehört. Es bleibt bei
der Auswahl – dasselbe Muster wie beim Rechnungsscan.

### Warum `sichereZieladresse` so streng ist

Der Dienst läuft auf Cloud Run. Unter `169.254.169.254` liegt dort
der Metadatendienst, der auf Zuruf ein Zugriffstoken für das ganze
Projekt herausgibt – dasselbe Token, mit dem wir Vertex aufrufen.
Eine Adresse aus einer Suche kommt von außen und darf dorthin
niemals zeigen. Deshalb:

* Erlaubnisliste statt Verbotsliste: nur `https`, nur ein Name mit
  Punkt, keine Adresse aus einem privaten Bereich. Was nicht
  eindeutig draußen ist, gilt als drinnen.
* **Jeder Weiterleitungsschritt einzeln geprüft**, nicht nur der
  erste: Der Beleg mag harmlos sein und das Ziel nicht.
* **Auch die aufgelöste Adresse**, nicht nur der Name: `x.example`
  darf laut Name, kann aber auf den Metadatendienst zeigen.
* Zwischen Prüfung und Verbindungsaufbau bleibt ein Zeitfenster, das
  sich ohne eigenen Verbindungsaufbau nicht schließen lässt. Was
  bleibt, trägt der Umstand, dass an diese Adressen nichts
  Vertrauliches geht – keine Anmeldedaten, keine Kekse, kein
  Metadaten-Kopf. Googles Metadatendienst antwortet ohne diesen Kopf
  grundsätzlich nicht.

**`handbuch.js` wird beim Start geladen, nicht beim ersten Aufruf.**
Fehlt die Datei im Abbild, soll der Dienst gar nicht erst starten –
ein Fehler, der sich bis zur ersten Suche versteckt, fällt dem
Menschen auf und nicht dem Bau. Genau das ist uns mit `ki.js` schon
einmal passiert.

## Vier Dinge, die nicht zusammenpassten

**„Modell fehlt", während das Modell dastand.** Das Modell lebt an
zwei Stellen: als eigenes Feld `identitaet.modell` und als Nummer im
Herstellerschema. Die Geräteakte zeigt das Feld und lässt die
Schema-Nummer ausdrücklich weg („steht schon als eigene Zeile") –
die Prüfung `pruefeNummern` sah aber nur die Nummernliste. Dasselbe
Modul hielt dieselbe Sache einmal für erledigt und einmal für
fehlend. `pruefeNummern` bekommt jetzt die Identität dazu.

Dazu stand da „Modell fehlt. Ohne **sie** …" – der Satz war für die
Seriennummer geschrieben und wird hinter jedem Feldnamen
wiederverwendet. Jetzt: „Ohne diese Angabe …", das passt zu jedem
Geschlecht.

**Leere optionale Nummern bekommen ihre Zeile.** Vorher wurden sie
ausgeblendet. Das volle Formular mit den Nummernfeldern gibt es nur
beim Anlegen – für ein gespeichertes Gerät gab es damit keinen Weg,
eine Seriennummer nachzutragen, außer über das Typenschild-Foto. Es
gab nichts zum Antippen, weil die Zeile gar nicht erst entstand.

**Das Suchfeld ist weg.** Es stand ganz oben, filterte ausschließlich
den Block „Dokumente" und versprach im Platzhalter „Seriennummer,
Beleg, Bauteil" – also eine Suche über das ganze Gerät. Pro Gerät
sind es wenige Dokumente; die Liste ist kurz genug zum Überfliegen.

**Der Stichtag stand auf einem festen Tag aus der Entwicklung.**
`stichtagStand = '2028-07-01'` war nicht nur die Anzeige: Gegen
dieses Datum wurde jede Frist gerechnet, mit ihm jedes neue Dokument
gestempelt, an ihm hing das Ankerdatum jeder neuen Wartungsaufgabe
und die Obergrenze des Meldedatums bei Störungen. Ein gestern
gekauftes Gerät bekam den Gewährleistungsstand von übermorgen.
Vorgabe ist jetzt heute.

`heute()` rechnet dabei in Ortszeit und nicht über `toISOString()` –
das rechnet nach UTC um und liefert in Deutschland zwischen
Mitternacht und ein Uhr noch den Vortag. Bei einem Datum, an dem
Fristen hängen, ist das ein Tag zu wenig.

Das Feld selbst steht jetzt im Fristenblock, dessen Zahlen sich
ändern, wenn man daran dreht – beschriftet mit „Fristen prüfen zum"
statt mit einer Zeile, die sagt, was man darf, aber nicht, was
passiert. Weicht es von heute ab, steht ein Rückweg daneben.

## Die Gewährleistung entsteht, sobald das Kaufdatum dasteht

**Vorher entstand sie nur in der Sekunde des Anlegens.** Der Code
legte den ersten Anspruch im `neu`-Zweig des Speicherns an, und nur
wenn `kauf.datum` zu genau diesem Zeitpunkt gültig war. Wer das
Datum eine Minute später nachtrug – von Hand oder per nachträglichem
Rechnungsscan –, bekam nie einen Anspruch, obwohl alle Angaben
dastanden. Der Block zeigte dann „0 laufend" und bot „Anspruch
hinzufügen" an, dessen Formular auf *Herstellergarantie* stand, nicht
auf der gesetzlichen Gewährleistung.

Im echten Bestand ließ sich das an den Daten ablesen: Das Feld
`erstellt` am Kaufbeleg wird auf `kauf.datum || heute` gesetzt. Bei
den Geräten ohne Anspruch stand dort der heutige Tag – also war das
Kaufdatum beim Speichern leer.

**Jetzt entsteht sie bei jedem Speichern, sobald ein gültiges
Kaufdatum da ist**, und der Mensch erfährt es: „Gesetzliche
Gewährleistung angelegt, ab Übergabe."

**Zwei Riegel gegen ein zweites Mal.** Der erste ist ein schon
vorhandener Anspruch dieser Art. Der zweite ist `kauf.anspruchAngelegt`
– ohne ihn käme ein bewusst gelöschter Anspruch beim nächsten
Speichern ungefragt zurück. Geräte aus der Zeit davor bekommen den
Riegel beim ersten Speichern gesetzt, ohne dass etwas entsteht.

**Keine Migration über vorhandene Daten.** Der Anspruch entsteht,
wenn am Gerät das nächste Mal etwas gespeichert wird – nicht beim
Öffnen der App. Was im Bestand liegt, bleibt unangetastet, bis
jemand es anfasst.

## Der Ansprechpartner, der angeblich fehlte

Gemeldet als: „Fehler sagt, ich soll ihn ausfüllen, ist aber." Zwei
Ursachen, und die zweite war die schlimmere.

**Die Meldung nannte ein anderes Feld, als sie prüfte.**
„Ansprechpartner" heißt die Auswahl *Verkäufer / Hersteller /
Werkstatt* – und die ist immer gefüllt. Geprüft wurde das Textfeld
darunter, das „Name" hieß. Wer die Meldung las, sah ein
ausgefülltes Feld und suchte vergeblich. Das Feld heißt jetzt „Name
des Ansprechpartners" und die Meldung nennt es genauso. Dasselbe
Muster wie bei „Modell fehlt. Ohne sie …": ein Satz, der einen
anderen Teil der Oberfläche meint als den, den er beschreibt.

**Ein Fehlschlag warf alles Getippte weg.** Das Formular wurde nach
einer fehlgeschlagenen Prüfung aus der *Vorlage* neu gezeichnet,
nicht aus dem Eingetippten. Wer fünf Felder füllte und bei einem
danebenlag, fing von vorn an – und bekam beim zweiten Versuch eine
Meldung über ein Feld, das er längst ausgefüllt hatte. Genau das
macht den ersten Fehler unlösbar: Man behebt das genannte Feld,
speichert, und ein anderes ist nun leer. `anspruchEntwurf` hält das
Eingetippte, bis gespeichert oder abgebrochen wird.

**Der Name wird vorgeschlagen, statt verlangt.** Wer zuständig ist,
steht meist schon am Gerät: Beim Hersteller der Hersteller, beim
Verkäufer der Verkäufer. Den Namen abzutippen, der zwei Zeilen höher
in der Akte steht, ist Arbeit ohne Ertrag – und war die häufigste
Ursache der Meldung. Wechselt die Rolle, folgt der Name; was jemand
selbst getippt hat, bleibt stehen.

## Die Beweislastgrenze bekommt ein eigenes Datum

**§ 477 Abs. 1 BGB: In den ersten zwölf Monaten nach Übergabe wird
vermutet, dass ein Mangel schon bei der Übergabe vorlag.** Dieser Tag
stand nirgends in der App – weder in `fristen.js` noch in den
Unterlagen –, obwohl er für den Menschen oft wichtiger ist als das
Fristende in zwei Jahren.

Davor muss der Verkäufer beweisen, dass das Gerät in Ordnung war;
danach muss der Käufer beweisen, dass es das nicht war. Ein Defekt am
Tag davor und einer am Tag danach führen zu ganz verschiedenen
Gesprächen. Wer auf einen Defekt schaut und überlegt, ob er
reklamiert, braucht genau dieses Datum.

**Deshalb steht es in der Anspruchszeile, nicht in der Herleitung.**
Zwischen Fristende und „Wie kommt dieses Datum zustande?" – dort, wo
man hinsieht, bevor man zum Händler geht, und nicht in einer
Fußnote, die man aufklappen muss.

**Wo sie nicht gilt, steht nichts.** Die Vermutung gehört zum
Verbrauchsgüterkauf: Bei einer Herstellergarantie gelten deren eigene
Bedingungen (§ 443 Abs. 2 BGB hat eine eigene Vermutung, aber nur bei
einer Haltbarkeitsgarantie), und beim Kauf von privat gibt es sie
nicht. Ein Datum zu zeigen, das nicht greift, wäre schlimmer als
keines.

**Nach Ablauf der Frist verschwindet die Zeile.** Dann gibt es keinen
Anspruch mehr, über den zu streiten wäre.

Rechtsgrundlagen zum Nachlesen: Gewährleistung §§ 434, 437, 438 BGB
gegen den Verkäufer, zwei Jahre ab Ablieferung; Garantie § 443 BGB,
freiwillig, gegen den Garantiegeber, Dauer nach den
Garantiebedingungen; sie tritt neben die Gewährleistung und ersetzt
sie nicht.

## Drive: Schalter in den Kopf, Menü auf An- und Abmelden

Vorbild ist VehicleIQ, wo der Abgleich seit Monaten läuft und
parallel zur Android-App funktioniert. Von dort übernommen: ein
Punkt, dessen Farbe man im Vorbeigehen liest, ein Satz daneben für
alle, die genauer hinsehen, und ein Schalter an derselben Stelle.

**Der Schalter steht dort, wo der Zustand steht.** Vorher war es ein
Textknopf („Abgleich an" / „Abgleich aus") in der Kopfzeile. Ein
Umlegschalter zeigt die Stellung, ein Textknopf zeigt den nächsten
Klick – zwei verschiedene Dinge, und man liest leicht das eine als
das andere.

**Nachtrag: Knopf im Kopf, Schalter im Fenster.** Der erste Anlauf
setzte Punkt, Satz und Schalter nebeneinander in den Kopf. VehicleIQ
macht es anders, und aus gutem Grund: Im Kopf steht nur ein Knopf –
Punkt, Wolke, Wort –, und alles Weitere steht im Fenster dahinter.
Nebeneinander ist im Kopf kein Platz, erst recht nicht auf einem
schmalen Telefon.

**Der Knopf erscheint immer, auch ohne eingerichtetes Drive.** Das
war der eigentliche Mangel: Ohne hinterlegte Zugangskennung wurde
im Browser gar nichts gezeichnet, und man suchte nach einem
Schalter, den es nie gab. Jetzt steht der Knopf da, grau, und das
Fenster sagt, warum nichts geht und wo es ginge. Ein Hinweis, den
man lesen kann, ist besser als eine Leerstelle, die man sich selbst
erklären muss.

**Im Menü steht zu Drive nur noch An- und Abmelden.** Kontowechsel
und die Hinweiszeilen sind weg. Was sonst noch zu Drive zu sagen
war – ob abgeglichen wird, wie es steht, welches Konto – steht im
Kopf. Ein Zustand an zwei Orten läuft auseinander, und genau das
tat er: Im selben Bild stand „Drive wartet" aus `lageText()` neben
„Drive aktuell" aus der neuen Zeile. `lageText()` nennt Drive jetzt
nicht mehr.

**Die Zeile hört dem Abgleich zu.** Sie wurde einmal gezeichnet und
nie wieder: Der Punkt blieb gelb, obwohl längst alles übertragen
war. `sync.abonnieren()` zieht jetzt nach, und zwar nur diese Zeile –
die ganze Seite neu zu zeichnen würde beim Tippen im Suchfeld die
Schreibmarke verlieren.

**Ein Fehler lässt den Schalter an.** Rot heißt: Der Abgleich läuft,
er kam nur nicht durch. Ihn auf „aus" zu stellen sähe aus, als hätte
man ihn selbst umgelegt.

**Die Android-Brücke kann jetzt auch abmelden.** `driveAbmelden`
kommt zum Vertrag dazu, die Entsprechung zu `AndroidDrive.kontoAbmelden`
in VehicleIQ. Es darf fehlen: Ältere App-Versionen kennen es nicht,
und dann scheitert der Aufruf mit einer Begründung, statt
stillschweigend nichts zu tun. Ob An- und Abmelden im Menü steht,
entscheidet jetzt der Adapter und nicht die Plattform – was geht,
weiß er und nicht wir.

**Was schon da war und bleibt:** `sync.js` hatte den Schalter
(`schalterSetzen`), die Sicherung des überschriebenen Standes
(`sicherungAnlegen`) und den Vermerk für den offenen Abgleich
(`vermerkSetzen`) bereits – dieselbe Aufteilung wie der
ABGLEICH_OFFEN/ABGLEICH_SICHERUNG-Mechanismus in VehicleIQ. Gefehlt
hat nur die Bedienung.

**„Jetzt sichern" schreibt auch, wenn nichts offen ist.** Der
geplante Abgleich schreibt nur Geändertes – richtig, solange er von
allein läuft. Wer aber auf den Knopf drückt, will eine Sicherung und
keine Auskunft, dass es gerade nichts zu tun gibt. `sofortSchreiben`
nimmt deshalb den aktuellen Stand, wenn kein offener vorliegt.

## Drive: die Anmeldung, und was danach gilt

**Wegdrücken ist eine Antwort.** Google verlangt für Drive eine
Anmeldung in einem eigenen Fenster. Wer das schließt, hat etwas
gesagt – nämlich gerade nicht. Die Antwort wird unter
`driveGefragt` gespeichert, damit die Frage nicht bei jedem Start
wiederkommt. Im Menü unter „Anmelden" lässt sie sich jederzeit
umstoßen; deshalb steht dort An- und Abmelden und sonst nichts.

Die Frage hängt ausdrücklich **nicht** am Abgleichsschalter: Der
steht ohne gespeicherte Einstellung auf „an", und dann käme sie nie.
Es zählt, ob schon geantwortet wurde – und ob längst eine Anmeldung
besteht, denn die ist selbst die Antwort.

**Nach der Anmeldung die Frage, welcher Stand gilt.** Liegt auf
beiden Seiten etwas und unterscheidet es sich, wird gefragt – mit
Namen, Gerätezahl und Datum je Seite, und der neuere ist als
„neuer" markiert. Eine Wahl zwischen zwei unbeschrifteten Knöpfen
wäre keine. Der weichende Stand wird vorher gesichert, und das
steht auch dabei: Sonst traut sich niemand zu entscheiden.

Dieses Fenster lässt sich nicht wegklicken, ohne zu wählen – anders
als die erste Frage. Ein offener Abgleich in der Schwebe ist
schlechter als jede der drei Antworten.

**Leeres Drive löscht nichts.** Das ist die wichtigste Zusage der
ganzen Funktion, und sie hält an drei Stellen:

* `einschalten()` entscheidet bei leerem Drive von selbst für den
  lokalen Stand und begründet es – angezeigt wird: „In Drive liegt
  noch nichts. Dein Stand von hier bleibt und wird hochgeladen."
* `entscheidung('fern')` weigert sich, wenn auf der Gegenseite
  nichts liegt. Das ist Absicherung gegen künftige Änderungen, denn
  so eine Wahl wird heute gar nicht erst angeboten.
* `zusammenfuehren(lokal, null)` gibt den lokalen Stand zurück.

Geprüft wird das mit zwei Tests, die zählen, wie viele Geräte danach
noch dastehen – nicht nur, ob kein Fehler kam.

## Anmelden heißt: Konto wählen

Mit „Konto wechseln" aus dem Menü entfernt – dort soll zu Drive nur
An- und Abmelden stehen – war die zweite Adresse unerreichbar
geworden. `anmelden(false)` schickt Google ein leeres `prompt`; ist
im Browser genau eine Google-Sitzung offen, nimmt Google die
stillschweigend, und der Auswahlschirm erscheint nie.

Jedes Anmelden erzwingt jetzt `prompt: 'select_account'`. Der
Eintrag erscheint ohnehin nur, wenn gerade niemand angemeldet ist –
wer ihn drückt, meint es also. Der eine zusätzliche Klick für alle
anderen ist der Preis dafür, dass es für die mit zwei Adressen
überhaupt geht.

Das stille Erneuern eines abgelaufenen Tokens (`prompt: 'none'`)
bleibt davon unberührt: Es läuft im Hintergrund und darf niemanden
behelligen. Beides ist getestet – einmal, dass die Auswahl verlangt
wird, und einmal, dass das Erneuern es nicht tut.

## KI nur mit Anmeldung, lokal nur zum Weiterarbeiten

Die beiden Betriebsarten sind nicht gleichwertig, und das ist Absicht.

Ohne Anmeldung führt HomeIQ Geräte, Fristen und Belege vollständig
weiter – auch ohne Internet. Das ist der Zweck der Erstfrage: Wer
"Nur auf diesem Gerät" wählt oder gerade offline ist, verliert
nichts an der eigentlichen Verwaltung.

Die KI-Funktionen hängen dagegen an der Anmeldung. Sie kosten bei
Vertex AI Geld, und später entscheidet die Kaufprüfung über Google
Play, ob jemand sie nutzen darf. Beides braucht ein Konto. Wer in
dem Moment offline ist, verzichtet auf das Scannen und trägt von
Hand ein – die Alternative wäre eine Warteschlange für später
auszuführende Scans, und die verkompliziert die App um ein
Vielfaches für einen seltenen Fall.

Daraus folgt für `KI_LOGIN`:

* `KI_LOGIN=an` und die Umgebungsvariable `HOMEIQ_CLIENT_ID` müssen
  zusammen gesetzt werden. Ohne die ID lehnt `pruefeAnmeldung()`
  jede Anfrage ab, auch die eigene.
* Vorher muss die Android-Brücke `tokenLesen` anbieten. Nur
  `drive-web.js` hat es; über `window.HomeIQBruecke` kommt sonst
  kein Token an, und die KI wäre in der App tot, obwohl der Nutzer
  angemeldet ist.
* Die native Anmeldung auf Android muss die Web-Client-ID als
  Server-Client-ID angeben. `pruefeAnmeldung()` vergleicht `aud`
  mit der hinterlegten Client-ID; ein Token der Android-Client-ID
  fiele durch.

Bis diese drei Punkte stehen, bleibt `KI_LOGIN` aus. Der Schutz
gegen fremde Nutzung der Cloud-Run-Adresse ist so lange allein der
Tageszähler je IP-Adresse.

## COOP: same-origin-allow-popups statt same-origin (ueberholt)

> Diese Entscheidung gilt nicht mehr. Siehe "Gar keine
> Cross-Origin-Opener-Policy" am Ende.

Die Anmeldung bei Google laeuft in einem Popup, das der Seite sein
Ergebnis zurueckmelden muss. Unter `Cross-Origin-Opener-Policy:
same-origin` steckt der Browser dieses Popup in eine eigene
Gruppe; der Rueckweg zur oeffnenden Seite ist gekappt. Sichtbar
wird das als weisses Fenster auf accounts.google.com/gsi/transform,
das nie zugeht - kein Fehler in der Konsole, kein Abbruch, es
haengt einfach.

Google schreibt das so vor: ohne `allow-popups` bricht die
Kommunikation zwischen den Fenstern.

Was wir dabei aufgeben, ist gering: `same-origin-allow-popups`
haelt weiterhin jedes fremde Fenster davon ab, auf diese Seite
zuzugreifen. Nur Popups, die die Seite selbst geoeffnet hat,
duerfen zurueckmelden. Genau das brauchen wir, und nichts
darueber hinaus. Cross-Origin-Resource-Policy bleibt auf
`same-origin`.

Die schaerfere Alternative waere `restrict-properties`. Sie
erlaubt dem Popup nur postMessage und closed statt des vollen
Zugriffs, ist aber noch nicht ueberall verfuegbar. Wenn die
Anmeldung steht, laesst sich das nachtraeglich pruefen - vorher
nicht, weil ein Fehlschlag dann wieder nur als weisses Fenster
sichtbar waere.

## Belege einzeln nach Drive, nicht ins JSON

Die Gerätedaten gehen als eine Datei nach Drive. Belege nicht:
Fotos und PDF-Dateien in ein JSON zu packen, das bei jeder
Änderung vollständig neu hochgeladen wird, waere bei zwanzig
Rechnungen ein Upload von Megabytes fuer eine geaenderte
Jahreszahl. Sie liegen deshalb einzeln in HomeIQ/Belege.

Verbunden werden beide Welten ueber die Kennung des Dokuments.
Sie steht im Datensatz (dokumente[].id), als Schluessel in der
IndexedDB und in Drive unter appProperties.beleg. Nicht ueber den
Dateinamen: Zwei Rechnungen heissen schnell beide
"rechnung.pdf", und der Mensch darf eine Datei in Drive auch
umbenennen, ohne dass die Zuordnung zerbricht.

Kein Konflikt zweier Staende wie bei den Daten. Ein Beleg wird
nie geaendert, nur angelegt oder geloescht - da ist nichts zu
entscheiden, nur abzugleichen. Darum liegt das in einem eigenen
Modul und nicht in sync.js, wo es um die Frage geht, welcher
Stand gilt.

Geloeschtes kommt in den Papierkorb von Drive, nicht weg.
Loescht jemand versehentlich ein Geraet, sind die Rechnungen
dreissig Tage lang zurueckholbar. Endgueltig waere endgueltig.

Ein Dokument, dessen Datei weder hier noch in Drive liegt, wird
benannt statt verschwiegen. Ein Eintrag, hinter dem nichts
steckt, ist schlimmer als eine Fehlermeldung.

Android kann das noch nicht: Die Bruecke bietet nur driveLaden
und driveSichern fuer die eine Datei. Der Abgleich prueft das
(`drive.belegListe` vorhanden) und tut dort nichts, statt zu
scheitern.

## Fassung an den eigenen Dateien

Die Kopfzeile "nicht zwischenspeichern" repariert nichts, was
schon im Browser liegt. Eine Datei, die einmal mit einem Jahr
Gueltigkeit ausgeliefert wurde, wird gar nicht mehr erfragt - der
Server bekommt keine Gelegenheit, seine Meinung mitzuteilen.
Genau das war beim Drive-Fenster zu sehen: neues Markup, altes
Stylesheet, riesige Wolken und ein Haekchen statt eines
Schiebeschalters.

Darum traegt jede eigene CSS- und JS-Adresse in der ausgelieferten
Seite jetzt eine Fassung: css/homeiq.css?v=<Revision>. Eine andere
Adresse wird immer geholt. Auf Cloud Run ist die Fassung
K_REVISION und wechselt mit jedem Deploy, lokal die Startzeit des
Servers.

Der Punkt ist nicht Bequemlichkeit. Niemandem laesst sich sagen,
er solle den Zwischenspeicher leeren - die meisten wissen nicht
wie, und die uebrigen sollten es nicht muessen.

Fremde Adressen bleiben unberuehrt; an das Skript von Google
gehoert unsere Fassung nicht angehaengt.

## Der Grund eines gescheiterten Abgleichs gehoert ins Fenster

sync.js schrieb letzterFehler seit jeher mit, und niemand zeigte
ihn an. Sichtbar war nur ein roter Punkt mit "Drive
fehlgeschlagen". Daran laesst sich nicht unterscheiden, ob das
Netz weg war, die Anmeldung abgelaufen ist oder in Drive ein
neuerer Stand liegt - und damit auch nicht, was zu tun ist.

Der Grund steht jetzt im Drive-Fenster, unter allem anderen: Wer
es oeffnet, will zuerst wissen, wo er steht, und erst dann, was
schiefging.

Der Knopf im Kopf nennt im Hinweis zusaetzlich das Konto. Damit
beantwortet schon das Darueberfahren die haeufigste Frage an
diesen Knopf: Bin ich verbunden, und mit wem?

## Der stille Anmeldeversuch kennt kein Scheitern

Beim Start versucht die App, ohne Dialog ein Token zu bekommen
(prompt: 'none'). Gibt Google keines her, meldet es das ueber
error_callback mit type "popup_closed". Das wurde bisher wie jeder
andere Fehler behandelt: roter Kasten beim Oeffnen der Seite,
"Drive beim Start nicht erreichbar: Anmeldung abgebrochen:
popup_closed".

Es ist aber kein Ausfall. Fuer jeden, der sich nie angemeldet hat,
ist es der Normalfall - und fuer alle anderen heisst es, dass die
Berechtigung abgelaufen ist. In beiden Faellen ist nichts kaputt,
es fehlt nur die Anmeldung, und die holt man mit einem Klick.

Darum:

* Der stille Versuch loest mit null auf statt abzulehnen. Nur der
  ausdrueckliche Anmeldeversuch kennt noch einen Abbruch - dort hat
  der Mensch geklickt und erwartet eine Antwort.
* Fehlt das Token, wirft der Zugriff einen Fehler mit dem Merkmal
  `nichtAngemeldet`. Erkannt wird er am Merkmal, nicht am Wortlaut.
* sync.js setzt dann "abgeschaltet" statt "fehler" und laesst
  letzterFehler leer.
* Beim Schreiben wird nicht wiederholt. Dreimal mit wachsender
  Pause zu scheitern aendert nichts daran, dass niemand angemeldet
  ist. Der Vermerk bleibt offen, der Stand geht also hoch, sobald
  sich jemand anmeldet.

Dazu eine Frist von drei Sekunden fuer den stillen Versuch, wie in
VehicleIQ. Google meldet sich nicht immer - weder mit Erfolg noch
mit Fehler -, und ohne Grenze haengt der Start daran.

Nicht uebernommen aus VehicleIQ: Dort folgt auf den gescheiterten
stillen Versuch sofort ein sichtbarer Anmeldedialog. Ein Popup
ohne Zutun des Nutzers wird von Browsern blockiert, und wer die
App nur kurz oeffnen will, bekommt ungefragt einen
Google-Anmeldeschirm. Hier wartet die App auf den Klick.

## Ein abgelaufenes Token ist keine Anmeldung

Zugriffstoken von Google leben etwa eine Stunde. Gespeichert wurde
bisher nur das Token, nicht seine Laufzeit. Folge: Nach einer
Stunde meldete die Oberflaeche weiter "Angemeldet als ...", jeder
Zugriff lief in ein 401, und der stille Nachholversuch liess ein
Fenster aufblitzen, das niemand zuordnen konnte.

Jetzt wird expires_in mitgeschrieben, abzueglich einer Minute,
damit nicht genau an der Grenze gescheitert wird. Ein abgelaufenes
Token wird gar nicht erst mitgeschickt. Antwortet Drive trotzdem
mit 401, fliegt es sofort raus - sonst wiederholt sich dasselbe
Spiel bei jedem Aufruf.

Ein Token aus einer aelteren Fassung hat keine vermerkte Grenze.
Es bekommt eine Chance, statt den Menschen grundlos abzumelden;
scheitert es, raeumt der Zugriff auf.

Das Konto bleibt gespeichert, auch wenn das Token weg ist. Der
Mensch war angemeldet, und beim naechsten Mal soll dieselbe
Adresse vorgeschlagen werden.

## Der Schalter meldet selbst an

Ein Anmeldefenster darf nur aufgehen, wenn ein Mensch etwas
angeklickt hat; beim Laden der Seite blockiert der Browser es.
Darum liess sich der Abgleich bisher nur ueber das Menue
einschalten: Der Schalter versuchte zu sichern, scheiterte an der
fehlenden Anmeldung und legte sich wieder um.

Der Klick auf den Schalter ist aber genau der erlaubte Moment.
Fehlt die Anmeldung, meldet er jetzt zuerst an und schaltet danach
ein. Lehnt der Mensch ab, geht der Schalter zurueck und sagt,
woran es lag.

## Beim Start die Anmeldung nachholen

Zugriffstoken leben eine Stunde, der Abgleich soll aber ueber Tage
hinweg einfach laufen. Wer die App oeffnet, will nicht jedes Mal
etwas anklicken, nur weil die Stunde um ist.

Beim Start wird deshalb erst leise versucht (prompt: 'none', drei
Sekunden Frist). Klappt das nicht, wird gefragt - wie in
VehicleIQ. Die fruehere Zurueckhaltung an dieser Stelle war
falsch: Sie bedeutete, dass man bei jedem Oeffnen der App
abgemeldet war, obwohl man den Abgleich eingeschaltet hat.

Zwei Bedingungen muessen erfuellt sein, sonst passiert nichts:

* Es ist ein Konto bekannt. Wer sich nie angemeldet hat, bekommt
  beim Oeffnen der App kein Google-Fenster vorgesetzt.
* Der Abgleich ist eingeschaltet. "Nur auf diesem Geraet" wird
  respektiert.

Blockiert der Browser das Fenster - was er bei einem Popup ohne
Zutun darf -, bleibt es aus. Kein Fehler, keine Meldung; der
Schalter bleibt der Weg, und der funktioniert, weil ein Klick
dahintersteht.


## Gar keine Cross-Origin-Opener-Policy

Weder `same-origin` noch `same-origin-allow-popups`.

Die Anmeldung bei Google laeuft in einem Popup; Googles Skript
beobachtet dessen window.closed, um einen Abbruch zu erkennen.
Jede COOP-Angabe laesst Chrome diesen Zugriff melden - "policy
would block the window.closed call" -, und der stille Versuch
beim Start endet sofort mit popup_closed. Das Fenster blitzt auf
und ist wieder weg.

Entschieden hat der Vergleich: VehicleIQ sendet seit jeher keine
solche Kopfzeile, und dort funktioniert die Anmeldung beim Start -
gleicher Browser, gleiches Konto, gleicher Code fuer das Token.
Der Unterschied war diese eine Zeile.

Zwischendurch stand hier, COOP sei unschuldig, weil die Anmeldung
ueber den Schalter funktioniert. Das war ein Fehlschluss: Der
Klickweg ueberlebt, weil GIS auf postMessage ausweicht; der stille
Weg haengt an window.closed und tut es nicht.

Was aufgegeben wird: COOP schirmt das eigene Fenster gegen fremde
Fenster mit einem Griff darauf ab - eine Huerde gegen
Spectre-artige Angriffe. Die App ist ohnehin nicht
cross-origin-isoliert und braucht keine Schnittstelle, die das
verlangt. Eine Schutzschicht, die die Anmeldung verhindert,
schuetzt niemanden.

Alles andere bleibt: CSP, frame-ancestors, nosniff,
Referrer-Policy, Permissions-Policy, HSTS, Resource-Policy. Die
Lockerung gilt genau einer Kopfzeile, und ein Test haelt fest,
dass sie fehlt.

## Das Konto gehoert in den dauerhaften Speicher, das Token nicht

Beim Start passierte nichts: kein stiller Versuch, kein Fenster,
keine Anmeldung. Der Grund war nicht COOP und nicht der
Popup-Blocker, sondern eine Zeile weiter oben.

Token und Konto lagen beide im sessionStorage. Der ist nach dem
Schliessen des Browsers leer. Beim naechsten Start fand
anmeldungNachholen() also kein Konto, schloss daraus "war nie
angemeldet" und kehrte sofort um - noch bevor irgendetwas
versucht wurde.

VehicleIQ merkt sich denselben Umstand als drive_verbunden im
localStorage. Das ist der Unterschied, der zaehlte.

Jetzt zwei Ablagen mit verschiedener Lebensdauer:

* Das Token bleibt in der Sitzung. Es ist ein Schluessel, lebt
  eine Stunde und hat im dauerhaften Speicher nichts zu suchen.
* Das Konto wandert in den localStorage. Dass jemand angemeldet
  war und mit welcher Adresse, muss den Neustart ueberleben.

Ein Konto, das noch aus der alten Fassung in der Sitzung liegt,
wird uebernommen statt verworfen. Abmelden raeumt beide Ablagen.

Dazu ein zweiter Fehler derselben Art: anmeldungNachholen() fragte
sync.istAktiv(), laeuft aber vor beimStart. Bis dahin steht dort
nur die Vorgabe "an" - wer "nur auf diesem Geraet" gewaehlt hat,
haette trotzdem ein Fenster bekommen. Gelesen wird jetzt der
gespeicherte Schalter.

## Vermerk "hier arbeitet jemand mit Drive"

Dass die Anmeldung beim Start nachgeholt werden soll, hing am
gespeicherten Konto. Das Konto wird aber ueber einen zweiten
Aufruf geholt (userinfo), und der darf scheitern - dann bleibt
nichts zurueck, und der naechste Start faengt wieder bei null an.

Darum ein eigener Vermerk im dauerhaften Speicher, gesetzt
unmittelbar nach erfolgreicher Anmeldung und vor dem Abruf der
Adresse. Er beantwortet genau eine Frage: War hier schon einmal
jemand mit Drive zugange? Die Adresse ist davon unabhaengig; sie
wird nur fuer die Anzeige gebraucht.

Abmelden loescht beides. Sonst kaeme beim naechsten Start wieder
ein Anmeldefenster fuer jemanden, der sich gerade abgemeldet hat.

Henne und Ei: Auf einem Geraet, das vor dieser Aenderung benutzt
wurde, steht der Vermerk noch nicht. Dort muss man sich einmal
ueber den Schalter anmelden; ab dem naechsten Start laeuft es von
selbst. Nachtraeglich erraten laesst sich das nicht - es gibt
keine Spur im dauerhaften Speicher, aus der hervorginge, dass
jemand Drive benutzt hat.

## Der Anmeldebalken als Auffangnetz

Die automatische Anmeldung beim Start kann scheitern, ohne dass
etwas kaputt ist:

Der stille Versuch (prompt: 'none') braucht Zugriff auf die
Google-Sitzung ueber Drittanbieter-Cookies. Sperrt der Browser
sie, findet das Fenster keine Sitzung, schliesst sofort und
meldet popup_closed - das Aufblitzen unter einer Sekunde.

Das Fenster danach kann der Popup-Blocker abfangen, weil kein
Klick dahintersteht.

Beides laesst sich von hier aus nicht erzwingen, die
Ratlosigkeit danach schon. Dafuer der Balken: Ist der Abgleich
eingeschaltet und niemand angemeldet, steht er oben mit dem
Konto, das gemeint ist, und einem Knopf. Ein Klick darf ein
Fenster oeffnen, und das ist der ganze Unterschied.

Wer das nicht will, kann in den Einstellungen seines Browsers
Pop-ups fuer diese Seite erlauben; dann greift auch der Versuch
beim Start. Vorschreiben laesst sich das niemandem.

## Ein leerer Stand ist dasselbe wie kein Stand

Die Schutzregel beim Umschalten fragte, OB in Drive etwas liegt:

    if (!fern) { ... nicht laden ... }

Sie hat nie gefragt, WAS dort liegt. In Drive lag ein Stand - mit
einem Haushalt "Mein Zuhause" und null Geraeten, so wie ihn die App
beim ersten Start anlegt. Das Objekt war vorhanden, also lief die
Pruefung durch, und sieben erfasste Geraete wurden gegen nichts
eingetauscht.

Geprueft wird jetzt der Inhalt. istLeer() zaehlt die Geraete ueber
alle Haushalte; null Geraete ist leer, egal wie viele Haushalte
darin stehen. Abgelehnt wird nur, wenn die Gegenseite leer und die
eigene es nicht ist - leer gegen leer ist kein Verlust und darf
nicht klemmen.

Dazu zwei Dinge in der Oberflaeche:

Die leere Seite der Wahl ist gesperrt und nennt den Grund. Sie
bleibt sichtbar, damit niemand sie sucht.

Das Zurueckholen hat einen Knopf bekommen.
sicherungWiederherstellen() gab es laengst, aufrufbar war es nur
ueber die Konsole - waehrend der Dialog "laesst sich zurueckholen"
verspricht. Ein Versprechen ohne Knopf ist im Ernstfall nichts
wert, und der Ernstfall ist genau der Moment, in dem niemand eine
Konsole oeffnen will.

Und: Schlaegt eine Wahl fehl, wird sie wieder angezeigt. Vorher
blieb der Mensch mit einer Meldung zurueck und ohne Moeglichkeit,
anders zu entscheiden.

## Eine offene Wahl wird gezeigt, nicht beschrieben

Beim Einschalten ueber den Schalter kam die Antwort
entscheidungNoetig zurueck, und die Oberflaeche schrieb dazu:
"Beide Seiten haben sich geaendert. Die Auswahl triffst du in der
Geraeteakte." Dieser Satz stammte aus einem frueheren Entwurf, in
dem der Dialog dort lag. Inzwischen liegt er in der Uebersicht -
der Satz verwies also ins Leere.

Sichtbar war das als Schalter, der nichts tut: kein Dialog, kein
Abgleich, und eine Meldung, die auf eine Stelle zeigt, an der
nichts zu finden ist. Der Abgleich bleibt dabei aus, denn
einschalten() schaltet erst nach der Entscheidung ein.

Jetzt oeffnet auch dieser Weg den Dialog. Ein Test geht alle
Stellen durch, die auf entscheidungNoetig reagieren, und verlangt,
dass jede driveWahlZeigen aufruft. Eine Antwort, die eine
Entscheidung verlangt, darf nie nur beschrieben werden.

## Der Wahldialog war nicht bedienbar

Drei Dialoge trugen die Klasse drive-blatt: das Drive-Fenster, die
Erstfrage und die Wahl. Der Wahldialog suchte seine Knoepfe mit

    document.querySelector('.drive-blatt')

und bekam damit den ersten im Dokument. Oeffnete man die Wahl aus
dem Drive-Fenster heraus - und genau so geht es ueber den Schalter
-, blieb das Drive-Fenster offen, lag davor in der Reihenfolge,
und die Klicks wurden dort angemeldet. Sichtbar war ein Dialog,
auf dem nichts reagierte.

Drei Aenderungen:

zeige() gibt den eingefuegten Knoten zurueck. Wer eigene Klicks
verdrahtet, nimmt ihn, statt im Dokument zu suchen.

Der Wahldialog bekommt eine eigene Klasse, drive-wahl-blatt.

Vor dem Oeffnen wird das Drive-Fenster geschlossen. Zwei Blaetter
uebereinander sind in keinem Fall richtig.

## Die Wahl laesst sich doch wegklicken (ueberholt frueheren Beschluss)

Frueher stand hier, der Wahldialog duerfe kein Schliessen-Kreuz
haben, damit der Abgleich nicht in der Schwebe bleibt. Das war
falsch herum gedacht.

In der Schwebe bleibt nichts: Ohne Entscheidung bleibt der
Abgleich aus - derselbe Zustand wie vorher. Ein Fenster ohne
sichtbaren Ausgang ist dagegen eine Falle fuer jeden, der Escape
nicht kennt. Escape schloss es ohnehin immer; sichtbar war das
nur nicht.

Jetzt gibt es ein Kreuz, und wer es benutzt, liest, woran er ist:
"Der Abgleich bleibt aus, bis du dich fuer einen Stand
entscheidest."

## Abgleichlogik nach VehicleIQs Vorbild

Punkte 3, 5, 6 und 7 aus docs/vehicleiq-vorbild.md.

**Keine Frage, wenn es nichts zu entscheiden gibt.** Enthaelt eine
Seite kein einziges Geraet, gewinnt die volle Seite ohne
Rueckfrage. Vorher wurde gefragt und die leere Seite stand als
Wahl daneben - das hat sieben erfasste Geraete gekostet. Eine
Frage, die man falsch beantworten kann, stellt man nur, wenn es
wirklich etwas zu entscheiden gibt. Dasselbe gilt, wenn beide
Seiten inhaltlich uebereinstimmen und sich nur die Zeitstempel
unterscheiden - das ist nach jedem Geraetewechsel der Normalfall.

Verglichen werden dabei nur die Objekte, ohne ihre Zeitstempel.
Felder ausserhalb gehoeren nicht zum Inhalt. Laesst sich nicht
vergleichen, wird nicht behauptet, es sei dasselbe.

**"Neuer" ist Vorsicht, kein Fehler.** Hat ein anderes Geraet
inzwischen geschrieben, wird nicht ueberschrieben - das ist genau
das gewuenschte Verhalten. Rot waere das falsche Signal: Es ist
nichts kaputt, es ist etwas verhindert worden. Dafuer gibt es
jetzt lage.fremderStand; der Vermerk bleibt offen, und beim
naechsten Abgleich entscheidet sich, welcher Stand gilt.

**Nach dem Laden noch einmal nachsehen.** Zwischen dem Lesen am
Anfang und dem Zurueckschreiben liegt der Weg zu Drive und zurueck
- Sekunden, in denen jemand etwas eingetippt haben kann. Steht
lokal inzwischen ein anderer Stand, wird noch einmal
zusammengefuehrt statt ueberschrieben.

**Nicht hochladen, was schon oben ist.** Traegt die Datei in Drive
denselben Stand, kostet eine weitere Uebertragung Datenvolumen und
aendert nichts.
