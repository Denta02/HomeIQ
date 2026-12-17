# Was aus einem Foto wohin kommt

Verbindlich für beide Scans. Wer den Auftrag ans Modell ändert,
ändert zuerst diese Tabelle.

Drei Regeln stehen über allem:

1. **Das Modell liest, der Code entscheidet.** Zahlen und Daten
   kommen als Text zurück und werden hier umgerechnet. Auswahlfelder
   kommen aus einer festen Liste; was nicht darin steht, wird
   verworfen.
2. **Was nicht dasteht, bleibt leer.** Kein Erfinden, kein Raten.
   Unsicheres wird gemeldet, nicht gefüllt.
3. **Nichts wird gespeichert.** Das Ergebnis füllt das Formular. Was
   darin steht, entscheidet der Mensch.

## Rechnung

| Auf dem Beleg | Feld im Formular |
|---|---|
| Artikelbezeichnung der Zeile | Name |
| Marke in der Zeile oder im Artikeltext | Hersteller |
| Typbezeichnung in der Zeile | Modell |
| Warengruppe, soweit erkennbar | Kategorie (nur aus der festen Liste) |
| Einzelpreis brutto der Zeile | Preis |
| Endbetrag — **nur wenn genau ein Gerät auf dem Beleg steht** | Preis |
| Firma im Kopf des Belegs | Verkäufer |
| „neu", „B-Ware", „gebraucht", Privatverkauf | Gekauft als (nur aus der festen Liste) |
| Herstellergarantie in Monaten | nur als Hinweis, kein Feld |

### Die drei Daten

| Beschriftung | Zwischenfeld | Formular |
|---|---|---|
| Lieferdatum, Liefertermin, geliefert am, Versanddatum, Übergabe | `lieferdatum` | **Übergabe** |
| Bestelldatum, Bestellung vom, Auftragsdatum, Order date | `bestelldatum` | **Vertragsschluss** |
| Rechnungsdatum, Belegdatum, Datum, Kaufdatum, Bon vom | `kaufdatum` | springt für beide ein |

* **Übergabe** = Lieferdatum, sonst Belegdatum, sonst Bestelldatum.
* **Vertragsschluss** = Bestelldatum, sonst Belegdatum — und bleibt
  leer, wenn er auf denselben Tag fällt wie die Übergabe.

Das Bestelldatum springt zuletzt ein, und es wird gesagt: „Übergabe
aus dem Bestelldatum übernommen – kam das Gerät später an, beginnt
die Frist später." Rechtlich beginnt die Gewährleistung mit der
Ablieferung, die Wochen danach liegen kann; die Frist endet dann in
Wirklichkeit später als gerechnet. Gar kein Datum ist trotzdem
schlechter: Dann läuft überhaupt keine Frist, und das Gerät steht
ohne Gewährleistung da.

Warum zwei Felder: Die Gewährleistung läuft ab Übergabe
(§ 438 Abs. 2 BGB), die Zwölf-Monats-Verlängerung nach
Nacherfüllung hängt dagegen am Vertragsdatum (§ 475e Abs. 5 BGB,
Verträge ab 31.07.2026). Wo beides zusammenfällt, genügt ein Feld.

**Nicht verwendet:** Zahlungsdatum, Zahlungsziel, Fälligkeit,
Leistungszeitraum, Garantieende, Druckdatum.

**Keine Geräte:** Versand, Pfand, Rabattzeilen, Garantieverlängerung
als Posten, Montage, Altgerätmitnahme.

### Tag oder Monat zuerst

`06/12/2026` ist der 6. Dezember oder der 12. Juni — das entscheidet
nicht die Zahl, sondern die Herkunft des Belegs. Deshalb die
Aufgabenteilung:

* Kann der Code es aus den Zahlen entscheiden (`15/08/2026` — 15 ist
  kein Monat), entscheidet der Code.
* Sonst entscheidet das Modell: Es sieht Sprache, Währung und
  Anschrift und gibt seine Lesart als `YYYY-MM-DD` zurück.
* Der Code prüft diese Lesart gegen den Druck: Tag, Monat und Jahr
  müssen als Zahlen auf dem Beleg vorkommen. Sonst wird sie verworfen.
* Ein so gedeutetes Datum wird gefüllt **und** gemeldet:
  „06/12/2026 als 6. Dezember 2026 gelesen – bitte prüfen."

Punkte (`06.12.2026`) sind deutsche Schreibweise und damit
tagesführend. ISO (`2026-12-06`) ist ohnehin eindeutig.

## Typenschild

| Auf dem Schild | Feld |
|---|---|
| Marke | Hersteller, falls im Formular leer |
| Typ- oder Modellbezeichnung | Modell, falls im Formular leer |
| Nummern, je nach Marke | die Nummernfelder aus `hersteller.js` |

Welche Nummernarten eine Marke führt, steht in `hersteller.js` — bei
Bosch E-Nr., FD und Z-Nr., bei Dell der Service-Tag. Nennt das
Modell eine Art, die diese Marke nicht führt, wird daraus
`unbekannt` mit der Beschriftung vom Schild. Eine falsch zugeordnete
FD-Nummer führt zum falschen Ersatzteil; ein offenes Feld führt
niemanden in die Irre.

**Was im Formular steht, gewinnt.** Das Foto füllt nur Leeres.

## Nachträglich scannen

Beide Scans gibt es auch am gespeicherten Gerät – am Gerät selbst,
nicht in einem eigenen Bearbeiten-Modus. Den gibt es dort bewusst
nicht: Geändert wird durch einen Klick auf den Wert, und ein zweiter
Weg zum selben Ziel liefe irgendwann auseinander.

Dort gilt eine andere Regel als beim Anlegen, weil dort etwas steht:

* **Das Foto ersetzt**, auch wenn das Feld schon gefüllt ist.
* **Was es ersetzt hat, wird benannt:** „Ersetzt: Hersteller
  »Delll« → »Dell«. Stimmt etwas nicht, ändere es unten von Hand."
* **Ein leeres Feld zu füllen ist keine Ersetzung** und wird nicht
  gemeldet – sonst stünde nach jedem Scan eine Liste da, in der das
  Wichtige untergeht.
* **Was nicht gelesen wurde, löscht nichts.** Ein Foto ohne Preis
  entfernt keinen Preis; eine Nummer war vielleicht nur verdeckt.
* **Nummern:** gleiche Art ersetzt gleiche Art, in der bisherigen
  Reihenfolge. Von Hand eingetragene Arten, die nicht auf dem Foto
  stehen, bleiben.
* Die Datei wird als Dokument angehängt – Kaufbeleg oder
  Typenschild –, genau wie beim Anlegen.

Beim **Anlegen** bleibt es dabei, dass das Formular gewinnt: Wer
gerade eben selbst getippt hat, hat es vermutlich richtig getippt.

Die Regel steht in `public/js/uebernahme.js`, geprüft in
`test/uebernahme.test.js`.

## Wo das steht

| Was | Wo |
|---|---|
| Auftrag an das Modell, Rechnung | `public/js/belegleser.js`, `prompt()` |
| Auftrag an das Modell, Typenschild | `public/js/hersteller.js`, `promptBaustein()` |
| Prüfung und Umrechnung | `deuteAntwort()` im jeweiligen Modul |
| Zuordnung zu den Formularfeldern | `nachFormular()` im jeweiligen Modul |
| Nummernarten je Marke | `public/js/hersteller.js`, `SCHEMATA` |
| Ersetzen und Hinweis | `public/js/uebernahme.js` |
