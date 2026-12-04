#!/usr/bin/env python3
"""
Genera le pagine "vere" del sito a partire da index.html e data.js:
  /progetti/<nome>.html   una per progetto (GitHub Pages la serve come /progetti/<nome>)
  /<sezione>.html         architettura, artigianato, grafica, bimai, wedding
  /contatti.html  /privacy.html   pagine di servizio
  404.html, sitemap.xml, robots.txt, immagini di anteprima social in assets/images/og/

Va rilanciato quando si aggiunge o si modifica un progetto:
    python3 tools/genera_pagine.py
(richiede Node.js per leggere data.js e Pillow per le immagini)
"""
import json, os, re, subprocess, html
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = 'https://portogallodesign.com'
BRAND = 'portogallo.design'
os.chdir(ROOT)

data = json.loads(subprocess.check_output(['node', '-e', '''
global.window = {};
eval(require("fs").readFileSync("assets/js/data.js", "utf8"));
const out = {};
for (const [k, p] of Object.entries(window.PROJECTS_KEYED)) out[k] = p;
console.log(JSON.stringify(out));
''']))

index = open('index.html', encoding='utf-8').read()
drafts = set(re.findall(r'data-key="(\w)"[^>]*data-draft', index))

def slugify(t):
    import unicodedata
    t = unicodedata.normalize('NFD', t.lower())
    t = ''.join(c for c in t if unicodedata.category(c) != 'Mn')
    return re.sub(r'[^a-z0-9]+', '-', t).strip('-')

def plain(s):
    s = re.sub(r'<br\s*/?>', ' ', s or '')
    s = re.sub(r'<[^>]+>', '', s)
    return html.unescape(re.sub(r'\s+', ' ', s)).strip()

def describe(p):
    desc = p.get('desc') or ''
    parts = re.split(r'\n\s*\n|(?:<br\s*/?>\s*){2}', desc)
    first = plain(parts[0]) if parts else ''
    body = next((plain(x) for x in parts[1:] if plain(x) and len(plain(x)) > 40), '')
    m = re.split(r'\s+[-–—]\s+', first, maxsplit=1)
    head = m[1] if len(m) > 1 else first
    text = (head + '. ' if head else '') + body
    if not text.strip():
        text = ' '.join(plain(t) for t in (p.get('texts') or []) if t)
    return (text[:152].rsplit(' ', 1)[0] + '…') if len(text) > 155 else text

def og_image(name, thumb):
    os.makedirs('assets/images/og', exist_ok=True)
    W, H = 1200, 630
    bg = Image.new('RGB', (W, H), 'white'); d = ImageDraw.Draw(bg)
    for x in range(0, W, 24):
        for y in range(0, H, 24):
            d.ellipse((x, y, x + 2, y + 2), fill=(222, 222, 222))
    logo = Image.open('assets/images/logo.png').convert('RGBA')
    h = 400; w = int(logo.width * h / logo.height)
    logo = logo.resize((w, h), Image.LANCZOS)
    bg.paste(logo, (120, (H - h) // 2), logo)
    t = Image.open(thumb).convert('RGB')
    s = 530; t = t.resize((s, s), Image.LANCZOS)
    bg.paste(t, (W - 50 - s, (H - s) // 2))
    out = f'assets/images/og/{name}.jpg'
    bg.save(out, quality=84)
    return out

def page(path, title, description, og, og_type='website', noindex=False):
    url = SITE + path
    h = index
    if '<base href="/">' not in h:
        h = h.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n  <base href="/">', 1)
    h = re.sub(r'<title>.*?</title>', f'<title>{html.escape(title)}</title>', h, count=1)
    h = re.sub(r'<meta name="description" content=".*?">', f'<meta name="description" content="{html.escape(description)}">', h, count=1)
    h = re.sub(r'<link rel="canonical" href=".*?">', f'<link rel="canonical" href="{url}">', h, count=1)
    h = re.sub(r'<meta property="og:type" content=".*?">', f'<meta property="og:type" content="{og_type}">', h, count=1)
    h = re.sub(r'<meta property="og:title" content=".*?">', f'<meta property="og:title" content="{html.escape(title)}">', h, count=1)
    h = re.sub(r'<meta property="og:description" content=".*?">', f'<meta property="og:description" content="{html.escape(description)}">', h, count=1)
    h = re.sub(r'<meta property="og:image" content=".*?">', f'<meta property="og:image" content="{SITE}/{og}">', h, count=1)
    h = re.sub(r'<meta property="og:url" content=".*?">', f'<meta property="og:url" content="{url}">', h, count=1)
    if noindex:
        h = h.replace('<meta name="theme-color"', '<meta name="robots" content="noindex">\n  <meta name="theme-color"', 1)
    return h

def write(rel, content):
    os.makedirs(os.path.dirname(rel) or '.', exist_ok=True)
    open(rel, 'w', encoding='utf-8').write(content)

urls = ['/']
# progetti
for k, p in data.items():
    if k in drafts: continue
    slug = slugify(p.get('title', k))
    thumb = f'assets/images/projects/{k}/thumb.webp'
    og = og_image(slug, thumb) if os.path.exists(thumb) else 'assets/images/og.jpg'
    title = f"{p.get('title')} — Arch. Claudio Portogallo | {BRAND}"
    write(f'progetti/{slug}.html', page(f'/progetti/{slug}', title, describe(p), og, 'article'))
    urls.append(f'/progetti/{slug}')

SEZIONI = {
    'architettura': ('Architettura e interni', 'Progetti di architettura e interni di Arch. Claudio Portogallo, Firenze: concept, dettaglio e cantiere.'),
    'artigianato':  ('Design e artigianato', 'Oggetti e arredi unici in ceramica, legno e carta progettati e realizzati da Claudio Portogallo.'),
    'grafica':      ('Grafica e illustrazione', 'Identità visive, illustrazioni e inviti che raccontano storie, di Claudio Portogallo.'),
    'bimai':        ('BIM + AI', 'Progettazione BIM, coordinamento e intelligenza artificiale applicata al progetto di architettura.'),
    'wedding':      ('Wedding', 'Inviti di matrimonio illustrati e allestimenti su misura, realizzati con L’Ottagono.'),
}
for s, (t, d) in SEZIONI.items():
    write(f'{s}.html', page(f'/{s}', f'{t} — {BRAND}', d, 'assets/images/og.jpg'))
    urls.append(f'/{s}')

write('contatti.html', page('/contatti', f'Contatti — {BRAND}',
      'Studio Portogallo Design, Viuzzo del Roncolino 6, Firenze. Arch. Claudio Portogallo: +39 334 3216232, portogallo.claudio@gmail.com.',
      'assets/images/og.jpg'))
urls.append('/contatti')
write('privacy.html', page('/privacy', f'Informativa privacy — {BRAND}',
      'Informativa privacy di portogallodesign.com: niente cookie, statistiche anonime.', 'assets/images/og.jpg'))
urls.append('/privacy')

write('404.html', page('/', BRAND, 'Pagina non trovata.', 'assets/images/og.jpg', noindex=True))

write('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
      + ''.join(f'  <url><loc>{SITE}{u}</loc></url>\n' for u in urls) + '</urlset>\n')
write('robots.txt', f'User-agent: *\nAllow: /\n\nSitemap: {SITE}/sitemap.xml\n')
print(f'{len(urls)} pagine generate')
