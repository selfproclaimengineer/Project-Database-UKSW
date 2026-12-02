"""Build the EERD as a draw.io file (Hoffer notation, crow's foot relationships).

Usage: python scripts/eerd.py

Writes docs/eerd/eerd.drawio with four pages (EERD utuh, PIHAK, TRANSAKSI,
MUTASI_STOK), then re-reads the file and checks it against the relational schema
in docs/superpowers/plans/2026-11-22-eerd-postgres.md.
"""
import xml.etree.ElementTree as ET

KELUAR = 'docs/eerd/eerd.drawio'

# Every table of the PostgreSQL reference schema appears once on the full page.
TABEL = [
    'cabang', 'pihak', 'pegawai', 'pengelola', 'pelanggan', 'pemasok', 'absensi',
    'artikel', 'varian', 'transaksi', 'nota_penjualan', 'pre_order', 'nota_treatment',
    'detail_penjualan', 'pembayaran', 'jenis_treatment', 'item_treatment',
    'detail_treatment', 'mutasi_stok', 'restock', 'opname', 'mutasi_jual', 'transfer',
    'tukar', 'pengeluaran', 'tutup_kas', 'audit_log',
]

# supertype: (d/o, total?) from the spec, section 5.1
HIERARKI_HARAP = {
    'PIHAK': ('o', True),
    'PEGAWAI': ('d', False),
    'TRANSAKSI': ('o', True),
    'NOTA_PENJUALAN': ('d', False),
    'MUTASI_STOK': ('d', True),
}

HALAMAN = ['EERD utuh', 'PIHAK', 'TRANSAKSI', 'MUTASI_STOK']


AKSEN = '#8A6220'  # deep Endar gold, same accent as the deck
LEBAR = 210
BARIS = 13.5  # rendered line height of 11 px Helvetica

# Attribute kinds: pk, pkfk, fk, pp (partial key), d (derived), u (unique), '' plain.
ENTITAS = {
    'CABANG': [('id_cabang', 'pk'), ('nama', ''), ('alamat', ''), ('telepon', ''), ('kota', ''),
               ('instagram', ''), ('aktif', ''), ('lokasi(lat, lng, radius_m)', '')],
    'PIHAK': [('id_pihak', 'pk'), ('nama', ''), ('telepon', ''), ('is_pegawai', ''),
              ('is_pelanggan', ''), ('is_pemasok', '')],
    'PEGAWAI': [('id_pihak', 'pkfk'), ('alamat', ''), ('role', ''), ('pin_hash', ''),
                ('pin_salt', ''), ('aktif', ''), ('id_cabang', 'fk')],
    'PENGELOLA': [('id_pihak', 'pkfk')],
    'PELANGGAN': [('id_pihak', 'pkfk'), ('saldo_cuci_awal', ''), ('dibuat', '')],
    'PEMASOK': [('id_pihak', 'pkfk')],
    'ABSENSI': [('id_absensi', 'pk'), ('tanggal', 'pp'), ('jam_masuk', ''), ('jam_keluar', ''),
                ('shift', ''), ('terlambat', 'd'), ('id_pegawai', 'fk'), ('id_cabang', 'fk')],
    'ARTIKEL': [('id_artikel', 'pk'), ('kategori', ''), ('merek', 'u'), ('nama', 'u'),
                ('harga_jual', ''), ('potongan', ''), ('aktif', ''), ('harga_akhir', 'd')],
    'VARIAN': [('id_varian', 'pk'), ('ukuran', 'pp'), ('aktif', ''), ('stok per cabang', 'd'),
               ('id_artikel', 'fk')],
    'TRANSAKSI': [('id_transaksi', 'pk'), ('waktu', ''), ('is_penjualan', ''), ('is_treatment', ''),
                  ('subtotal', ''), ('potongan', ''), ('total', ''), ('status', ''), ('catatan', ''),
                  ('id_permintaan', 'u'), ('status_bayar', 'd'), ('id_cabang', 'fk'),
                  ('id_pegawai', 'fk'), ('id_pelanggan', 'fk')],
    'NOTA_PENJUALAN': [('id_transaksi', 'pkfk'), ('is_po', '')],
    'PRE_ORDER': [('id_transaksi', 'pkfk'), ('waktu_serah', '')],
    'NOTA_TREATMENT': [('id_transaksi', 'pkfk'), ('status_nota', 'd')],
    'DETAIL_PENJUALAN': [('id_detail', 'pk'), ('qty', ''), ('harga_satuan', ''),
                         ('id_transaksi', 'fk'), ('id_varian', 'fk'), ('ref_detail', 'fk')],
    'PEMBAYARAN': [('id_pembayaran', 'pk'), ('waktu', ''), ('nominal', ''), ('metode', ''),
                   ('id_transaksi', 'fk'), ('id_cabang', 'fk'), ('id_pegawai', 'fk')],
    'JENIS_TREATMENT': [('id_jenis', 'pk'), ('nama', 'u'), ('kategori', ''), ('harga', ''),
                        ('harga_bebas', ''), ('durasi_menit', ''), ('aktif', '')],
    'ITEM_TREATMENT': [('id_item', 'pk'), ('merek', ''), ('warna', ''), ('ukuran', ''), ('tali', ''),
                       ('status', ''), ('estimasi_selesai', ''), ('gratis', ''), ('id_transaksi', 'fk')],
    'DETAIL_TREATMENT': [('id_detail', 'pk'), ('harga', ''), ('id_item', 'fk'), ('id_jenis', 'fk')],
    'MUTASI_STOK': [('id_mutasi', 'pk'), ('waktu', ''), ('qty', ''), ('jenis', ''),
                    ('id_varian', 'fk'), ('id_cabang', 'fk'), ('id_pegawai', 'fk')],
    'RESTOCK': [('id_mutasi', 'pkfk'), ('harga_beli', ''), ('id_pemasok', 'fk')],
    'OPNAME': [('id_mutasi', 'pkfk'), ('alasan', '')],
    'MUTASI_JUAL': [('id_mutasi', 'pkfk'), ('id_detail', 'fk')],
    'TRANSFER': [('id_mutasi', 'pkfk'), ('id_cabang_lawan', 'fk')],
    'TUKAR': [('id_mutasi', 'pkfk'), ('id_detail', 'fk')],
    'PENGELUARAN': [('id_pengeluaran', 'pk'), ('tanggal', ''), ('nominal', ''), ('deskripsi', ''),
                    ('disetujui', 'd'), ('sumber', 'd'), ('id_cabang', 'fk'), ('id_pegawai', 'fk'),
                    ('disetujui_oleh', 'fk')],
    'TUTUP_KAS': [('id_cabang', 'pkfk'), ('tanggal', 'pp'), ('kas_seharusnya', ''), ('kas_fisik', ''),
                  ('selisih', 'd'), ('id_pegawai', 'fk')],
    'AUDIT_LOG': [('id_log', 'pk'), ('waktu', ''), ('tabel', ''), ('aksi', ''), ('sebelum', ''),
                  ('sesudah', ''), ('pengguna', '')],
}
LEMAH = {'ABSENSI', 'VARIAN', 'TUTUP_KAS'}

# supertype: (symbol, total, discriminator, [(subtype, value)])
HIERARKI = {
    'PIHAK': ('o', True, 'is_pegawai, is_pelanggan, is_pemasok',
              [('PEGAWAI', 'is_pegawai'), ('PELANGGAN', 'is_pelanggan'), ('PEMASOK', 'is_pemasok')]),
    'PEGAWAI': ('d', False, 'role', [('PENGELOLA', 'owner, manager')]),
    'TRANSAKSI': ('o', True, 'is_penjualan, is_treatment',
                  [('NOTA_PENJUALAN', 'is_penjualan'), ('NOTA_TREATMENT', 'is_treatment')]),
    'NOTA_PENJUALAN': ('d', False, 'is_po', [('PRE_ORDER', 'is_po')]),
    'MUTASI_STOK': ('d', True, 'jenis',
                    [('RESTOCK', 'restock'), ('OPNAME', 'opname'), ('MUTASI_JUAL', 'jual'),
                     ('TRANSFER', 'transfer'), ('TUKAR', 'tukar')]),
}

# (from, to, from end, to end, identifying, label)
RELASI = [
    ('CABANG', 'PEGAWAI', '1', '0..*', False, 'menempatkan'),
    ('PEGAWAI', 'ABSENSI', '1', '0..*', True, 'mencatat'),
    ('CABANG', 'ABSENSI', '1', '0..*', False, 'tempat'),
    ('CABANG', 'TRANSAKSI', '1', '0..*', False, 'terjadi di'),
    ('PEGAWAI', 'TRANSAKSI', '1', '0..*', False, 'melayani'),
    ('PELANGGAN', 'TRANSAKSI', '1', '0..*', False, 'melakukan'),
    ('TRANSAKSI', 'PEMBAYARAN', '1', '0..*', False, 'dibayar'),
    ('NOTA_PENJUALAN', 'DETAIL_PENJUALAN', '1', '1..*', True, 'berisi'),
    ('VARIAN', 'DETAIL_PENJUALAN', '1', '0..*', False, 'dijual'),
    ('DETAIL_PENJUALAN', 'DETAIL_PENJUALAN', '0..1', '0..*', False, 'ditukar'),
    ('NOTA_TREATMENT', 'ITEM_TREATMENT', '1', '1..*', True, 'berisi'),
    ('ITEM_TREATMENT', 'DETAIL_TREATMENT', '1', '1..*', True, 'mendapat'),
    ('JENIS_TREATMENT', 'DETAIL_TREATMENT', '1', '0..*', False, 'dipakai'),
    ('ARTIKEL', 'VARIAN', '1', '1..*', True, 'memiliki'),
    ('VARIAN', 'MUTASI_STOK', '1', '0..*', False, 'bergerak'),
    ('CABANG', 'MUTASI_STOK', '1', '0..*', False, 'lokasi'),
    ('PEMASOK', 'RESTOCK', '0..1', '0..*', False, 'memasok'),
    ('DETAIL_PENJUALAN', 'MUTASI_JUAL', '1', '0..1', False, 'mengurangi stok'),
    ('DETAIL_PENJUALAN', 'TUKAR', '1', '0..1', False, 'mengembalikan'),
    ('CABANG', 'TRANSFER', '1', '0..*', False, 'cabang lawan'),
    ('CABANG', 'PENGELUARAN', '1', '0..*', False, 'terjadi di'),
    ('PEGAWAI', 'PENGELUARAN', '1', '0..*', False, 'mencatat'),
    ('PENGELOLA', 'PENGELUARAN', '0..1', '0..*', False, 'menyetujui'),
    ('CABANG', 'TUTUP_KAS', '1', '0..*', True, 'ditutup'),
]
UJUNG = {'1': 'ERmandOne', '0..1': 'ERzeroToOne', '1..*': 'ERoneToMany', '0..*': 'ERzeroToMany'}

LEGENDA = (
    '<b>Notasi</b> (Hoffer EER, relasi crow\'s foot)<br>'
    'Lingkaran <b>d</b> = disjoint, <b>o</b> = overlapping. Garis ganda dari supertype = completeness '
    'total, garis tunggal = partial. Label di garis supertype = discriminator.<br>'
    'Kotak bergaris ganda = entitas lemah. Garis relasi utuh = identifying, putus-putus = non-identifying.<br>'
    '[x] = atribut turunan, a(b, c) = atribut komposit, U = unique.<br>'
    'Garis untuk FK pencatat (id_pegawai di MUTASI_STOK, PEMBAYARAN, TUTUP_KAS; id_cabang di PEMBAYARAN) '
    'tidak digambar agar diagram terbaca; FK tetap tertulis di atributnya. AUDIT_LOG mencatat perubahan '
    'banyak tabel, jadi tidak punya FK.'
)

# Columns are 290 px apart: 210 px boxes and an 80 px corridor for edges.
C = [40, 330, 620, 910, 1200, 1490, 1780]

# Page layouts: 'pos' entity -> (x, y); 'titik' (from, to) -> edge waypoints.
TATA = {
    'EERD utuh': {
        'pos': {
            'PIHAK': (C[1], 40), 'TRANSAKSI': (C[4], 40), 'PEMBAYARAN': (C[5], 40), 'AUDIT_LOG': (C[6], 40),
            'PEGAWAI': (C[0], 290), 'PELANGGAN': (C[1], 290), 'PEMASOK': (C[2], 290),
            'ABSENSI': (C[1], 430), 'PENGELOLA': (C[0], 540), 'PENGELUARAN': (C[0], 660),
            'CABANG': (C[1], 680), 'TUTUP_KAS': (C[1], 920),
            'NOTA_PENJUALAN': (C[3], 400), 'PRE_ORDER': (C[3], 580), 'NOTA_TREATMENT': (C[5], 400),
            'DETAIL_PENJUALAN': (C[4], 560), 'ITEM_TREATMENT': (C[5], 560),
            'DETAIL_TREATMENT': (C[5], 800), 'JENIS_TREATMENT': (C[6], 780),
            'ARTIKEL': (C[3], 800), 'VARIAN': (C[4], 800), 'MUTASI_STOK': (C[4], 1000),
            'RESTOCK': (C[2], 1260), 'OPNAME': (C[3], 1260), 'TRANSFER': (C[4], 1260),
            'MUTASI_JUAL': (C[5], 1260), 'TUKAR': (C[6], 1260),
        },
        'titik': {
            ('PEGAWAI', 'TRANSAKSI'): [(20, 330), (20, 20), (1260, 20)],
            ('PEGAWAI', 'PENGELUARAN'): [(20, 400), (20, 740)],
            ('CABANG', 'PEGAWAI'): [(270, 700), (270, 410)],
            ('PEGAWAI', 'ABSENSI'): [(300, 330), (300, 480)],
            ('PELANGGAN', 'TRANSAKSI'): [(1170, 355), (1170, 250)],
            ('CABANG', 'TRANSAKSI'): [(1140, 700), (1140, 200)],
            ('CABANG', 'MUTASI_STOK'): [(580, 820), (580, 1060)],
            ('CABANG', 'TRANSFER'): [(600, 790), (600, 1380), (1305, 1380)],
            ('DETAIL_PENJUALAN', 'MUTASI_JUAL'): [(1460, 660), (1460, 1292)],
            ('DETAIL_PENJUALAN', 'TUKAR'): [(1380, 750), (1745, 750), (1745, 1292)],
            ('PEMASOK', 'RESTOCK'): [(860, 315), (860, 1290)],
        },
        'gaya': {('PEMASOK', 'RESTOCK'): 'exitX=1;exitY=0.5;entryX=1;entryY=0.5;'},
        'label': {('DETAIL_PENJUALAN', 'TUKAR'): 0.75, ('DETAIL_PENJUALAN', 'MUTASI_JUAL'): 0.5},
        'catatan': [(LEGENDA, (40, 1090, 520, 170))],
    },
    'PIHAK': {
        'pos': {
            'PIHAK': (C[1], 40), 'PEGAWAI': (C[0], 290), 'PELANGGAN': (C[1], 290), 'PEMASOK': (C[2], 290),
            'PENGELOLA': (C[0], 540), 'PENGELUARAN': (C[0], 680), 'RESTOCK': (C[2], 540),
        },
        'titik': {('PEGAWAI', 'PENGELUARAN'): [(20, 400), (20, 760)]},
    },
    'TRANSAKSI': {
        'pos': {
            'TRANSAKSI': (C[1], 40), 'NOTA_PENJUALAN': (C[0], 400), 'NOTA_TREATMENT': (C[2], 400),
            'PRE_ORDER': (C[0], 580), 'DETAIL_PENJUALAN': (C[1], 560), 'ITEM_TREATMENT': (C[2], 560),
        },
        'titik': {},
    },
    'MUTASI_STOK': {
        'pos': {
            'MUTASI_STOK': (C[2], 40), 'CABANG': (C[4], 40),
            'RESTOCK': (C[0], 300), 'OPNAME': (C[1], 300), 'MUTASI_JUAL': (C[2], 300), 'TUKAR': (C[3], 300),
            'TRANSFER': (C[4], 300), 'PEMASOK': (C[0], 480), 'DETAIL_PENJUALAN': (765, 480),
        },
        'titik': {('CABANG', 'TRANSFER'): [(1440, 157), (1440, 332)]},
        'gaya': {('CABANG', 'TRANSFER'): 'exitX=1;exitY=0.8;entryX=1;entryY=0.5;'},
    },
}


def tinggi(nama):
    return round(38 + BARIS * len(ENTITAS[nama]) + (12 if nama in LEMAH else 0))


def label(nama):
    abu = lambda t: ' <font color="#808080">%s</font>' % t
    baris = []
    for a, jenis in ENTITAS[nama]:
        if jenis == 'pk':
            baris.append('<u>%s</u>%s' % (a, abu('PK')))
        elif jenis == 'pkfk':
            baris.append('<u>%s</u>%s' % (a, abu('PK, FK')))
        elif jenis == 'fk':
            baris.append(a + abu('FK'))
        elif jenis == 'pp':
            baris.append('<span style="text-decoration:underline dashed">%s</span>%s' % (a, abu('partial key')))
        elif jenis == 'd':
            baris.append('[%s]' % a)
        elif jenis == 'u':
            baris.append(a + abu('U'))
        else:
            baris.append(a)
    return '<div style="text-align:center"><b>%s</b></div><hr size="1">%s' % (nama, '<br>'.join(baris))


def sel(induk, **atr):
    return ET.SubElement(induk, 'mxCell', {k: str(v) for k, v in atr.items()})


def geo(c, x=None, y=None, w=None, h=None, titik=None):
    g = ET.SubElement(c, 'mxGeometry', {'as': 'geometry'})
    if x is None:
        g.set('relative', '1')
    else:
        g.attrib.update(x=str(x), y=str(y), width=str(w), height=str(h))
    if titik:
        arr = ET.SubElement(g, 'Array', {'as': 'points'})
        for px, py in titik:
            ET.SubElement(arr, 'mxPoint', {'x': str(px), 'y': str(py)})


def halaman(file, nama, tata):
    d = ET.SubElement(file, 'diagram', {'name': nama, 'id': nama.replace(' ', '_')})
    model = ET.SubElement(d, 'mxGraphModel', {'grid': '0', 'page': '0', 'math': '0', 'shadow': '0'})
    akar = ET.SubElement(model, 'root')
    sel(akar, id='0')
    sel(akar, id='1', parent='0')
    pos, titik = tata['pos'], tata['titik']

    kotak = ('whiteSpace=wrap;html=1;align=left;verticalAlign=top;spacingLeft=8;fontSize=11;'
             'fontFamily=Helvetica;strokeColor=#000000;fillColor=#FFFFFF;')
    for e, (x, y) in pos.items():
        gaya = kotak + ('shape=ext;double=1;margin=4;' if e in LEMAH else 'rounded=0;')
        geo(sel(akar, id='e_' + e, value=label(e), style=gaya, vertex='1', parent='1'), x, y, LEBAR, tinggi(e))

    garis_h = ('endArrow=none;html=1;strokeColor=%s;fontSize=10;fontColor=%s;labelBackgroundColor=#FFFFFF;'
               % (AKSEN, AKSEN))
    for sup, (simbol, total, disk, subs) in HIERARKI.items():
        if sup not in pos or not any(s in pos for s, _ in subs):
            continue
        x, y = pos[sup]
        cx, cy = x + LEBAR / 2 - 15, y + tinggi(sup) + 40
        geo(sel(akar, id='h_' + sup, value=simbol, vertex='1', parent='1',
                style='ellipse;aspect=fixed;html=1;fontSize=14;fontStyle=1;strokeWidth=1.5;fillColor=#FFFFFF;'
                      'strokeColor=%s;fontColor=%s;' % (AKSEN, AKSEN)), cx, cy, 30, 30)
        gaya = ('shape=link;width=4;' if total else '') + garis_h + 'edgeStyle=none;'
        geo(sel(akar, id='hs_' + sup, value=disk, edge='1', parent='1', source='e_' + sup,
                target='h_' + sup, style=gaya))
        for s, nilai in subs:
            if s in pos:
                geo(sel(akar, id='hb_%s_%s' % (sup, s), value=nilai, edge='1', parent='1', source='h_' + sup,
                        target='e_' + s, style=garis_h + 'edgeStyle=orthogonalEdgeStyle;rounded=0;'),
                    titik=titik.get((sup, s)))

    for i, (a, b, ua, ub, ident, teks) in enumerate(RELASI):
        if a not in pos or b not in pos:
            continue
        gaya = ('edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;fontSize=10;labelBackgroundColor=#FFFFFF;'
                'startArrow=%s;endArrow=%s;startFill=0;endFill=0;startSize=10;endSize=10;'
                % (UJUNG[ua], UJUNG[ub]))
        if not ident:
            gaya += 'dashed=1;'
        gaya += tata.get('gaya', {}).get((a, b), '')
        jalur = titik.get((a, b))
        if a == b and jalur is None:  # self-relationship: loop on the right side
            x, y = pos[a]
            h = tinggi(a)
            gaya += 'exitX=1;exitY=0.3;entryX=1;entryY=0.7;'
            jalur = [(x + LEBAR + 30, y + 0.3 * h), (x + LEBAR + 30, y + 0.7 * h)]
        c = sel(akar, id='r%d' % i, value=teks, edge='1', parent='1', source='e_' + a, target='e_' + b,
                style=gaya)
        geo(c, titik=jalur)
        if (a, b) in tata.get('label', {}):  # label position along the edge, -1 (source) to 1 (target)
            c.find('mxGeometry').set('x', str(tata['label'][(a, b)]))

    for i, (teks, (x, y, w, h)) in enumerate(tata.get('catatan', [])):
        geo(sel(akar, id='n%d' % i, value=teks, vertex='1', parent='1',
                style='text;html=1;align=left;verticalAlign=top;fontSize=11;whiteSpace=wrap;'), x, y, w, h)


def bangun(path=KELUAR):
    import os
    file = ET.Element('mxfile', {'host': 'scripts/eerd.py'})
    for nama in HALAMAN:
        halaman(file, nama, TATA[nama])
    ET.indent(file)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    ET.ElementTree(file).write(path, encoding='utf-8', xml_declaration=True)


def cek(path=KELUAR):
    akar = ET.parse(path).getroot()
    halaman = {d.get('name'): d for d in akar.iter('diagram')}
    assert list(halaman) == HALAMAN, 'halaman: %s' % list(halaman)

    utuh = list(halaman['EERD utuh'].iter('mxCell'))
    entitas = [c.get('id')[2:] for c in utuh if c.get('id', '').startswith('e_')]
    harap = sorted(t.upper() for t in TABEL)
    assert sorted(entitas) == harap, 'entitas beda: %s' % sorted(set(entitas) ^ set(harap))

    for nama, d in halaman.items():
        sel = {c.get('id'): c for c in d.iter('mxCell')}
        for sup, (simbol, total) in HIERARKI_HARAP.items():
            lingkaran = sel.get('h_' + sup)
            if lingkaran is None:
                continue
            assert lingkaran.get('value') == simbol, '%s/%s: simbol %s' % (nama, sup, lingkaran.get('value'))
            garis = sel['hs_' + sup]
            ganda = 'shape=link' in garis.get('style', '')
            assert ganda == total, '%s/%s: garis total=%s' % (nama, sup, ganda)
    utuh_sel = {c.get('id') for c in utuh}
    for sup in HIERARKI_HARAP:
        assert 'h_' + sup in utuh_sel, 'hierarki %s tidak ada di EERD utuh' % sup


if __name__ == '__main__':
    bangun()
    cek()
    print('eerd.drawio ditulis, %d halaman, cek lulus' % len(HALAMAN))
