## Die KI liest die Anleitung

Der Knopf "KI um Rat fragen" stand seit dem Entwurf in der
Störungsmaske - abgeschaltet, mit dem Hinweis "Im Prototyp ohne
Modellanbindung". Jetzt tut er etwas.

Der "Balken", in dem man sein Problem aufführt, war ebenfalls
schon da: das Feld "Was ist passiert?". Zwei Dinge für dasselbe
nebeneinander zu stellen hätte nur verwirrt.

### Erst das Gatter, dann das Modell

`Selbsthilfe.bewerteAnliegen` entscheidet vor jedem Aufruf:

- **Notfall** (Gasgeruch, Rauch) schlägt alles. Dann gibt es keine
  Ferndiagnose, sondern eine Handlungsanweisung - und zwar ohne
  dass irgendetwas das Haus verlässt.
- **Gesperrt** (Gasheizung, feste Elektrik, Druckbehälter): kein
  Modell, Verweis auf den Fachbetrieb.
- **Eingeschränkt** (die meisten Haushaltsgeräte): beraten ja,
  Gehäuse öffnen nein. Steht als Regel im Auftrag.

Die Prüfung läuft zweimal: einmal für den Knopf und noch einmal in
`ratHolen`. Ein Knopf ist Darstellung; die Entscheidung gehört an
die Stelle, an der es ernst wird.

### Die Anleitung vor dem Netz

Liegt zum Gerät eine Anleitung als Foto oder PDF, geht sie mit -
bis zu drei Seiten. Was dort steht, kennt das Gerät besser als
jede Suche: die Fehlercodetabelle, welcher Filter wo sitzt, die
Reinigungsschritte.

Liegt nichts vor, sucht das Modell im Netz. Unter der Antwort
steht, welcher der beiden Wege es war - das ist der Unterschied
zwischen "steht in deinem Heft" und "habe ich irgendwo gefunden".

### Der zweite Weg herein darf nicht laxer sein

`hilfe` ist der erste Zweck, der eine Frage stellt **und** Dateien
mitschickt. Die Textzwecke durften bisher keine Datei haben - mit
gutem Grund: Eine Datei an dieser Stelle wäre ein Weg, die
Dateiprüfung zu umgehen.

Also gilt für `hilfe` dieselbe Prüfung wie für die Dateizwecke:
nur `data:`-URLs, nur erlaubte Formate, und höchstens drei Seiten.
Für `handbuch` bleibt das Verbot unverändert.

### Simulation statt Leitung

`test/hilfe-simulation.test.js` spielt den ganzen Weg durch -
Gatter, Zusammenbau, Serverprüfung, Antwort - mit einem erfundenen
Modell. Kein Konto, keine Leitung, kein Geld, und trotzdem fällt
auf, wenn eine der Stellen nicht passt: dass die Gasheizung nicht
durchkommt, dass der Gasgeruch die Kategorie schlägt, dass vier
Seiten abgelehnt werden und ein .exe erst recht, und dass die
Handbuchsuche weiterhin keine Datei mitschicken darf.
