## Ein Ende für alles, was hängen bleiben kann

Am 26.12.2026 stand der Ladebalken endlos oben auf dem Telefon.
Irgendetwas lief, niemand konnte sagen was, und fertig wurde es
nie.

Der Grund: **HomeIQ hatte nirgends ein Zeitlimit.** Antwortet Drive
nicht - oder, in der App, die Brücke nach Java -, bleibt das
Versprechen offen. Für immer. Das ist schlimmer als ein Fehler,
denn es sieht aus wie Arbeit.

Im Vergleich mit VehicleIQ stand dieser Punkt schon auf der Liste:
Dort hat die empfindlichste Stelle - der stille Token - seit Langem
ein Limit von drei Sekunden.

### Drei Grenzen

- **Daten aus Drive lesen: 25 Sekunden.** Hier kommt eine ganze
  Datei herüber.
- **Daten nach Drive schreiben: 20 Sekunden.** Die Antwort ist nur
  eine Bestätigung.
- **Belege, hoch wie runter: 60 Sekunden.** Hier gehen die großen
  Dateien durch, auf Android zusätzlich über die Brücke. Großzügig
  bemessen: Es soll nicht abbrechen, was nur langsam ist, sondern
  enden, was nie zurückkommt.

Ein überschrittenes Limit ist ein gewöhnlicher Fehler. Er wird
gemeldet, der offene Stand bleibt stehen und wird beim nächsten
Mal nachgeholt. Nichts geht verloren.

### Was danach noch eintrifft, zählt nicht mehr

`Zeitlimit.um` antwortet genau einmal. Käme die späte Antwort noch
durch, bekäme der Aufrufer zwei auf dieselbe Frage - und die
zweite träfe auf einen Zustand, der inzwischen weitergezogen ist.

### Und ein Netz unter dem Balken

Der Ladebalken geht nach anderthalb Minuten von selbst aus, auch
wenn niemand seine Marke zurückgegeben hat. Die Zeitlimits oben
sorgen dafür, dass das kaum vorkommt; dies ist der Fall, dass
jemand beim Programmieren eine Marke vergisst. Ein Balken, der nie
endet, behauptet Arbeit, wo nichts mehr geschieht.
