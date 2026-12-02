import { useRef, useState } from 'react';
import { Linking } from 'react-native';
import { api } from '../api';
import { Baris, Isian, Kartu, Layar, METODE, Memuat, Pesan, Pilih, Teks, Tombol, manajemen, rupiah, useAksi, useMuat } from '../ui';
import { LABEL_BAYAR, LABEL_STATUS } from './DaftarNota';
import { TambahProduk } from './NotaBaru';
import { NotaGambar, bagikanNota } from './NotaGambar';

const STATUS = ['diterima', 'dikerjakan', 'selesai', 'diambil'];
const LABEL_ITEM = { diterima: 'Diterima', dikerjakan: 'Dalam pengerjaan', selesai: 'Selesai', diambil: 'Diambil' };

function waLink(t, pesan) {
  return `https://wa.me/62${t.pelanggan.telepon.slice(1)}?text=${encodeURIComponent(pesan)}`;
}

// D9: return one line of this nota and take other goods; pay only the difference.
function FormTukar({ baris, onSelesai }) {
  const [pengganti, setPengganti] = useState(null);
  const [metode, setMetode] = useState('tunai');
  const [jalankan, sibuk, pesan] = useAksi();
  const selisih = pengganti ? Math.max(0, pengganti.harga - baris.harga_satuan) : 0;
  return (
    <Kartu style={{ backgroundColor: '#fff7ed' }}>
      <Teks tebal>Tukar 1x {baris.nama}</Teks>
      {pengganti ? <Teks>Pengganti: {pengganti.nama} · {rupiah(pengganti.harga)} · bayar selisih {rupiah(selisih)}</Teks> : <TambahProduk onTambah={setPengganti} />}
      {pengganti && pengganti.harga < baris.harga_satuan &&<Teks redup>Barang pengganti lebih murah: selisih tidak dikembalikan.</Teks>}
      {selisih > 0 && <Pilih pilihan={METODE} nilai={metode} onPilih={setMetode} />}
      <Pesan {...pesan} />
      <Tombol jenis="utama" label="Simpan penukaran" disabled={sibuk || !pengganti}
        onPress={async () => {
          const t = await jalankan(() => api('tukar_barang', {
            id_detail: baris.id_detail, qty: 1, produk: [{ id_varian: pengganti.id_varian, qty: 1 }],
            pembayaran: selisih ? [{ metode, nominal: selisih }] : [],
          }));
          if (t) onSelesai(t);
        }} />
    </Kartu>
  );
}

export default function DetailNota({ id, sesi, master, kembali, buka }) {
  const refNota = useRef(null);
  const [bagi, membagi, pesanBagi] = useAksi();
  const [t, galat, muat] = useMuat(() => api('transaksi_detail', { id_transaksi: id }), [id]);
  const [jalankan, sibuk, pesan] = useAksi();
  const [metode, setMetode] = useState('tunai');
  const [alasan, setAlasan] = useState('');
  const [tukar, setTukar] = useState(null);
  const atasan = manajemen(sesi);

  const aksi = async (nama, data, ok) => { if (await jalankan(() => api(nama, data), ok)) muat(); };

  if (!t) return <Layar judul={id} kembali={kembali}>{galat ? <Pesan teks={galat} jenis="galat" /> : <Memuat />}</Layar>;
  const aktif = t.status === 'aktif';
  const bisaTukar = aktif && (!t.is_po || t.waktu_serah);

  return (
    <Layar judul={t.id_transaksi} kembali={kembali} kanan={<Tombol kecil label="Muat ulang" onPress={muat} />}>
      <Kartu>
        <Teks>{t.waktu} · dilayani {t.nama_pegawai}</Teks>
        {t.pelanggan ? <Teks tebal>{t.pelanggan.nama} · {t.pelanggan.telepon}</Teks> : null}
        {t.status === 'batal' ? <Pesan teks="Nota ini dibatalkan" jenis="galat" /> : null}
        {t.is_po ? <Teks>Pre-Order · {t.waktu_serah ? `diserahkan ${t.waktu_serah}` : 'belum diserahkan'}</Teks> : null}
        {t.status_nota ? <Teks tebal>Status treatment: {LABEL_STATUS[t.status_nota]}</Teks> : null}
        {t.catatan ? <Teks redup>Catatan: {t.catatan}</Teks> : null}
      </Kartu>

      {t.produk.map((p) => (
        <Kartu key={p.id_detail}>
          <Teks>{p.qty < 0 ? `Dikembalikan ${-p.qty}x` : `${p.qty}x`} {p.nama} · {rupiah(p.qty * p.harga_satuan)}</Teks>
          {bisaTukar && p.qty > 0 && <Tombol kecil label="Tukar barang" onPress={() => setTukar(tukar === p.id_detail ? null : p.id_detail)} />}
          {tukar === p.id_detail && <FormTukar baris={p} onSelesai={(baru) => { kembali(); buka('DetailNota', { id: baru.id_transaksi }); }} />}
        </Kartu>
      ))}

      {t.items.map((i) => {
        const pos = STATUS.indexOf(i.status);
        return (
          <Kartu key={i.id_item}>
            <Teks tebal>{i.deskripsi}{i.tali ? ` · tali ${i.tali}` : ''}{i.gratis ? ' (reward gratis)' : ''}</Teks>
            <Teks>{i.treatment.map((d) => `${d.nama} ${rupiah(d.harga)}`).join(' + ')}</Teks>
            <Teks redup>{LABEL_ITEM[i.status]} · estimasi selesai {i.estimasi_selesai}</Teks>
            {aktif && (
              <Baris>
                {pos < 3 && <Tombol kecil jenis="hijau" label={`→ ${LABEL_ITEM[STATUS[pos + 1]]}`} disabled={sibuk} onPress={() => aksi('item_status', { id_item: i.id_item, status: STATUS[pos + 1] })} />}
                {atasan && pos > 0 && <Tombol kecil label={`← ${LABEL_ITEM[STATUS[pos - 1]]}`} disabled={sibuk} onPress={() => aksi('item_status', { id_item: i.id_item, status: STATUS[pos - 1] })} />}
              </Baris>
            )}
          </Kartu>
        );
      })}

      <Kartu>
        {t.potongan < 0 ? <Teks redup>Selisih tukar tidak dikembalikan: {rupiah(-t.potongan)}</Teks> : null}
        <Teks tebal besar>Total {rupiah(t.total)}</Teks>
        <Teks>Dibayar {rupiah(t.terbayar)} · sisa {rupiah(t.sisa)} · {LABEL_BAYAR[t.status_bayar]}</Teks>
        {t.pembayaran.map((b) => <Teks key={b.id_pembayaran} redup>{b.waktu.slice(0, 16)} · {b.metode} · {rupiah(b.nominal)}</Teks>)}
      </Kartu>

      <Pesan {...pesan} />

      {aktif && t.sisa > 0 && (
        <Kartu>
          <Teks tebal>Terima pelunasan {rupiah(t.sisa)}</Teks>
          <Pilih pilihan={METODE} nilai={metode} onPilih={setMetode} />
          <Tombol jenis="utama" label="Simpan pembayaran" disabled={sibuk}
            onPress={() => aksi('bayar', { id_transaksi: t.id_transaksi, metode, nominal: t.sisa }, 'Pembayaran tercatat')} />
        </Kartu>
      )}

      {aktif && t.is_po && !t.waktu_serah && (
        <Tombol jenis="hijau" label="Serahkan barang PO" disabled={sibuk || t.sisa > 0} onPress={() => aksi('serah_po', { id_transaksi: t.id_transaksi }, 'Barang diserahkan, stok berkurang')} />
      )}

      {t.pelanggan && (
        <Baris>
          {t.status_nota === 'ready_to_contact' && (
            <Tombol jenis="hijau" label="WhatsApp: siap diambil" onPress={() => Linking.openURL(waLink(t,
              `Halo ${t.pelanggan.nama}, sepatu Anda di Endar (nota ${t.id_transaksi}) sudah selesai dan siap diambil.${t.sisa ? ` Total pembayaran ${rupiah(t.sisa)}.` : ''} Mohon bawa nota saat pengambilan. Terima kasih!`))} />
          )}
        </Baris>
      )}

      <Teks tebal besar>Nota untuk pelanggan</Teks>
      <NotaGambar ref={refNota} t={t} cabang={master ? master.cabang : []} />
      {t.pelanggan && <Teks redup>Pilih chat {t.pelanggan.nama} ({t.pelanggan.telepon}) di WhatsApp setelah menekan tombol di bawah.</Teks>}
      <Pesan {...pesanBagi} />
      <Tombol jenis="hijau" label={membagi ? 'Menyiapkan gambar...' : 'Kirim nota (gambar) via WhatsApp'} disabled={membagi}
        onPress={() => bagi(() => bagikanNota(refNota, t.id_transaksi))} />

      {aktif && (
        <Kartu>
          <Teks tebal>Batalkan nota</Teks>
          {t.is_po ? <Teks redup>DP Pre-Order yang dibatalkan hangus (tidak dikembalikan).</Teks> : null}
          <Isian placeholder="Alasan batal" value={alasan} onChangeText={setAlasan} />
          <Tombol jenis="merah" label="Batalkan" disabled={sibuk || !alasan.trim()} onPress={() => aksi('transaksi_batal', { id_transaksi: t.id_transaksi, alasan }, 'Nota dibatalkan')} />
        </Kartu>
      )}
    </Layar>
  );
}
