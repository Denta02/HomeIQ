<!-- Eigene Datei statt Anhang an entscheidungen.md: Jeder Zweig,
     der ans Ende derselben Datei schreibt, kollidiert mit jedem
     anderen. Ein Beschluss, eine Datei. -->

## Datenschutz und Konto löschen mit Pro

Stand 31.12.2026. Schritt 2, zweiter Teil.

"Auf unseren Servern liegt nichts" stimmt seit dem ersten Pro-Eintrag
nicht mehr. Datenschutzerklärung, Nutzungsbedingungen und die
Konto-löschen-Seite sagen jetzt, was dort steht: E-Mail, Pro-Status,
Verbrauch im Monat.

- **Zwei Knöpfe, nicht einer.** Wer nur sein Drive aufräumen will,
  soll dabei nicht nebenbei Pro verlieren.
- **Laufendes Pro ist nicht löschbar.** Vorgabe von Dennis: Pro ist ein
  Vertrag, ein Klick beim Aufräumen darf ihn nicht beseitigen. Der
  Server lehnt ab (`409 PRO_AKTIV`), die Seite zeigt den Knopf erst
  nach dem Ende von Pro. Das gilt auch für von Hand freigeschaltete
  Konten. Gelöscht wird nur der geprüfte Stand, damit ein Kauf im
  selben Augenblick nicht mit verschwindet.
- **Ist Pro beendet, verschwindet der Eintrag von selbst.** Vorgabe von
  Dennis. Der Server sucht höchstens einmal am Tag nach Einträgen,
  deren `gueltigBis` vorbei ist, angestoßen von einer gewöhnlichen
  Statusabfrage. Unbefristete Einträge betrifft das nicht. In Drive
  und auf dem Gerät wird dabei nichts gelöscht.
- **Käufe bleiben dabei vorerst stehen** (Einträge mit
  `purchaseToken`). Verlängert sich ein Abo, kann unser Datum für
  kurze Zeit veraltet sein.
- **Wer löscht, sagt allein das geprüfte Token.** Eine Adresse in der
  Anfrage wird nicht gelesen.
- **Endgültig, ohne Papierkorb.** Anders als in Drive. Die Seite sagt
  es vorher.
- **"Nicht feststellbar" ist nicht "nichts da".** Bei einer Störung
  behauptet die Seite nicht, es gebe keinen Eintrag.

Nachgeholt wurde dabei die KI-Hilfe bei Störungen: Sie überträgt
Gerät, Beschreibung und Seiten der Anleitung und fehlte bisher in der
Erklärung.

### Offen

- Mit dem Abo (Schritt 3): Auch gekaufte Einträge automatisch
  entfernen, aber erst, wenn Google bestätigt, dass das Abo beendet
  ist. Ohne das stimmt die Zusage in der Datenschutzerklärung für
  Käufe nicht. Dasselbe gilt vor dem Löschen über den Knopf. Die Seite muss sagen, dass man in Google Play
  kündigt, und Käufe gehören in die Datenschutzerklärung.
- Wer trotz laufendem Pro eine Löschung verlangt, schreibt an die
  Adresse auf der Seite. Das ist dann ein Einzelfall von Hand.
- Die Texte sind nach dem gebaut, was die App tut. Rechtlich geprüft
  hat sie niemand.
