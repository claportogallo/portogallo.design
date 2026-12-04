# portogallo.design — note per l'aggiornamento

## Statistiche (Cloudflare Web Analytics)
Già attive: il codice è in `assets/js/app.js` (`CLOUDFLARE_TOKEN`).
Le visite si vedono su dash.cloudflare.com → Analytics → Web analytics.

## Pagine dei progetti, sitemap, anteprime social
Dopo aver aggiunto o modificato un progetto in `assets/js/data.js`, rigenera le pagine:

    python3 tools/genera_pagine.py

(crea le pagine in /progetti, contatti.html, privacy.html, 404.html, sitemap.xml, robots.txt
e le immagini di anteprima in assets/images/og/)

## Riconoscimenti e pubblicazioni
Sono in fondo a `assets/js/data.js` (`window.RICONOSCIMENTI`): copia una riga e cambia i testi.

## Dove sono le foto
Ogni progetto ha la sua cartella in `assets/images/progetti/<nome-progetto>/`
(thumb.webp è la miniatura della home).

## Progetti in preparazione
Le card con `data-draft` in `index.html` restano nascoste: togli `data-draft` quando hanno le foto.
