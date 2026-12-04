# portogallo.design — note per l'aggiornamento

## Statistiche (Cloudflare Web Analytics)
1. Crea un account gratuito su cloudflare.com → Web Analytics → "Add a site" → portogallodesign.com.
2. Copia il token che Cloudflare mostra nello snippet (`"token": "…"`).
3. In `assets/js/app.js` cerca `const CLOUDFLARE_TOKEN = '';` e incolla il token tra gli apici.

## Pagine dei progetti, sitemap, anteprime social
Dopo aver aggiunto o modificato un progetto in `assets/js/data.js`, rigenera le pagine:

    python3 tools/genera_pagine.py

(crea /progetti/…/, /architettura/ ecc., sitemap.xml, robots.txt, 404.html e le immagini in assets/images/og/)

## Riconoscimenti e pubblicazioni
Sono in fondo a `assets/js/data.js` (`window.RICONOSCIMENTI`): copia una riga e cambia i testi.

## Progetti in preparazione
Le card con `data-draft` in `index.html` restano nascoste: togli `data-draft` quando hanno le foto.
