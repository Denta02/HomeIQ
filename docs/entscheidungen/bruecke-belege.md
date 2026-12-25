## Belege über die Android-Brücke

Der Vertrag im Kopf von `drive.js` nannte `driveBelegListe`,
`driveBelegSichern`, `driveBelegHolen` und `driveBelegEntfernen`
seit jeher. Angeboten hat der Adapter sie nicht. Im WebView blieb
`plattform().belege` damit falsch, und kein Beleg ging je nach
Drive - stillschweigend, denn ein Abgleich, den niemand startet,
meldet auch keinen Fehler.

Drei Antworten sind kein JSON, und daran waere der bisherige
Antwortweg gescheitert, der alles durch JSON.parse schickt:

- Die Drive-Kennung nach dem Sichern ist eine nackte Zeichenkette.
- Das Token ist Text.
- Ein Beleg ist eine Datei.

Darum entscheidet die Antwort jetzt nach Art: Erfolg (sichern,
anmelden, abmelden, jetztSichern, belegEntfernen), Text
(belegSichern, tokenHolen), Datei (belegHolen), sonst JSON.

Dateien gehen als Daten-URI ueber die Bruecke. Sie traegt den Typ
mit, sodass hier nichts geraten werden muss - ohne richtigen Typ
zeigt der Betrachter spaeter ein leeres Blatt. Eine Antwort, die
keine Daten-URI ist, faellt auf: Ein Beleg, der als leer
durchgeht, gilt als verschwunden und wird beim naechsten Abgleich
neu hochgeladen.

Hinauf wandelt FileReader um, nicht eine eigene Schleife. Bei
einem 8-MB-Handbuch ist das der Unterschied zwischen einem
Augenblick und einer haengenden Seite. Ohne FileReader (Testlauf)
der langsamere Weg ueber arrayBuffer - dasselbe Ergebnis, und die
Umwandlung bleibt prueftbar.

Fehlt der Bruecke eine der vier Methoden, fehlt sie auch im
Adapter: `belegListe` ist dann gar nicht da, und die anderen drei
scheitern mit einer Begruendung, die man anzeigen kann. Eine
aeltere App auf demselben Server darf nicht an einem Knopf
scheitern, den sie nicht bedienen kann.

## Gründe, die mehr sind als ein Fehlertext

`sync.js` fragt `e.grund === 'neuer'` ab und zeigt dann "wartet"
statt Rot: Es ist nichts kaputt, es ist etwas verhindert worden.
Über die Brücke kam bisher nur Text, also wurde auf Android aus
einer verhinderten Überschreibung eine rote Meldung.

Android stellt den Grund dem Text voran - "neuer: In Drive liegt
ein neuerer Stand." Der Adapter kennt vier (neuer, berechtigung,
netz, speicher) und schneidet den Vorsatz ab. Ein gewöhnlicher
Text bleibt gewöhnlich, auch einer mit Doppelpunkt: Nur die vier
bekannten Wörter zählen als Grund.

## Belege anzeigen

Die Seite öffnete einen Beleg mit `window.open(blobUrl)`. Im
Browser erscheint er damit; in einer WebView passiert nichts, und
zwar lautlos: Es gibt kein zweites Fenster, und eine blob:-Adresse
lässt sich an keine andere App weiterreichen.

Also über die Brücke: Die Datei geht als base64 hinüber, Android
legt sie in seinen Zwischenspeicher und übergibt sie per
FileProvider dem Betrachter des Geräts. Dieselbe Lösung wie in
VehicleIQ.

Der Ordner wird bei jedem Öffnen leer geräumt. Was einmal
angesehen wurde, hat im Zwischenspeicher nichts mehr verloren -
sonst sammeln sich dort Rechnungen, die niemand mehr sucht und
niemand mehr löscht.

Der Dateiname bekommt eine Endung, wenn er keine hat. Viele Apps
schauen auf die Endung und nicht auf den MIME-Typ; ein "Rechnung"
ohne Punkt öffnet deshalb oft gar nichts, auch wenn der Typ
stimmt.

Fehlt der Brücke die Methode - ältere App auf demselben Server -,
bleibt es beim alten Weg. Im Browser ist der richtig.
