<!-- Eigene Datei statt Anhang an entscheidungen.md: Jeder Zweig,
     der ans Ende derselben Datei schreibt, kollidiert mit jedem
     anderen. Ein Beschluss, eine Datei. -->

## Das Token sagt, wer du bist - nicht, welche App dich angemeldet hat

Uebernommen aus VehicleIQ (server.js, verifizierePro).

Die Pruefung verlangte frueher, dass `aud` genau der einen
hinterlegten Client-ID entspricht. Das haette Android ausgesperrt:
GoogleAuthUtil liefert dort ein Token der Android-Client-ID, der
Server kannte aber nur die Web-Kennung.

VehicleIQ loest das, indem es die Frage gar nicht stellt. Der
Server fragt Google "wem gehoert dieses Token" und bekommt eine
Adresse. Welcher Client es ausgestellt hat, kommt nicht vor.

Jetzt gilt beides:

* HOMEIQ_CLIENT_ID darf mehrere Kennungen enthalten, durch Komma
  getrennt. Sind welche hinterlegt, muss das Token von einer davon
  stammen - Web und Android nebeneinander.
* Ist keine hinterlegt, wird nicht geprueft. Frueher war das ein
  harter Fehlschlag: Wer KI_LOGIN einschaltete, ohne die Variable
  zu setzen, sperrte jeden aus, sich selbst eingeschlossen.

Was dabei wegfaellt, gehoert gesagt: Ohne aud-Pruefung ist jedes
Google-Token mit E-Mail-Berechtigung gueltig, auch eines aus einer
fremden App. Fuer VehicleIQ ist das harmlos - dort entscheidet das
Token nur ueber den Pro-Status. Fuer HomeIQ soll KI_LOGIN
verhindern, dass Fremde auf fremde Rechnung scannen lassen.

Diesen Schutz traegt KI_KONTEN. Eine Liste freigeschalteter
Adressen greift auch dann, wenn jemand ein Token dieser App in die
Finger bekommt - sie schuetzt also besser als aud, nicht
schlechter.
