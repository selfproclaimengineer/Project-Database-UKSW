import { useState } from 'react';
import { Linking } from 'react-native';
import { api } from '../api';
import { Isian, Kartu, Layar, Memuat, Pesan, Teks, Tombol, rupiah, useAksi, useMuat } from '../ui';

// Daily Settlement (BR-602) view, shared with the report screen.
export function KartuSettlement({ s }) {
  return (
    <Kartu>
      <Teks tebal>Settlement {s.tanggal} · {s.id_cabang}</Teks>
      <Teks>Tunai {rupiah(s.pemasukan.tunai)} · QRIS {rupiah(s.pemasukan.qris)} · Transfer {rupiah(s.pemasukan.transfer)} · EDC {rupiah(s.pemasukan.edc)}</Teks>
      <Teks tebal>Total pemasukan {rupiah(s.total_pemasukan)} ({s.jumlah_nota_dibayar} nota)</Teks>
      <Teks>Pengeluaran {rupiah(s.total_pengeluaran)} (dari kas laci {rupiah(s.total_pengeluaran_kas)})</Teks>
      <Teks tebal besar>Kas seharusnya di laci {rupiah(s.kas_seharusnya)}</Teks>
      {s.tutup_kas ? (
        <Teks>Ditutup: uang fisik {rupiah(s.tutup_kas.kas_fisik)} · selisih {rupiah(s.tutup_kas.selisih)}</Teks>
      ) : <Teks redup>Kas belum ditutup.</Teks>}
    </Kartu>
  );
}

// C3: the closing is reported to the owner; WhatsApp lets the sender pick the group.
function teksLaporan(s, cabang) {
  return [
    `Tutup kas ${cabang} ${s.tanggal}`,
    `Pemasukan ${rupiah(s.total_pemasukan)} (tunai ${rupiah(s.pemasukan.tunai)}, QRIS ${rupiah(s.pemasukan.qris)}, transfer ${rupiah(s.pemasukan.transfer)}, EDC ${rupiah(s.pemasukan.edc)})`,
    `Pengeluaran ${rupiah(s.total_pengeluaran)} (kas laci ${rupiah(s.total_pengeluaran_kas)})`,
    `Kas seharusnya ${rupiah(s.kas_seharusnya)} · uang fisik ${rupiah(s.tutup_kas.kas_fisik)} · selisih ${rupiah(s.tutup_kas.selisih)}`,
  ].join('\n');
}

export default function TutupKas({ sesi, kembali }) {
  const [s, galat, muat] = useMuat(() => api('settlement'));
  const [fisik, setFisik] = useState('');
  const [jalankan, sibuk, pesan] = useAksi();

  return (
    <Layar judul="Tutup kas" kembali={kembali} kanan={<Tombol kecil label="Muat ulang" onPress={muat} />}>
      <Pesan teks={galat} jenis="galat" />
      {!s && !galat ? <Memuat /> : null}
      {s && <KartuSettlement s={s} />}
      {s && !s.tutup_kas && (
        <Kartu>
          <Teks>Hitung uang tunai di laci, lalu isi di sini. Setelah ditutup, pengeluaran hari ini tidak bisa ditambah.</Teks>
          <Isian label="Uang fisik di laci" keyboardType="number-pad" value={fisik} onChangeText={(t) => setFisik(t.replace(/\D/g, ''))} />
          {fisik !== '' && <Teks tebal>Selisih {rupiah(Number(fisik) - s.kas_seharusnya)}</Teks>}
          <Tombol jenis="utama" label="Tutup kas hari ini" disabled={sibuk || fisik === ''}
            onPress={async () => { if (await jalankan(() => api('tutup_kas', { kas_fisik: Number(fisik) }), 'Kas ditutup')) muat(); }} />
        </Kartu>
      )}
      {s && s.tutup_kas && (
        <Tombol jenis="hijau" label="Laporkan via WhatsApp" onPress={() => Linking.openURL(`https://wa.me/?text=${encodeURIComponent(teksLaporan(s, sesi.cabang.nama))}`)} />
      )}
      <Pesan {...pesan} />
    </Layar>
  );
}
