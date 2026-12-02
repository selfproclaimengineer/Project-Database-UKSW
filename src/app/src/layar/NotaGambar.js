import { forwardRef } from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { METODE, rupiah, tanggalPanjang } from '../ui';

const NOTES = [
  ['BARANG YANG SUDAH DIBELI TIDAK DAPAT DIKEMBALIKAN.', 'KERUSAKAN SETELAH PEMAKAIAN BUKAN TANGGUNG JAWAB KAMI.'],
  ['KERUSAKAN AKIBAT PERAWATAN KITA GANTI MAKS. 2X HARGA PERAWATAN.', 'PENGAMBILAN LEBIH DARI 3 MINGGU BUKAN TANGGUNG JAWAB KAMI.'],
];
const angka = (n) => Number(n || 0).toLocaleString('id-ID');
const labelMetode = (m) => (METODE.find((x) => x.nilai === m) || { label: m }).label;

// Rows of the paper receipt: QTY, PRODUCT, CODE, PRICE, TOTAL.
// CODE holds the size for goods and the treatment type for treatments (to confirm with the team).
function barisNota(t) {
  return [
    ...t.produk.map((p) => ({ k: p.id_detail, qty: p.qty, produk: p.qty < 0 ? `Ditukar: ${p.artikel}` : p.artikel, code: p.ukuran, harga: p.harga_satuan, total: p.qty * p.harga_satuan })),
    ...t.items.flatMap((i) => i.treatment.map((d) => ({ k: d.id_detail, qty: 1, produk: i.tali ? `${i.deskripsi} · tali ${i.tali}` : i.deskripsi, code: d.nama.toUpperCase(), harga: d.harga, total: d.harga }))),
  ];
}

function statusBayar(t) {
  const estimasi = t.items.map((i) => String(i.estimasi_selesai || '').slice(0, 10)).filter(Boolean).sort().pop();
  const bagian = [];
  if (t.sisa <= 0) bagian.push(`${t.pembayaran.length ? labelMetode(t.pembayaran[t.pembayaran.length - 1].metode) + ' · ' : ''}Lunas`);
  else if (t.terbayar > 0) bagian.push(`${t.is_po ? 'DP' : 'Dibayar'} Rp${angka(t.terbayar)} · Sisa Rp${angka(t.sisa)}`);
  else bagian.push(`Bayar saat ambil Rp${angka(t.sisa)}`);
  if (estimasi && t.status_nota !== 'selesai') bagian.push(`Estimasi selesai ${tanggalPanjang(estimasi)}`);
  return bagian.join(' · ');
}

// Digital copy of the paper receipt; rendered on screen and captured as an image.
export const NotaGambar = forwardRef(function NotaGambar({ t, cabang }, ref) {
  const daftar = cabang.filter((c) => c.aktif && c.alamat);
  const asal = cabang.find((c) => c.id_cabang === t.id_cabang);
  return (
    <View ref={ref} collapsable={false} style={g.nota}>
      <View style={g.bar}><Text style={g.barTeks}>ENDAR RECEIPT – THANK YOU FOR YOUR PURCHASE</Text><Text style={g.barTeks}>{t.id_transaksi}</Text></View>
      <View style={g.kepala}>
        <Image source={require('../../assets/logo-footwear.jpg')} style={{ width: 70, height: 70 }} />
        <View style={g.pemisah} />
        <Image source={require('../../assets/logo-treatments.jpg')} style={{ width: 40, height: 40 }} />
        <Text style={g.treatments}>ENDAR{'\n'}TREATMENTS</Text>
      </View>
      <View style={g.cabang}>
        {daftar.map((c) => (
          <View key={c.id_cabang} style={{ flex: 1 }}>
            <Text style={g.kota}>{(c.kota || c.nama).toUpperCase()}</Text>
            <Text style={g.kecil}>{c.alamat.toUpperCase()}</Text>
            {c.instagram ? <Text style={g.kecil}>IG @{c.instagram.toUpperCase()}</Text> : null}
            {c.telepon ? <Text style={g.kecil}>WA {c.telepon}</Text> : null}
          </View>
        ))}
      </View>
      <View style={g.kepada}>
        <View style={g.antara}>
          <Text style={g.teks}><Text style={g.tebal}>{asal ? asal.kota || asal.nama : ''}</Text>, {tanggalPanjang(t.waktu.slice(0, 10))}</Text>
          <Text style={g.teks}>Kasir: {t.nama_pegawai}</Text>
        </View>
        <Text style={g.teks}>Kepada Yth, <Text style={g.tebal}>{t.pelanggan ? t.pelanggan.nama : '-'}</Text>{t.pelanggan ? ` · ${t.pelanggan.telepon}` : ''}</Text>
      </View>
      <View style={g.tabel}>
        <View style={g.baris}>
          {['QTY.', 'PRODUCT', 'CODE', 'PRICE', 'TOTAL'].map((h, i) => <Text key={h} style={[g.sel, g.kepalaSel, KOLOM[i]]}>{h}</Text>)}
        </View>
        {barisNota(t).map((b) => (
          <View key={b.k} style={g.baris}>
            <Text style={[g.sel, KOLOM[0], { textAlign: 'center' }]}>{b.qty}</Text>
            <Text style={[g.sel, KOLOM[1]]}>{b.produk}</Text>
            <Text style={[g.sel, KOLOM[2], { textAlign: 'center' }]}>{b.code}</Text>
            <Text style={[g.sel, KOLOM[3], { textAlign: 'right' }]}>{angka(b.harga)}</Text>
            <Text style={[g.sel, KOLOM[4], { textAlign: 'right' }]}>{angka(b.total)}</Text>
          </View>
        ))}
      </View>
      <View style={g.idr}><Text style={[g.idrSel, g.idrLabel]}>IDR.</Text><Text style={g.idrSel}>{angka(t.total)}</Text></View>
      <Text style={[g.teks, { textAlign: 'right', marginHorizontal: 10 }]}>{t.status === 'batal' ? 'NOTA DIBATALKAN' : statusBayar(t)}</Text>
      <View style={g.notes}>
        <Text style={g.notesLabel}>NOTES</Text>
        {NOTES.map((kolom, i) => <View key={i} style={{ flex: 1 }}>{kolom.map((n) => <Text key={n} style={g.note}>- {n}</Text>)}</View>)}
      </View>
    </View>
  );
});

// Captures the receipt view and opens the share sheet (Android) or the Web Share API
// (iPhone Safari). The cashier then picks the customer's chat in WhatsApp.
export async function bagikanNota(ref, id_transaksi) {
  if (Platform.OS === 'web') {
    const dataUri = await captureRef(ref, { format: 'png', result: 'data-uri' });
    const blob = await (await fetch(dataUri)).blob();
    const file = new File([blob], `${id_transaksi}.png`, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: `Nota ${id_transaksi}` });
    } else {
      const a = document.createElement('a'); // desktop browsers: download the image instead
      a.href = dataUri; a.download = file.name; a.click();
    }
    return;
  }
  const uri = await captureRef(ref, { format: 'png', quality: 1, result: 'tmpfile' });
  await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: `Kirim nota ${id_transaksi}` });
}

const KOLOM = [{ width: 28 }, { flex: 1 }, { width: 56 }, { width: 54 }, { width: 60 }];
const HITAM = '#111';
const g = StyleSheet.create({
  nota: { width: 336, alignSelf: 'center', backgroundColor: '#fff', borderWidth: 2, borderColor: HITAM, paddingBottom: 8 },
  bar: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: HITAM, paddingHorizontal: 6, paddingVertical: 3 },
  barTeks: { color: '#fff', fontSize: 8, letterSpacing: 0.4 },
  kepala: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingTop: 4 },
  pemisah: { width: 2, height: 40, backgroundColor: HITAM },
  treatments: { fontSize: 15, fontWeight: '800', letterSpacing: 2, lineHeight: 16, color: HITAM },
  cabang: { flexDirection: 'row', gap: 8, paddingHorizontal: 10, marginTop: 2 },
  kota: { alignSelf: 'flex-start', backgroundColor: HITAM, color: '#fff', fontSize: 9, fontWeight: '700', paddingHorizontal: 3 },
  kecil: { fontSize: 8.5, color: HITAM, lineHeight: 12 },
  kepada: { marginHorizontal: 10, marginTop: 6, paddingTop: 5, borderTopWidth: 1, borderStyle: 'dashed', borderColor: '#999', gap: 2 },
  antara: { flexDirection: 'row', justifyContent: 'space-between' },
  teks: { fontSize: 10.5, color: HITAM },
  tebal: { fontWeight: '700' },
  tabel: { marginHorizontal: 10, marginTop: 6, borderTopWidth: 1.5, borderLeftWidth: 1.5, borderColor: HITAM },
  baris: { flexDirection: 'row' },
  sel: { fontSize: 10, color: HITAM, padding: 3, borderRightWidth: 1, borderBottomWidth: 1, borderColor: HITAM },
  kepalaSel: { fontWeight: '700', textAlign: 'center', fontSize: 9.5 },
  idr: { flexDirection: 'row', justifyContent: 'flex-end', marginHorizontal: 10, marginTop: 4 },
  idrSel: { borderWidth: 1.5, borderColor: HITAM, paddingHorizontal: 8, paddingVertical: 2, fontWeight: '800', fontSize: 12, color: HITAM },
  idrLabel: { backgroundColor: HITAM, color: '#fff' },
  notes: { flexDirection: 'row', gap: 6, marginHorizontal: 10, marginTop: 8 },
  notesLabel: { backgroundColor: HITAM, color: '#fff', fontSize: 7, fontWeight: '700', paddingHorizontal: 2, alignSelf: 'stretch', textAlignVertical: 'center' },
  note: { fontSize: 7, fontWeight: '700', color: HITAM, lineHeight: 10 },
});
