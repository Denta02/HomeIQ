## Die Kontoauswahl schickt die App in den Hintergrund

Vierter Anlauf am selben Fehler, und diesmal über einen Weg, an den
niemand gedacht hatte.

Beim ersten Start denkt sich die App ein leeres "Mein Zuhause" aus,
damit es etwas gibt, woran man anlegen kann. Seit dem letzten Umbau
geht dieses Zuhause nicht mehr über `sync.aenderung` - es wird nur
lokal geschrieben, damit kein Upload geplant wird. Das genügte
nicht.

Die Kontoauswahl von Google ist eine eigene Activity. Sie zu öffnen
heißt: HomeIQ geht in den Hintergrund. Und `onPause` ruft
`sofortSchreiben()` - mit gutem Grund, denn ein Mensch, der die App
wegwischt, soll seinen zuletzt getippten Eintrag nicht verlieren.
`sofortSchreiben` liest dafür den lokalen Stand und schickt ihn
nach Drive.

Also ging der Platzhalter in genau dem Augenblick nach Drive, in
dem die Anmeldung das Konto dafür besorgte - Sekunden bevor der
Abgleich dort nachgesehen hätte. Danach war Drive leer, der
Abgleich fand nichts mehr zu übernehmen, und auf dem Bildschirm
blieb "Noch kein Gerät erfasst" stehen. Dass nichts angezeigt
wurde, war kein zweiter Fehler, sondern die Folge.

### Die Sperre sitzt unten

`sync` weiß jetzt, dass ein Stand ein Platzhalter ist, und
`schreiben()` lässt ihn nicht durch. Nicht die Aufrufer: Es gibt
fünf Wege nach Drive - `aenderung`, `sofortSchreiben`, `nachholen`,
der Zeitgeber und der Wechsel in den Hintergrund -, und sie führen
alle durch diese eine Funktion. Eine Regel an fünf Stellen ist
keine Regel; das ist dieselbe Lehre wie beim Belegverlust.

Die erste echte Änderung hebt die Sperre auf. Ab da hat ein Mensch
etwas angelegt, und dann ist es ein Datenstand.

### Was der Testlauf dabei gefangen hat

Der Belegabgleich schreibt Drive-Kennungen in den Datensatz und
speichert. Das ist Buchhaltung und keine Änderung - es darf nicht
als "hier hat jemand getippt" gelten, sonst verteidigt der
Hintergrundabgleich einen Stand, den niemand angefasst hat.

Der erste Versuch dafür war ein Parameter: `speichern(technisch)`.
Er fiel sofort über die beiden `.then(speichern)` an anderer
Stelle, die den Wert des Vorgängers als Argument durchreichen -
plötzlich war jedes Anlegen eines Haushalts "technisch". Drei Tests
wurden rot, darunter der, der den während des Abgleichs angelegten
Haushalt schützt.

Jetzt ist es eine eigene Funktion, `speichernTechnisch()`. Ein
Schalter, den ein vergessenes `.then` umlegen kann, ist keiner.
