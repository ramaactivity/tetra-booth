# M20: kamera bawaan tablet (depan / belakang) sebagai sumber foto Mingle.
D = '/Users/masrampc/Proyek/TETRA BOOTH APP/tetra-booth/docs/design/mingle/v4-lembut/'
s = open(D + 'm14-backstage.html').read()
head = s[:s.index('<p class="caption">')].replace('<title>', '<title>M20 Kamera tablet · ', 1)
css = '''
.k-top { position: absolute; left: 40px; right: 40px; top: 22px; height: 48px; display: flex; align-items: center; justify-content: space-between; }
.k-top b { font-size: 20px; font-weight: 600; letter-spacing: -0.03em; }
.k-steps { position: absolute; left: 50%; transform: translateX(-50%); display: flex; gap: 10px; align-items: center; font-size: 15px; font-weight: 600; color: var(--ink-2); }
.k-steps i { width: 28px; height: 28px; border-radius: 999px; display: grid; place-items: center; background: var(--mint); color: var(--mint-deep); font-style: normal; font-size: 14px; }
.k-steps i.n { background: var(--ink); color: var(--on-ink); }
.k-steps span.l { width: 22px; height: 2px; border-radius: 9px; background: var(--mint-2); }
.k-left { position: absolute; left: 48px; top: 122px; width: 640px; }
.k-left .st { font-size: 16px; font-weight: 600; color: var(--ink-2); }
.k-left h1 { margin-top: 10px; font-size: 44px; line-height: 1.04; font-weight: 600; letter-spacing: -0.042em; }
.k-why { margin-top: 26px; display: flex; gap: 12px; font-size: 17px; line-height: 1.45; font-weight: 500; color: var(--ink-2); max-width: 560px; }
.k-why svg.i { font-size: 22px; color: var(--ink); flex: none; margin-top: 1px; }
.k-face { margin-top: 28px; display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.k-face div { height: 128px; border-radius: 26px; background: var(--surface); box-shadow: var(--shadow-soft); padding: 18px 20px; display: grid; align-content: space-between; }
.k-face div.on { box-shadow: inset 0 0 0 3px var(--mint-deep); background: var(--mint); }
.k-face b { font-size: 22px; font-weight: 600; letter-spacing: -0.02em; display: flex; gap: 10px; align-items: center; }
.k-face small { font-size: 15px; font-weight: 500; color: var(--ink-2); line-height: 1.35; }
.k-card { position: absolute; top: 112px; right: 40px; width: 476px; border-radius: 40px; background: var(--surface); box-shadow: var(--shadow-soft); padding: 22px 24px 24px; }
.k-src { height: 64px; display: grid; grid-template-columns: 1fr 1fr; gap: 2px; padding: 6px; border-radius: 999px; background: var(--canvas); }
.k-src span { border-radius: 999px; display: flex; align-items: center; justify-content: center; gap: 9px; font-size: 17px; font-weight: 600; color: var(--ink-2); }
.k-src span.on { background: var(--ink); color: var(--on-ink); }
.k-brands { margin-top: 10px; height: 60px; display: grid; grid-template-columns: repeat(5, 1fr); gap: 2px; padding: 5px; border-radius: 999px; background: var(--canvas); }
.k-brands span { border-radius: 999px; display: grid; place-items: center; font-size: 15px; font-weight: 600; color: var(--ink-2); }
.k-brands span.on { background: var(--surface); color: var(--ink); box-shadow: var(--shadow-soft); }
.k-model { margin-top: 20px; display: flex; align-items: center; justify-content: space-between; padding: 0 6px; }
.k-model b { font-size: 28px; font-weight: 600; letter-spacing: -0.04em; }
.k-model small { height: 34px; padding: 0 14px; border-radius: 999px; background: var(--canvas); display: flex; align-items: center; gap: 7px; font-size: 14px; font-weight: 600; color: var(--ink-2); }
.k-row { margin-top: 6px; height: 56px; display: grid; grid-template-columns: 36px 1fr auto; gap: 14px; align-items: center; padding: 0 16px 0 12px; border-radius: 20px; }
.k-row.cur { background: var(--canvas); }
.k-row i { width: 32px; height: 32px; border-radius: 999px; box-shadow: inset 0 0 0 2px var(--line); }
.k-row i.ok { background: var(--mint-deep); box-shadow: none; display: grid; place-items: center; color: var(--on-ink); font-style: normal; font-size: 16px; }
.k-row b { font-size: 18px; font-weight: 600; }
.k-row b.m { font-weight: 500; color: var(--ink-2); }
.k-row small { font-size: 14px; font-weight: 500; color: var(--ink-2); }
.k-wait { margin-top: 18px; height: 68px; border-radius: 999px; box-shadow: inset 0 0 0 2px var(--line); display: grid; place-items: center; font-size: 19px; font-weight: 600; color: var(--ink-2); }
.k-prev { margin-top: 18px; position: relative; border-radius: 24px; overflow: hidden; aspect-ratio: 4 / 3; background: var(--ink); }
.k-prev img { width: 100%; height: 100%; object-fit: cover; object-position: 50% 30%; display: block; }
.k-prev img.mir { transform: scaleX(-1); }
.k-prev span { position: absolute; left: 14px; top: 14px; height: 36px; padding: 0 14px; border-radius: 999px; background: rgb(252 252 250 / .92); display: flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 600; }
.k-prev span i { width: 9px; height: 9px; border-radius: 999px; background: var(--mint-deep); }
.k-go { margin-top: 18px; height: 72px; border-radius: 999px; background: var(--ink); color: var(--on-ink); display: flex; align-items: center; justify-content: space-between; padding: 0 10px 0 30px; font-size: 21px; font-weight: 600; }
.k-go em { width: 52px; height: 52px; border-radius: 999px; background: var(--mint); color: var(--ink); display: grid; place-items: center; font-style: normal; font-size: 22px; }
.k-note { margin-top: 12px; text-align: center; font-size: 14px; font-weight: 500; color: var(--ink-2); }
.k-back { position: absolute; left: 40px; bottom: 32px; height: 64px; padding: 0 26px 0 20px; border-radius: 999px; background: var(--surface); box-shadow: var(--shadow-soft); display: flex; align-items: center; gap: 12px; font-size: 20px; font-weight: 600; }
'''
head = head.replace('</style>', css + '</style>', 1)
ic = lambda n: f'<svg class="i"><use href="#i-{n}"/></svg>'
top = f'<div class="k-top"><b>Mingle</b><span class="k-steps"><i>{ic("check")}</i>Akun<span class="l"></span><i>{ic("check")}</i>Acara<span class="l"></span><i class="n">3</i><span style="color:var(--ink)">Kamera</span></span><span style="font-size:15px;font-weight:600;color:var(--ink-2)">Mingle 2</span></div>'
back = f'<span class="k-back">{ic("left")}Kembali</span>'

def dslr():
    rows = f'<div class="k-row"><i class="ok">{ic("check")}</i><b>Kabel tersambung</b><small>Selesai</small></div><div class="k-row cur"><i></i><b>Mode PC Remote</b><small>Menunggu</small></div><div class="k-row"><i></i><b class="m">Izinkan akses USB</b><small></small></div>'
    return f'''<p class="caption"><b>M20a Sambung kamera · Kamera DSLR (bawaan).</b> Satu pilihan baru di atas kartu kanan: Kamera DSLR | Kamera tablet. Langkah DSLR tidak berubah.</p>
<section class="board" id="m20a">{top}<div class="k-left"><p class="st">Langkah 2 dari 3</p><h1>Setel kamera ke PC Remote</h1><p class="k-why">{ic("info")}<span>Pasokan daya dimatikan supaya kamera tidak menyedot baterai tablet lewat kabel.</span></p></div>
<div class="k-card"><div class="k-src"><span class="on">{ic("cam")}Kamera DSLR</span><span>{ic("tablet")}Kamera tablet</span></div><div class="k-brands"><span class="on">Sony</span><span>Canon</span><span>Lumix</span><span>Nikon</span><span>Fuji</span></div>
<div class="k-model"><b>Sony A7 III</b><small>{ic("badge")}Teruji Tetra</small></div>{rows}<div class="k-wait">Menunggu kamera</div><p class="k-note">Live view terbuka sendiri begitu kamera siap.</p></div>{back}</section>'''

def tablet(bid, cap, face):
    back_on, front_on = ('on', '') if face == 'back' else ('', 'on')
    img = '../foto/rombongan.jpg' if face == 'back' else '../foto/kebaya.jpg'
    mir = '' if face == 'back' else ' class="mir"'
    label = 'Kamera belakang' if face == 'back' else 'Kamera depan · cermin'
    return f'''<p class="caption">{cap}</p>
<section class="board" id="{bid}">{top}<div class="k-left"><p class="st">Kamera tablet</p><h1>Pilih kamera tablet</h1>
<div class="k-face"><div class="{back_on}"><b>{ic("cam")}Belakang</b><small>Kualitas lebih tajam. Tablet menghadap tamu dari dudukan, layar ke arah fotografer.</small></div><div class="{front_on}"><b>{ic("mirror")}Depan</b><small>Tamu melihat dirinya di layar seperti selfie. Cocok untuk photobox tanpa fotografer.</small></div></div>
<p class="k-why">{ic("info")}<span>Hasil kamera tablet di bawah kamera DSLR. Pakai untuk acara kecil atau cadangan saat DSLR bermasalah. Tombol rana kamera tidak ada: tamu memotret dari tombol di layar.</span></p></div>
<div class="k-card"><div class="k-src"><span>{ic("cam")}Kamera DSLR</span><span class="on">{ic("tablet")}Kamera tablet</span></div>
<div class="k-prev"><img{mir} src="{img}" alt=""><span><i></i>{label}</span></div>
<div class="k-go">Pakai kamera ini <em>{ic("right")}</em></div><p class="k-note">Izinkan kamera kalau Android bertanya (sekali saja).</p></div>{back}</section>'''

def backstage():
    s14 = open(D + 'm14-backstage.html').read()
    i = s14.index('<div class="rail">'); j = s14.index('</div>', s14.index('class="nav', i))
    # rail sederhana ditulis ulang supaya Kamera aktif
    rail = f'''<div class="rail"><div class="bt"><b>Backstage</b><small>Wedding Arif &amp; Anne<br>Sabtu, 28 November</small></div><span class="nav">{ic("home")}Ringkasan</span><span class="nav on">{ic("cam")}Kamera</span><span class="nav">{ic("print")}Meja cetak</span><span class="nav">{ic("sliders")}Acara</span><span class="nav">{ic("pencil")}Tampilan</span><span class="nav">{ic("tablet")}Tablet</span></div>'''
    return f'''<p class="caption"><b>M20d Backstage → Kamera saat memakai kamera tablet.</b> Live view + Tes jepret tetap; baris baru "Kamera tablet" dengan pilihan Belakang | Depan, dan "Ganti ke kamera DSLR" membuka layar sambung kamera.</p>
<section class="board" id="m20d">{rail}<div class="main" style="position:absolute;left:280px;right:24px;top:24px;bottom:112px;display:grid;gap:16px;align-content:start">
<div style="display:flex;align-items:flex-end;gap:16px"><h1 style="font-size:34px;font-weight:600;letter-spacing:-.035em">Kamera</h1><small style="font-size:17px;font-weight:500;color:var(--ink-2);padding-bottom:6px">Kamera tablet · belakang</small></div>
<div style="display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:16px">
<div style="border-radius:30px;background:var(--surface);box-shadow:var(--shadow-soft);padding:20px;display:grid;gap:14px;align-content:start"><div class="k-prev" style="margin:0;aspect-ratio:3/2"><img src="../foto/rombongan.jpg" alt=""><span><i></i>Live view</span></div><div style="display:flex;align-items:center;gap:16px"><span class="k-go" style="margin:0;height:48px;padding:0 20px;font-size:16px;gap:8px;justify-content:flex-start">{ic("cam")}Tes jepret</span><span style="font-size:15px;font-weight:500;color:var(--ink-2)">Foto tes tidak disimpan dan tidak masuk galeri.</span></div></div>
<div style="display:grid;gap:8px;align-content:start"><h3 style="font-size:16px;font-weight:600;color:var(--ink-2);padding:0 8px">Sumber foto</h3><div style="border-radius:28px;background:var(--surface);box-shadow:var(--shadow-soft);padding:14px">
<div style="display:flex;align-items:center;gap:14px"><span style="width:48px;height:48px;border-radius:999px;background:var(--mint);color:var(--mint-deep);display:grid;place-items:center;font-size:22px">{ic("tablet")}</span><span><b style="display:block;font-size:19px;font-weight:600">Kamera tablet</b><small style="font-size:15px;font-weight:500;color:var(--ink-2)">Tamu memotret dari tombol layar</small></span></div>
<div class="k-src" style="margin-top:14px;height:56px"><span class="on">Belakang</span><span>Depan</span></div>
<div style="margin-top:12px;height:52px;border-radius:999px;background:var(--canvas);display:flex;align-items:center;justify-content:center;gap:10px;font-size:16px;font-weight:600">{ic("cam")}Ganti ke kamera DSLR</div></div></div></div></div>
<div style="position:absolute;left:280px;right:24px;bottom:24px;height:72px;display:flex;align-items:center"><span style="height:72px;border-radius:999px;box-shadow:inset 0 0 0 2px var(--line);background:var(--surface);display:flex;align-items:center;gap:18px;padding:0 10px 0 28px;font-size:21px;font-weight:600">Selesai acara <em style="width:52px;height:52px;border-radius:999px;background:var(--mint);display:grid;place-items:center;font-style:normal">{ic("flag")}</em></span><span style="flex:1"></span><span class="k-go" style="margin:0">Kembali ke kamera <em>{ic("cam")}</em></span></div></section>'''

b = [dslr(),
     tablet('m20b', '<b>M20b Kamera tablet · Belakang.</b> Pilih kamera, pratinjau langsung di kartu kanan, lalu "Pakai kamera ini" ke live view. Tidak ada langkah kabel/USB.', 'back'),
     tablet('m20c', '<b>M20c Kamera tablet · Depan.</b> Live view dicerminkan seperti selfie; foto tersimpan tidak terbalik (tulisan di latar terbaca normal).', 'front'),
     backstage()]
html = head + '\n'.join(b) + '\n</body></html>'
open(D + 'm20-kamera-tablet.html', 'w').write(html)
for bid in ['m20a', 'm20b', 'm20c', 'm20d']:
    i = html.index(f'id="{bid}"'); i = html.rindex('<section', 0, i); j = html.index('</section>', i) + 10
    open(D + f'.tmp-{bid}.html', 'w').write(head + html[i:j] + '\n<style>body{padding:0!important;gap:0}</style></body></html>')
print('ok')
