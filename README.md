# guitar neck

Interactieve gitaarhals in de browser. Klik een positie aan om de noot te zien,
klik nog eens en ze wordt de **grondtoon** (oranje), een derde klik wist ze.
De bolletjes links van de kam tonen altijd de noot van de losse snaar — die zijn
zelf ook aanklikbaar (= fret 0).

## Features

- Akkoordherkenning: markeer een paar noten en de app benoemt het akkoord
- Spelling volgt het akkoord, dus C7 leest als `C E G B♭` en niet als `A♯`.
  Per noot zelf kruis of mol kiezen kan altijd
- Intervallen ten opzichte van de grondtoon als badge op elk bolletje
- Het akkoord laten klinken, als aanslag van laag naar hoog
- Alle noten tonen, en dan per noot kiezen welke je over de hele hals ziet
- Lijnen tussen noten: rechtermuisknop → *Teken lijn* en klik van noot naar noot,
  of op tablet een noot lang indrukken en slepen. Verwijderen kan met de
  rechtermuisknop (of lang indrukken) op de lijn
- Eén noot per snaar, zoals je ook maar één positie tegelijk kan grijpen
- 12 / 15 / 17 / 19 / 22 / 24 frets, standaard 15
- Standaardstemming E A D G B E
- ♯ / ♭ omschakelen voor noten buiten het akkoord
- Licht, donker of automatisch
- "Alle noten tonen" om de hele hals te labelen
- Selectie blijft bewaard in `localStorage`
- Licht + donker thema volgen het systeem
- Geen backend, geen dependencies buiten React — puur statisch

## Lokaal draaien

```bash
npm install
npm run dev
```

## Bouwen

```bash
npm run build
```

De statische site komt in `dist/`.

## Op GitHub Pages zetten

Er staat een workflow klaar in `.github/workflows/deploy.yml` die bij elke push
naar `main` bouwt en publiceert.

1. Push dit project naar een GitHub-repo.
2. Repo → **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Push naar `main`; de site staat daarna op
   `https://<gebruiker>.github.io/<repo>/`.

`vite.config.ts` gebruikt `base: './'`, dus de app werkt onder eender welke
submap — je hoeft niets aan te passen als de repo anders heet.

## Structuur

| Bestand | Wat |
| --- | --- |
| `src/App.tsx` | de hele UI: fretboard-grid, klik-cyclus, bediening |
| `src/music.ts` | notennamen, spelling, akkoordtabel, stemming, inlay-posities |
| `src/lines.tsx` | lijnen tussen noten: tekenen, verwijderen, weergave |
| `src/styles.css` | opmaak, thema-variabelen |
