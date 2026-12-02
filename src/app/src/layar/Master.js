import { Fragment, useState } from 'react';
import { api, lokasiHp } from '../api';
import { Baris, Isian, Kartu, LABEL_ROLE, Layar, Memuat, Pesan, Pilih, Teks, Tombol, rupiah, useAksi, useMuat } from '../ui';

const YA_TIDAK = [{ nilai: true, label: 'Ya' }, { nilai: false, label: 'Tidak' }];
const durasi = (m) => (m < 1440 ? `${m} menit` : `${m / 1440} hari`);

// Each master table: which API saves it, its key, its fields, and how a row is summarized.
const ENTITAS = {
  pegawai: {
    judul: 'Pegawai', aksi: 'pegawai_simpan', pk: 'id_pegawai',
    ringkas: (r) => `${r.id_pegawai} · ${r.nama} · ${LABEL_ROLE[r.role]} · ${r.id_cabang}${r.aktif ? '' : ' · nonaktif'}`,
    kolom: (m) => [
      { k: 'nama', label: 'Nama lengkap' }, { k: 'telepon', label: 'Telepon' }, { k: 'alamat', label: 'Alamat' },
      { k: 'role', label: 'Peran', pilihan: Object.keys(LABEL_ROLE).map((r) => ({ nilai: r, label: LABEL_ROLE[r] })) },
      { k: 'id_cabang', label: 'Cabang', pilihan: m.cabang.map((c) => ({ nilai: c.id_cabang, label: c.nama })) },
      { k: 'pin', label: 'PIN 6 angka (kosongkan jika tidak diganti)', angka: true, rahasia: true },
      { k: 'aktif', label: 'Aktif (pegawai berhenti: pilih Tidak)', pilihan: YA_TIDAK },
    ],
    baru: { role: 'staf', id_cabang: 'CB1', aktif: true },
  },
  jenis_treatment: {
    judul: 'Treatment & harga', aksi: 'jenis_treatment_simpan', pk: 'id_jenis',
    ringkas: (r) => `${r.kategori} · ${r.nama} · ${r.harga_bebas ? 'mulai ' : ''}${rupiah(r.harga)} · ${durasi(r.durasi_menit)}${r.aktif ? '' : ' · nonaktif'}`,
    kolom: () => [
      { k: 'nama', label: 'Nama' },
      { k: 'kategori', label: 'Kategori', pilihan: ['Main', 'Flash', 'Special'].map((x) => ({ nilai: x, label: x })) },
      { k: 'harga', label: 'Harga (harga minimum jika "mulai dari")', angka: true }, { k: 'harga_bebas', label: 'Harga "mulai dari" (kasir mengisi harga)', pilihan: YA_TIDAK },
      { k: 'durasi_menit', label: 'Durasi dalam menit (1 hari = 1440)', angka: true },
      { k: 'aktif', label: 'Aktif', pilihan: YA_TIDAK },
    ],
    baru: { kategori: 'Main', harga_bebas: false, aktif: true, durasi_menit: 1440 },
  },
  cabang: {
    judul: 'Cabang', aksi: 'cabang_simpan', pk: 'id_cabang',
    ringkas: (r) => `${r.id_cabang} · ${r.nama}${r.lat ? ` · lokasi absen ${r.radius_m} m` : ' · lokasi absen belum diatur'}${r.aktif ? '' : ' · nonaktif'}`,
    kolom: () => [
      { k: 'nama', label: 'Nama' }, { k: 'kota', label: 'Kota (di nota)' }, { k: 'alamat', label: 'Alamat' },
      { k: 'telepon', label: 'Telepon / WA' }, { k: 'instagram', label: 'Instagram (tanpa @)' },
      { k: 'lokasi', label: 'Lokasi absen', lokasi: true }, { k: 'radius_m', label: 'Radius absen (meter)', angka: true },
      { k: 'aktif', label: 'Aktif', pilihan: YA_TIDAK },
    ],
    baru: { aktif: true, radius_m: 100 },
  },
};

function FormEntitas({ def, master, awal, onSelesai }) {
  const [f, setF] = useState(awal);
  const [jalankan, sibuk, pesan] = useAksi();
  const simpan = async () => {
    const data = { ...f };
    def.kolom(master).forEach((c) => { if (c.angka && c.k !== 'pin') data[c.k] = Number(data[c.k] || 0); });
    if (!data.pin) delete data.pin;
    if (await jalankan(() => api(def.aksi, data))) onSelesai();
  };
  const ambilLokasi = async () => {
    const p = await jalankan(async () => {
      const l = await lokasiHp();
      if (l.lat === undefined) throw new Error('Lokasi HP tidak bisa dibaca; izinkan akses lokasi');
      return l;
    });
    if (p) setF({ ...f, ...p });
  };
  return (
    <Kartu style={{ backgroundColor: '#fff7ed' }}>
      {def.kolom(master).map((c) => {
        if (c.lokasi) {
          return (
            <Fragment key={c.k}>
              <Teks>{c.label}: {f.lat ? `${f.lat.toFixed(5)}, ${f.lng.toFixed(5)}` : 'belum diatur (absen dari mana saja)'}</Teks>
              <Baris>
                <Tombol kecil label="Pakai lokasi HP ini (berdiri di toko)" disabled={sibuk} onPress={ambilLokasi} />
                {f.lat ? <Tombol kecil label="Hapus lokasi" onPress={() => setF({ ...f, lat: 0, lng: 0 })} /> : null}
              </Baris>
            </Fragment>
          );
        }
        return c.pilihan
          ? <Pilih key={c.k} label={c.label} pilihan={c.pilihan} nilai={f[c.k]} onPilih={(v) => setF({ ...f, [c.k]: v })} />
          : <Isian key={c.k} label={c.label} value={f[c.k] === undefined ? '' : String(f[c.k])} secureTextEntry={c.rahasia}
              keyboardType={c.angka ? 'number-pad' : 'default'} onChangeText={(t) => setF({ ...f, [c.k]: c.angka ? t.replace(/\D/g, '') : t })} />;
      })}
      <Pesan {...pesan} />
      <Tombol jenis="utama" label="Simpan" disabled={sibuk} onPress={simpan} />
    </Kartu>
  );
}

function KoreksiAbsensi() {
  const bulanIni = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 7);
  const [daftar, galat, muat] = useMuat(() => api('absensi_daftar', { bulan: bulanIni }));
  const [f, setF] = useState(null);
  const [jalankan, sibuk, pesan] = useAksi();
  return (
    <>
      <Teks redup>Format jam: YYYY-MM-DD HH:mm:ss. Data lama tetap tersimpan di AUDIT_LOG.</Teks>
      <Tombol kecil label="+ Tambah absensi yang terlewat" onPress={() => setF({ id_pegawai: '', jam_masuk: '', jam_keluar: '', shift: 1, alasan: '' })} />
      {f && (
        <Kartu style={{ backgroundColor: '#fff7ed' }}>
          {!f.id_absensi && <Isian label="ID pegawai" value={f.id_pegawai} onChangeText={(id_pegawai) => setF({ ...f, id_pegawai: id_pegawai.toUpperCase() })} />}
          {!f.id_absensi && <Pilih label="Shift" pilihan={[{ nilai: 1, label: 'Shift 1' }, { nilai: 2, label: 'Shift 2' }]} nilai={f.shift} onPilih={(shift) => setF({ ...f, shift })} />}
          <Isian label="Jam masuk" value={f.jam_masuk} onChangeText={(jam_masuk) => setF({ ...f, jam_masuk })} />
          <Isian label="Jam keluar" value={f.jam_keluar} onChangeText={(jam_keluar) => setF({ ...f, jam_keluar })} />
          <Isian label="Alasan koreksi" value={f.alasan} onChangeText={(alasan) => setF({ ...f, alasan })} />
          <Pesan {...pesan} />
          <Tombol jenis="utama" label="Simpan koreksi" disabled={sibuk || !f.alasan.trim()}
            onPress={async () => { if (await jalankan(() => api('absensi_koreksi', f))) { setF(null); muat(); } }} />
        </Kartu>
      )}
      <Pesan teks={galat} jenis="galat" />
      {daftar && daftar.slice().reverse().map((a) => (
        <Tombol key={a.id_absensi} kecil style={{ alignItems: 'flex-start' }}
          label={`${a.tanggal} · ${a.id_pegawai} · ${a.jam_masuk.slice(11, 16)}–${a.jam_keluar ? a.jam_keluar.slice(11, 16) : '…'}${a.terlambat ? ' · terlambat' : ''}`}
          onPress={() => setF({ id_absensi: a.id_absensi, jam_masuk: a.jam_masuk, jam_keluar: a.jam_keluar, alasan: '' })} />
      ))}
    </>
  );
}

// E5: stamps a customer already collected on the old paper card.
export default function Master({ master, muatMaster, kembali }) {
  const [bagian, setBagian] = useState('pegawai');
  const [edit, setEdit] = useState(null);
  const [pegawai, galatPegawai, muatPegawai] = useMuat(() => api('pegawai_daftar'));
  const def = ENTITAS[bagian];
  const baris = bagian === 'pegawai' ? pegawai || [] : master && def ? master[bagian] : [];
  const selesai = () => { setEdit(null); if (bagian === 'pegawai') muatPegawai(); else muatMaster(); };
  if (!master) return <Layar judul="Master data" kembali={kembali}><Memuat /></Layar>;

  return (
    <Layar judul="Master data" kembali={kembali}>
      <Pilih pilihan={[...Object.keys(ENTITAS).map((k) => ({ nilai: k, label: ENTITAS[k].judul })), { nilai: 'absensi', label: 'Koreksi absensi' }]}
        nilai={bagian} onPilih={(b) => { setBagian(b); setEdit(null); }} />
      {bagian === 'absensi' ? <KoreksiAbsensi /> : (
        <>
          <Tombol jenis="utama" label={`+ ${def.judul} baru`} onPress={() => setEdit({ ...def.baru })} />
          {edit && !edit[def.pk] && <FormEntitas key="baru" def={def} master={master} awal={edit} onSelesai={selesai} />}
          <Pesan teks={bagian === 'pegawai' ? galatPegawai : ''} jenis="galat" />
          {baris.map((r) => (
            <Fragment key={r[def.pk]}>
              <Kartu onPress={() => setEdit(edit && edit[def.pk] === r[def.pk] ? null : { ...r })}>
                <Teks>{def.ringkas(r)}</Teks>
              </Kartu>
              {edit && edit[def.pk] === r[def.pk] && <FormEntitas def={def} master={master} awal={edit} onSelesai={selesai} />}
            </Fragment>
          ))}
        </>
      )}
    </Layar>
  );
}
