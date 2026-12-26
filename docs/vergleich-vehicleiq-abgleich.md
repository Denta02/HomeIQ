# Abgleich: VehicleIQ und HomeIQ nebeneinander

Stand 26.12.2026. Geschrieben, weil HomeIQ an denselben Stellen
immer wieder stolpert und VehicleIQ dort seit Langem läuft.

## 1. Woran gemessen wird, was neuer ist

**VehicleIQ** hat eine einzige Zahl: `datenStand` in localStorage,
Millisekunden, gesetzt beim Speichern auf diesem Gerät. In Drive
steht dieselbe Zahl als `appProperties.stand`. Die Entscheidung ist
ein Zahlenvergleich:

```js
if (lokal > 0 && lokal >= inDrive) { /* Drive nicht laden */ }
```

`lokal > 0` heißt: Dieses Gerät hat selbst schon einmal etwas
gespeichert. Ein frisches Gerät hat 0 und gewinnt nie.

**HomeIQ** nimmt `geaendert` aus dem Inhalt - oben in der Datei, je
Haushalt und je Gerät - und führt pro Ebene zusammen: Haushalte
nach Kennung vereinigt, Geräte nach Kennung, bei gleichem
Zeitstempel bleibt das Lokale. Dazu kommen Sonderregeln: leere
Seite verliert, Platzhalter geht nie hoch, unlesbares Drive hält
an.

*Folge:* HomeIQ kann mehr (zwei Geräte, die verschiedene Haushalte
ändern, verlieren nichts), aber jede Sonderregel ist eine Stelle,
an der es anders ausgehen kann als gedacht. VehicleIQ kann an
dieser Stelle nichts falsch machen - es gewinnt immer eine ganze
Datei.

## 2. Wann geladen wird

**VehicleIQ**, beim Start der Seite:

1. `drive_verbunden` gesetzt und in dieser Sitzung noch nicht
   geladen (`sessionStorage['drive_geladen']`)?
2. Dann wird die **Oberfläche durch einen Ladebildschirm ersetzt** -
   Kreisel und "Lädt aus Drive".
3. `driveAutoLaden()`, danach `location.reload()`.
4. Schlägt es fehl: `driveFehlerAnzeigen(grund)` - ein sichtbarer
   Bildschirm, keine stille Rückkehr.

Einmal pro Sitzung, nicht einmal pro Seite.

**HomeIQ** seit dem 25.12.: Die Seite zeichnet sofort aus dem
lokalen Stand, der Abgleich läuft dahinter. Kommt etwas anderes,
wird neu geladen. Schlägt es fehl, passiert nichts Sichtbares.

*Folge:* HomeIQ ist schneller - das war der Zweck, die Wege von
Menü zu Gerät hingen am Netz. HomeIQ ist aber auch blind: Ein
Abgleich, der nicht läuft, sieht aus wie einer, bei dem nichts
Neues war. Genau daran haben wir am 26.12. eine Stunde verloren.

## 3. Zeitlimits

**VehicleIQ:** stiller Token mit 3 Sekunden Limit, danach die
Anmeldung mit Fenster:

```js
await Promise.race([driveTokenHolen(true),
  new Promise((_, r) => setTimeout(() => r('Timeout'), 3000))]);
```

**HomeIQ:** `anmeldungNachholen()` mit 5 Sekunden in der App, sonst
ohne Limit. Der Download selbst hat kein Limit - hängt die Brücke,
hängt der Abgleich, und niemand erfährt es.

## 4. Wer in der App abgleicht

**VehicleIQ:** gar nicht die Seite. Erste Zeile:

```js
async function driveAutoLaden() {
    if (window.AndroidDrive) return;
```

Die Java-Seite macht es selbst.

**HomeIQ:** alles in der Seite, über die Brücke. Jeder Schritt ist
ein Aufruf nach Java und eine Antwort zurück, jeder kann still
ausbleiben.

*Das ist der größte Unterschied.* Er erklärt, warum HomeIQ in der
App Fehler zeigt, die es im Browser nicht gibt.

## 5. Hochladen

**VehicleIQ:** eine Kette (`driveSpeicherKette`), jeder Upload
liest den Stand erst beim Ausführen, und schon Hochgeladenes wird
übersprungen (`datenStandHochgeladen`). Beim Verlassen der Seite
und bei Netzrückkehr wird nachgeholt.

**HomeIQ:** ein offener Stand mit Zeitgeber, ein Vermerk für
Unerledigtes, Nachholen bei `onResume`. Vergleichbar - hier liegen
die Fehler nicht.

## 6. Was HomeIQ übernehmen sollte

1. **Sichtbarkeit.** Ein Ladebildschirm wie bei VehicleIQ muss es
   nicht sein, aber der Abgleich muss sagen, was er getan hat.
   (Erster Schritt: ein gelungenes Lesen zählt jetzt als Abgleich,
   und die Quelle steht dabei.)
2. **Ein Zeitlimit auf den Download**, nicht nur auf die Anmeldung.
   Ohne eines ist "hängt" von "nichts Neues" nicht zu unterscheiden.
3. **Einmal pro Sitzung statt einmal pro Seite.** VehicleIQs
   `drive_geladen` im sessionStorage. Der Wechsel von der Übersicht
   in ein Gerät braucht keinen zweiten Drive-Abgleich.
4. **Die Null-Regel**, also `lokal > 0`. HomeIQ hat sie inzwischen
   als Platzhalter-Sperre, nur anders geschrieben.

## 7. Was HomeIQ nicht übernehmen sollte

Die ganze Datei gewinnen zu lassen. Bei einem Fahrzeughalter mit
einer Liste ist das richtig; bei Haushalten, die auf zwei Geräten
unabhängig gepflegt werden, verlöre jemand jedes Mal seine Arbeit.
Die Zusammenführung bleibt - sie muss nur berichten, was sie tut.
