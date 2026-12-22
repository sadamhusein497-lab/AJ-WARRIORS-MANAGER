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
  Calendar,
  Clock,
  Edit3,
  MapPin,
  Search,
  Sparkles,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import { AthleteAvatar } from '../../components/AthleteAvatar';
import { Modal } from '../../components/Modal';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { DEFAULT_TRAINING_GROUPS, makeSafeId } from '../../lib/constants';
import type {
  Athlete,
  Coach,
  GroupMembership,
  TrainingDay,
  TrainingGroup,
  UserRole,
} from '../../types';

interface GroupsAndScheduleTabProps {
  mode: 'kelompok' | 'jadwal';
  role: UserRole;
  groups: TrainingGroup[];
  athletes: Athlete[];
  coaches: Coach[];
  memberships: GroupMembership[];
  actorName: string;
  actorEmail: string;
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

const DAYS: TrainingDay[] = ['Selasa', 'Kamis', 'Sabtu'];

export function GroupsAndScheduleTab({
  mode,
  role,
  groups,
  athletes,
  coaches,
  memberships,
  actorName,
  actorEmail,
  onRefresh,
  onToast,
}: GroupsAndScheduleTabProps) {
  const [initializing, setInitializing] = useState(false);
  const [manageGroup, setManageGroup] = useState<TrainingGroup | null>(null);
  const [editGroup, setEditGroup] = useState<TrainingGroup | null>(null);
  const [searchAth, setSearchAth] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const [editForm, setEditForm] = useState({
    jamMulai: '',
    jamSelesai: '',
    lokasi: '',
    coachNama: '',
    kapasitasMaks: 20,
    catatan: '',
  });

  const handleInitDefaultGroups = async () => {
    setInitializing(true);
    try {
      const batch = writeBatch(db);
      DEFAULT_TRAINING_GROUPS.forEach((g) => {
        batch.set(doc(db, 'training_groups', g.id), {
          nama: g.nama,
          hari: g.hari,
          urutan: g.urutan,
          jamMulai: g.jamMulai,
          jamSelesai: g.jamSelesai,
          lokasi: g.lokasi,
          coachId: '',
          coachNama: g.coachNama || 'Belum Ditentukan',
          kapasitasMaks: g.kapasitasMaks,
          catatan: g.catatan || '',
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      onToast('success', '8 kelompok latihan default AJ WARRIOS berhasil dibuat!');
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'training_groups');
    } finally {
      setInitializing(false);
    }
  };

  const openEditModal = (g: TrainingGroup) => {
    setEditGroup(g);
    setEditForm({
      jamMulai: g.jamMulai,
      jamSelesai: g.jamSelesai,
      lokasi: g.lokasi,
      coachNama: g.coachNama || '',
      kapasitasMaks: g.kapasitasMaks,
      catatan: g.catatan || '',
    });
  };

  const handleSaveGroupEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editGroup) return;
    setSaving(true);
    try {
      if (role === 'admin') {
        await updateDoc(doc(db, 'training_groups', editGroup.id), {
          jamMulai: editForm.jamMulai,
          jamSelesai: editForm.jamSelesai,
          lokasi: editForm.lokasi.trim(),
          coachNama: editForm.coachNama.trim() || 'Belum Ditentukan',
          kapasitasMaks: Number(editForm.kapasitasMaks) || 20,
          catatan: editForm.catatan.trim(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'training_groups', editGroup.id), {
          catatan: editForm.catatan.trim(),
          updatedAt: serverTimestamp(),
        });
      }
      onToast('success', `Jadwal ${editGroup.nama} diperbarui.`);
      setEditGroup(null);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `training_groups/${editGroup.id}`);
    } finally {
      setSaving(false);
    }
  };

  const currentMembers = useMemo(
    () => (manageGroup ? memberships.filter((m) => m.groupId === manageGroup.id) : []),
    [manageGroup, memberships],
  );

  const availableAthletes = useMemo(() => {
    if (!manageGroup) return [];
    const memberSet = new Set(currentMembers.map((m) => m.athleteId));
    return athletes.filter((a) => {
      if (a.statusAtlet !== 'Aktif') return false;
      if (memberSet.has(a.id)) return false;
      if (searchAth.trim()) {
        return a.namaLengkap.toLowerCase().includes(searchAth.toLowerCase());
      }
      return true;
    });
  }, [manageGroup, currentMembers, athletes, searchAth]);

  const handleAddMembers = async () => {
    if (!manageGroup || selectedIds.length === 0) return;
    if (currentMembers.length + selectedIds.length > manageGroup.kapasitasMaks) {
      onToast('error', `Melebihi kapasitas maksimal (${manageGroup.kapasitasMaks} atlet).`);
      return;
    }
    setSaving(true);
    try {
      const batch = writeBatch(db);
      selectedIds.forEach((athId) => {
        const ath = athletes.find((a) => a.id === athId);
        if (!ath) return;
        const membershipId = `${manageGroup.id}_${ath.id}`;
        batch.set(doc(db, 'group_memberships', membershipId), {
          groupId: manageGroup.id,
          groupNama: manageGroup.nama,
          hari: manageGroup.hari,
          athleteId: ath.id,
          athleteNama: ath.namaLengkap,
          tahunLahir: ath.tahunLahir,
          nomorPunggung: ath.nomorPunggung || 0,
          fotoUrl: ath.fotoUrl || '',
          addedBy: actorName,
          joinedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'athlete_history', makeSafeId('hist')), {
          athleteId: ath.id,
          athleteName: ath.namaLengkap,
          changeType: 'masuk_kelompok',
          description: `Dimasukkan ke ${manageGroup.nama} (${manageGroup.hari}).`,
          actorName,
          actorEmail,
          createdAt: serverTimestamp(),
        });
      });
      await batch.commit();
      setSelectedIds([]);
      onToast('success', `${selectedIds.length} atlet ditambahkan ke ${manageGroup.nama}.`);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'group_memberships');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveMember = async (mem: GroupMembership) => {
    try {
      await deleteDoc(doc(db, 'group_memberships', mem.id));
      await setDoc(doc(db, 'athlete_history', makeSafeId('hist')), {
        athleteId: mem.athleteId,
        athleteName: mem.athleteNama,
        changeType: 'keluar_kelompok',
        description: `Dikeluarkan dari ${mem.groupNama}.`,
        actorName,
        actorEmail,
        createdAt: serverTimestamp(),
      });
      onToast('success', `${mem.athleteNama} dikeluarkan dari ${mem.groupNama}.`);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `group_memberships/${mem.id}`);
    }
  };

  const handleMoveMember = async (mem: GroupMembership, targetGroupId: string) => {
    const target = groups.find((g) => g.id === targetGroupId);
    if (!target || target.id === mem.groupId) return;
    const existsAlready = memberships.some(
      (m) => m.groupId === targetGroupId && m.athleteId === mem.athleteId,
    );
    if (existsAlready) {
      onToast('error', `${mem.athleteNama} sudah ada di ${target.nama}.`);
      return;
    }
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'group_memberships', mem.id));
      batch.set(doc(db, 'group_memberships', `${target.id}_${mem.athleteId}`), {
        groupId: target.id,
        groupNama: target.nama,
        hari: target.hari,
        athleteId: mem.athleteId,
        athleteNama: mem.athleteNama,
        tahunLahir: mem.tahunLahir,
        nomorPunggung: mem.nomorPunggung || 0,
        fotoUrl: mem.fotoUrl || '',
        addedBy: actorName,
        joinedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'athlete_history', makeSafeId('hist')), {
        athleteId: mem.athleteId,
        athleteName: mem.athleteNama,
        changeType: 'pindah_kelompok',
        description: `Dipindahkan dari ${mem.groupNama} ke ${target.nama}.`,
        actorName,
        actorEmail,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      onToast('success', `${mem.athleteNama} dipindahkan ke ${target.nama}.`);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'group_memberships');
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            {mode === 'kelompok' ? 'Kelompok Latihan (8 Kelompok)' : 'Jadwal Latihan Mingguan'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Selasa (3 kelompok) · Kamis (3 kelompok) · Sabtu (2 kelompok).
          </p>
        </div>

        {role === 'admin' && groups.length === 0 && (
          <button
            type="button"
            disabled={initializing}
            onClick={handleInitDefaultGroups}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] text-white text-xs font-semibold"
          >
            <Sparkles className="w-4 h-4" />
            {initializing ? 'Menyiapkan...' : 'Inisialisasi 8 Kelompok Default'}
          </button>
        )}
      </div>

      {groups.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-12 text-center">
          <Users className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-700">Kelompok latihan belum dibuat.</p>
          <p className="text-xs text-slate-500 mt-1 mb-5">
            {role === 'admin'
              ? 'Klik tombol di atas untuk membuat otomatis 8 kelompok standar AJ WARRIOS.'
              : 'Hubungi administrator untuk menginisialisasi kelompok latihan.'}
          </p>
          {role === 'admin' && (
            <button
              type="button"
              disabled={initializing}
              onClick={handleInitDefaultGroups}
              className="px-5 py-2.5 rounded-lg bg-[#0066FF] text-white text-xs font-semibold"
            >
              Buat 8 Kelompok Default
            </button>
          )}
        </div>
      ) : (
        DAYS.map((day) => {
          const dayGroups = groups
            .filter((g) => g.hari === day)
            .sort((a, b) => a.urutan - b.urutan);
          if (dayGroups.length === 0) return null;

          return (
            <div key={day} className="space-y-3">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#0066FF]" />
                <h2 className="font-display text-lg font-bold text-slate-900">
                  {day} <span className="text-xs font-normal text-slate-500">· {dayGroups.length} Kelompok</span>
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {dayGroups.map((g) => {
                  const mems = memberships.filter((m) => m.groupId === g.id);
                  return (
                    <div key={g.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
                      <div>
                        <div className="flex items-start justify-between gap-2 mb-3">
                          <div>
                            <h3 className="font-display text-base font-bold text-slate-900">{g.nama}</h3>
                            <p className="text-xs text-slate-500 mt-0.5">Coach: {g.coachNama || 'Belum Ditentukan'}</p>
                          </div>
                          <span className="font-mono text-xs font-bold text-[#0066FF] tabular-nums whitespace-nowrap">
                            {mems.length}/{g.kapasitasMaks}
                          </span>
                        </div>

                        <div className="space-y-1.5 text-xs text-slate-600 mb-3">
                          <div className="flex items-center gap-1.5 tabular-nums">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            {g.jamMulai} – {g.jamSelesai} WIB
                          </div>
                          <div className="flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-slate-400" />
                            <span className="truncate">{g.lokasi}</span>
                          </div>
                        </div>

                        {g.catatan && (
                          <p className="text-[11px] text-slate-500 bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                            {g.catatan}
                          </p>
                        )}

                        {mode === 'kelompok' && mems.length > 0 && (
                          <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap gap-1.5">
                            {mems.slice(0, 6).map((m) => (
                              <span key={m.id} className="text-[11px] text-slate-700 bg-slate-100 rounded px-2 py-0.5">
                                {m.athleteNama.split(' ')[0]}
                              </span>
                            ))}
                            {mems.length > 6 && (
                              <span className="text-[11px] text-slate-500 px-1">+{mems.length - 6} lainnya</span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => {
                            setManageGroup(g);
                            setSelectedIds([]);
                            setSearchAth('');
                          }}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#0A0D12] hover:bg-slate-800 text-white text-xs font-semibold"
                        >
                          <Users className="w-3.5 h-3.5" />
                          Kelola Anggota
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(g)}
                          className="inline-flex items-center justify-center gap-1 py-2 px-3 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Atur
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })
      )}

      {/* Manage Group Members Modal */}
      <Modal
        open={Boolean(manageGroup)}
        onClose={() => setManageGroup(null)}
        title={manageGroup ? `Anggota ${manageGroup.nama}` : ''}
        subtitle={
          manageGroup
            ? `${manageGroup.hari} · ${manageGroup.jamMulai}–${manageGroup.jamSelesai} · ${currentMembers.length}/${manageGroup.kapasitasMaks} atlet`
            : ''
        }
        maxWidth="3xl"
      >
        {manageGroup && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
            {/* Current Members */}
            <div>
              <h3 className="font-bold text-slate-800 mb-3">
                Daftar Anggota Saat Ini ({currentMembers.length})
              </h3>
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {currentMembers.length === 0 ? (
                  <p className="text-slate-400 border border-dashed border-slate-200 rounded-lg p-4 text-center">
                    Belum ada atlet di kelompok ini.
                  </p>
                ) : (
                  currentMembers.map((m) => (
                    <div key={m.id} className="border border-slate-200 rounded-lg p-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <AthleteAvatar src={m.fotoUrl} name={m.athleteNama} size="xs" />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">{m.athleteNama}</div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {m.tahunLahir}{m.nomorPunggung ? ` · #${m.nomorPunggung}` : ''}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <select
                          defaultValue=""
                          onChange={(e) => {
                            if (e.target.value) handleMoveMember(m, e.target.value);
                            e.target.value = '';
                          }}
                          className="text-[11px] border border-slate-200 rounded px-1.5 py-1 bg-white"
                        >
                          <option value="">Pindah...</option>
                          {groups
                            .filter((g) => g.id !== manageGroup.id)
                            .map((g) => (
                              <option key={g.id} value={g.id}>{g.nama}</option>
                            ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => handleRemoveMember(m)}
                          title="Keluarkan dari kelompok"
                          className="p-1.5 rounded hover:bg-red-50 text-red-600"
                        >
                          <UserMinus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Add Available Athletes */}
            <div>
              <h3 className="font-bold text-slate-800 mb-3">
                Tambah Atlet (Checkbox Multi-Pilih)
              </h3>
              <div className="relative mb-2.5">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={searchAth}
                  onChange={(e) => setSearchAth(e.target.value)}
                  placeholder="Cari atlet aktif..."
                  className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 text-xs"
                />
              </div>
              <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1 mb-3">
                {availableAthletes.length === 0 ? (
                  <p className="text-slate-400 text-center py-6">Tidak ada atlet tersedia.</p>
                ) : (
                  availableAthletes.map((a) => {
                    const checked = selectedIds.includes(a.id);
                    return (
                      <label
                        key={a.id}
                        className={`flex items-center gap-2.5 p-2 rounded-lg border cursor-pointer transition-colors ${
                          checked ? 'border-[#0066FF] bg-[#0066FF]/5' : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedIds((prev) =>
                              prev.includes(a.id) ? prev.filter((id) => id !== a.id) : [...prev, a.id],
                            )
                          }
                        />
                        <AthleteAvatar src={a.fotoUrl} name={a.namaLengkap} size="xs" />
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-slate-800 truncate">{a.namaLengkap}</div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {a.tahunLahir}{a.nomorPunggung ? ` · #${a.nomorPunggung}` : ''}
                          </div>
                        </div>
                      </label>
                    );
                  })
                )}
              </div>
              <button
                type="button"
                disabled={saving || selectedIds.length === 0}
                onClick={handleAddMembers}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] disabled:opacity-50 text-white font-semibold"
              >
                <UserPlus className="w-4 h-4" />
                Masukkan {selectedIds.length} Atlet Terpilih
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Group Schedule Modal */}
      <Modal
        open={Boolean(editGroup)}
        onClose={() => setEditGroup(null)}
        title={editGroup ? `Pengaturan ${editGroup.nama}` : ''}
        maxWidth="md"
      >
        <form onSubmit={handleSaveGroupEdit} className="space-y-3.5 text-xs">
          {role === 'admin' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Jam Mulai</label>
                  <input type="time" value={editForm.jamMulai} onChange={(e) => setEditForm({ ...editForm, jamMulai: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Jam Selesai</label>
                  <input type="time" value={editForm.jamSelesai} onChange={(e) => setEditForm({ ...editForm, jamSelesai: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Lokasi Latihan</label>
                <input value={editForm.lokasi} onChange={(e) => setEditForm({ ...editForm, lokasi: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Coach Penanggung Jawab</label>
                  <input list="coach-options" value={editForm.coachNama} onChange={(e) => setEditForm({ ...editForm, coachNama: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
                  <datalist id="coach-options">
                    {coaches.map((c) => (
                      <option key={c.id} value={c.nama} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Kapasitas Maksimal</label>
                  <input type="number" min={1} max={100} value={editForm.kapasitasMaks} onChange={(e) => setEditForm({ ...editForm, kapasitasMaks: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono" />
                </div>
              </div>
            </>
          )}
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Catatan Latihan</label>
            <textarea rows={3} value={editForm.catatan} onChange={(e) => setEditForm({ ...editForm, catatan: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button type="button" onClick={() => setEditGroup(null)} className="px-4 py-2 rounded-lg border border-slate-300 font-semibold">Batal</button>
            <button type="submit" disabled={saving} className="px-5 py-2 rounded-lg bg-[#0066FF] text-white font-semibold">
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
