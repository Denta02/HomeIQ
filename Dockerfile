# Schlankes Abbild: HomeIQ hat keine Abhängigkeiten, also reicht
# die reine Laufzeit. Kein npm install, kein Build-Schritt.

FROM node:20-slim

# Nicht als root laufen lassen.
WORKDIR /app
# Jede Datei, die der Server zur Laufzeit braucht, muss hier stehen.
# Eine vergessene Zeile fällt nicht beim Bauen auf, sondern erst,
# wenn Cloud Run die neue Überarbeitung startet und sie nie bereit
# wird. test/abbild.test.js baut den Inhalt dieses Abbilds nach und
# startet den Server darin.
COPY package.json ./
COPY server.js ./
COPY ki.js ./
COPY pro.js ./
COPY public ./public

ENV NODE_ENV=production
ENV PORT=8080
EXPOSE 8080

USER node
CMD ["node", "server.js"]
