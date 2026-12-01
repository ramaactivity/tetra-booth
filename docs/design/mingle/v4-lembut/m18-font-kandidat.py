# M18: 24 kandidat kombinasi font teks acara (6 per jenis acara), di atas foto, ukuran seperti live view.
import os
SK = '/Users/masrampc/Proyek/Studio Konten/fonts/'
FOTO = '/Users/masrampc/Proyek/TETRA BOOTH APP/tetra-booth/docs/design/mingle/foto/'

def g(fam, w=400, s='normal'):
    return SK + f'google/{fam}/{fam}-{w}-{s}.woff2'
def u(fam, file):
    return SK + f'unggah/unggah-{fam}/{file}.woff2'

# id font -> file
F = {
 'pinyon': g('pinyon-script'), 'cormorant-caps': g('cormorant-garamond', 500), 'cormorant-i': g('cormorant-garamond', 500, 'italic'),
 'gambetta-li': u('gambetta', 'gambetta-lightitalic'), 'gambetta-l': u('gambetta', 'gambetta-light'), 'general': u('general-sans', 'generalsans-medium'),
 'italiana': g('italiana'), 'cormorant-l-i': g('cormorant', 300, 'italic'),
 'bodoni': g('bodoni-moda'), 'bodoni-i': g('bodoni-moda', 400, 'italic'), 'jost': g('jost'), 'jost-l': g('jost', 300),
 'greatvibes': g('great-vibes'), 'gloock': g('gloock'),
 'instrument': g('instrument-serif'), 'instrument-i': g('instrument-serif', 400, 'italic'),
 'switzer-sb': u('switzer', 'switzer-semibold'), 'switzer': u('switzer', 'switzer-regular'), 'sentient-i': u('sentient', 'sentient-lightitalic'),
 'caslon-d': g('libre-caslon-display'), 'caslon-t': g('libre-caslon-text'), 'caslon-ti': g('libre-caslon-text', 400, 'italic'),
 'satoshi-b': u('satoshi', 'satoshi-bold'), 'satoshi': u('satoshi', 'satoshi-medium'),
 'clash': u('clash-display', 'clashdisplay-semibold'), 'playfair-sc': g('playfair-display-sc'), 'baskerville-i': g('libre-baskerville', 400, 'italic'), 'baskerville': g('libre-baskerville'),
 'zodiak-b': u('zodiak', 'zodiak-bold'), 'zodiak-i': u('zodiak', 'zodiak-italic'),
 'bricolage': g('bricolage-grotesque', 700), 'caveat': g('caveat', 500), 'young': g('young-serif'), 'albert': g('albert-sans', 500),
 'yellowtail': g('yellowtail'), 'dmsans': g('dm-sans', 500), 'dmsans-b': g('dm-sans', 700), 'fraunces': g('fraunces', 600), 'fraunces-i': g('fraunces', 400, 'italic'),
 'newsreader-i': g('newsreader', 400, 'italic'),
 'anton': g('anton'), 'bigsh': g('big-shoulders-display', 800), 'barlow': g('barlow', 500), 'bebas': g('bebas-neue'), 'poppins': g('poppins', 500),
 'gambarino': u('gambarino', 'gambarino-regular'), 'syne': g('syne', 700), 'plex': g('ibm-plex-sans', 500), 'boska-bi': u('boska', 'boska-bolditalic'),
 'erode-sb': u('erode', 'erode-semibold'), 'erode-i': u('erode', 'erode-italic'),
}
for k, p in F.items():
    assert os.path.exists(p), p

# (kode, nama gaya, foto, tagline(font,px,caps,ls), nama(font,px,caps,ls,lh), tanggal(font,px,caps,ls))
W = ('The Wedding of', 'Arif &amp; Anne', 'Sabtu, 28 November 2026')
K = ('Annual Gathering 2026', 'PT Maju Bersama', 'Jumat, 12 Desember 2026')
U = ('Sweet Seventeen', 'Nadia', 'Minggu, 7 Desember 2026')
E = ('Live Music Night', 'Senandung Senja', 'Sabtu, 20 Desember 2026')
C = [
 ('Pernikahan', 'pengantin-marun.jpg', W, [
  ('P1', 'Pinyon + Cormorant', ('cormorant-caps', 17, 1, .26), ('pinyon', 76, 0, 0, 1.05), ('cormorant-caps', 17, 1, .26)),
  ('P2', 'Gambetta + General Sans', ('general', 13, 1, .3), ('gambetta-li', 62, 0, -.01, 1.0), ('general', 13, 1, .3)),
  ('P3', 'Italiana + Cormorant', ('cormorant-l-i', 26, 0, 0), ('italiana', 54, 1, .06, .95), ('cormorant-caps', 15, 1, .3)),
  ('P4', 'Bodoni + Jost', ('bodoni-i', 24, 0, 0), ('bodoni', 60, 0, -.01, 1.0), ('jost', 14, 1, .28)),
  ('P5', 'Great Vibes + Jost', ('jost-l', 15, 1, .34), ('greatvibes', 74, 0, 0, 1.05), ('jost-l', 15, 1, .34)),
  ('P6', 'Instrument Serif', ('instrument-i', 28, 0, 0), ('instrument', 66, 0, -.01, .98), ('instrument', 20, 0, .02)),
 ]),
 ('Korporat', 'rombongan.jpg', K, [
  ('K1', 'Switzer', ('switzer', 14, 1, .2), ('switzer-sb', 54, 0, -.035, .98), ('switzer', 17, 0, 0)),
  ('K2', 'Switzer + Sentient', ('sentient-i', 26, 0, 0), ('switzer-sb', 52, 0, -.03, .98), ('switzer', 15, 1, .18)),
  ('K3', 'Libre Caslon', ('caslon-ti', 22, 0, 0), ('caslon-d', 62, 0, -.01, .98), ('caslon-t', 15, 1, .2)),
  ('K4', 'Satoshi', ('satoshi', 14, 1, .22), ('satoshi-b', 54, 0, -.03, .98), ('satoshi', 17, 0, 0)),
  ('K5', 'Clash Display + Satoshi', ('satoshi', 14, 1, .24), ('clash', 52, 0, -.01, .98), ('satoshi', 16, 0, 0)),
  ('K6', 'Playfair SC + Baskerville', ('baskerville-i', 21, 0, 0), ('playfair-sc', 50, 0, .02, 1.0), ('baskerville', 15, 0, .02)),
 ]),
 ('Ulang tahun', 'penari.jpg', U, [
  ('U1', 'Zodiak', ('zodiak-i', 28, 0, 0), ('zodiak-b', 74, 0, -.02, .95), ('zodiak-i', 19, 0, 0)),
  ('U2', 'Bricolage + Caveat', ('caveat', 32, 0, 0), ('bricolage', 70, 0, -.03, .95), ('bricolage', 16, 0, 0)),
  ('U3', 'Young Serif + Albert Sans', ('albert', 14, 1, .24), ('young', 72, 0, -.01, .95), ('albert', 17, 0, 0)),
  ('U4', 'Yellowtail + DM Sans', ('dmsans-b', 14, 1, .24), ('yellowtail', 78, 0, 0, 1.0), ('dmsans', 17, 0, 0)),
  ('U5', 'Fraunces', ('fraunces-i', 28, 0, 0), ('fraunces', 72, 0, -.02, .95), ('fraunces-i', 19, 0, 0)),
  ('U6', 'Erode', ('erode-i', 27, 0, 0), ('erode-sb', 72, 0, -.02, .95), ('erode-i', 19, 0, 0)),
 ]),
 ('Event', 'penari.jpg', E, [
  ('E1', 'Anton + Instrument Italic', ('instrument-i', 30, 0, 0), ('anton', 66, 1, .005, .92), ('instrument-i', 21, 0, 0)),
  ('E2', 'Clash Display + General Sans', ('general', 14, 1, .3), ('clash', 58, 1, .0, .92), ('general', 14, 1, .3)),
  ('E3', 'Big Shoulders + Barlow', ('barlow', 15, 1, .3), ('bigsh', 72, 1, .01, .88), ('barlow', 15, 1, .3)),
  ('E4', 'Bebas Neue + Poppins', ('poppins', 14, 1, .26), ('bebas', 76, 1, .02, .88), ('poppins', 14, 1, .26)),
  ('E5', 'Boska Italic + Satoshi', ('satoshi', 14, 1, .26), ('boska-bi', 66, 0, -.02, .95), ('satoshi', 14, 1, .26)),
  ('E6', 'Syne + IBM Plex', ('plex', 14, 1, .24), ('syne', 56, 0, -.03, .95), ('plex', 15, 0, 0)),
 ]),
]

used = sorted({r[0] for cat in C for s in cat[3] for r in s[2:5]})
ff = ''.join(f'@font-face{{font-family:"{k}";src:url("file://{F[k]}") format("woff2")}}' for k in used)

def st(r, name=False):
    f, px, caps, ls = r[:4]
    lh = f'line-height:{r[4]};' if name else ''
    return f"font-family:'{f}';font-size:{px}px;letter-spacing:{ls}em;{'text-transform:uppercase;' if caps else ''}{lh}"

css = ff + '@font-face{font-family:"Plus Jakarta Sans";src:url("file://' + g('plus-jakarta-sans', 600) + '") format("woff2");font-weight:600}@font-face{font-family:"Plus Jakarta Sans";src:url("file://' + g('plus-jakarta-sans', 500) + '") format("woff2");font-weight:500}' + '''
* { box-sizing: border-box; margin: 0; }
body { background: #F4F5F1; font-family: system-ui; }
.board { width: 1280px; height: 800px; padding: 28px; display: grid; grid-template-rows: auto 1fr; gap: 18px; }
.hd { display: flex; align-items: baseline; gap: 14px; font: 600 30px/1 'Plus Jakarta Sans', system-ui; color: #23272B; letter-spacing: -.03em; }
.hd small { font-size: 17px; font-weight: 500; color: #6B716C; letter-spacing: 0; }
.grid { display: grid; grid-template-columns: repeat(3, 1fr); grid-template-rows: repeat(2, 1fr); gap: 16px; }
.t { position: relative; border-radius: 22px; overflow: hidden; background: center 30% / cover; }
.t::after { content: ""; position: absolute; inset: 0; background: radial-gradient(130% 100% at 0% 100%, rgb(0 0 0 / .6) 0%, rgb(0 0 0 / .25) 42%, transparent 68%); }
.ev { position: absolute; left: 22px; bottom: 20px; right: 22px; z-index: 1; color: #FCFCFA; text-shadow: 0 1px 2px rgb(0 0 0 / .3), 0 2px 14px rgb(0 0 0 / .25); transform-origin: 0 100%; transform: scale(.62); width: 161%; }
.ev span { display: block; }
.ev .nm { text-wrap: balance; margin: 6px 0 8px; }
.no { position: absolute; left: 14px; top: 14px; z-index: 1; display: flex; gap: 8px; align-items: center; height: 36px; padding: 0 14px 0 6px; border-radius: 999px; background: rgb(252 252 250 / .94); font: 600 14px 'Plus Jakarta Sans', system-ui; color: #23272B; }
.no b { display: grid; place-items: center; height: 26px; min-width: 34px; padding: 0 8px; border-radius: 999px; background: #23272B; color: #FCFCFA; font-size: 13px; }
'''
parts = []
for cat, photo, txt, styles in C:
    tiles = ''.join(
        f'<div class="t" style="background-image:url(\'file://{FOTO}{photo}\')"><span class="no"><b>{code}</b>{nm}</span>'
        f'<div class="ev"><span style="{st(tg)}">{txt[0]}</span><span class="nm" style="{st(n, True)}">{txt[1]}</span><span style="{st(dt)}">{txt[2]}</span></div></div>'
        for code, nm, tg, n, dt in styles)
    parts.append(f'<section class="board" id="m18-{cat[0].lower()}"><div class="hd">{cat}<small>6 kandidat · pilih yang lu suka (boleh lebih dari satu)</small></div><div class="grid">{tiles}</div></section>')
out = os.path.dirname(os.path.abspath(__file__))
for cat, part in zip([c[0] for c in C], parts):
    open(f'{out}/m18-{cat[0].lower()}.html', 'w').write(f'<!doctype html><meta charset="utf-8"><style>{css}</style><body>{part}</body>')
print('ok', used.__len__())
