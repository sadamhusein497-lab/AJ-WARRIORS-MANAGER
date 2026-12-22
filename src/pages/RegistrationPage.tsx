import { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  Info,
  Shirt,
  Upload,
  AlertCircle,
  Loader2,
  Copy,
  Check,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { db, uploadAcademyFile } from '../lib/firebase';
import {
  ASSETS,
  JERSEY_SIZES,
  LOCK_DURATION_MS,
  generateRegistrationNumber,
  makeSafeId,
} from '../lib/constants';
import { evaluateJerseyNumbers } from '../lib/jerseyRules';
import type {
  ClubSettings,
  Gender,
  JerseyCategory,
  JerseyColorChoice,
  NumberRegistryEntry,
} from '../types';

interface RegistrationPageProps {
  settings: ClubSettings;
  onBackHome: () => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

interface UploadedFileState {
  file: File;
  previewUrl: string;
  name: string;
  size: number;
  type: string;
}

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

export function RegistrationPage({ settings, onBackHome, onToast }: RegistrationPageProps) {
  const [form, setForm] = useState({
    namaLengkap: '',
    namaPanggilan: '',
    jenisKelamin: 'Laki-laki' as Gender,
    tempatLahir: '',
    tanggalLahir: '',
    nisn: '',
    namaSekolah: '',
    kelas: '',
    alamatLengkap: '',
    namaAyah: '',
    namaIbu: '',
    namaWali: '',
    noWhatsAppOrtu: '',
    noWhatsAppAlt: '',
  });

  const [photo, setPhoto] = useState<UploadedFileState | null>(null);
  const [rapor, setRapor] = useState<UploadedFileState | null>(null);
  const [akta, setAkta] = useState<UploadedFileState | null>(null);
  const [kk, setKk] = useState<UploadedFileState | null>(null);

  const [wantsJersey, setWantsJersey] = useState<'yes' | 'no'>('no');
  const [namaPunggung, setNamaPunggung] = useState('');
  const [jerseyCategory, setJerseyCategory] = useState<JerseyCategory | ''>('');
  const [jerseySize, setJerseySize] = useState('');
  const [jerseyColor, setJerseyColor] = useState<JerseyColorChoice>('Biru Hitam');
  const [selectedNumber, setSelectedNumber] = useState<number | ''>('');

  const [registryEntries, setRegistryEntries] = useState<NumberRegistryEntry[]>([]);
  const [loadingNumbers, setLoadingNumbers] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [submittedRegNumber, setSubmittedRegNumber] = useState<string | null>(null);
  const [copiedReg, setCopiedReg] = useState(false);

  const birthYear = useMemo(() => {
    if (!form.tanggalLahir) return null;
    const yr = parseInt(form.tanggalLahir.slice(0, 4), 10);
    return Number.isFinite(yr) && yr >= 1990 && yr <= 2030 ? yr : null;
  }, [form.tanggalLahir]);

  // Fetch non-PII number registry when user picks a birth date or opens jersey section
  useEffect(() => {
    if (wantsJersey !== 'yes' || !birthYear) return;
    let active = true;
    setLoadingNumbers(true);
    (async () => {
      try {
        const q = query(
          collection(db, 'number_registry'),
          where('status', 'in', ['locked', 'confirmed']),
        );
        const snap = await getDocs(q);
        if (!active) return;
        const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NumberRegistryEntry, 'id'>) }));
        setRegistryEntries(rows);
      } catch (err) {
        console.error('Gagal memuat daftar nomor punggung:', err);
      } finally {
        if (active) setLoadingNumbers(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [wantsJersey, birthYear]);

  const numberOptions = useMemo(() => {
    if (!birthYear) return [];
    return evaluateJerseyNumbers({
      birthYear,
      minNumber: settings.minJerseyNumber || 1,
      maxNumber: settings.maxJerseyNumber || 99,
      minGap: settings.minBirthYearGap || 3,
      registryEntries,
    });
  }, [birthYear, registryEntries, settings]);

  // Reset jersey number if birth year change invalidates current selection
  useEffect(() => {
    if (selectedNumber === '' || !birthYear) return;
    const match = numberOptions.find((o) => o.number === selectedNumber);
    if (!match || !match.available) {
      setSelectedNumber('');
    }
  }, [numberOptions, selectedNumber, birthYear]);

  const handleFileSelect = (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'photo' | 'rapor' | 'akta' | 'kk',
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_FILE_BYTES) {
      onToast('error', `Ukuran file maksimal 5 MB. File "${file.name}" terlalu besar.`);
      e.target.value = '';
      return;
    }

    const isPhoto = kind === 'photo';
    const validPhoto = ['image/jpeg', 'image/jpg', 'image/png'].includes(file.type);
    const validDoc = [...['image/jpeg', 'image/jpg', 'image/png', 'application/pdf']].includes(file.type);

    if (isPhoto && !validPhoto) {
      onToast('error', 'Foto atlet wajib berformat JPG, JPEG, atau PNG.');
      e.target.value = '';
      return;
    }
    if (!isPhoto && !validDoc) {
      onToast('error', 'Dokumen wajib berformat JPG, JPEG, PNG, atau PDF.');
      e.target.value = '';
      return;
    }

    const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : '';
    const state: UploadedFileState = {
      file,
      previewUrl,
      name: file.name,
      size: file.size,
      type: file.type,
    };

    if (kind === 'photo') setPhoto(state);
    if (kind === 'rapor') setRapor(state);
    if (kind === 'akta') setAkta(state);
    if (kind === 'kk') setKk(state);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const listErr: string[] = [];

    if (!form.namaLengkap.trim() || form.namaLengkap.trim().length < 2) listErr.push('Nama lengkap siswa wajib diisi.');
    if (!form.namaPanggilan.trim()) listErr.push('Nama panggilan wajib diisi.');
    if (!form.tempatLahir.trim()) listErr.push('Tempat lahir wajib diisi.');
    if (!form.tanggalLahir || !birthYear) listErr.push('Tanggal lahir wajib diisi dengan benar.');
    if (!form.namaSekolah.trim()) listErr.push('Nama sekolah wajib diisi.');
    if (!form.kelas.trim()) listErr.push('Kelas wajib diisi.');
    if (!form.alamatLengkap.trim() || form.alamatLengkap.trim().length < 3) listErr.push('Alamat lengkap wajib diisi.');
    if (!form.namaAyah.trim()) listErr.push('Nama ayah wajib diisi.');
    if (!form.namaIbu.trim()) listErr.push('Nama ibu wajib diisi.');
    if (!form.noWhatsAppOrtu.trim() || form.noWhatsAppOrtu.trim().length < 6) {
      listErr.push('Nomor WhatsApp orang tua wajib diisi.');
    }
    if (!photo) listErr.push('Foto terbaru atlet wajib diunggah (JPG/PNG).');
    if (!rapor) listErr.push('Dokumen halaman depan / identitas rapor wajib diunggah.');

    if (wantsJersey === 'yes') {
      if (!namaPunggung.trim()) listErr.push('Nama punggung jersey wajib diisi.');
      if (selectedNumber === '') listErr.push('Nomor punggung wajib dipilih dari daftar tersedia.');
      if (!jerseyCategory) listErr.push('Kategori ukuran jersey (Kids / Dewasa) wajib dipilih.');
      if (!jerseySize) listErr.push('Ukuran jersey wajib dipilih.');
    }

    if (listErr.length > 0) {
      setErrors(listErr);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setErrors([]);
    setSubmitting(true);

    try {
      // Re-verify jersey number availability right before submit to prevent race collision
      if (wantsJersey === 'yes' && birthYear && selectedNumber !== '') {
        const checkSnap = await getDocs(
          query(collection(db, 'number_registry'), where('status', 'in', ['locked', 'confirmed'])),
        );
        const latestEntries = checkSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<NumberRegistryEntry, 'id'>),
        }));
        const recheck = evaluateJerseyNumbers({
          birthYear,
          minNumber: settings.minJerseyNumber || 1,
          maxNumber: settings.maxJerseyNumber || 99,
          minGap: settings.minBirthYearGap || 3,
          registryEntries: latestEntries,
        }).find((item) => item.number === selectedNumber);

        if (!recheck?.available) {
          setRegistryEntries(latestEntries);
          setSelectedNumber('');
          throw new Error(
            `Nomor punggung #${selectedNumber} baru saja dipilih oleh pendaftar lain. Silakan pilih nomor lain yang tersedia.`,
          );
        }
      }

      const regId = makeSafeId('reg');
      const registrationNumber = generateRegistrationNumber();

      // Upload photo & documents
      const photoRes = await uploadAcademyFile(photo!.file, `registrations/${regId}/photo`, true);
      const raporRes = await uploadAcademyFile(rapor!.file, `registrations/${regId}/rapor`, true);
      const aktaRes = akta ? await uploadAcademyFile(akta.file, `registrations/${regId}/akta`, true) : null;
      const kkRes = kk ? await uploadAcademyFile(kk.file, `registrations/${regId}/kk`, true) : null;

      const batch = writeBatch(db);

      // 1. Main registration document (public create only, zero public read)
      const regPayload: Record<string, unknown> = {
        registrationNumber,
        namaLengkap: form.namaLengkap.trim(),
        namaPanggilan: form.namaPanggilan.trim(),
        jenisKelamin: form.jenisKelamin,
        tempatLahir: form.tempatLahir.trim(),
        tanggalLahir: form.tanggalLahir,
        tahunLahir: birthYear!,
        nisn: form.nisn.trim(),
        namaSekolah: form.namaSekolah.trim(),
        kelas: form.kelas.trim(),
        alamatLengkap: form.alamatLengkap.trim(),
        namaAyah: form.namaAyah.trim(),
        namaIbu: form.namaIbu.trim(),
        namaWali: form.namaWali.trim(),
        noWhatsAppOrtu: form.noWhatsAppOrtu.trim(),
        noWhatsAppAlt: form.noWhatsAppAlt.trim(),
        fotoUrl: photoRes.url,
        hasRapor: true,
        hasAkta: Boolean(aktaRes),
        hasKK: Boolean(kkRes),
        wantsJersey: wantsJersey === 'yes',
        status: 'Menunggu Verifikasi',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (wantsJersey === 'yes' && selectedNumber !== '') {
        regPayload.namaPunggung = namaPunggung.trim().toUpperCase();
        regPayload.nomorPunggung = Number(selectedNumber);
        regPayload.kategoriUkuranJersey = jerseyCategory;
        regPayload.ukuranJersey = jerseySize;
        regPayload.jenisJersey = jerseyColor;
      }

      batch.set(doc(db, 'registrations', regId), regPayload);

      // 2. Private document records (omit athleteId so public create rule passes cleanly)
      const saveDocRecord = (
        docType: 'rapor' | 'akta' | 'kk',
        fileState: UploadedFileState,
        res: { url: string; storagePath: string; mimeType: string; size: number },
      ) => {
        const docId = makeSafeId(`doc_${docType}`);
        batch.set(doc(db, 'athlete_docs', docId), {
          regId,
          docType,
          fileName: fileState.name.slice(0, 200),
          mimeType: res.mimeType.slice(0, 100),
          fileSize: res.size,
          fileUrl: res.url,
          storagePath: res.storagePath,
          uploadedAt: serverTimestamp(),
        });
      };

      saveDocRecord('rapor', rapor!, raporRes);
      if (akta && aktaRes) saveDocRecord('akta', akta, aktaRes);
      if (kk && kkRes) saveDocRecord('kk', kk, kkRes);

      // 3. Jersey number lock + split jersey order items
      if (wantsJersey === 'yes' && selectedNumber !== '' && jerseyCategory) {
        const lockId = `lock_${regId}_${selectedNumber}`;
        batch.set(doc(db, 'number_registry', lockId), {
          nomorPunggung: Number(selectedNumber),
          tahunLahir: birthYear!,
          status: 'locked',
          refId: regId,
          refType: 'registration',
          lockedUntilMs: Date.now() + LOCK_DURATION_MS,
          updatedAt: serverTimestamp(),
        });

        const colorsToOrder: ('Biru Hitam' | 'Putih Hijau')[] =
          jerseyColor === 'Kedua-duanya' ? ['Biru Hitam', 'Putih Hijau'] : [jerseyColor];
        const orderGroupId = makeSafeId('ordgrp');
        const todayIso = new Date().toISOString().slice(0, 10);

        colorsToOrder.forEach((colorItem, idx) => {
          const orderId = makeSafeId(`ord_${idx}`);
          batch.set(doc(db, 'jersey_orders', orderId), {
            orderGroupId,
            regId,
            namaAtlet: form.namaLengkap.trim(),
            namaPunggung: namaPunggung.trim().toUpperCase(),
            nomorPunggung: Number(selectedNumber),
            tahunLahir: birthYear!,
            kategoriUkuran: jerseyCategory,
            ukuran: jerseySize,
            warnaJersey: colorItem,
            jumlah: 1,
            tanggalPemesanan: todayIso,
            statusPesanan: 'Pesanan Baru',
            catatan: `Dari pendaftaran ${registrationNumber}`,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });
      }

      await batch.commit();
      setSubmittedRegNumber(registrationNumber);
      onToast('success', 'Pendaftaran berhasil dikirim!');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengirim pendaftaran. Silakan coba lagi.';
      setErrors([msg]);
      onToast('error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const copyRegNumber = () => {
    if (!submittedRegNumber) return;
    navigator.clipboard.writeText(submittedRegNumber).catch(() => {});
    setCopiedReg(true);
    setTimeout(() => setCopiedReg(false), 2000);
  };

  if (submittedRegNumber) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex flex-col">
        <header className="bg-[#0A0D12] text-white border-b border-slate-800 px-6 py-4">
          <div className="max-w-2xl mx-auto flex items-center justify-between">
            <BrandLogo size="sm" showText subtitle="Pendaftaran Atlet Online" dark />
            <button
              type="button"
              onClick={onBackHome}
              className="text-xs font-medium text-slate-300 hover:text-white transition-colors"
            >
              Ke Beranda
            </button>
          </div>
        </header>
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-8 text-center">
            <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-5">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Pendaftaran Berhasil Dikirim
            </h1>
            <p className="mt-3 text-sm text-slate-600 leading-relaxed">
              Terima kasih telah mendaftarkan putra/putri Anda di AJ WARRIOS. Data pendaftaran
              berhasil dikirim dan sedang menunggu verifikasi administrator.
            </p>

            <div className="mt-6 bg-slate-50 border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Nomor Registrasi Unik</div>
              <div className="mt-1 flex items-center justify-center gap-2">
                <span className="font-mono text-xl font-bold text-[#0066FF] tabular-nums tracking-wide">
                  {submittedRegNumber}
                </span>
                <button
                  type="button"
                  onClick={copyRegNumber}
                  className="p-1.5 rounded-md hover:bg-slate-200 text-slate-600 transition-colors"
                  aria-label="Salin nomor registrasi"
                >
                  {copiedReg ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[11px] text-slate-500 mt-1.5">
                Simpan nomor ini untuk konfirmasi melalui WhatsApp administrator.
              </p>
            </div>

            <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
              <button
                type="button"
                onClick={onBackHome}
                className="px-5 py-2.5 rounded-lg bg-[#0A0D12] text-white text-sm font-semibold hover:bg-slate-800 transition-colors"
              >
                Kembali ke Beranda
              </button>
              <button
                type="button"
                onClick={() => {
                  setSubmittedRegNumber(null);
                  setForm({
                    namaLengkap: '',
                    namaPanggilan: '',
                    jenisKelamin: 'Laki-laki',
                    tempatLahir: '',
                    tanggalLahir: '',
                    nisn: '',
                    namaSekolah: '',
                    kelas: '',
                    alamatLengkap: '',
                    namaAyah: '',
                    namaIbu: '',
                    namaWali: '',
                    noWhatsAppOrtu: '',
                    noWhatsAppAlt: '',
                  });
                  setPhoto(null);
                  setRapor(null);
                  setAkta(null);
                  setKk(null);
                  setWantsJersey('no');
                  setNamaPunggung('');
                  setJerseyCategory('');
                  setJerseySize('');
                  setSelectedNumber('');
                }}
                className="px-5 py-2.5 rounded-lg border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors"
              >
                Daftar Atlet Lainnya
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F6F9] pb-16">
      <header className="sticky top-0 z-30 bg-[#0A0D12] text-white border-b border-slate-800">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackHome}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-300 hover:bg-white/10 hover:text-white transition-colors shrink-0"
              aria-label="Kembali"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <BrandLogo size="sm" showText subtitle="Formulir Pendaftaran Atlet" dark />
          </div>
          <span className="text-xs text-slate-400 hidden sm:inline whitespace-nowrap">
            Tanpa perlu akun login
          </span>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 pt-8">
        <div className="mb-6">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Pendaftaran Atlet Baru
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Lengkapi data putra/putri Anda dengan benar. Kolom bertanda <span className="text-red-600 font-semibold">*</span> wajib diisi.
          </p>
        </div>

        {!settings.registrationOpen ? (
          <div className="bg-white border border-amber-200 rounded-xl p-8 text-center">
            <AlertCircle className="w-10 h-10 text-amber-600 mx-auto mb-3" />
            <h2 className="font-display text-xl font-bold text-slate-900">Pendaftaran Sedang Ditutup</h2>
            <p className="mt-2 text-sm text-slate-600">
              Pendaftaran online sementara ditutup oleh administrator. Silakan hubungi WhatsApp klub untuk informasi gelombang berikutnya.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            {errors.length > 0 && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-4">
                <div className="flex items-center gap-2 text-red-700 font-semibold text-sm mb-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  Mohon lengkapi data berikut sebelum mengirim:
                </div>
                <ul className="list-disc pl-5 text-xs text-red-700 space-y-1">
                  {errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Section A: Identitas Siswa/Atlet */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
              <h2 className="font-display text-lg font-bold text-slate-900 pb-3 border-b border-slate-100 mb-5">
                A. Identitas Siswa / Atlet
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Nama Lengkap Siswa <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.namaLengkap}
                    onChange={(e) => setForm({ ...form, namaLengkap: e.target.value })}
                    placeholder="Contoh: Muhammad Rizky Pratama"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#0066FF] focus:ring-2 focus:ring-[#0066FF]/15"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Nama Panggilan <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.namaPanggilan}
                    onChange={(e) => setForm({ ...form, namaPanggilan: e.target.value })}
                    placeholder="Contoh: Rizky"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#0066FF] focus:ring-2 focus:ring-[#0066FF]/15"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Jenis Kelamin <span className="text-red-600">*</span>
                  </label>
                  <select
                    value={form.jenisKelamin}
                    onChange={(e) => setForm({ ...form, jenisKelamin: e.target.value as Gender })}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:border-[#0066FF] focus:ring-2 focus:ring-[#0066FF]/15"
                  >
                    <option value="Laki-laki">Laki-laki</option>
                    <option value="Perempuan">Perempuan</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Tempat Lahir <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.tempatLahir}
                    onChange={(e) => setForm({ ...form, tempatLahir: e.target.value })}
                    placeholder="Contoh: Jakarta"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#0066FF] focus:ring-2 focus:ring-[#0066FF]/15"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Tanggal Lahir <span className="text-red-600">*</span>
                    </label>
                    <input
                      type="date"
                      required
                      value={form.tanggalLahir}
                      onChange={(e) => setForm({ ...form, tanggalLahir: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm tabular-nums focus:outline-none focus:border-[#0066FF] focus:ring-2 focus:ring-[#0066FF]/15"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Tahun
                    </label>
                    <input
                      type="text"
                      readOnly
                      value={birthYear || '-'}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-100 text-sm font-mono font-semibold text-slate-700 tabular-nums text-center"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    NISN <span className="text-slate-400 font-normal">(opsional)</span>
                  </label>
                  <input
                    type="text"
                    value={form.nisn}
                    onChange={(e) => setForm({ ...form, nisn: e.target.value })}
                    placeholder="10 digit NISN"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:border-[#0066FF] focus:ring-2 focus:ring-[#0066FF]/15"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Kelas <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.kelas}
                    onChange={(e) => setForm({ ...form, kelas: e.target.value })}
                    placeholder="Contoh: 5 SD / 8 SMP"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#0066FF] focus:ring-2 focus:ring-[#0066FF]/15"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Nama Sekolah <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.namaSekolah}
                    onChange={(e) => setForm({ ...form, namaSekolah: e.target.value })}
                    placeholder="Contoh: SDN 01 Merdeka / SMPN 5"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#0066FF] focus:ring-2 focus:ring-[#0066FF]/15"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Alamat Lengkap <span className="text-red-600">*</span>
                  </label>
                  <textarea
                    required
                    rows={2}
                    value={form.alamatLengkap}
                    onChange={(e) => setForm({ ...form, alamatLengkap: e.target.value })}
                    placeholder="Nama jalan, RT/RW, kelurahan, kecamatan, kota"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#0066FF] focus:ring-2 focus:ring-[#0066FF]/15"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Nama Ayah <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.namaAyah}
                    onChange={(e) => setForm({ ...form, namaAyah: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#0066FF] focus:ring-2 focus:ring-[#0066FF]/15"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Nama Ibu <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.namaIbu}
                    onChange={(e) => setForm({ ...form, namaIbu: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#0066FF] focus:ring-2 focus:ring-[#0066FF]/15"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Nama Wali <span className="text-slate-400 font-normal">(jika ada)</span>
                  </label>
                  <input
                    type="text"
                    value={form.namaWali}
                    onChange={(e) => setForm({ ...form, namaWali: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#0066FF] focus:ring-2 focus:ring-[#0066FF]/15"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Nomor WhatsApp Orang Tua <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={form.noWhatsAppOrtu}
                    onChange={(e) => setForm({ ...form, noWhatsAppOrtu: e.target.value })}
                    placeholder="0812xxxxxxxx"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:border-[#0066FF] focus:ring-2 focus:ring-[#0066FF]/15"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Nomor WhatsApp Alternatif <span className="text-slate-400 font-normal">(opsional)</span>
                  </label>
                  <input
                    type="tel"
                    value={form.noWhatsAppAlt}
                    onChange={(e) => setForm({ ...form, noWhatsAppAlt: e.target.value })}
                    placeholder="0813xxxxxxxx"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:border-[#0066FF] focus:ring-2 focus:ring-[#0066FF]/15"
                  />
                </div>
              </div>
            </section>

            {/* Section B: Upload Foto Atlet */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
              <h2 className="font-display text-lg font-bold text-slate-900 pb-3 border-b border-slate-100 mb-4">
                B. Upload Foto Terbaru Atlet <span className="text-red-600">*</span>
              </h2>
              <p className="text-xs text-slate-500 mb-4">
                Format JPG, JPEG, atau PNG (maksimal 5 MB). Pastikan wajah atlet terlihat jelas.
              </p>

              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
                <div className="w-28 h-28 rounded-xl border border-slate-200 bg-slate-50 overflow-hidden flex items-center justify-center shrink-0">
                  {photo?.previewUrl ? (
                    <img
                      src={photo.previewUrl}
                      alt="Preview foto atlet"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Upload className="w-6 h-6 text-slate-400" />
                  )}
                </div>

                <div className="flex-1">
                  <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0A0D12] hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer transition-colors">
                    <Upload className="w-3.5 h-3.5" />
                    {photo ? 'Ganti Foto Atlet' : 'Pilih Foto Atlet'}
                    <input
                      type="file"
                      accept="image/jpeg,image/jpg,image/png"
                      className="hidden"
                      onChange={(e) => handleFileSelect(e, 'photo')}
                    />
                  </label>
                  {photo && (
                    <p className="mt-2 text-xs text-slate-600">
                      {photo.name} · {(photo.size / 1024).toFixed(0)} KB
                    </p>
                  )}
                </div>
              </div>
            </section>

            {/* Section C: Upload Dokumen */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
              <h2 className="font-display text-lg font-bold text-slate-900 pb-3 border-b border-slate-100 mb-2">
                C. Upload Dokumen Identitas
              </h2>
              <p className="text-xs text-slate-500 mb-5">
                Dokumen disimpan aman dan hanya dapat diakses oleh administrator AJ WARRIOS. Format JPG, JPEG, PNG, atau PDF (maks 5 MB/file).
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {[
                  { key: 'rapor' as const, label: 'Halaman Identitas Rapor', required: true, state: rapor },
                  { key: 'akta' as const, label: 'Akta Kelahiran', required: false, state: akta },
                  { key: 'kk' as const, label: 'Kartu Keluarga (KK)', required: false, state: kk },
                ].map((docItem) => (
                  <div
                    key={docItem.key}
                    className="border border-slate-200 rounded-lg p-3.5 bg-slate-50/70 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="text-xs font-semibold text-slate-800">
                        {docItem.label}{' '}
                        {docItem.required ? (
                          <span className="text-red-600">*</span>
                        ) : (
                          <span className="text-slate-400 font-normal">(opsional)</span>
                        )}
                      </div>
                      {docItem.state?.previewUrl ? (
                        <img
                          src={docItem.state.previewUrl}
                          alt={`Preview ${docItem.label}`}
                          className="mt-2.5 w-full h-24 object-cover rounded-md border border-slate-200"
                        />
                      ) : docItem.state ? (
                        <div className="mt-2.5 h-24 rounded-md border border-slate-200 bg-white flex flex-col items-center justify-center p-2 text-center">
                          <FileText className="w-6 h-6 text-[#0066FF] mb-1" />
                          <span className="text-[11px] text-slate-600 truncate w-full">{docItem.state.name}</span>
                        </div>
                      ) : (
                        <div className="mt-2.5 h-24 rounded-md border border-dashed border-slate-300 bg-white flex items-center justify-center text-[11px] text-slate-400">
                          Belum diunggah
                        </div>
                      )}
                    </div>
                    <label className="text-center py-2 px-3 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer transition-colors">
                      {docItem.state ? 'Ganti File' : 'Pilih File'}
                      <input
                        type="file"
                        accept="image/jpeg,image/jpg,image/png,application/pdf"
                        className="hidden"
                        onChange={(e) => handleFileSelect(e, docItem.key)}
                      />
                    </label>
                  </div>
                ))}
              </div>
            </section>

            {/* Section D: Pemesanan Jersey */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100 mb-4">
                <Shirt className="w-5 h-5 text-[#0066FF]" />
                <h2 className="font-display text-lg font-bold text-slate-900">
                  D. Pemesanan Jersey / Kostum AJ WARRIOS
                </h2>
              </div>

              <p className="text-sm font-medium text-slate-800 mb-3">
                Apakah Anda ingin memesan jersey/kostum AJ WARRIOS?
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
                <button
                  type="button"
                  onClick={() => setWantsJersey('yes')}
                  className={`p-3.5 rounded-lg border text-left text-sm font-semibold transition-colors ${
                    wantsJersey === 'yes'
                      ? 'border-[#0066FF] bg-[#0066FF]/5 text-[#0066FF]'
                      : 'border-slate-200 hover:border-slate-300 text-slate-700'
                  }`}
                >
                  Ya, ingin memesan
                </button>
                <button
                  type="button"
                  onClick={() => setWantsJersey('no')}
                  className={`p-3.5 rounded-lg border text-left text-sm font-semibold transition-colors ${
                    wantsJersey === 'no'
                      ? 'border-[#0A0D12] bg-slate-900 text-white'
                      : 'border-slate-200 hover:border-slate-300 text-slate-700'
                  }`}
                >
                  Tidak, belum ingin memesan
                </button>
              </div>

              {wantsJersey === 'yes' && (
                <div className="space-y-5 pt-4 border-t border-slate-100">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Nama Punggung <span className="text-red-600">*</span>
                      </label>
                      <input
                        type="text"
                        maxLength={20}
                        value={namaPunggung}
                        onChange={(e) => setNamaPunggung(e.target.value.toUpperCase())}
                        placeholder="CONTOH: RIZKY"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-semibold uppercase tracking-wide focus:outline-none focus:border-[#0066FF] focus:ring-2 focus:ring-[#0066FF]/15"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Nomor Punggung <span className="text-red-600">*</span>
                      </label>
                      {!birthYear ? (
                        <div className="px-3.5 py-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-2">
                          <Info className="w-4 h-4 shrink-0" />
                          Isi tanggal lahir dahulu untuk melihat nomor tersedia.
                        </div>
                      ) : loadingNumbers ? (
                        <div className="px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Memeriksa ketersediaan nomor...
                        </div>
                      ) : (
                        <select
                          value={selectedNumber}
                          onChange={(e) =>
                            setSelectedNumber(e.target.value === '' ? '' : Number(e.target.value))
                          }
                          className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono font-semibold bg-white tabular-nums focus:outline-none focus:border-[#0066FF] focus:ring-2 focus:ring-[#0066FF]/15"
                        >
                          <option value="">-- Pilih Nomor Tersedia ({birthYear}) --</option>
                          {numberOptions.map((opt) => (
                            <option key={opt.number} value={opt.number} disabled={!opt.available}>
                              #{opt.number} {opt.available ? '— Tersedia' : `— Tidak tersedia (${opt.conflictingYear})`}
                            </option>
                          ))}
                        </select>
                      )}
                      <p className="text-[11px] text-slate-500 mt-1">
                        Aturan AJ WARRIOS: nomor yang sama hanya boleh digunakan jika selisih tahun lahir minimal {settings.minBirthYearGap} tahun.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Kategori Ukuran <span className="text-red-600">*</span>
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {(['Kids', 'Dewasa'] as JerseyCategory[]).map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => {
                              setJerseyCategory(cat);
                              setJerseySize('');
                            }}
                            className={`py-2.5 px-3 rounded-lg border text-xs font-semibold transition-colors ${
                              jerseyCategory === cat
                                ? 'border-[#0066FF] bg-[#0066FF] text-white'
                                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {cat === 'Kids' ? 'Kids (Anak)' : 'Dewasa (Adult)'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Ukuran Jersey <span className="text-red-600">*</span>
                      </label>
                      <select
                        value={jerseySize}
                        disabled={!jerseyCategory}
                        onChange={(e) => setJerseySize(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:border-[#0066FF] focus:ring-2 focus:ring-[#0066FF]/15"
                      >
                        <option value="">
                          {jerseyCategory ? `-- Pilih Ukuran ${jerseyCategory} --` : 'Pilih kategori terlebih dahulu'}
                        </option>
                        {jerseyCategory &&
                          JERSEY_SIZES[jerseyCategory].map((sz) => (
                            <option key={sz} value={sz}>
                              {sz}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>

                  {/* Color choice with real images */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-2">
                      Pilihan Jenis Jersey <span className="text-red-600">*</span>
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {([
                        { id: 'Biru Hitam', label: 'Biru Hitam', desc: '1 Set Utama', img: ASSETS.jerseyBlueBlack },
                        { id: 'Putih Hijau', label: 'Putih Hijau', desc: '1 Set Alternatif', img: ASSETS.jerseyWhiteGreen },
                        { id: 'Kedua-duanya', label: 'Kedua-duanya', desc: 'Otomatis 2 set jersey', img: '' },
                      ] as const).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setJerseyColor(item.id)}
                          className={`rounded-xl border overflow-hidden text-left transition-all ${
                            jerseyColor === item.id
                              ? 'border-[#0066FF] ring-2 ring-[#0066FF]/20'
                              : 'border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          {item.img ? (
                            <img
                              src={item.img}
                              alt={item.label}
                              referrerPolicy="no-referrer"
                              className="w-full h-24 object-cover"
                            />
                          ) : (
                            <div className="w-full h-24 grid grid-cols-2">
                              <img src={ASSETS.jerseyBlueBlack} alt="" className="w-full h-full object-cover" />
                              <img src={ASSETS.jerseyWhiteGreen} alt="" className="w-full h-full object-cover" />
                            </div>
                          )}
                          <div className="p-2.5 bg-white">
                            <div className="text-xs font-bold text-slate-900">{item.label}</div>
                            <div className="text-[11px] text-slate-500">{item.desc}</div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* Submit button */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
              <p className="text-xs text-slate-500">
                Dengan mengirim formulir, Anda menyatakan data yang diisi adalah benar.
              </p>
              <button
                type="submit"
                disabled={submitting}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {submitting ? 'Mengirim Pendaftaran...' : 'Kirim Pendaftaran'}
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
