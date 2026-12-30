<!-- Eigene Datei statt Anhang an entscheidungen.md: Jeder Zweig,
     der ans Ende derselben Datei schreibt, kollidiert mit jedem
     anderen. Ein Beschluss, eine Datei. -->

## Pro-Anzeige: Menü und Hinweise

Stand 30.12.2026. Schritt 2, erster Teil.

Entschieden wird auf dem Server, bei jeder KI-Anfrage. Die
Oberfläche zeigt nur an (`prostatus.js`).

- **Menü:** Eintrag "HomeIQ Pro" mit Stand und Restkontingent,
  dahinter ein Blatt mit dem, was Pro bringt und was kostenlos
  bleibt. Kennt der Server kein Pro, steht nirgends etwas davon.
- **KI-Knöpfe:** Wer angemeldet und nachweislich ohne Pro ist, sieht
  statt des Knopfes einen Hinweis. Ein Knopf, der abgewiesen wird,
  wäre eine Falle: Die Rechnung wäre dann schon fotografiert.

### "Weiß ich nicht" ist nicht "kein Pro"

Kein Netz, gestörter Server, abgelaufenes Token: Es bleibt der letzte
bekannte Stand, je Konto auf dem Gerät gemerkt. So hält es VehicleIQ.

### Der Start wartet auf nichts

Die Übersicht fragt den Server erst, wenn jemand das Menü öffnet. Die
Geräteakte fragt, nachdem sie steht, höchstens alle zehn Minuten; eine
Absage wird immer neu geprüft. Neu gezeichnet wird nur, wenn sich
etwas ändert und niemand gerade tippt.

### Genannt wird nur, was es gibt

Das Blatt verspricht nichts Künftiges und hat keinen Kaufknopf, bis
man kaufen kann. Drive und mehrere Haushalte stehen dort erst, wenn
sie wirklich zu Pro gehören.
