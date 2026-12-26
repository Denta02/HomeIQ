## Die Zurück-Taste führt zurück

Ohne Zutun beendet die Zurück-Taste von Android die Activity. Auf
einer App, die aus mehreren Seiten besteht, ist das falsch: Wer aus
der Übersicht in ein Gerät gegangen ist, erwartet mit Zurück die
Übersicht und nicht den Startbildschirm des Telefons. VehicleIQ
macht es seit jeher richtig.

Drei Stufen, in dieser Reihenfolge:

1. **Die Seite fragen.** Ist ein Menüblatt oder ein Belegformular
   offen, macht die Seite das zu und meldet "erledigt". Ein Zurück,
   das ein offenes Blatt überspringt und gleich die Seite wechselt,
   fühlt sich an wie ein Fehlgriff - und beim Formular wäre die
   halb ausgefüllte Eingabe weg.
2. **Eine Seite zurück** im Verlauf der WebView.
3. **Beenden, aber erst beim zweiten Druck** innerhalb von zwei
   Sekunden, mit einem Hinweis dazwischen.

### Warum ein eigenes Modul

Die Java-Seite kann nicht wissen, was gerade offen ist, und die
Seiten wissen es jeweils nur für sich: Die Übersicht hat ein
Menüblatt, die Geräteakte zusätzlich das Belegformular, und was
morgen dazukommt, weiß heute niemand. `zurueck.js` kennt deshalb
keinen einzigen Dialog - es kennt nur die Reihenfolge. Jede Seite
meldet an, was sie zumachen kann, und Android fragt über
`window.HomeIQ.zurueck()` genau einmal nach.

Zuletzt angemeldet heißt zuerst gefragt: Was später aufging, liegt
oben und geht zuerst zu. Und pro Druck geht genau eines zu - zwei
offene Blätter brauchen zweimal Zurück, so wie man es erwartet.

Ein Helfer, der eine Ausnahme wirft, wird übersprungen statt die
Taste lahmzulegen. Sonst ließe sich die App nicht mehr schließen,
und niemand wüsste warum.
