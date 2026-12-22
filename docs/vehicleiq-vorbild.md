# VehicleIQ als Vorbild: Was wann geladen und gespeichert wird

VehicleIQ läuft seit Monaten mit Android parallel. Dieses Dokument
hält fest, **wie** es das tut, und wo HomeIQ davon abweicht — damit
jede Abweichung eine Entscheidung ist und kein Versehen.

Quelle: `kfz-backend/public/googleDrive_konto.js` (702 Zeilen),
`speichern_laden.js`, `android-bruecke.js`. Gelesen am 21.12.2026.

---

## 1. Die wichtigste Entscheidung: Auf Android macht die Webschicht nichts

Jede Drive-Funktion in VehicleIQ beginnt mit derselben Zeile:

```js
if (window.AndroidDrive) return;
```

`driveAutoLaden`, `driveAutoSpeichern`, `visibilitychange`, `online`
— alle steigen sofort aus. Auf Android besitzt **die native Seite**
den Abgleich vollständig. Die Webschicht meldet nur Daten nach unten
(`AndroidDrive.speichernMitStand`) und fragt den Zustand ab
(`AndroidDrive.syncStatus()`).

Das ist keine Sparmaßnahme, sondern der Grund, warum es funktioniert:
Zwei Seiten, die beide synchronisieren, überschreiben sich
gegenseitig, und niemand kann hinterher sagen, welche gewonnen hat.

**HomeIQ:** hat die Weiche über `drive.js` (Adapter), aber ohne diese
Klarheit. Der Belegabgleich prüft `drive.belegListe` und tut auf
Android nichts — das ist richtig, aber zufällig richtig. Die Regel
gehört an eine Stelle und nicht in jede Funktion einzeln.

---

## 2. Wann wird geladen?

| Zeitpunkt | VehicleIQ | HomeIQ |
|---|---|---|
| Seitenstart | `driveAutoLaden()`, nur wenn `drive_verbunden` gesetzt | `beimStart()`, Schalter aus dem Speicher |
| Token besorgen | still mit **3 s Frist**, danach mit Fenster | gleich (seit PR #24/#26) |
| Steht `ABGLEICH_OFFEN`? | dann **nur** die Rückfrage, sonst nichts | kein Gegenstück |
| Keine Datei in Drive | lokale Daten hochladen | gleich |
| Drive älter oder gleich | nicht laden; bei gleich `datenStandHochgeladen` setzen | Zeitstempelvergleich, kein Vermerk |
| Drive neuer | laden, danach Stände gleichsetzen | gleich |
| Während des Ladens lokal gespeichert | Gerät gewinnt, sofort hochladen | **fehlt** |

Die letzte Zeile ist ein echtes Loch: VehicleIQ prüft nach dem
Herunterladen **noch einmal** `lokalerStand() > inDrive`, weil
zwischen Suchen und Laden Sekunden vergehen, in denen jemand etwas
eingetippt haben kann.

---

## 3. Wann wird gespeichert?

| Auslöser | VehicleIQ |
|---|---|
| Nach jeder Änderung | `driveAutoSpeichern()` über eine Kette |
| Seite wird verlassen / Tab wechselt | `visibilitychange` → sichern |
| Verbindung kommt zurück | `online` → sichern, wenn der letzte Fehler `netz` war |
| Nach Netzfehler | genau **einmal** selbst nachholen, nach 5 s |
| Rückkehr zum Tab | erneut versuchen, falls der Fehler `netz` war |

**HomeIQ hat davon nichts.** Weder `beforeunload`/`pagehide` noch
`visibilitychange` noch `online` kommen im Quelltext vor. Ein Stand,
der beim Schließen des Tabs noch nicht oben war, bleibt liegen, bis
die App das nächste Mal startet.

### Die Speicherkette

```js
driveSpeicherKette = driveSpeicherKette.then(driveSpeichernJetzt, driveSpeichernJetzt);
```

Uploads laufen **nacheinander**, und jeder liest den Stand erst bei
seiner Ausführung. Zwei schnell aufeinanderfolgende Änderungen
ergeben so einen Upload mit dem neueren Stand, nicht zwei, die sich
überholen. HomeIQ entprellt stattdessen mit einem Zeitgeber
(`planen()`), was dasselbe Ziel anders erreicht — aber nicht
verhindert, dass ein laufender Upload von einem zweiten überholt
wird.

### Nicht doppelt hochladen

```js
if (stand > 0 && stand <= Number(localStorage.getItem('datenStandHochgeladen') || 0)) return;
```

VehicleIQ merkt sich, welcher Stand bereits oben ist, und spart den
Aufruf. HomeIQ hat dafür den Vermerk (`vermerk.offen`), aber keinen
Vergleich der Stände.

---

## 4. Fristen und Wiederholungen

| Was | Frist | Warum |
|---|---|---|
| Stiller Anmeldeversuch | 3 s | Google antwortet nicht immer |
| `AndroidDrive.tokenAktualisieren()` | 5 s | native Antwort kann ausbleiben |
| Abmelden (`revoke`) | 2 s | Rückruf kann ausbleiben |
| Nach Netzfehler erneut | 5 s, **genau einmal** | nicht in eine Schleife laufen |
| Nach `syncSetzen` auf Android | 300 ms bis zur Statusabfrage | native Seite braucht einen Moment |

**Jede** dieser Fristen hat denselben Zweck: Ein Rückruf, der nicht
kommt, darf die App nicht anhalten. HomeIQ hat bisher nur die ersten
3 s (PR #24).

---

## 5. Abbruch ist kein Fehler

```js
window.addEventListener('beforeunload', () => { driveSeiteVerlassen = true; });
window.addEventListener('pagehide',    () => { driveSeiteVerlassen = true; });
...
if (art === 'netz' && driveSeiteVerlassen) return;   // kein echter Fehler
```

Lädt jemand die Seite neu, während ein Upload läuft, bricht der
Browser die Anfrage ab. Ohne diese Unterscheidung steht danach
„Drive fehlgeschlagen" da, obwohl nichts kaputt ist.

**HomeIQ: fehlt.** Vermutlich die Erklärung für mindestens einen der
unerklärten roten Kästen.

---

## 6. Fehlerarten bestimmen die Farbe

```js
function driveFehlerArt(e) {
    if (/ratelimit/i.test(e.grund)) return 'unbekannt';   // Drosselung, kein Rechteproblem
    if (/quota/i.test(e.grund))     return 'speicher';
    if (e.status === 401 || 403)    return 'berechtigung';
    if (e instanceof TypeError)     return 'netz';
    return 'unbekannt';
}
```

Und daraus die Anzeige:

| Lage | Farbe |
|---|---|
| aus oder kein Pro | grau |
| Fehler, aber nicht `neuer` | rot |
| ausstehend, oder `neuer` | gelb |
| Belege fehlen in Drive | gelb |
| sonst | grün |

Bemerkenswert: **`neuer` ist gelb, nicht rot.** „In Drive liegt etwas
Neueres, ich habe nicht überschrieben" ist kein Fehler, sondern
Vorsicht. HomeIQ färbt jeden Fehler gleich.

---

## 7. Die Regel, die uns Daten gekostet hat

```js
if (JSON.stringify(driveListe) === JSON.stringify(lokalListe)) wahl = 'gleich';
else if (!lokalListe.length) wahl = 'drive';     // Gerät leer: nichts zu verlieren
else if (!driveListe.length) wahl = 'geraet';    // Drive leer: nichts zu verlieren
else wahl = await driveAbgleichFragen(...);
```

VehicleIQ **fragt gar nicht**, wenn eine Seite leer ist — es
entscheidet. Gefragt wird nur, wenn auf beiden Seiten etwas steht und
die Seiten sich unterscheiden.

HomeIQ hat gefragt und die leere Seite zur Wahl gestellt. Am
21.12.2026 hat das sieben erfasste Geräte gekostet. PR #31 lehnt die
Wahl jetzt ab; VehicleIQs Weg ist besser: Die Frage entsteht gar
nicht erst.

---

## 8. Flags: wo was liegt

| Schlüssel | Ablage | Bedeutung |
|---|---|---|
| `access_token` | sessionStorage | der Schlüssel, eine Stunde |
| `userEmail` | sessionStorage | Anzeige |
| `drive_geladen` | sessionStorage | in dieser Sitzung schon geladen |
| `drive_reaktiv` | sessionStorage | — |
| `drive_verbunden` | **localStorage** | hier arbeitet jemand mit Drive |
| `drive_war_aktiv` | localStorage | — |
| `datenStand` | localStorage | Stand dieses Geräts |
| `datenStandHochgeladen` | localStorage | was schon oben ist |
| `driveZuletzt` | localStorage | Zeitpunkt des letzten Erfolgs |
| `driveFehler` | localStorage | Fehlerart |
| `driveAbgleichOffen` | localStorage | Rückfrage steht aus |
| `autobesitzer_vorAbgleich` | localStorage | die Sicherung |

Die Trennung ist durchdacht: **Schlüssel in die Sitzung, alles
Dauerhafte in den localStorage.** HomeIQ hatte beides in der Sitzung
— deshalb war beim Start nicht bekannt, dass überhaupt jemand mit
Drive arbeitet (behoben in PR #29/#30).

`kontoDatenLeeren()` räumt beim Abmelden genau diese Marker und
**lässt die Fahrzeugdaten stehen**. Auch `datenStandHochgeladen`
fliegt raus: Nach einem Kontowechsel gilt nichts als hochgeladen.

---

## 9. Der Brückenvertrag zu Android

Web ruft nach unten:

| Aufruf | Zweck |
|---|---|
| `speichern(json)` / `speichernMitStand(json, stand)` | Daten melden |
| `syncStatus()` → JSON | `{an, zuletzt, fehler, ausstehend}`, **synchron** |
| `syncSetzen(bool)` | Abgleich an/aus |
| `jetztSichern()` | sofort sichern |
| `tokenAktualisieren()` | Token erneuern, Antwort per Rückruf |
| `angemeldetAls()` → String | Konto anzeigen |
| `kontoWechseln()` / `kontoAbmelden()` | Konto |
| `belegOeffnen`, `dateiTeilen`, `pdfDrucken` | Dateien |
| `erinnerungenSetzen`, `bewertungsMoment`, `anrufen` | übriges |

Native ruft nach oben:

| Rückruf | Zweck |
|---|---|
| `tokenAktualisiertCallback()` | Token da, wartende Promises auflösen |
| `onSpracheStart(...)` | Sprache beim Start |

**HomeIQs Vertrag** (`drive.js`) kennt bisher `driveLaden`,
`driveSichern`, `driveStatus`, `driveAnmelden` und optional
`driveAbmelden`. Es fehlen: `tokenLesen` (für die KI-Anfragen),
Belege, `jetztSichern`, `angemeldetAls`, `kontoWechseln`.

---

## 10. Offene Punkte für HomeIQ, nach Nutzen sortiert

1. **Abbruch beim Verlassen nicht als Fehler werten.** Kleinste
   Änderung, beseitigt falsche rote Kästen.
2. **`visibilitychange` und `online`.** Ein Stand, der beim Schließen
   des Tabs offen ist, geht sonst erst beim nächsten Start hoch.
3. **Leere Seite gar nicht erst zur Wahl stellen**, statt sie
   abzulehnen (PR #31 lehnt ab; VehicleIQ fragt nicht).
4. **Einmal selbst nachholen nach Netzfehler**, mit 5 s Abstand.
5. **`neuer` gelb statt rot** — Vorsicht ist kein Fehler.
6. **Nach dem Laden noch einmal prüfen**, ob lokal inzwischen
   gespeichert wurde.
7. **Stände vergleichen statt nur den Vermerk**, um doppelte Uploads
   zu sparen.
8. **Brückenvertrag erweitern**, bevor die Android-Seite gebaut wird:
   `tokenLesen`, Belege, `jetztSichern`, `angemeldetAls`.
9. **Die Android-Weiche an eine Stelle**, nicht in jede Funktion.

---

## 11. Die native Seite (MainActivity.java, 4253 Zeilen)

Gelesen am 21.12.2026 aus `KFZWartungsmanager`.

### Dieselbe Zustandsmaschine, zweimal gebaut

Die Flags der Webschicht gibt es auf Java-Seite noch einmal, mit
denselben Bedeutungen, nur in SharedPreferences statt localStorage:

| Web (localStorage) | Android (SharedPreferences) |
|---|---|
| `drive_verbunden` | `syncEnabled` |
| `driveZuletzt` | `PREF_DRIVE_ZULETZT` |
| `driveFehler` | `PREF_DRIVE_FEHLER` |
| `datenStand` | `PREF_STAND_LOKAL` |
| `datenStandHochgeladen` | `PREF_STAND_HOCHGELADEN` |
| `driveAbgleichOffen` | `PREF_ABGLEICH_OFFEN` |

`syncStatus()` ist das Fenster von einer Seite in die andere:

```java
o.put("an",         prefs.getBoolean("syncEnabled", false));
o.put("zuletzt",    prefs.getLong(PREF_DRIVE_ZULETZT, 0));
o.put("fehler",     prefs.getString(PREF_DRIVE_FEHLER, ""));
o.put("ausstehend", prefs.getLong(PREF_STAND_LOKAL, 0)
                  > prefs.getLong(PREF_STAND_HOCHGELADEN, 0));
```

Die Oberfläche fragt also nie, *wo* sie läuft — sie fragt nach dem
Zustand und bekommt ihn in derselben Form. Das ist der Grund, warum
`driveStatus()` in der Webschicht mit einem einzigen `if` auskommt.

### Wie das Token in die WebView kommt

Das beantwortet HomeIQs offene Frage nach `tokenLesen`:

```java
String scope = "oauth2:" + DriveScopes.DRIVE_FILE
             + " https://www.googleapis.com/auth/userinfo.email";
String token = GoogleAuthUtil.getToken(this, account.getAccount(), scope);
...
webView.evaluateJavascript(
    "sessionStorage.setItem('access_token', '" + finalToken + "'); "
  + "proStatusLaden(); "
  + "if(window.tokenAktualisiertCallback) tokenAktualisiertCallback();", null);
```

Die native Seite **schreibt das Token in den sessionStorage der
WebView** und ruft danach den Rückruf. Die Webschicht findet es dann
dort, wo sie es ohnehin sucht — sie muss nichts über Android wissen.

Drei Dinge daran sind übernehmenswert:

Das Token wird im Hintergrundfaden geholt (`new Thread`), weil
`GoogleAuthUtil.getToken` blockiert.

Jeder Ausgang ruft `tokenAktualisiertCallback()` — auch der
Fehlerfall und der Fall ohne Konto. Sonst wartet die Webseite bis
zu ihrer 5-Sekunden-Frist auf etwas, das nie kommt.

Der Token wird vor dem Einsetzen maskiert
(`replace("\\", "\\\\").replace("'", "\\'")`). Ein Wert, der
unmaskiert in `evaluateJavascript` geht, ist eine offene Tür.

### Für HomeIQ heißt das konkret

Der `aud`-Fallstrick aus den Notizen ist bestätigt:
`GoogleAuthUtil.getToken` liefert ein Token der **Android**-Client-ID.
HomeIQs `pruefeAnmeldung()` vergleicht `aud` mit der einen
hinterlegten Client-ID — ein Token von Android fiele durch. Der
Server muss also beide Kennungen kennen, oder die Java-Seite muss
die Web-Client-ID als Server-Client-ID angeben.

`GoogleSignInOptions` mit `requestScopes(new Scope(DriveScopes.DRIVE_FILE))`
ist die Grundlage; `driveBerechtigungVorhanden()` und
`driveBerechtigungAnfordern()` behandeln den Fall, dass das Konto da
ist, die Drive-Berechtigung aber fehlt — derselbe Fall, den die
Webschicht mit `hasGrantedAllScopes` abfängt.

### Der vollständige Brückenvertrag

Web → nativ, Drive-bezogen:
`laden`, `speichern(json)`, `speichernMitStand(json, stand)`,
`syncStatus()`, `syncSetzen(an)`, `jetztSichern()`,
`tokenAktualisieren()`, `angemeldetAls()`, `kontoWechseln()`,
`kontoAbmelden()`, `driveLoeschen()`.

Web → nativ, übriges: `belegOeffnen(base64, mime)`,
`dateiTeilen(inhalt, name)`, `pdfDrucken(html, titel)`,
`erinnerungenSetzen(json)`, `kalenderEintrag(titel, monatJahr)`,
`benachrichtigungStatus()`, `benachrichtigungAnfordern()`,
`akkuEinstellungen()`, `werbeEinstellungen()`, `oeffneUrl(url)`,
`anrufen(nummer)`, `bewertungsMoment()`, `uebergabeErledigt()`,
`istPro()`, `setPro(pro)`, `proUpgrade()`, `spracheSetzen(code)`.

Nativ → Web: `tokenAktualisiertCallback()`, `onSpracheStart(...)`,
und das Einsetzen von `access_token` in den sessionStorage.

**HomeIQs Vertrag** kennt davon fünf: `driveLaden`, `driveSichern`,
`driveStatus`, `driveAnmelden`, `driveAbmelden`. Vor der
Android-Arbeit fehlen mindestens `tokenLesen` (für die KI),
`jetztSichern`, `angemeldetAls` und die Belege.
