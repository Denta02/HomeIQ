# HomeIQ

Haushalts- und Geräteverwaltung: Wartungsfristen, Gewährleistung und
Garantie, Störungen, Dokumente und Brennstoffverbrauch.

Die Oberfläche ist reines HTML/JS ohne Build-Schritt und läuft in einem
Android-WebView. Die Module sind so geschrieben, dass sie sowohl unter
Node (für die Tests) als auch im Browser funktionieren.

## Struktur

```
public/         Alles, was der Browser und das WebView bekommen
  index.html    Übersicht über das Objekt (Startseite)
  geraeteakte.html   Detailansicht eines Geräts
  recht.html    Datenschutz, Nutzungsbedingungen, Impressum
                (Gerüst mit Lücken, noch nicht veröffentlichungsfähig)
  js/           Module, ohne Abhängigkeiten untereinander außer den
                explizit hereingereichten
    i18n.js     Wörterbücher DE/EN, Deutsch als Rückfall
    menue.js    Marke, Kopfleiste, Menü und Haushaltswahl – der
                Rahmen aller Seiten
    belegleser.js  Rechnungen deuten: Auftrag ans Modell, Preise und
                Daten aus Text, Werte fürs Formular
    typenschild.js  Typenschilder deuten; der Auftrag kommt aus
                hersteller.js, die Zuordnung wird dort geprüft
    seite-*.js  der Code je Seite. Ausgelagert, damit die Seiten
                ohne Inline-Script auskommen – erst dadurch wirkt
                die Content-Security-Policy
    client-id.js  die öffentliche OAuth-Client-ID
  css/homeiq.css  Farben, Schriften und gemeinsame Bausteine aller Seiten
  img/          Zeichen als SVG, dazu die PNG-Größen für Launcher,
                Reiter, iOS und Store (erzeugt, aber eingecheckt)
  manifest.webmanifest  Name, Farben und Symbole für die Installation
server.js       Liefert public/ aus, stellt /api/* bereit
ki.js           Gemini über Vertex AI: Begrenzung, Prüfung, Weiterleitung
                (standardmäßig aus, siehe docs/veroeffentlichen.md)
Dockerfile      Abbild für Cloud Run
cloudbuild.yaml Tests, bauen, ausrollen
test/           Eine Suite je Modul, dazu lauf.js als Läufer
tools/          Entwicklungsserver und Asset-Abgleich
android/        Android-Studio-Projekt
docs/           Notizen, Entscheidungen, Rechtsgrundlagen,
                Anleitung zum Veröffentlichen
.github/        Tests bei jedem Push, Deploy aus main
```

## Veröffentlichen

Node-Server im Container auf Cloud Run, ausgelöst durch einen
Cloud-Build-Trigger bei jedem Push auf `main`. Erst Tests, dann bauen,
dann ausrollen – schlägt ein Test fehl, entsteht kein Abbild.

Die Schritte stehen in `docs/veroeffentlichen.md`.

## Befehle

```
npm test              alle Suiten
npm test fristen      nur eine Suite
npm start             Server auf :8080
npm run assets        public/ nach android/app/src/main/assets kopieren
npm run symbole       PNG-Symbole aus dem SVG neu erzeugen (braucht
                      Playwright, nur nötig wenn sich das Zeichen ändert)
```

Keine Abhängigkeiten, kein `npm install` nötig. Node ab Version 18.

## Module

| Datei | Aufgabe |
|---|---|
| `fristen.js` | Datumsarithmetik, Ansprüche, Fälligkeiten, Folgen einer Reparatur |
| `hersteller.js` | Nummernschemata je Hersteller, Prompt für den Typenschild-Scan |
| `selbsthilfe.js` | Sicherheitsgatter: worüber die KI beraten darf und worüber nicht |
| `intervalle.js` | Wartungskatalog mit Rechtsgrundlage und Geltungsbereich |
| `brennstoff.js` | Lieferungen, Preise, Verbrauch |
| `objekt.js` | Aggregation aller Fristen eines Gebäudes |
| `speicher.js` | localStorage hinter einer Promise-Schnittstelle, mit Migration und Beschädigungsschutz |
| `sync.js` | lokal sofort, Drive gebündelt, Wiederholung, offener Stand, Abgleich ein- und ausschaltbar |
| `drive.js` | Adapter auf die Android-Brücke |
| `drive-web.js` | Adapter für den Browser über Google Identity Services |
| `belege.js` | Belegdateien in IndexedDB, getrennt vom synchronisierten JSON |
| `app.js` | Startschicht: verbindet Speicher, Abgleich, Belege und Brücke |

## Regeln, die überall gelten

- Datum als `"YYYY-MM-DD"`-String, nie als `Date` serialisiert
- Geld als ganzzahlige Cent, Mengen als ganzzahlige Hundertstel
- Berechnete Werte werden nie gespeichert, sondern immer neu gerechnet
- Jede berechnete Frist trägt eine `herleitung` mit stabilen Schlüsseln
- Rechtliche Angaben tragen `geprueft: true|false` und eine Grundlage
- Module werfen nur bei Programmierfehlern; erwartbare Fehler kommen
  als Ergebnisobjekt zurück
- Speicherzugriffe liefern Promises, auch wo der Unterbau synchron ist
- Geheimnisse stehen in Umgebungsvariablen, nie im Quelltext und nie
  in `public/`

## Ausprobieren

```
npm run serve     ->  http://localhost:8123
```

Beim ersten Start ist die App leer: ein Zuhause ohne Geräte. Das erste
Gerät kommt über das Plus auf der Übersicht. Einen Beispielbestand
bringt die App nicht mit – `test/beispiel.js` ist eine reine
Testvorlage und wird nicht ausgeliefert.
Ab da bleiben Änderungen erhalten: eine Erledigung eintragen, neu laden,
sie ist noch da. Unter der Geräteliste steht "Alle Geräte löschen" – mit Rückfrage,
die die Anzahl nennt. Das Zuhause selbst bleibt dabei erhalten.

Das Handbuch steht in beiden Ansichten als Zeile im Typenschild: eine
hochgeladene PDF lässt sich von dort direkt öffnen, daneben der
Verweis auf die Herstellerseite.

Beide Ansichten zeigen dieselbe Dokumentenliste mit Öffnen und
Löschen. Belege kommen über das **+** hinzu: Datei oder Foto
wählen, Titel, Art, Datum. Die Datei landet in IndexedDB, die
Beschreibung im Objekt. Die Datei wird noch nicht nach Drive
übertragen – das kommt mit dem Drive-Adapter.

Jeder Eintrag lässt sich löschen und bearbeiten: Lieferungen, Ansprüche
und Wartungsaufgaben. Ansprüche und Aufgaben lassen sich auch neu anlegen.
Beim Bearbeiten zeigt eine Vorschau das berechnete Ergebnis, bevor
gespeichert wird.

Geräte lassen sich anlegen, bearbeiten und löschen, ebenso die Daten
des Objekts selbst. Die Nummernfelder im Geräteformular richten sich
nach dem eingetragenen Hersteller, und die Kategorie zeigt sofort, ob
die Selbsthilfe für dieses Gerät gesperrt wäre.
Gelöscht wird nie auf einen Klick: der erste stellt die Frage, der
zweite führt sie aus.

In beiden Ansichten lässt sich jeder Wert direkt anklicken und
ändern: Name, Standort, Hersteller, Modell, Nummer, Verkäufer, Datum
und Preis, in der vollen Ansicht zusätzlich Kategorie, Status,
Kaufart, Handbuch, Notiz und jede Nummer vom Typenschild. Enter oder
Verlassen speichert, Escape verwirft. Gelöscht werden Geräte in der
Übersicht, nicht in der Akte. Belege lassen sich
dort öffnen und entfernen, das Gerät selbst löschen.

Oben lässt sich zwischen **Einfach** und **Alles** umschalten. Die
einfache Ansicht zeigt nur Gerät, Kaufangaben, die laufende
Gewährleistung und die Rechnungen – Fristen,
Wartung, Störungen und Brennstoff bleiben draußen. Die Wahl wird lokal
gemerkt und nicht nach Drive übertragen, weil sie zu diesem Gerät
gehört und nicht zum Haushalt.

Die Kopfzeile sagt auch, woran man ist: "lokal gespeichert" oder
"nur im Arbeitsspeicher", dazu der Drive-Zustand. Ohne Android-Brücke
steht dort "Drive nicht verbunden" – das ist im Browser der Normalfall.

## Stand

853 Tests. Für den Abgleich im Browser muss in beiden HTML-Dateien
`window.HOMEIQ_CLIENT_ID` auf die Client-ID aus der Cloud Console
gesetzt werden. Leer bedeutet: nur lokal.

Was fehlt: die Android-Seite mit der Brücke aus `docs/android-bruecke.md`,
die Übertragung der Belegdateien nach Drive, und mehrere Objekte
nebeneinander.

Rechtliche Einträge in `intervalle.js` und `fristen.js` sind teilweise
noch nicht an einer belastbaren Quelle verifiziert. `Intervalle.ungeprueft()`
listet die offenen Punkte auf.
