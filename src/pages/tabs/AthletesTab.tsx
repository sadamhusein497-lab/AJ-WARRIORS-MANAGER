import { useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Edit3,
  Eye,
  FileDown,
  FileSpreadsheet,
  Plus,
  Printer,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { AthleteAvatar } from '../../components/AthleteAvatar';
import { Modal } from '../../components/Modal';
import { db, handleFirestoreError, OperationType, uploadAcademyFile } from '../../lib/firebase';
import { formatTanggalID, makeSafeId } from '../../lib/constants';
import {
  exportAthleteProfilePDF,
  exportAthletesPDF,
  exportToExcel,
} from '../../lib/exportUtils';
import type {
  Achievement,
  Athlete,
  AthleteDoc,
  AthleteHistory,
  AttendanceRecord,
  ClubSettings,
  Gender,
  GroupMembership,
  TournamentParticipant,
  TrainingGroup,
  UserRole,
} from '../../types';

interface AthletesTabProps {
  role: UserRole;
  athletes: Athlete[];
  groups: TrainingGroup[];
  memberships: GroupMembership[];
  attendance: AttendanceRecord[];
  participants: TournamentParticipant[];
  achievements: Achievement[];
  settings: ClubSettings;
  actorName: string;
  actorEmail: string;
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function AthletesTab({
  role,
  athletes,
  groups,
  memberships,
  attendance,
  participants,
  achievements,
  settings,
  actorName,
  actorEmail,
  onRefresh,
  onToast,
}: AthletesTabProps) {
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState('ALL');
  const [schoolFilter, setSchoolFilter] = useState('ALL');
  const [groupFilter, setGroupFilter] = useState('ALL');
  const [genderFilter, setGenderFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [detailAthlete, setDetailAthlete] = useState<Athlete | null>(null);
  const [detailDocs, setDetailDocs] = useState<AthleteDoc[]>([]);
  const [detailHistory, setDetailHistory] = useState<AthleteHistory[]>([]);

  const [editOpen, setEditOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Athlete | null>(null);
  const [saving, setSaving] = useState(false);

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
    nomorPunggung: '',
    namaPunggung: '',
    kategoriUkuranJersey: '',
    ukuranJersey: '',
    jenisJersey: '',
    statusAtlet: 'Aktif' as 'Aktif' | 'Nonaktif',
    fotoUrl: '',
  });

  const years = useMemo(() => Array.from(new Set(athletes.map((a) => a.tahunLahir))).sort((a, b) => a - b), [athletes]);
  const schools = useMemo(() => Array.from(new Set(athletes.map((a) => a.namaSekolah))).sort(), [athletes]);

  const athleteGroupsMap = useMemo(() => {
    const m = new Map<string, string[]>();
    memberships.forEach((mem) => {
      const list = m.get(mem.athleteId) || [];
      list.push(mem.groupNama);
      m.set(mem.athleteId, list);
    });
    return m;
  }, [memberships]);

  const filtered = useMemo(() => {
    return athletes.filter((a) => {
      if (yearFilter !== 'ALL' && String(a.tahunLahir) !== yearFilter) return false;
      if (schoolFilter !== 'ALL' && a.namaSekolah !== schoolFilter) return false;
      if (genderFilter !== 'ALL' && a.jenisKelamin !== genderFilter) return false;
      if (statusFilter !== 'ALL' && a.statusAtlet !== statusFilter) return false;
      if (groupFilter !== 'ALL') {
        const mems = memberships.filter((m) => m.athleteId === a.id && m.groupId === groupFilter);
        if (mems.length === 0) return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          a.namaLengkap.toLowerCase().includes(q) ||
          (a.namaPunggung || '').toLowerCase().includes(q) ||
          a.namaSekolah.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [athletes, yearFilter, schoolFilter, genderFilter, statusFilter, groupFilter, memberships, search]);

  const openDetail = async (ath: Athlete) => {
    setDetailAthlete(ath);
    setDetailDocs([]);
    setDetailHistory([]);
    try {
      const histSnap = await getDocs(
        query(collection(db, 'athlete_history'), where('athleteId', '==', ath.id)),
      );
      setDetailHistory(histSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AthleteHistory, 'id'>) })));
      if (role === 'admin') {
        const docsSnap = await getDocs(
          query(collection(db, 'athlete_docs'), where('athleteId', '==', ath.id)),
        );
        setDetailDocs(docsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AthleteDoc, 'id'>) })));
      }
    } catch (err) {
      console.error('Gagal memuat detail atlet:', err);
    }
  };

  const openCreate = () => {
    setEditingId(null);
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
      nomorPunggung: '',
      namaPunggung: '',
      kategoriUkuranJersey: '',
      ukuranJersey: '',
      jenisJersey: '',
      statusAtlet: 'Aktif',
      fotoUrl: '',
    });
    setEditOpen(true);
  };

  const openEdit = (ath: Athlete) => {
    setEditingId(ath.id);
    setForm({
      namaLengkap: ath.namaLengkap,
      namaPanggilan: ath.namaPanggilan || '',
      jenisKelamin: ath.jenisKelamin,
      tempatLahir: ath.tempatLahir,
      tanggalLahir: ath.tanggalLahir,
      nisn: ath.nisn || '',
      namaSekolah: ath.namaSekolah,
      kelas: ath.kelas,
      alamatLengkap: ath.alamatLengkap || '',
      namaAyah: ath.namaAyah || '',
      namaIbu: ath.namaIbu || '',
      namaWali: ath.namaWali || '',
      noWhatsAppOrtu: ath.noWhatsAppOrtu || '',
      noWhatsAppAlt: ath.noWhatsAppAlt || '',
      nomorPunggung: ath.nomorPunggung !== undefined ? String(ath.nomorPunggung) : '',
      namaPunggung: ath.namaPunggung || '',
      kategoriUkuranJersey: ath.kategoriUkuranJersey || '',
      ukuranJersey: ath.ukuranJersey || '',
      jenisJersey: ath.jenisJersey || '',
      statusAtlet: ath.statusAtlet,
      fotoUrl: ath.fotoUrl || '',
    });
    setEditOpen(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      onToast('error', 'Ukuran foto maksimal 5 MB.');
      return;
    }
    try {
      const res = await uploadAcademyFile(file, `athletes/photos`, true);
      setForm((prev) => ({ ...prev, fotoUrl: res.url }));
      onToast('success', 'Foto berhasil diunggah.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal mengunggah foto.');
    }
  };

  const handleSaveAthlete = async (e: React.FormEvent) => {
    e.preventDefault();
    const tahunLahir = parseInt(form.tanggalLahir.slice(0, 4), 10);
    if (!form.namaLengkap.trim() || !form.tanggalLahir || !Number.isFinite(tahunLahir)) {
      onToast('error', 'Nama lengkap dan tanggal lahir wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      const id = editingId || makeSafeId('ath');
      const payload: Record<string, unknown> = {
        namaLengkap: form.namaLengkap.trim(),
        namaPanggilan: form.namaPanggilan.trim(),
        jenisKelamin: form.jenisKelamin,
        tempatLahir: form.tempatLahir.trim() || '-',
        tanggalLahir: form.tanggalLahir,
        tahunLahir,
        nisn: form.nisn.trim(),
        namaSekolah: form.namaSekolah.trim() || '-',
        kelas: form.kelas.trim() || '-',
        alamatLengkap: form.alamatLengkap.trim(),
        namaAyah: form.namaAyah.trim(),
        namaIbu: form.namaIbu.trim(),
        namaWali: form.namaWali.trim(),
        noWhatsAppOrtu: form.noWhatsAppOrtu.trim(),
        noWhatsAppAlt: form.noWhatsAppAlt.trim(),
        fotoUrl: form.fotoUrl,
        namaPunggung: form.namaPunggung.trim().toUpperCase(),
        kategoriUkuranJersey: form.kategoriUkuranJersey,
        ukuranJersey: form.ukuranJersey,
        jenisJersey: form.jenisJersey,
        statusAtlet: form.statusAtlet,
        updatedAt: serverTimestamp(),
      };
      if (form.nomorPunggung !== '') {
        payload.nomorPunggung = Number(form.nomorPunggung);
      }

      if (editingId) {
        await updateDoc(doc(db, 'athletes', id), payload);
      } else {
        payload.createdAt = serverTimestamp();
        await setDoc(doc(db, 'athletes', id), payload);
      }

      // Sync number_registry if jersey number assigned manually
      if (form.nomorPunggung !== '') {
        await setDoc(doc(db, 'number_registry', `ath_${id}`), {
          nomorPunggung: Number(form.nomorPunggung),
          tahunLahir,
          status: form.statusAtlet === 'Aktif' ? 'confirmed' : 'cancelled',
          refId: id,
          refType: 'athlete',
          updatedAt: serverTimestamp(),
        });
      }

      await setDoc(doc(db, 'athlete_history', makeSafeId('hist')), {
        athleteId: id,
        athleteName: form.namaLengkap.trim(),
        changeType: editingId ? 'edit' : 'tambah_manual',
        description: editingId ? 'Data profil atlet diperbarui.' : 'Atlet ditambahkan ke database utama.',
        actorName,
        actorEmail,
        createdAt: serverTimestamp(),
      });

      onToast('success', editingId ? 'Data atlet berhasil diperbarui.' : 'Atlet baru berhasil ditambahkan.');
      setEditOpen(false);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'athletes');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAthlete = async () => {
    if (!confirmDelete) return;
    setSaving(true);
    try {
      await deleteDoc(doc(db, 'athletes', confirmDelete.id));
      onToast('success', `Data ${confirmDelete.namaLengkap} dihapus.`);
      setConfirmDelete(null);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `athletes/${confirmDelete.id}`);
    } finally {
      setSaving(false);
    }
  };

  const handleExportExcel = () => {
    exportToExcel(
      filtered.map((a, i) => ({
        No: i + 1,
        Nama_Lengkap: a.namaLengkap,
        Jenis_Kelamin: a.jenisKelamin,
        Tempat_Lahir: a.tempatLahir,
        Tanggal_Lahir: a.tanggalLahir,
        Tahun_Lahir: a.tahunLahir,
        Sekolah: a.namaSekolah,
        Kelas: a.kelas,
        Nomor_Punggung: a.nomorPunggung ?? '',
        Nama_Punggung: a.namaPunggung ?? '',
        Kelompok: (athleteGroupsMap.get(a.id) || []).join(', '),
        Status: a.statusAtlet,
      })),
      'Database Atlet',
      `AJ_WARRIOS_Database_Atlet_${new Date().toISOString().slice(0, 10)}`,
    );
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">Database Atlet AJ WARRIOS</h1>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Menampilkan {filtered.length} dari {athletes.length} atlet terdaftar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => exportAthletesPDF(filtered, settings)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <FileDown className="w-3.5 h-3.5" />
            PDF
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak
          </button>
          {role === 'admin' && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Atlet
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 no-print">
        <div className="relative col-span-2 sm:col-span-3 lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama atlet / sekolah..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:border-[#0066FF]"
          />
        </div>
        <select value={yearFilter} onChange={(e) => setYearFilter(e.target.value)} className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs">
          <option value="ALL">Semua Tahun</option>
          {years.map((y) => (
            <option key={y} value={String(y)}>{y}</option>
          ))}
        </select>
        <select value={schoolFilter} onChange={(e) => setSchoolFilter(e.target.value)} className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs">
          <option value="ALL">Semua Sekolah</option>
          {schools.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)} className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs">
          <option value="ALL">Semua Kelompok</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>{g.nama}</option>
          ))}
        </select>
        <div className="grid grid-cols-2 gap-1.5">
          <select value={genderFilter} onChange={(e) => setGenderFilter(e.target.value)} className="px-2 py-2 rounded-lg border border-slate-300 bg-white text-xs">
            <option value="ALL">JK</option>
            <option value="Laki-laki">L</option>
            <option value="Perempuan">P</option>
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-2 py-2 rounded-lg border border-slate-300 bg-white text-xs">
            <option value="ALL">Status</option>
            <option value="Aktif">Aktif</option>
            <option value="Nonaktif">Nonaktif</option>
          </select>
        </div>
      </div>

      {/* Main Athletes Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden print-sheet">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                <th className="py-3 px-3">No</th>
                <th className="py-3 px-3">Atlet</th>
                <th className="py-3 px-3">JK</th>
                <th className="py-3 px-3">Tgl Lahir</th>
                <th className="py-3 px-3">Thn</th>
                <th className="py-3 px-3">Sekolah / Kelas</th>
                <th className="py-3 px-3">No. Punggung</th>
                <th className="py-3 px-3">Kelompok</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right no-print">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-sm text-slate-400">
                    Belum ada data atlet. Verifikasi pendaftaran baru atau tambahkan atlet secara manual.
                  </td>
                </tr>
              ) : (
                filtered.map((ath, idx) => (
                  <tr key={ath.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500">{idx + 1}</td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2.5">
                        <AthleteAvatar src={ath.fotoUrl} name={ath.namaLengkap} size="sm" />
                        <div className="font-semibold text-slate-900 whitespace-nowrap">{ath.namaLengkap}</div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3">{ath.jenisKelamin === 'Laki-laki' ? 'L' : 'P'}</td>
                    <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">{formatTanggalID(ath.tanggalLahir)}</td>
                    <td className="py-2.5 px-3 font-mono tabular-nums">{ath.tahunLahir}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap">{ath.namaSekolah} · {ath.kelas}</td>
                    <td className="py-2.5 px-3 font-mono font-bold text-[#0066FF] whitespace-nowrap">
                      {ath.nomorPunggung ? `#${ath.nomorPunggung}` : '-'}{' '}
                      <span className="font-sans font-normal text-slate-500">{ath.namaPunggung || ''}</span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 max-w-[160px] truncate">
                      {(athleteGroupsMap.get(ath.id) || []).join(', ') || '-'}
                    </td>
                    <td className="py-2.5 px-3 font-semibold">
                      <span className={ath.statusAtlet === 'Aktif' ? 'text-emerald-700' : 'text-slate-400'}>
                        {ath.statusAtlet}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right no-print">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openDetail(ath)}
                          title="Lihat profil digital"
                          className="p-1.5 rounded-md hover:bg-slate-100 text-slate-600 hover:text-[#0066FF]"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {role === 'admin' && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(ath)}
                              title="Edit atlet"
                              className="p-1.5 rounded-md hover:bg-slate-100 text-slate-600 hover:text-slate-900"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(ath)}
                              title="Hapus atlet"
                              className="p-1.5 rounded-md hover:bg-red-50 text-slate-500 hover:text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Digital Athlete Profile Modal */}
      <Modal
        open={Boolean(detailAthlete)}
        onClose={() => setDetailAthlete(null)}
        title={detailAthlete?.namaLengkap || ''}
        subtitle={detailAthlete ? `Profil Digital Atlet · ${detailAthlete.statusAtlet}` : ''}
        maxWidth="3xl"
      >
        {detailAthlete && (() => {
          const athGroups = athleteGroupsMap.get(detailAthlete.id) || [];
          const athAtt = attendance.filter((r) => r.athleteId === detailAthlete.id);
          const hadir = athAtt.filter((r) => r.status === 'Hadir').length;
          const izin = athAtt.filter((r) => r.status === 'Izin').length;
          const sakit = athAtt.filter((r) => r.status === 'Sakit').length;
          const alpa = athAtt.filter((r) => r.status === 'Alpa').length;
          const persen = athAtt.length > 0 ? Math.round((hadir / athAtt.length) * 100) : 0;
          const athTournaments = participants
            .filter((p) => p.athleteId === detailAthlete.id)
            .map((p) => `${p.posisi}${p.nomorPunggungTurnamen ? ` (#${p.nomorPunggungTurnamen})` : ''}`);
          const athAchievements = achievements
            .filter((ac) => ac.athleteId === detailAthlete.id)
            .map((ac) => `${ac.jenisPrestasi} — ${ac.namaTurnamen}`);

          return (
            <div className="space-y-5 text-xs">
              <div className="flex flex-col sm:flex-row items-start gap-5">
                <AthleteAvatar src={detailAthlete.fotoUrl} name={detailAthlete.namaLengkap} size="xl" />
                <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div><span className="text-slate-500">Nomor Punggung: </span><span className="font-mono font-bold text-[#0066FF]">{detailAthlete.nomorPunggung ? `#${detailAthlete.nomorPunggung}` : '-'}</span></div>
                  <div><span className="text-slate-500">Nama Punggung: </span><span className="font-bold">{detailAthlete.namaPunggung || '-'}</span></div>
                  <div><span className="text-slate-500">TTL: </span><span className="font-semibold">{detailAthlete.tempatLahir}, {formatTanggalID(detailAthlete.tanggalLahir)} ({detailAthlete.tahunLahir})</span></div>
                  <div><span className="text-slate-500">Jenis Kelamin: </span><span className="font-semibold">{detailAthlete.jenisKelamin}</span></div>
                  <div><span className="text-slate-500">Sekolah: </span><span className="font-semibold">{detailAthlete.namaSekolah} · {detailAthlete.kelas}</span></div>
                  <div><span className="text-slate-500">Ukuran Jersey: </span><span className="font-semibold">{detailAthlete.ukuranJersey ? `${detailAthlete.kategoriUkuranJersey} ${detailAthlete.ukuranJersey}` : '-'}</span></div>
                  {role === 'admin' && (
                    <>
                      <div><span className="text-slate-500">Orang Tua: </span><span className="font-semibold">{detailAthlete.namaAyah || '-'} / {detailAthlete.namaIbu || '-'}</span></div>
                      <div><span className="text-slate-500">WhatsApp: </span><span className="font-mono font-semibold">{detailAthlete.noWhatsAppOrtu || '-'}</span></div>
                    </>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-center">
                <div><div className="text-slate-500">Hadir</div><div className="font-mono text-base font-bold text-emerald-700">{hadir}</div></div>
                <div><div className="text-slate-500">Izin</div><div className="font-mono text-base font-bold text-amber-700">{izin}</div></div>
                <div><div className="text-slate-500">Sakit</div><div className="font-mono text-base font-bold text-blue-700">{sakit}</div></div>
                <div><div className="text-slate-500">Alpa</div><div className="font-mono text-base font-bold text-red-600">{alpa}</div></div>
                <div><div className="text-slate-500">Persentase</div><div className="font-mono text-base font-bold text-slate-900">{persen}%</div></div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="border border-slate-200 rounded-lg p-3.5">
                  <div className="font-bold text-slate-800 mb-1.5">Kelompok Latihan</div>
                  <p className="text-slate-600">{athGroups.length ? athGroups.join(', ') : 'Belum ditempatkan di kelompok.'}</p>
                </div>
                <div className="border border-slate-200 rounded-lg p-3.5">
                  <div className="font-bold text-slate-800 mb-1.5">Riwayat Prestasi Individu</div>
                  <p className="text-slate-600">{athAchievements.length ? athAchievements.join('; ') : 'Belum ada catatan prestasi individu.'}</p>
                </div>
              </div>

              {role === 'admin' && detailDocs.length > 0 && (
                <div>
                  <div className="font-bold text-slate-800 mb-2">Dokumen Identitas (Admin)</div>
                  <div className="flex flex-wrap gap-2">
                    {detailDocs.map((d) => (
                      <a
                        key={d.id}
                        href={d.fileUrl}
                        download={d.fileName}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:border-[#0066FF] font-semibold text-slate-700"
                      >
                        <FileDown className="w-3.5 h-3.5 text-[#0066FF]" />
                        {d.docType.toUpperCase()} — {d.fileName}
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {detailHistory.length > 0 && (
                <div>
                  <div className="font-bold text-slate-800 mb-2">Riwayat Perubahan Data</div>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {detailHistory.map((h) => (
                      <div key={h.id} className="text-[11px] text-slate-600 border-b border-slate-100 pb-1">
                        <span className="font-semibold text-slate-800">{h.changeType}:</span> {h.description}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() =>
                    exportAthleteProfilePDF(
                      detailAthlete,
                      athGroups,
                      { hadir, izin, sakit, alpa, persen },
                      athTournaments,
                      athAchievements,
                      settings,
                    )
                  }
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] text-white text-xs font-semibold"
                >
                  <FileDown className="w-4 h-4" />
                  Unduh Profil Atlet (PDF)
                </button>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Add/Edit Athlete Modal */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={editingId ? 'Edit Data Atlet' : 'Tambah Atlet Baru'}
        maxWidth="2xl"
      >
        <form onSubmit={handleSaveAthlete} className="space-y-4 text-xs">
          <div className="flex items-center gap-4 pb-3 border-b border-slate-100">
            <AthleteAvatar src={form.fotoUrl} name={form.namaLengkap || 'A'} size="lg" />
            <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Upload / Ganti Foto
              <input type="file" accept="image/jpeg,image/png" className="hidden" onChange={handlePhotoUpload} />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Nama Lengkap *</label>
              <input required value={form.namaLengkap} onChange={(e) => setForm({ ...form, namaLengkap: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Nama Panggilan</label>
              <input value={form.namaPanggilan} onChange={(e) => setForm({ ...form, namaPanggilan: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Jenis Kelamin</label>
              <select value={form.jenisKelamin} onChange={(e) => setForm({ ...form, jenisKelamin: e.target.value as Gender })} className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white">
                <option value="Laki-laki">Laki-laki</option>
                <option value="Perempuan">Perempuan</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Tempat Lahir *</label>
              <input required value={form.tempatLahir} onChange={(e) => setForm({ ...form, tempatLahir: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Tanggal Lahir *</label>
              <input required type="date" value={form.tanggalLahir} onChange={(e) => setForm({ ...form, tanggalLahir: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Sekolah *</label>
              <input required value={form.namaSekolah} onChange={(e) => setForm({ ...form, namaSekolah: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Kelas *</label>
              <input required value={form.kelas} onChange={(e) => setForm({ ...form, kelas: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Nomor Punggung</label>
              <input type="number" min={0} max={999} value={form.nomorPunggung} onChange={(e) => setForm({ ...form, nomorPunggung: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Nama Punggung</label>
              <input value={form.namaPunggung} onChange={(e) => setForm({ ...form, namaPunggung: e.target.value.toUpperCase() })} className="w-full px-3 py-2 rounded-lg border border-slate-300 uppercase" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">WhatsApp Orang Tua</label>
              <input value={form.noWhatsAppOrtu} onChange={(e) => setForm({ ...form, noWhatsAppOrtu: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Status Atlet</label>
              <select value={form.statusAtlet} onChange={(e) => setForm({ ...form, statusAtlet: e.target.value as 'Aktif' | 'Nonaktif' })} className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white">
                <option value="Aktif">Aktif</option>
                <option value="Nonaktif">Nonaktif</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setEditOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold">
              Batal
            </button>
            <button type="submit" disabled={saving} className="px-5 py-2 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] text-white font-semibold disabled:opacity-60">
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        title="Hapus Data Atlet"
        maxWidth="md"
      >
        <p className="text-sm text-slate-600 mb-5">
          Apakah Anda yakin ingin menghapus data <strong>{confirmDelete?.namaLengkap}</strong> secara permanen? Tindakan ini tidak dapat dibatalkan.
        </p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setConfirmDelete(null)} className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700">
            Batal
          </button>
          <button type="button" disabled={saving} onClick={handleDeleteAthlete} className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold">
            {saving ? 'Menghapus...' : 'Ya, Hapus Permanen'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
