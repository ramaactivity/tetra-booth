# M19: mode portrait (tablet & kamera tegak, #353) — layar tamu + Backstage di 800×1280.
import os
D = '/Users/masrampc/Proyek/TETRA BOOTH APP/tetra-booth/docs/design/mingle/v4-lembut/'
s = open(D + 'm14-backstage.html').read()
head = s[:s.index('<p class="caption">')]
head = head.replace('<title>', '<title>M19 Mode portrait · ', 1)
F = '../../../../apps/mingle/public/fonts/'
fonts = ['pinyon-script-400-normal', 'cormorant-garamond-500-normal']
ff = ''.join(f'@font-face{{font-family:"M-{x}";src:url("{F}{x}.woff2") format("woff2")}}' for x in fonts)

m13 = open(D + 'm13-hasil-padu.html').read().splitlines()
extra = '\n'.join(l for l in m13 if l.startswith(('.seg2', '.arw', '.cnt', '.retake.big', '.retake.off')))
css = ff + extra + '''
.pb { width: 800px; height: 1280px; position: relative; overflow: hidden; background: var(--canvas); font-variant-numeric: tabular-nums; }
.pb .cam { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: 42% 30%; }
.p-crop { position: absolute; left: 0; right: 0; border-radius: 16px; box-shadow: 0 0 0 3px rgb(252 252 250 / .92), 0 0 0 1600px rgb(35 39 43 / .55); }
.p-slots { position: absolute; left: 24px; top: 24px; display: grid; gap: 10px; }
.p-slots span { width: 64px; height: 85px; border-radius: 10px; display: grid; place-items: center; font-size: 17px; font-weight: 600; color: #fcfcfa; background: rgb(252 252 250 / .1); outline: 2px solid rgb(252 252 250 / .7); text-shadow: 0 1px 3px rgb(0 0 0 / .45); }
.p-slots span.on { background: rgb(252 252 250 / .25); outline: 3px solid #fcfcfa; }
.p-slots span.f { background: center / cover; outline: 2px solid rgb(252 252 250 / .9); box-shadow: var(--shadow-over); }
.p-pill { position: absolute; top: 18px; left: 50%; transform: translateX(-50%); height: 60px; padding: 0 26px 0 8px; border-radius: 999px; background: rgb(35 39 43 / .35); color: #fcfcfa; display: flex; align-items: center; gap: 14px; font-size: 21px; font-weight: 600; letter-spacing: -0.02em; white-space: nowrap; text-shadow: 0 1px 2px rgb(0 0 0 / .25); }
.p-pill i { width: 44px; height: 44px; border-radius: 999px; background: rgb(252 252 250 / .9); color: var(--ink); display: grid; place-items: center; font-size: 21px; font-style: normal; text-shadow: none; }
.p-bs { position: absolute; top: 24px; right: 24px; width: 64px; height: 64px; border-radius: 999px; background: rgb(35 39 43 / .35); color: #fcfcfa; display: grid; place-items: center; font-size: 24px; }
.p-shoot { position: absolute; right: 24px; top: 50%; transform: translateY(-50%); width: 92px; height: 92px; border-radius: 999px; background: var(--surface); box-shadow: var(--shadow-over); display: grid; place-items: center; }
.p-shoot::after { content: ""; width: 66px; height: 66px; border-radius: 999px; background: var(--ink); box-shadow: inset 0 0 0 4px var(--ink), inset 0 0 0 7px var(--surface); }
.p-thumb { position: absolute; right: 24px; bottom: 24px; width: 100px; padding: 4px; border-radius: 12px; background: var(--surface); box-shadow: var(--shadow-over); }
.p-thumb img { display: block; width: 100%; aspect-ratio: 2 / 3; object-fit: cover; object-position: 42% 30%; border-radius: 9px; }
.p-scrim { position: absolute; inset: 0; background: radial-gradient(90% 45% at 0% 100%, rgb(0 0 0 / .48) 0%, rgb(0 0 0 / .2) 45%, transparent 75%); }
.p-evt { position: absolute; left: 24px; bottom: 24px; max-width: 560px; color: #fcfcfa; text-shadow: 0 1px 2px rgb(0 0 0 / .3), 0 2px 14px rgb(0 0 0 / .25); }
.p-evt span { display: block; }
.p-evt .t { font: 20px/1.2 "M-cormorant-garamond-500-normal"; letter-spacing: .26em; text-transform: uppercase; margin-bottom: 6px; }
.p-evt .n { font: 80px/1.05 "M-pinyon-script-400-normal"; }
.p-evt .d { font: 19px/1.2 "M-cormorant-garamond-500-normal"; letter-spacing: .26em; text-transform: uppercase; margin-top: 8px; }
.p-ring { position: absolute; top: 22px; left: 50%; transform: translateX(-50%); width: 120px; height: 120px; border-radius: 999px; background: var(--surface); box-shadow: var(--shadow-over); display: grid; place-items: center; font-size: 64px; font-weight: 600; }
.p-ring svg { position: absolute; inset: 8px; transform: rotate(-90deg); }
.p-cancel { position: absolute; left: 24px; bottom: 24px; height: 60px; padding: 0 22px 0 16px; border-radius: 999px; background: var(--surface); box-shadow: var(--shadow-over); display: flex; align-items: center; gap: 10px; font-size: 18px; font-weight: 600; }
.p-cancel svg.i { font-size: 22px; }
/* layar hasil */
.p-stage { position: absolute; left: 32px; top: 32px; width: 736px; height: 900px; border-radius: 32px; overflow: hidden; background: var(--well); box-shadow: var(--shadow-float); }
.p-stage > img.ph { width: 100%; height: 100%; object-fit: cover; object-position: 42% 30%; display: block; }
.p-stage.pv { display: grid; place-items: center; box-shadow: none; }
.p-stage.pv img { height: 852px; border-radius: 4px; box-shadow: var(--shadow-float); }
.p-row { position: absolute; left: 32px; width: 736px; top: 956px; height: 76px; display: flex; align-items: center; gap: 14px; }
.p-row .sp { flex: 1; }
.p-panel { position: absolute; left: 32px; right: 32px; top: 1060px; bottom: 32px; border-radius: 32px; background: var(--surface); box-shadow: var(--shadow-soft); padding: 18px 18px 18px 22px; display: flex; align-items: center; gap: 20px; }
.p-panel svg.qr { width: 150px; height: 150px; flex: none; }
.p-panel .mid { flex: 1; display: grid; gap: 12px; align-content: center; }
.p-panel h3 { font-size: 22px; font-weight: 600; letter-spacing: -0.025em; line-height: 1.25; }
.p-panel .pr { height: 56px; border-radius: 999px; background: var(--canvas); display: flex; align-items: center; justify-content: center; gap: 10px; font-size: 18px; font-weight: 600; }
.p-panel .done { height: 96px; padding: 0 12px 0 30px; font-size: 28px; gap: 20px; flex: none; }
/* galeri */
.p-top { position: absolute; left: 32px; right: 32px; top: 32px; display: flex; justify-content: space-between; }
.p-btn { height: 64px; padding: 0 26px 0 20px; border-radius: 999px; background: var(--surface); box-shadow: var(--shadow-soft); display: flex; align-items: center; gap: 12px; font-size: 20px; font-weight: 600; }
.p-btn.dark { background: var(--ink); color: var(--on-ink); box-shadow: none; }
.p-btn svg.i { font-size: 22px; }
.p-title { position: absolute; left: 32px; right: 32px; top: 120px; display: flex; align-items: baseline; gap: 14px; }
.p-title h1 { font-size: 36px; font-weight: 600; letter-spacing: -0.04em; }
.p-title small { font-size: 19px; font-weight: 500; color: var(--ink-2); }
.p-hours { position: absolute; left: 32px; top: 180px; display: flex; gap: 4px; padding: 6px; border-radius: 999px; background: var(--well); }
.p-hours span { height: 48px; padding: 0 18px; border-radius: 999px; display: flex; align-items: center; gap: 8px; font-size: 18px; font-weight: 600; color: var(--ink-2); }
.p-hours span.on { background: var(--surface); color: var(--ink); box-shadow: var(--shadow-soft); }
.p-hours small { font-size: 16px; font-weight: 500; color: var(--ink-2); }
.p-grid { position: absolute; left: 32px; right: 32px; top: 262px; bottom: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 18px; align-content: start; overflow: hidden; }
.p-card { border-radius: 26px; background: var(--surface); box-shadow: var(--shadow-soft); padding: 10px; }
.p-card img { display: block; width: 100%; aspect-ratio: 4 / 5; object-fit: cover; object-position: 42% 30%; border-radius: 18px; }
.p-card p { display: flex; justify-content: space-between; align-items: center; padding: 10px 8px 4px; }
.p-card b { font-size: 22px; font-weight: 600; }
.p-card small { font-size: 17px; font-weight: 500; color: var(--ink-2); display: flex; gap: 6px; align-items: center; }
/* dialog */
.p-dim { position: absolute; inset: 0; background: rgb(35 39 43 / .5); display: grid; place-items: center; }
.p-dlg { width: 680px; border-radius: 36px; background: var(--surface); box-shadow: var(--shadow-float); padding: 32px; display: grid; gap: 18px; }
.p-dlg b.h { font-size: 30px; font-weight: 600; letter-spacing: -0.03em; }
.p-dlg p { margin-top: -10px; font-size: 18px; font-weight: 500; color: var(--ink-2); }
.p-ch { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.p-ch div { border-radius: 26px; padding: 22px; display: grid; gap: 8px; background: var(--canvas); }
.p-ch div.go { background: var(--ink); color: var(--on-ink); }
.p-ch b { font-size: 23px; font-weight: 600; display: flex; gap: 10px; align-items: center; }
.p-ch small { font-size: 16px; font-weight: 500; line-height: 1.35; color: var(--ink-2); }
.p-ch .go small { color: rgb(246 247 243 / .7); }
.p-ghost { height: 64px; justify-self: start; padding: 0 24px; border-radius: 999px; box-shadow: inset 0 0 0 2px var(--line); display: flex; align-items: center; font-size: 18px; font-weight: 600; }
/* Backstage tegak */
.p-bh { position: absolute; left: 24px; right: 24px; top: 24px; display: flex; align-items: flex-start; gap: 16px; }
.p-bh .t b { display: block; font-size: 30px; font-weight: 600; letter-spacing: -0.035em; }
.p-bh .t small { font-size: 16px; font-weight: 500; color: var(--ink-2); }
.p-bh .sp { flex: 1; }
.p-info { display: flex; gap: 8px; }
.p-info span { height: 40px; padding: 0 14px; border-radius: 999px; background: var(--surface); box-shadow: var(--shadow-soft); display: flex; align-items: center; gap: 8px; font-size: 15px; font-weight: 600; color: var(--ink-2); }
.p-nav { position: absolute; left: 24px; right: 24px; top: 104px; display: grid; grid-template-columns: repeat(6, auto); gap: 6px; padding: 6px; border-radius: 26px; background: var(--surface); box-shadow: var(--shadow-soft); }
.p-nav span { height: 60px; border-radius: 20px; display: grid; justify-items: center; align-content: center; gap: 4px; font-size: 14px; font-weight: 600; color: var(--ink-2); }
.p-nav span svg.i { font-size: 21px; }
.p-nav span.on { background: var(--ink); color: var(--on-ink); }
.p-flow { position: absolute; left: 24px; right: 24px; top: 196px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.p-flow span { height: 56px; border-radius: 999px; background: var(--surface); box-shadow: var(--shadow-soft); display: flex; align-items: center; gap: 10px; padding: 0 14px 0 8px; font-size: 17px; font-weight: 600; }
.p-flow span i { width: 40px; height: 40px; border-radius: 999px; display: grid; place-items: center; background: var(--mint); color: var(--mint-deep); font-style: normal; font-size: 16px; }
.p-flow span.now { background: var(--mint); box-shadow: none; }
.p-flow span.now i { background: var(--ink); color: var(--on-ink); }
.p-flow span small { margin-left: auto; font-size: 14px; font-weight: 500; color: var(--ink-2); }
.p-col { position: absolute; left: 24px; right: 24px; top: 272px; bottom: 120px; display: grid; gap: 16px; align-content: start; }
.p-g h3 { font-size: 16px; font-weight: 600; color: var(--ink-2); padding: 0 8px 8px; }
.p-g .box { border-radius: 28px; background: var(--surface); box-shadow: var(--shadow-soft); padding: 4px 6px; }
.p-it { display: flex; align-items: center; gap: 16px; min-height: 80px; padding: 8px 14px; }
.p-it + .p-it { border-top: 1px solid var(--line); }
.p-it > i { width: 48px; height: 48px; border-radius: 999px; background: var(--mint); color: var(--mint-deep); display: grid; place-items: center; font-size: 22px; font-style: normal; flex: none; }
.p-it .tx { flex: 1; }
.p-it .tx b { display: block; font-size: 19px; font-weight: 600; letter-spacing: -0.01em; }
.p-it .tx small { font-size: 16px; font-weight: 500; color: var(--ink-2); }
.p-it .chev { color: var(--ink-2); font-size: 22px; }
.p-it .act { height: 48px; padding: 0 20px; border-radius: 999px; background: var(--canvas); display: flex; align-items: center; font-size: 16px; font-weight: 600; }
.p-tog { width: 60px; height: 36px; border-radius: 999px; background: var(--mint-deep); position: relative; flex: none; }
.p-tog::after { content: ""; position: absolute; top: 4px; right: 4px; width: 28px; height: 28px; border-radius: 999px; background: var(--surface); }
.p-bar { position: absolute; left: 24px; right: 24px; bottom: 24px; height: 72px; display: flex; align-items: center; }
.p-bar .sp { flex: 1; }
.p-k { height: 72px; border-radius: 999px; display: flex; align-items: center; gap: 18px; font-size: 21px; font-weight: 600; padding: 0 10px 0 28px; }
.p-k.l { background: var(--surface); box-shadow: inset 0 0 0 2px var(--line); }
.p-k.d { background: var(--ink); color: var(--on-ink); }
.p-k em { width: 52px; height: 52px; border-radius: 999px; background: var(--mint); color: var(--ink); display: grid; place-items: center; font-style: normal; font-size: 22px; }
.pair { display: flex; gap: 40px; align-items: flex-start; }
'''
head = head.replace('</style>', css + '</style>', 1)

ic = lambda n, extra='': f'<svg class="i"{extra}><use href="#i-{n}"/></svg>'
PH = '../foto/pengantin-marun.jpg'
RING = '<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="16.5" fill="none" stroke="#C3DACB" stroke-width="1.6"/><circle cx="18" cy="18" r="16.5" fill="none" stroke="var(--mint-deep)" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="103.7" stroke-dashoffset="%s"/></svg>'

def slots(on=0, filled=()):
    out = ''
    for i in range(4):
        if i in filled:
            out += f'<span class="f" style="background-image:url(\'{filled[i]}\')"></span>'
        else:
            out += f'<span class="{"on" if i == on else ""}">{i + 1}</span>'
    return f'<div class="p-slots">{out}</div>'

evt = '<div class="p-evt"><span class="t">The Wedding of</span><span class="n">Arif &amp; Anne</span><span class="d">Sabtu, 28 November 2026</span></div>'
# Kamera tegak 2:3 di layar 800×1280 (cover → 853×1280); slot 3:4 dari frame 4R kisi 2×2 → kotak 800×1137.
crop = '<div class="p-crop" style="top:71px;height:1137px"></div>'

def live(bid, cap):
    return f'''<p class="caption">{cap}</p>
<section class="pb" id="{bid}"><img class="cam" src="{PH}" alt="">{crop}<div class="p-scrim"></div>{evt}
  {slots()}<div class="p-pill"><i>{ic("up")}</i>Lihat ke kamera, ya</div><div class="p-bs">{ic("usercog")}</div>
  <div class="p-shoot"></div><div class="p-thumb"><img src="../foto/kebaya.jpg" alt=""></div></section>'''

def count(bid, cap):
    return f'''<p class="caption">{cap}</p>
<section class="pb" id="{bid}"><img class="cam" src="{PH}" alt="">{crop}
  {slots(1, {0: '../foto/kebaya.jpg'})}<div class="p-ring">{RING % 34.6}2</div><div class="p-bs">{ic("usercog")}</div>
  <div class="p-shoot" style="opacity:.6"></div><div class="p-cancel">{ic("x")}Batal</div></section>'''

def result(bid, cap, view='photo'):
    if view == 'photo':
        stage = f'<div class="p-stage"><img class="ph" src="{PH}" alt=""><button class="arw off" style="left:20px">{ic("left")}</button><button class="arw" style="right:20px">{ic("right")}</button></div>'
        row = f'<div class="seg2"><button class="on">{ic("cam")}Foto</button><button>{ic("print")}Cetakan</button></div><span class="cnt">Foto 1<small>dari 4</small></span><span class="sp"></span><button class="retake big">{ic("rot")}Ulang foto ini<small>sisa 2</small></button>'
    else:
        stage = '<div class="p-stage pv"><img src="contoh/4r-grid-4slot.jpg" alt=""></div>'
        row = f'<div class="seg2"><button>{ic("cam")}Foto</button><button class="on">{ic("print")}Cetakan</button></div><span class="hint2" style="display:flex;gap:10px;align-items:center;font-size:18px;font-weight:500;color:var(--ink-2)">{ic("hand")}Ketuk foto untuk lihat besar</span>'
    return f'''<p class="caption">{cap}</p>
<section class="pb" id="{bid}">{stage}<div class="p-row">{row}</div>
  <div class="p-panel"><svg class="qr" role="img" aria-label="Kode QR"><use href="#qr"/></svg><div class="mid"><h3>Scan untuk simpan<br>semua fotomu</h3><span class="pr">{ic("print")}Cetak</span></div><button class="done">Selesai <span class="ring-knob">{RING % 20}48</span></button></div></section>'''

def gallery(bid, cap):
    pics = ['pengantin-marun.jpg', 'kebaya.jpg', 'pengantin.jpg', 'rombongan.jpg', 'penari.jpg', 'pengantin-marun.jpg']
    times = ['19.42', '19.38', '19.31', '19.25', '19.17', '19.08']
    cards = ''.join(f'<div class="p-card"><img src="../foto/{p}" alt=""><p><b>{t}</b><small>{ic("img")}4 foto</small></p></div>' for p, t in zip(pics, times))
    return f'''<p class="caption">{cap}</p>
<section class="pb" id="{bid}"><div class="p-top"><span class="p-btn">{ic("left")}Kembali</span><span class="p-btn dark">{ic("qr2")}Semua foto acara</span></div>
  <div class="p-title"><h1>Wedding Arif &amp; Anne</h1><small>38 sesi</small></div>
  <div class="p-hours"><span class="on">Semua <small>38</small></span><span>19.00 <small>14</small></span><span>18.00 <small>16</small></span><span>17.00 <small>8</small></span></div>
  <div class="p-grid">{cards}</div></section>'''

def start(bid, cap):
    return f'''<p class="caption">{cap}</p>
<section class="pb" id="{bid}"><img class="cam" src="{PH}" alt="">
  <div class="p-dim"><div class="p-dlg"><b class="h">Acara sudah mulai?</b><p>Timer acara mulai saat tamu pertama berfoto.</p>
  <div class="p-ch"><div class="go"><b>{ic("cam")}Mulai acara</b><small>Foto tamu masuk galeri &amp; dihitung</small></div><div><b>{ic("sparkle")}Tes dulu</b><small>Foto tes tidak masuk galeri</small></div></div>
  <span class="p-ghost">Kembali ke Backstage</span></div></div></section>'''

def backstage(bid, cap):
    nav = ''.join(f'<span class="{"on" if k == 0 else ""}">{ic(i)}{n}</span>' for k, (i, n) in enumerate([('home', 'Ringkasan'), ('cam', 'Kamera'), ('print', 'Meja cetak'), ('sliders', 'Acara'), ('pencil', 'Tampilan'), ('tablet', 'Tablet')]))
    it = lambda icon, t, sub, right=f'<span class="chev">{ic("chev")}</span>': f'<div class="p-it"><i>{ic(icon)}</i><span class="tx"><b>{t}</b><small>{sub}</small></span>{right}</div>'
    return f'''<p class="caption">{cap}</p>
<section class="pb" id="{bid}"><div class="p-bh"><span class="t"><b>Backstage</b><small>Wedding Arif &amp; Anne · Sabtu, 28 November</small></span><span class="sp"></span><span class="p-info"><span>{ic("cam")}Canon 60D</span><span>{ic("batt")}82%</span></span></div>
  <div class="p-nav">{nav}</div>
  <div class="p-flow"><span><i>{ic("check")}</i>Siapkan</span><span class="now"><i>2</i>Selama acara</span><span><i>3</i>Setelah</span></div>
  <div class="p-col">
    <div class="p-g"><h3>Perlu tindakan</h3><div class="box">{it("ccheck", "Semua aman", "Tidak ada cetakan gagal", "")}</div></div>
    <div class="p-g"><h3>Perangkat</h3><div class="box">{it("cam", "Kamera", "Canon EOS 60D · Tersambung")}{it("print", "Meja cetak", "Booth Rama · 0 antre")}{it("cloud", "Unggah", "Semua foto sudah di galeri tamu", "")}</div></div>
    <div class="p-g"><h3>Tamu &amp; cetak</h3><div class="box">{it("sliders", "Setelan tamu", "Layar hasil 60 dtk · ulang 2× per foto")}{it("print", "Cetak di layar hasil", "Nyala · paket cetak", '<span class="p-tog"></span>')}{it("img", "Galeri foto", "38 sesi · cari foto, QR, cetak lagi")}</div></div>
    <div class="p-g"><h3>Acara</h3><div class="box">{it("timer", "Timer acara", "Mulai 17.05 · berjalan 2 jam 37 menit", '<span class="act">Jeda</span>')}</div></div>
  </div>
  <div class="p-bar"><span class="p-k l">Selesai acara <em>{ic("flag")}</em></span><span class="sp"></span><span class="p-k d">Kembali ke kamera <em>{ic("cam")}</em></span></div></section>'''

b = []
b.append(live('m19a', '<b>M19a Layar foto tegak.</b> Kamera & tablet tegak (frame 4R kisi 2×2, slot 3:4). Susunan sama dengan mendatar supaya crew tidak bingung: penanda slot kiri atas, "Lihat ke kamera" tengah atas, Backstage kanan atas, tombol jepret kanan tengah, foto terakhir kanan bawah, teks acara kiri bawah. Kotak potong mengikuti slot (atas-bawah sedikit terpotong).'))
b.append(count('m19b', '<b>M19b Hitung mundur, foto 2 dari 4.</b> Teks acara disembunyikan, Batal kiri bawah, slot 1 sudah bergambar.'))
b.append(result('m19c', '<b>M19c Layar hasil tegak · Foto.</b> Kotak foto 736×900 (foto tegak utuh, panah/geser), baris chip Foto | Cetakan + posisi + Ulang foto ini, panel bawah mendatar: QR, Cetak, Selesai 60 dtk. Semua di jangkauan jempol bagian bawah.'))
b.append(result('m19d', '<b>M19d Layar hasil tegak · Cetakan.</b> Cetakan 4R tegak setinggi kotak (852 px), ketuk foto di cetakan → kembali ke foto itu.', 'print'))
b.append(gallery('m19e', '<b>M19e Galeri tegak.</b> Dua kolom kartu foto tegak 4:5 (foto pertama sesi), saklar jam di bawah judul, QR semua foto kanan atas.'))
b.append(start('m19f', '<b>M19f Acara sudah mulai?</b> Dialog sama, lebar 680.'))
b.append(backstage('m19g', '<b>M19g Backstage tegak.</b> Menu kiri jadi deretan 6 tab di atas, info kamera & baterai jadi chip kecil di kanan judul, kelompok disusun satu kolom. Halaman lain (Acara, Tampilan, Meja cetak) ikut pola satu kolom ini. Orientasi dipilih di setelan acara dashboard (Mendatar bawaan / Tegak) dan bisa diubah crew di Backstage → Acara.'))
html = head + '\n'.join(b) + '\n</body></html>'
open(D + 'm19-portrait.html', 'w').write(html)
for bid in ['m19a', 'm19b', 'm19c', 'm19d', 'm19e', 'm19f', 'm19g']:
    i = html.index(f'id="{bid}"'); i = html.rindex('<section', 0, i); j = html.index('</section>', i) + 10
    open(D + f'.tmp-{bid}.html', 'w').write(head + html[i:j] + '\n<style>body{padding:0!important;gap:0}</style></body></html>')
print('ok')
