## Der erste Start muss nach dem Konto fragen

`anmeldungNachholen()` hatte eine Zeile, die so aussah wie
Rücksichtnahme:

```js
if (!st.verbunden && !st.konto) return Promise.resolve(false);
```

Gemeint war: Wer nie mit Drive gearbeitet hat, soll nicht mit einem
Anmeldefenster überfallen werden. Tatsächlich ausgeschlossen hat
sie genau den Fall, in dem das Fenster am nötigsten ist - den
ersten Start nach einer Neuinstallation. Dort steht beides auf
leer: kein Konto, nie verbunden.

Die Folge war still und darum schlimm. Die App startete, zeigte ein
frisch angelegtes, leeres "Mein Zuhause", und wer nicht von selbst
ins Menü ging und sich anmeldete, arbeitete ab da in einer zweiten
Datenhaltung neben seinen eigentlichen Daten. Am 25.12.2026 hat
dieses leere Zuhause sieben Geräte in Drive überschrieben.

In der App wird jetzt gefragt. Die Kontoauswahl ist ein Fenster des
Systems, sie kommt an einer Stelle, an der ohnehin nichts anderes
zu tun ist, und ohne Anmeldung kann die App nichts von dem, wofür
sie installiert wurde.

Im Browser bleibt es beim alten Verhalten. Dasselbe wäre dort ein
Pop-up, das niemand angefordert hat - die meisten Browser schließen
es ungefragt weg, und wer HomeIQ nur lokal nutzen will, hat mit
Google nichts zu schaffen. Die Unterscheidung hängt an
`bruecke()`, also daran, ob die Seite in der App läuft.

"Nur auf diesem Gerät" gilt weiter, auch in der App: Der
gespeicherte Schalter wird vor dem Fenster gelesen, nicht danach.
