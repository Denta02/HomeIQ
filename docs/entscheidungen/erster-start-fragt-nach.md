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

**Nachtrag 31.12.2026: Erst die Frage, dann Google.** Wunsch von
Dennis, wie bei VehicleIQ. Beim allerersten Start erscheint nicht mehr
sofort die Kontoauswahl, sondern "Möchtest du deine Daten mit Google
Drive synchronisieren?".

- **Ja** öffnet die Anmeldung. Ein leeres Gerät übernimmt, was in
  Drive liegt. Wird das Google-Fenster geschlossen, folgt die Frage
  aus `offline-frage.md`.
- **Nein** heißt offline, auch bei den nächsten Starts.
- **Weggetippt** ist in der App keine Entscheidung: Ruhe für diese
  Sitzung, der nächste Start fragt wieder. Im Browser gilt es wie
  bisher als "nur auf diesem Gerät".

Der Grund für das Fenster vom 25.12. gilt weiter: Wer HomeIQ schon
benutzt hat, darf nicht unbemerkt mit einer leeren zweiten
Datenhaltung anfangen. Deshalb sagt die Frage, dass vorhandene Daten
nur mit "Ja" aus Drive kommen.
