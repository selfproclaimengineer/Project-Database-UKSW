import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { api } from '../api';
import { Baris, Kartu, Layar, METODE, Memuat, Pesan, Pilih, PilihBulan, Tabel, Teks, Tombol, bulanIni, namaHari, rupiah, useMuat, warna } from '../ui';
import { KartuSettlement } from './TutupKas';

// Axis labels: 1500000 -> '1,5 jt', 250000 -> '250 rb'.
const singkat = (n) => (n >= 1e6 ? `${String(Math.round(n / 1e5) / 10).replace('.', ',')} jt` : n >= 1e3 ? `${Math.round(n / 1e3)} rb` : String(n));
// Round the axis top up to 1, 2 or 5 x 10^n so the gridlines land on round numbers.
const atasSumbu = (maks) => { const p = 10 ** Math.floor(Math.log10(maks)); return [1, 2, 5, 10].find((k) => k * p >= maks) * p; };
const TINGGI_GRAFIK = 140;

// One bar per day of money in; the whole column is the tap target for that day.
function GrafikHarian({ bulan, harian, pilih, onPilih }) {
  const jumlahHari = new Date(Number(bulan.slice(0, 4)), Number(bulan.slice(5)), 0).getDate();
  const hari = Array.from({ length: jumlahHari }, (_, i) => `${bulan}-${String(i + 1).padStart(2, '0')}`);
  const nilai = hari.map((t) => (harian[t] ? harian[t].masuk : 0));
  const atas = atasSumbu(Math.max(...nilai, 1));
  return (
    <View>
      <View style={{ height: TINGGI_GRAFIK, flexDirection: 'row', alignItems: 'flex-end', gap: 2, borderBottomWidth: 1, borderColor: warna.redup }}>
        {[0.5, 1].map((f) => (
          <View key={f} pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: f * TINGGI_GRAFIK, borderTopWidth: 1, borderStyle: 'dashed', borderColor: warna.abu }}>
            <Teks redup style={{ fontSize: 11 }}>{singkat(atas * f)}</Teks>
          </View>
        ))}
        {hari.map((t, i) => (
          <Pressable key={t} onPress={() => onPilih(t)} accessibilityRole="button" accessibilityLabel={`${namaHari(t)}: ${rupiah(nilai[i])}`}
            style={{ flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center' }}>
            <View style={nilai[i]
              ? { width: '100%', maxWidth: 24, height: `${(nilai[i] / atas) * 100}%`, backgroundColor: t === pilih ? '#b8401f' : warna.utama, borderTopLeftRadius: 4, borderTopRightRadius: 4 }
              : { width: '100%', maxWidth: 24, height: 2, backgroundColor: t === pilih ? warna.redup : warna.abu }} />
          </Pressable>
        ))}
      </View>
      <Baris style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
        {[1, 8, 15, 22, jumlahHari].map((d) => <Teks key={d} redup style={{ fontSize: 11 }}>{d}</Teks>)}
      </Baris>
    </View>
  );
}

// Sales grouped by brand (the same brand typed in different case counts once), best first.
function perMerek(selling) {
  const o = {};
  selling.forEach((a) => {
    const k = a.merek.trim().toUpperCase();
    const m = o[k] || (o[k] = { merek: k, unit: 0, omzet: 0, artikel: [] });
    m.unit += a.unit;
    m.omzet += a.omzet;
    if (a.unit > 0) m.artikel.push(a);
  });
  return Object.values(o).filter((m) => m.unit > 0).sort((a, b) => b.omzet - a.omzet);
}

// Date x treatment table: same layout as the paper "Pembukuan Treatments" book.
function TabelHarian({ harian, jenis }) {
  const tanggal = Object.keys(harian).sort();
  if (!tanggal.length) return <Teks redup>Belum ada treatment.</Teks>;
  const sel = { width: 64, padding: 4, borderWidth: 1, borderColor: '#e5e7eb', fontSize: 12 };
  return (
    <ScrollView horizontal>
      <Kartu style={{ padding: 0, gap: 0 }}>
        <Baris style={{ gap: 0, flexWrap: 'nowrap' }}>
          <Teks tebal style={sel}>Tgl</Teks>
          {jenis.map((j) => <Teks key={j} tebal style={sel}>{j}</Teks>)}
        </Baris>
        {tanggal.map((t) => (
          <Baris key={t} style={{ gap: 0, flexWrap: 'nowrap' }}>
            <Teks style={sel}>{t.slice(8)}</Teks>
            {jenis.map((j) => <Teks key={j} style={sel}>{harian[t][j] || ''}</Teks>)}
          </Baris>
        ))}
      </Kartu>
    </ScrollView>
  );
}

export default function Laporan({ master, kembali }) {
  const [bulan, setBulan] = useState(bulanIni);
  const [cabang, setCabang] = useState('');
  const [hari, setHari] = useState(null);
  const [merek, setMerek] = useState(null);
  const kunci = `${bulan}|${cabang}`;
  const [dimuat, galat, muat] = useMuat(() => api('rekap_bulanan', { bulan, id_cabang: cabang }).then((r) => ({ ...r, kunci })), [kunci]);
  const r = dimuat && dimuat.kunci === kunci ? dimuat : null; // hide the previous month or branch while loading
  const [st, galatSt] = useMuat(() => (cabang && hari ? api('settlement', { tanggal: hari, id_cabang: cabang }) : Promise.resolve(null)), [cabang, hari]);
  const pilihanCabang = [{ nilai: '', label: 'Semua cabang' }, ...(master ? master.cabang : []).map((c) => ({ nilai: c.id_cabang, label: c.nama }))];
  const ganti = (f) => (v) => { f(v); setHari(null); setMerek(null); };
  const merekList = r ? perMerek(r.selling_list) : [];
  const merekPilih = merekList.find((m) => m.merek === merek);
  const sehari = r && hari ? r.harian[hari] || { masuk: 0, keluar: 0 } : null;

  return (
    <Layar judul="Laporan" kembali={kembali} kanan={<Tombol kecil label="Muat ulang" onPress={muat} />}>
      <Pilih pilihan={pilihanCabang} nilai={cabang} onPilih={ganti(setCabang)} />
      <PilihBulan bulan={bulan} onPilih={ganti(setBulan)} />
      <Pesan teks={galat} jenis="galat" />
      {!r && !galat ? <Memuat /> : null}
      {r && (
        <>
          <Baris style={{ flexWrap: 'nowrap', alignItems: 'stretch' }}>
            <Kartu style={{ flex: 1, backgroundColor: warna.krem }}><Teks redup>Uang masuk</Teks><Teks tebal besar>{rupiah(r.total_pemasukan)}</Teks></Kartu>
            <Kartu style={{ flex: 1, backgroundColor: warna.krem }}><Teks redup>Pendapatan bersih</Teks><Teks tebal besar>{rupiah(r.pendapatan_bersih)}</Teks></Kartu>
          </Baris>
          <Teks redup>Pengeluaran harian −{rupiah(r.total_pengeluaran)}. Uang masuk dihitung pada hari diterima (termasuk DP); belum dikurangi modal barang, gaji, sewa, listrik.</Teks>
          {r.pengeluaran_belum_disetujui ? <Teks redup>{r.pengeluaran_belum_disetujui} pengeluaran belum disetujui.</Teks> : null}

          <Teks tebal besar>Uang masuk per hari</Teks>
          <GrafikHarian bulan={bulan} harian={r.harian} pilih={hari} onPilih={setHari} />
          <Kartu style={{ backgroundColor: '#f3f4f6' }}>
            {!sehari ? <Teks redup>Ketuk satu batang untuk melihat hari itu.</Teks> : (
              <>
                <Teks tebal>{namaHari(hari)} · uang masuk {rupiah(sehari.masuk)} · pengeluaran {rupiah(sehari.keluar)}</Teks>
                {!cabang ? <Teks redup>Pilih satu cabang di atas untuk melihat settlement hari itu.</Teks>
                  : st ? <KartuSettlement s={st} /> : galatSt ? <Pesan teks={galatSt} jenis="galat" /> : <Memuat />}
              </>
            )}
          </Kartu>

          <Teks tebal besar>Uang masuk per metode</Teks>
          <Tabel kolom={[{ label: 'Metode' }, { label: 'Jumlah', kanan: true }]}
            baris={METODE.map((m) => ({ kunci: m.nilai, sel: [m.label, rupiah(r.pemasukan[m.nilai])] }))} />

          <Teks tebal besar>Merek terlaris</Teks>
          {merekList.length ? (
            <>
              <Teks redup>Ketuk merek untuk melihat artikelnya.</Teks>
              <Tabel kolom={[{ label: 'Merek', flex: 2 }, { label: 'Pcs', kanan: true }, { label: 'Omzet', flex: 1.6, kanan: true }]}
                baris={merekList.map((m) => ({ kunci: m.merek, pilih: m.merek === merek, onPress: () => setMerek(m.merek === merek ? null : m.merek), sel: [m.merek, String(m.unit), rupiah(m.omzet)] }))} />
              {merekPilih && (
                <Kartu>
                  <Teks tebal>Artikel {merekPilih.merek}</Teks>
                  <Tabel kolom={[{ label: 'Artikel', flex: 2.4 }, { label: 'Pcs', kanan: true }, { label: 'Omzet', flex: 1.6, kanan: true }]}
                    baris={[...merekPilih.artikel].sort((a, b) => b.unit - a.unit).map((a) => ({ kunci: a.id_artikel, sel: [a.nama, String(a.unit), rupiah(a.omzet)] }))} />
                </Kartu>
              )}
            </>
          ) : <Teks redup>Belum ada penjualan.</Teks>}

          <Teks tebal besar>Treatment</Teks>
          {r.treatment_per_jenis.length ? (
            <Tabel kolom={[{ label: 'Jenis', flex: 2 }, { label: 'Jumlah', kanan: true }, { label: 'Omzet', flex: 1.6, kanan: true }]}
              baris={r.treatment_per_jenis.map((j) => ({ kunci: j.nama, sel: [j.nama, `${j.qty}x`, rupiah(j.omzet)] }))} />
          ) : null}
          <TabelHarian harian={r.treatment_harian} jenis={r.treatment_per_jenis.map((j) => j.nama)} />

          <Teks tebal besar>Kehadiran pegawai</Teks>
          <Tabel kolom={[{ label: 'Nama', flex: 2 }, { label: 'Hadir', kanan: true }, { label: 'Terlambat', flex: 1.2, kanan: true }]}
            baris={r.absensi.map((a) => ({ kunci: a.id_pegawai, sorot: a.terlambat > 0, sel: [a.nama, `${a.hari_hadir} hari`, `${a.terlambat}x`] }))} />
        </>
      )}
    </Layar>
  );
}
