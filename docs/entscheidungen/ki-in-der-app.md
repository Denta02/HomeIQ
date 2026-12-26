## Warum die KI in der App fehlte

Nicht abgeschaltet, nicht fehlerhaft: unerreichbar. Und zwar an
drei Stellen gleichzeitig, die alle denselben Grund haben.

In der App kommt die Oberfläche nicht vom Server, sondern aus der
APK. Der WebViewAssetLoader liefert sie unter
`appassets.androidplatform.net` aus. Für alles, was der Browser
entscheidet, ist das eine andere Seite als der Server - auch wenn
es dieselbe App ist.

**Erstens die Adresse.** Im Code stand `fetch('api/ki', …)`,
relativ. Im Browser zeigt das auf den Server, weil die Seite von
dort kommt. In der App zeigt es auf
`appassets.androidplatform.net/assets/api/ki`, und dort ist nichts.
Dieselbe Zeile, zwei Orte, zwei Bedeutungen. `App.serverUrl()`
entscheidet das jetzt: in der App absolut, sonst relativ. Relativ
bleibt wichtig, damit ein Server unter anderer Adresse - der lokale
zum Beispiel - weiter sich selbst fragt und nicht die Wolke.

**Zweitens die Sicherheitsrichtlinie der Seite.** In jeder HTML
steht `connect-src 'self' …`. In der App ist `'self'` eben
`appassets.androidplatform.net`, also hätte der Browser die Anfrage
an den Server verworfen, bevor sie losging - noch vor jeder
Antwort, ohne Netzwerkverkehr, ohne erkennbaren Fehler. Der Server
steht deshalb jetzt in `connect-src` der beiden Seiten, die ihn
fragen.

**Drittens der Server selbst.** `eigenerUrsprung` vergleicht den
Origin-Kopf mit dem eigenen Host und weist ab, was nicht passt. Im
Kommentar dort stand, eine WebView schicke keinen Origin-Kopf -
das stimmt nicht, sobald die Seite unter `https:` läuft. Die App
wäre also als fremde Seite abgewiesen worden. Dazu kommt die
Vorabfrage: Vor einem POST mit eigenem Kopf (`x-id-token`) fragt
der Browser mit OPTIONS, ob er darf. Blieb sie unbeantwortet, kam
die eigentliche Anfrage nie los.

### Ist die Freigabe ein Loch?

Sie beweist nichts: Jede App mit einem AssetLoader kann unter
dieser Adresse laufen. Sie verschafft aber auch nichts. Wer durch
diese Tür kommt, steht vor denselben Prüfungen wie alle anderen -
Anmeldepflicht (`KI_LOGIN`), erlaubte Konten (`KI_KONTEN`), die
Client-ID im Token (`HOMEIQ_CLIENT_ID`) und das Tageslimit. Der
Origin-Kopf ist eine Bequemlichkeitsbremse gegen fremde Webseiten,
kein Schloss, und er war nie als eines gedacht.

### Die Freigabe gehört an jede Antwort

Auch an 429 und 503. Fehlt sie dort, verwirft der Browser die
Antwort, bevor die Seite sie sieht - und statt "Für heute ist das
Kontingent aufgebraucht" steht da ein Netzwerkfehler. Das ist
dieselbe Art Fehler wie der stumme Belegabgleich: Die App weiß
Bescheid und sagt es nicht.
