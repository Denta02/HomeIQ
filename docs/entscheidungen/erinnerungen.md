## Erinnerungen an Fristen und Ansprüche

Übernommen aus VehicleIQ (`ErinnerungReceiver`), mit einer
Änderung am wichtigsten Punkt.

### Wer entscheidet

`public/js/erinnerungen.js` macht aus dem Datenstand eine Liste:
Titel, Text, Datum, Vorlauf. Die Java-Seite weiß nichts von
Geräten, Ansprüchen oder Fristen - sie weckt das Telefon und
zeigt an, was in der Liste steht.

Das ist der Unterschied zu VehicleIQ, wo die Entscheidung am
Format des Datums hängt ("YYYY-MM" heißt mit Vorwarnung). HomeIQ
hat taggenaue Fristen, und wie viel Vorlauf eine braucht, steht in
den Daten: Aufgaben tragen `vorlaufTage` am Eintrag, weil eine
Heizungswartung anders vorbereitet werden will als ein
Filterwechsel.

### Vorlauf

Eine Wartung, die heute fällig wird, kann man heute erledigen.
Eine Gewährleistung, die heute endet, ist heute zu spät. Für
Ansprüche zählt die Meldung VORHER: 30 Tage, die Spanne, in der
eine Rüge noch in Ruhe möglich ist - Beleg suchen, Händler
anschreiben, auf Antwort warten.

Es ist dieselbe Zahl, die `anspruchsAuskunft` benutzt, um "bald"
zu färben. Zwei Vorstellungen von "bald" in einer App hieße: Die
Liste sagt das eine, die Meldung das andere.

### Was nicht gemeldet wird

Ohne Datum nichts: Ein Termin, von dem niemand weiß, wann er ist,
lässt sich nicht melden. Er steht in der App, und dort gehört er
hin.

Was einmal gemeldet wurde, wird nicht wieder gemeldet - dafür ein
Verzeichnis in den SharedPreferences. Eine App, die jeden Morgen
dieselbe abgelaufene Frist meldet, wird stummgeschaltet, und dann
meldet sie auch die nächste nicht mehr.

Das Verzeichnis wird aufgeräumt, sobald es eine Frist nicht mehr
gibt. Sonst wächst es ewig - und eine erledigte Wartung, die ein
Jahr weiterrückt, bekäme einen neuen Eintrag, während der alte
stehen bliebe.

Mehr als drei auf einmal werden zusammengefasst. Nach einer
Neuinstallation wäre sonst alles Fällige auf einen Schlag einzeln
durchs Display gerauscht.

### Technisch

- Täglich 09:00, ungenauer Alarm (`setAndAllowWhileIdle`). Eine
  Frist braucht keine Minutengenauigkeit, und ein exakter Alarm
  bräuchte eine Sonderberechtigung, die Google begründet sehen
  will.
- Der Alarm wird nach jedem Auslösen neu geplant, und zusätzlich
  bei BOOT_COMPLETED und MY_PACKAGE_REPLACED: Ein Alarm überlebt
  weder Neustart noch Update.
- Kanal mit IMPORTANCE_HIGH. Eine Frist, die man erst beim
  nächsten Entsperren in der Leiste entdeckt, ist womöglich schon
  abgelaufen.
- POST_NOTIFICATIONS wird erst erfragt, wenn es wirklich Termine
  gibt, und nur einmal. Gleich beim ersten Start zu fragen, wenn
  die App noch leer ist, heißt: Der Mensch sagt Nein, weil er
  nicht weiß, wofür - und danach ist die Frage verbraucht.
- Die Liste geht bei jedem Speichern hinüber, aber nur, wenn sie
  sich geändert hat. Sonst würden die Alarme bei jedem Tastendruck
  neu geplant.
