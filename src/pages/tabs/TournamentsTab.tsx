import { useMemo, useState } from 'react';
import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  FileDown,
  FileSpreadsheet,
  FileText,
  Plus,
  Printer,
  Search,
  Trash2,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import { AthleteAvatar } from '../../components/AthleteAvatar';
import { Modal } from '../../components/Modal';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  formatTanggalID,
  FUTSAL_POSITIONS,
  makeSafeId,
  TOURNAMENT_LEVELS,
} from '../../lib/constants';
import {
  exportToExcel,
  generateTournamentDocumentPDF,
  type TournamentTemplateType,
} from '../../lib/exportUtils';
import type {
  Athlete,
  ClubSettings,
  FutsalPosition,
  GroupMembership,
  Tournament,
  TournamentDocument,
  TournamentParticipant,
  TournamentStatus,
  TrainingGroup,
  UserRole,
} from '../../types';

interface TournamentsTabProps {
  role: UserRole;
  tournaments: Tournament[];
  participants: TournamentParticipant[];
  archivedDocs: TournamentDocument[];
  athletes: Athlete[];
  groups: TrainingGroup[];
  memberships: GroupMembership[];
  settings: ClubSettings;
  actorName: string;
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

const TEMPLATES: { id: TournamentTemplateType; label: string; desc: string; defaultFields: string[] }[] = [
  { id: 'sederhana', label: 'Template 1: Daftar Peserta Sederhana', desc: 'Nama, tanggal lahir, dan sekolah.', defaultFields: ['nama', 'ttl', 'sekolah'] },
  { id: 'foto', label: 'Template 2: Daftar Peserta dengan Foto', desc: 'Foto, identitas, sekolah, dan nomor punggung.', defaultFields: ['foto', 'nama', 'ttl', 'sekolah', 'nomor'] },
  { id: 'biodata', label: 'Template 3: Biodata Atlet Lengkap', desc: 'Identitas lengkap untuk verifikasi panitia.', defaultFields: ['foto', 'nama', 'ttl', 'tahun', 'sekolah', 'kelas', 'nomor', 'posisi'] },
  { id: 'susunan', label: 'Template 4: Susunan Tim', desc: 'Foto, nama, nomor punggung, dan posisi pemain.', defaultFields: ['foto', 'nama', 'nomor', 'posisi'] },
  { id: 'surat', label: 'Template 5: Surat Pengantar', desc: 'Surat resmi klub, daftar atlet, dan tanda tangan.', defaultFields: ['nama', 'ttl', 'sekolah', 'nomor', 'posisi'] },
  { id: 'nomor', label: 'Daftar Pemain & Nomor Punggung', desc: 'Fokus nama pemain dan nomor kostum turnamen.', defaultFields: ['nama', 'nomor', 'posisi'] },
  { id: 'tahun', label: 'Daftar Peserta per Tahun Lahir', desc: 'Diurutkan otomatis berdasarkan tahun kelahiran.', defaultFields: ['nama', 'ttl', 'tahun', 'sekolah', 'nomor'] },
];

const ALL_DOC_FIELDS = [
  { key: 'foto', label: 'Foto Atlet' },
  { key: 'nama', label: 'Nama Lengkap' },
  { key: 'ttl', label: 'Tempat & Tgl Lahir' },
  { key: 'tahun', label: 'Tahun Lahir' },
  { key: 'sekolah', label: 'Nama Sekolah' },
  { key: 'kelas', label: 'Kelas' },
  { key: 'nomor', label: 'Nomor Punggung' },
  { key: 'posisi', label: 'Posisi Pemain' },
];

const TOURNAMENT_STATUSES: TournamentStatus[] = [
  'Persiapan',
  'Akan Berlangsung',
  'Sedang Berlangsung',
  'Selesai',
  'Dibatalkan',
];

export function TournamentsTab({
  role,
  tournaments,
  participants,
  archivedDocs,
  athletes,
  groups,
  memberships,
  settings,
  actorName,
  onRefresh,
  onToast,
}: TournamentsTabProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Create tournament form
  const [tForm, setTForm] = useState({
    namaTurnamen: '',
    penyelenggara: '',
    tingkat: TOURNAMENT_LEVELS[1] as string,
    lokasi: '',
    tanggalPelaksanaan: new Date().toISOString().slice(0, 10),
    kategoriUsia: 'U-12',
    kategoriKompetisi: 'Putra',
    coachPendamping: actorName,
    status: 'Persiapan' as TournamentStatus,
    hasilPertandingan: '',
    catatan: '',
  });

  // Athlete picker state
  const [pickSearch, setPickSearch] = useState('');
  const [pickYear, setPickYear] = useState('ALL');
  const [pickGroup, setPickGroup] = useState('ALL');
  const [pickSelected, setPickSelected] = useState<string[]>([]);

  // Document generator state
  const [templateType, setTemplateType] = useState<TournamentTemplateType>('susunan');
  const [selectedFields, setSelectedFields] = useState<string[]>(['foto', 'nama', 'nomor', 'posisi']);
  const [docDate, setDocDate] = useState(() => new Date().toISOString().slice(0, 10));

  const selectedTournament = useMemo(
    () => tournaments.find((t) => t.id === selectedId) || null,
    [tournaments, selectedId],
  );

  const squad = useMemo(
    () => (selectedTournament ? participants.filter((p) => p.tournamentId === selectedTournament.id) : []),
    [participants, selectedTournament],
  );

  const tDocs = useMemo(
    () => (selectedTournament ? archivedDocs.filter((d) => d.tournamentId === selectedTournament.id) : []),
    [archivedDocs, selectedTournament],
  );

  const years = useMemo(() => Array.from(new Set(athletes.map((a) => a.tahunLahir))).sort((a, b) => a - b), [athletes]);

  const pickerCandidates = useMemo(() => {
    const existingIds = new Set(squad.map((p) => p.athleteId));
    return athletes.filter((a) => {
      if (a.statusAtlet !== 'Aktif') return false;
      if (existingIds.has(a.id)) return false;
      if (pickYear !== 'ALL' && String(a.tahunLahir) !== pickYear) return false;
      if (pickGroup !== 'ALL') {
        if (!memberships.some((m) => m.athleteId === a.id && m.groupId === pickGroup)) return false;
      }
      if (pickSearch.trim() && !a.namaLengkap.toLowerCase().includes(pickSearch.toLowerCase())) return false;
      return true;
    });
  }, [athletes, squad, pickYear, pickGroup, memberships, pickSearch]);

  const handleCreateTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const id = makeSafeId('trn');
      await setDoc(doc(db, 'tournaments', id), {
        ...tForm,
        namaTurnamen: tForm.namaTurnamen.trim(),
        penyelenggara: tForm.penyelenggara.trim(),
        lokasi: tForm.lokasi.trim(),
        createdBy: actorName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      onToast('success', `Turnamen "${tForm.namaTurnamen}" berhasil dibuat.`);
      setCreateOpen(false);
      setSelectedId(id);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'tournaments');
    } finally {
      setSaving(false);
    }
  };

  const handleAddParticipants = async () => {
    if (!selectedTournament || pickSelected.length === 0) return;
    setSaving(true);
    try {
      const batch = writeBatch(db);
      pickSelected.forEach((athId) => {
        const ath = athletes.find((a) => a.id === athId);
        if (!ath) return;
        const pId = `${selectedTournament.id}_${ath.id}`;
        batch.set(doc(db, 'tournament_participants', pId), {
          tournamentId: selectedTournament.id,
          athleteId: ath.id,
          namaLengkap: ath.namaLengkap,
          tempatLahir: ath.tempatLahir,
          tanggalLahir: ath.tanggalLahir,
          tahunLahir: ath.tahunLahir,
          jenisKelamin: ath.jenisKelamin,
          sekolah: ath.namaSekolah,
          kelas: ath.kelas,
          fotoUrl: ath.fotoUrl || '',
          nomorPunggungUtama: ath.nomorPunggung || 0,
          nomorPunggungTurnamen: ath.nomorPunggung || 0,
          posisi: 'Belum Ditentukan',
          statusPeserta: 'Peserta Utama',
          catatan: '',
          addedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      setPickSelected([]);
      setPickerOpen(false);
      onToast('success', `${pickSelected.length} atlet ditambahkan ke skuad turnamen.`);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'tournament_participants');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateParticipant = async (
    p: TournamentParticipant,
    updates: Partial<{ posisi: FutsalPosition; nomorPunggungTurnamen: number; catatan: string }>,
  ) => {
    try {
      await updateDoc(doc(db, 'tournament_participants', p.id), updates);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tournament_participants/${p.id}`);
    }
  };

  const handleRemoveParticipant = async (p: TournamentParticipant) => {
    try {
      await deleteDoc(doc(db, 'tournament_participants', p.id));
      onToast('info', `${p.namaLengkap} dihapus dari skuad.`);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `tournament_participants/${p.id}`);
    }
  };

  const handleUpdateTournamentStatus = async (status: TournamentStatus, hasilPertandingan: string) => {
    if (!selectedTournament) return;
    try {
      await updateDoc(doc(db, 'tournaments', selectedTournament.id), {
        status,
        hasilPertandingan,
        updatedAt: serverTimestamp(),
      });
      onToast('success', 'Status & hasil turnamen disimpan.');
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tournaments/${selectedTournament.id}`);
    }
  };

  const handleGeneratePDF = async () => {
    if (!selectedTournament || squad.length === 0) {
      onToast('error', 'Tambahkan minimal 1 atlet peserta terlebih dahulu.');
      return;
    }
    const tpl = TEMPLATES.find((t) => t.id === templateType)!;
    generateTournamentDocumentPDF({
      tournament: selectedTournament,
      participants: squad,
      templateType,
      selectedFields,
      settings,
      docDate,
    });
    // Archive generated document metadata
    try {
      await setDoc(doc(db, 'tournament_documents', makeSafeId('tdoc')), {
        tournamentId: selectedTournament.id,
        namaTurnamen: selectedTournament.namaTurnamen,
        templateType,
        templateTitle: tpl.label,
        format: 'PDF',
        participantCount: squad.length,
        createdBy: actorName,
        createdAt: serverTimestamp(),
      });
      onToast('success', 'Dokumen PDF berhasil dibuat dan dicatat ke arsip!');
      await onRefresh();
    } catch (err) {
      console.error('Gagal mengarsipkan metadata dokumen:', err);
    }
  };

  const handleGenerateExcel = () => {
    if (!selectedTournament || squad.length === 0) return;
    exportToExcel(
      squad.map((p, idx) => ({
        No: idx + 1,
        Nama_Lengkap: p.namaLengkap,
        Tempat_Lahir: p.tempatLahir || '',
        Tanggal_Lahir: p.tanggalLahir || '',
        Tahun_Lahir: p.tahunLahir,
        Sekolah: p.sekolah || '',
        Kelas: p.kelas || '',
        Nomor_Punggung: p.nomorPunggungTurnamen ?? p.nomorPunggungUtama ?? '',
        Posisi: p.posisi,
        Catatan: p.catatan || '',
      })),
      'Peserta Turnamen',
      `AJ_WARRIOS_${selectedTournament.namaTurnamen.replace(/[^a-zA-Z0-9]/g, '_')}`,
    );
  };

  const toggleField = (key: string) => {
    setSelectedFields((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">Lomba &amp; Turnamen</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Pilih atlet langsung dari database utama dan buat dokumen resmi peserta otomatis.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] text-white text-xs font-semibold whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Buat Kegiatan Turnamen
        </button>
      </div>

      {/* Tournament Cards */}
      {!selectedTournament ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {tournaments.length === 0 ? (
            <div className="md:col-span-2 lg:col-span-3 bg-white border border-dashed border-slate-300 rounded-xl p-12 text-center">
              <Trophy className="w-8 h-8 text-slate-400 mx-auto mb-3" />
              <p className="text-sm font-semibold text-slate-700">Belum ada kegiatan turnamen.</p>
              <p className="text-xs text-slate-500 mt-1">Klik &ldquo;Buat Kegiatan Turnamen&rdquo; untuk memulai.</p>
            </div>
          ) : (
            tournaments.map((t) => {
              const count = participants.filter((p) => p.tournamentId === t.id).length;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  className="bg-white border border-slate-200 hover:border-[#0066FF] rounded-xl p-5 text-left transition-colors flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <span className="text-[11px] font-semibold text-[#0066FF]">{t.tingkat}</span>
                      <span className="text-[11px] font-semibold text-slate-600">{t.status}</span>
                    </div>
                    <h2 className="font-display text-base font-bold text-slate-900">{t.namaTurnamen}</h2>
                    <p className="text-xs text-slate-500 mt-1">
                      {formatTanggalID(t.tanggalPelaksanaan)} · {t.lokasi}
                    </p>
                    <p className="text-xs text-slate-600 mt-1">Penyelenggara: {t.penyelenggara}</p>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
                    <span className="inline-flex items-center gap-1 text-slate-600 font-medium">
                      <Users className="w-3.5 h-3.5" /> {count} Atlet Peserta
                    </span>
                    <span className="font-semibold text-[#0066FF]">Kelola Skuad &rarr;</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Selected Tournament Detail Header */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="text-xs font-semibold text-[#0066FF] hover:underline mb-1"
                >
                  &larr; Kembali ke Arsip Turnamen
                </button>
                <h2 className="font-display text-2xl font-bold text-slate-900">
                  {selectedTournament.namaTurnamen}
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  {selectedTournament.penyelenggara} · {selectedTournament.tingkat} ·{' '}
                  {formatTanggalID(selectedTournament.tanggalPelaksanaan)} · {selectedTournament.lokasi} · Coach:{' '}
                  {selectedTournament.coachPendamping || '-'}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPickSelected([]);
                    setPickerOpen(true);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0A0D12] hover:bg-slate-800 text-white text-xs font-semibold"
                >
                  <UserPlus className="w-4 h-4" />
                  TAMBAH ATLET PESERTA
                </button>
                <button
                  type="button"
                  onClick={() => setDocModalOpen(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] text-white text-xs font-bold"
                >
                  <FileText className="w-4 h-4" />
                  BUAT DOKUMEN PESERTA TURNAMEN
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100 text-xs">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Status Turnamen</label>
                <select
                  value={selectedTournament.status}
                  onChange={(e) =>
                    handleUpdateTournamentStatus(
                      e.target.value as TournamentStatus,
                      selectedTournament.hasilPertandingan || '',
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-semibold"
                >
                  {TOURNAMENT_STATUSES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-600 mb-1">Hasil Pertandingan / Catatan</label>
                <input
                  defaultValue={selectedTournament.hasilPertandingan || ''}
                  onBlur={(e) => handleUpdateTournamentStatus(selectedTournament.status, e.target.value)}
                  placeholder="Contoh: Juara 2 — Menang 4-2 di semifinal"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
            </div>
          </div>

          {/* Squad Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Susunan Tim ({squad.length} Pemain)
              </h3>
              <span className="text-[11px] text-slate-500">
                Nomor turnamen tidak mengubah nomor punggung utama atlet.
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                    <th className="py-2.5 px-3">No</th>
                    <th className="py-2.5 px-3">Atlet</th>
                    <th className="py-2.5 px-3">Thn</th>
                    <th className="py-2.5 px-3">Sekolah</th>
                    <th className="py-2.5 px-3">No. Turnamen</th>
                    <th className="py-2.5 px-3">Posisi Pemain</th>
                    <th className="py-2.5 px-3 text-right">Hapus</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {squad.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        Belum ada atlet peserta. Klik &ldquo;TAMBAH ATLET PESERTA&rdquo;.
                      </td>
                    </tr>
                  ) : (
                    squad.map((p, idx) => (
                      <tr key={p.id}>
                        <td className="py-2.5 px-3 font-mono text-slate-500">{idx + 1}</td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2.5">
                            <AthleteAvatar src={p.fotoUrl} name={p.namaLengkap} size="xs" />
                            <span className="font-semibold text-slate-900">{p.namaLengkap}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums">{p.tahunLahir}</td>
                        <td className="py-2.5 px-3 text-slate-600">{p.sekolah || '-'}</td>
                        <td className="py-2.5 px-3">
                          <input
                            type="number"
                            min={0}
                            max={999}
                            defaultValue={p.nomorPunggungTurnamen ?? p.nomorPunggungUtama ?? 0}
                            onBlur={(e) =>
                              handleUpdateParticipant(p, {
                                nomorPunggungTurnamen: Number(e.target.value) || 0,
                              })
                            }
                            className="w-16 px-2 py-1 rounded border border-slate-200 font-mono font-bold text-[#0066FF] text-center"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <select
                            value={p.posisi}
                            onChange={(e) =>
                              handleUpdateParticipant(p, { posisi: e.target.value as FutsalPosition })
                            }
                            className="px-2 py-1 rounded border border-slate-200 bg-white text-xs font-medium"
                          >
                            {FUTSAL_POSITIONS.map((pos) => (
                              <option key={pos} value={pos}>{pos}</option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemoveParticipant(p)}
                            className="p-1.5 rounded hover:bg-red-50 text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Document Archive */}
          {tDocs.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="font-display text-sm font-bold text-slate-900 mb-3">
                Arsip Dokumen Turnamen Dibuat
              </h3>
              <div className="divide-y divide-slate-100 text-xs">
                {tDocs.map((d) => (
                  <div key={d.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-slate-800">{d.templateTitle}</span>{' '}
                      <span className="text-slate-500">· {d.participantCount} pemain · oleh {d.createdBy || '-'}</span>
                    </div>
                    <span className="font-mono text-[11px] text-[#0066FF] font-semibold">{d.format || 'PDF'}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {role === 'admin' && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={async () => {
                  await deleteDoc(doc(db, 'tournaments', selectedTournament.id));
                  setSelectedId(null);
                  onToast('info', 'Turnamen dihapus.');
                  await onRefresh();
                }}
                className="text-xs font-semibold text-red-600 hover:underline"
              >
                Hapus Turnamen Ini
              </button>
            </div>
          )}
        </div>
      )}

      {/* Create Tournament Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Buat Kegiatan Turnamen Baru" maxWidth="xl">
        <form onSubmit={handleCreateTournament} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Nama Turnamen *</label>
              <input required value={tForm.namaTurnamen} onChange={(e) => setTForm({ ...tForm, namaTurnamen: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Nama Penyelenggara *</label>
              <input required value={tForm.penyelenggara} onChange={(e) => setTForm({ ...tForm, penyelenggara: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Tingkat Kompetisi *</label>
              <select value={tForm.tingkat} onChange={(e) => setTForm({ ...tForm, tingkat: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white">
                {TOURNAMENT_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Lokasi *</label>
              <input required value={tForm.lokasi} onChange={(e) => setTForm({ ...tForm, lokasi: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Tanggal Pelaksanaan *</label>
              <input required type="date" value={tForm.tanggalPelaksanaan} onChange={(e) => setTForm({ ...tForm, tanggalPelaksanaan: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Kategori Usia</label>
              <input value={tForm.kategoriUsia} onChange={(e) => setTForm({ ...tForm, kategoriUsia: e.target.value })} placeholder="Contoh: U-12 / U-15" className="w-full px-3 py-2 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Coach Pendamping</label>
              <input value={tForm.coachPendamping} onChange={(e) => setTForm({ ...tForm, coachPendamping: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 font-semibold">Batal</button>
            <button type="submit" disabled={saving} className="px-5 py-2 rounded-lg bg-[#0066FF] text-white font-semibold">
              {saving ? 'Menyimpan...' : 'Simpan Turnamen'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Multi-Checkbox Athlete Picker Modal */}
      <Modal open={pickerOpen} onClose={() => setPickerOpen(false)} title="Pilih Atlet Peserta dari Database" maxWidth="2xl">
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input value={pickSearch} onChange={(e) => setPickSearch(e.target.value)} placeholder="Cari nama atlet..." className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300" />
            </div>
            <select value={pickYear} onChange={(e) => setPickYear(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 bg-white">
              <option value="ALL">Semua Tahun Lahir</option>
              {years.map((y) => <option key={y} value={String(y)}>{y}</option>)}
            </select>
            <select value={pickGroup} onChange={(e) => setPickGroup(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 bg-white">
              <option value="ALL">Semua Kelompok</option>
              {groups.map((g) => <option key={g.id} value={g.id}>{g.nama}</option>)}
            </select>
          </div>

          <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
            {pickerCandidates.length === 0 ? (
              <p className="text-center text-slate-400 py-8">Tidak ada atlet tersedia untuk ditambahkan.</p>
            ) : (
              pickerCandidates.map((a) => {
                const checked = pickSelected.includes(a.id);
                return (
                  <label key={a.id} className={`flex items-center gap-3 p-2.5 rounded-lg border cursor-pointer ${checked ? 'border-[#0066FF] bg-[#0066FF]/5' : 'border-slate-200 hover:bg-slate-50'}`}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setPickSelected((prev) =>
                          prev.includes(a.id) ? prev.filter((id) => id !== a.id) : [...prev, a.id],
                        )
                      }
                    />
                    <AthleteAvatar src={a.fotoUrl} name={a.namaLengkap} size="xs" />
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-slate-900 truncate">{a.namaLengkap}</div>
                      <div className="text-[11px] text-slate-500">
                        {a.tahunLahir} · {a.namaSekolah} {a.nomorPunggung ? `· #${a.nomorPunggung}` : ''}
                      </div>
                    </div>
                  </label>
                );
              })
            )}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setPickerOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 font-semibold">Batal</button>
            <button type="button" disabled={saving || pickSelected.length === 0} onClick={handleAddParticipants} className="px-5 py-2 rounded-lg bg-[#0066FF] text-white font-semibold disabled:opacity-50">
              Tambahkan {pickSelected.length} Atlet ke Peserta
            </button>
          </div>
        </div>
      </Modal>

      {/* Generate Tournament Document Modal */}
      <Modal
        open={docModalOpen}
        onClose={() => setDocModalOpen(false)}
        title="Buat Dokumen Peserta Turnamen"
        subtitle={selectedTournament ? `${selectedTournament.namaTurnamen} · ${squad.length} pemain` : ''}
        maxWidth="2xl"
      >
        <div className="space-y-5 text-xs">
          <div>
            <label className="block font-bold text-slate-800 mb-2">Pilih Template Dokumen</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setTemplateType(tpl.id);
                    setSelectedFields(tpl.defaultFields);
                  }}
                  className={`p-3 rounded-lg border text-left transition-colors ${
                    templateType === tpl.id
                      ? 'border-[#0066FF] bg-[#0066FF]/5'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="font-bold text-slate-900">{tpl.label}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{tpl.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-800 mb-2">Field yang Ditampilkan</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {ALL_DOC_FIELDS.map((f) => (
                <label key={f.key} className="flex items-center gap-2 p-2 rounded-md border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedFields.includes(f.key)}
                    onChange={() => toggleField(f.key)}
                  />
                  <span>{f.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Tanggal Dokumen</label>
            <input type="date" value={docDate} onChange={(e) => setDocDate(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300" />
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={handleGenerateExcel} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-300 font-semibold text-slate-700">
              <FileSpreadsheet className="w-4 h-4" /> Export Excel
            </button>
            <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-300 font-semibold text-slate-700">
              <Printer className="w-4 h-4" /> Print
            </button>
            <button type="button" onClick={handleGeneratePDF} className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] text-white font-bold">
              <FileDown className="w-4 h-4" /> Unduh PDF Resmi
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
