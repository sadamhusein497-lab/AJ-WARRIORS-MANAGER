import { useMemo, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Award, Plus, Trash2, Upload } from 'lucide-react';
import { Modal } from '../../components/Modal';
import { db, handleFirestoreError, OperationType, uploadAcademyFile } from '../../lib/firebase';
import {
  ACHIEVEMENT_TYPES,
  formatTanggalID,
  makeSafeId,
  TOURNAMENT_LEVELS,
} from '../../lib/constants';
import type { Achievement, Athlete, Tournament, UserRole } from '../../types';

interface AchievementsTabProps {
  role: UserRole;
  achievements: Achievement[];
  tournaments: Tournament[];
  athletes: Athlete[];
  actorName: string;
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function AchievementsTab({
  role,
  achievements,
  tournaments,
  athletes,
  actorName,
  onRefresh,
  onToast,
}: AchievementsTabProps) {
  const [addOpen, setAddOpen] = useState(false);
  const [filterType, setFilterType] = useState('ALL');
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    tournamentId: '',
    namaTurnamen: '',
    targetType: 'Tim' as 'Tim' | 'Individu',
    athleteId: '',
    namaTarget: 'AJ WARRIOS FUTSAL ACADEMY',
    tanggal: new Date().toISOString().slice(0, 10),
    tingkatKompetisi: TOURNAMENT_LEVELS[1] as string,
    jenisPrestasi: ACHIEVEMENT_TYPES[0],
    keterangan: '',
    buktiUrl: '',
  });

  const filtered = useMemo(() => {
    return achievements.filter((a) => (filterType === 'ALL' ? true : a.targetType === filterType));
  }, [achievements, filterType]);

  const handleUploadProof = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await uploadAcademyFile(file, 'achievements', true);
      setForm((prev) => ({ ...prev, buktiUrl: res.url }));
      onToast('success', 'Foto/sertifikat berhasil diunggah.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal mengunggah bukti.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const id = makeSafeId('ach');
      await setDoc(doc(db, 'achievements', id), {
        tournamentId: form.tournamentId,
        namaTurnamen: form.namaTurnamen.trim(),
        targetType: form.targetType,
        athleteId: form.targetType === 'Individu' ? form.athleteId : '',
        namaTarget: form.namaTarget.trim(),
        tanggal: form.tanggal,
        tingkatKompetisi: form.tingkatKompetisi,
        jenisPrestasi: form.jenisPrestasi,
        keterangan: form.keterangan.trim(),
        buktiUrl: form.buktiUrl,
        createdBy: actorName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      onToast('success', 'Prestasi berhasil dicatat!');
      setAddOpen(false);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'achievements');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">Prestasi Atlet &amp; Klub</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Dokumentasi capaian tim dan individu AJ WARRIOS di setiap kejuaraan.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select value={filterType} onChange={(e) => setFilterType(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs">
            <option value="ALL">Semua (Tim &amp; Individu)</option>
            <option value="Tim">Prestasi Tim</option>
            <option value="Individu">Prestasi Individu</option>
          </select>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" /> Catat Prestasi
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-12 text-center">
          <Award className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-700">Belum ada catatan prestasi.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((a) => (
            <div key={a.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between">
              {a.buktiUrl && (
                <img src={a.buktiUrl} alt={a.namaTurnamen} className="w-full h-40 object-cover bg-slate-100" />
              )}
              <div className="p-5 space-y-2 flex-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-[#0066FF]">{a.jenisPrestasi}</span>
                  <span className="text-slate-500">{a.targetType} · {a.tingkatKompetisi}</span>
                </div>
                <h2 className="font-display text-base font-bold text-slate-900">{a.namaTarget}</h2>
                <p className="text-xs font-medium text-slate-700">{a.namaTurnamen}</p>
                <p className="text-[11px] text-slate-500">{formatTanggalID(a.tanggal)}</p>
                {a.keterangan && <p className="text-xs text-slate-600 pt-1">{a.keterangan}</p>}
              </div>
              {role === 'admin' && (
                <div className="px-5 py-2.5 border-t border-slate-100 flex justify-end">
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteDoc(doc(db, 'achievements', a.id));
                      onToast('info', 'Catatan prestasi dihapus.');
                      await onRefresh();
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 hover:underline"
                  >
                    <Trash2 className="w-3 h-3" /> Hapus
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Catat Prestasi Baru" maxWidth="lg">
        <form onSubmit={handleSave} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Kategori *</label>
              <select
                value={form.targetType}
                onChange={(e) => {
                  const val = e.target.value as 'Tim' | 'Individu';
                  setForm({
                    ...form,
                    targetType: val,
                    namaTarget: val === 'Tim' ? 'AJ WARRIOS FUTSAL ACADEMY' : '',
                  });
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="Tim">Tim</option>
                <option value="Individu">Individu</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Jenis Prestasi *</label>
              <select value={form.jenisPrestasi} onChange={(e) => setForm({ ...form, jenisPrestasi: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white">
                {ACHIEVEMENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          </div>

          {form.targetType === 'Individu' && (
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Pilih Atlet</label>
              <select
                value={form.athleteId}
                onChange={(e) => {
                  const ath = athletes.find((a) => a.id === e.target.value);
                  setForm({ ...form, athleteId: e.target.value, namaTarget: ath?.namaLengkap || '' });
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="">-- Pilih atlet --</option>
                {athletes.map((a) => <option key={a.id} value={a.id}>{a.namaLengkap}</option>)}
              </select>
            </div>
          )}

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Nama Atlet / Tim *</label>
            <input required value={form.namaTarget} onChange={(e) => setForm({ ...form, namaTarget: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Nama Turnamen *</label>
              <input
                required
                list="trn-list"
                value={form.namaTurnamen}
                onChange={(e) => setForm({ ...form, namaTurnamen: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
              <datalist id="trn-list">
                {tournaments.map((t) => <option key={t.id} value={t.namaTurnamen} />)}
              </datalist>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Tingkat Kompetisi *</label>
              <select value={form.tingkatKompetisi} onChange={(e) => setForm({ ...form, tingkatKompetisi: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white">
                {TOURNAMENT_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Tanggal *</label>
              <input required type="date" value={form.tanggal} onChange={(e) => setForm({ ...form, tanggal: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Foto / Sertifikat</label>
              <label className="flex items-center justify-center gap-1.5 w-full px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer font-semibold text-slate-700">
                <Upload className="w-3.5 h-3.5" />
                {form.buktiUrl ? 'Ganti Bukti' : 'Upload Bukti'}
                <input type="file" accept="image/jpeg,image/png" className="hidden" onChange={handleUploadProof} />
              </label>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Keterangan</label>
            <textarea rows={2} value={form.keterangan} onChange={(e) => setForm({ ...form, keterangan: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setAddOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 font-semibold">Batal</button>
            <button type="submit" disabled={saving} className="px-5 py-2 rounded-lg bg-[#0066FF] text-white font-semibold">
              {saving ? 'Menyimpan...' : 'Simpan Prestasi'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
