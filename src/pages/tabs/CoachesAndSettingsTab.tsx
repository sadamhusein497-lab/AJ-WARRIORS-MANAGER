import { useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { Copy, Plus, Save, Shield, Trash2, Upload } from 'lucide-react';
import { AthleteAvatar } from '../../components/AthleteAvatar';
import { Modal } from '../../components/Modal';
import { db, handleFirestoreError, OperationType, uploadAcademyFile } from '../../lib/firebase';
import { makeSafeId, toEmailKey } from '../../lib/constants';
import type { ClubSettings, Coach, UserRole } from '../../types';

interface CoachesAndSettingsTabProps {
  mode: 'coach' | 'pengaturan';
  role: UserRole;
  coaches: Coach[];
  settings: ClubSettings;
  registrationLink: string;
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function CoachesAndSettingsTab({
  mode,
  role,
  coaches,
  settings,
  registrationLink,
  onRefresh,
  onToast,
}: CoachesAndSettingsTabProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCoach, setEditingCoach] = useState<Coach | null>(null);
  const [saving, setSaving] = useState(false);

  const [cForm, setCForm] = useState({
    nama: '',
    email: '',
    username: '',
    noWhatsApp: '',
    alamat: '',
    fotoUrl: '',
    status: 'Aktif' as 'Aktif' | 'Nonaktif',
    role: 'coach' as 'coach' | 'admin',
  });

  const [sForm, setSForm] = useState<ClubSettings>(settings);

  const openAddCoach = () => {
    setEditingCoach(null);
    setCForm({
      nama: '',
      email: '',
      username: '',
      noWhatsApp: '',
      alamat: '',
      fotoUrl: '',
      status: 'Aktif',
      role: 'coach',
    });
    setModalOpen(true);
  };

  const openEditCoach = (c: Coach) => {
    setEditingCoach(c);
    setCForm({
      nama: c.nama,
      email: c.email,
      username: c.username || '',
      noWhatsApp: c.noWhatsApp || '',
      alamat: c.alamat || '',
      fotoUrl: c.fotoUrl || '',
      status: c.status,
      role: c.role,
    });
    setModalOpen(true);
  };

  const handleSaveCoach = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cForm.nama.trim() || !cForm.email.trim()) {
      onToast('error', 'Nama lengkap dan email Google wajib diisi.');
      return;
    }
    setSaving(true);
    try {
      const coachId = editingCoach?.id || makeSafeId('coach');
      const normalizedEmail = cForm.email.trim().toLowerCase();
      const key = toEmailKey(normalizedEmail);
      const batch = writeBatch(db);

      batch.set(doc(db, 'coaches', coachId), {
        nama: cForm.nama.trim(),
        email: normalizedEmail,
        username: cForm.username.trim(),
        noWhatsApp: cForm.noWhatsApp.trim(),
        alamat: cForm.alamat.trim(),
        fotoUrl: cForm.fotoUrl,
        status: cForm.status,
        role: cForm.role,
        updatedAt: serverTimestamp(),
        ...(editingCoach ? {} : { createdAt: serverTimestamp() }),
      });

      // Sync Google Auth role lookup (never stores plaintext password)
      batch.set(doc(db, 'staff_roles', key), {
        email: normalizedEmail,
        nama: cForm.nama.trim(),
        role: cForm.role,
        status: cForm.status,
        coachId,
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      onToast('success', 'Data pelatih & hak akses Google berhasil disimpan.');
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'coaches');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCoach = async (c: Coach) => {
    try {
      await deleteDoc(doc(db, 'coaches', c.id));
      await deleteDoc(doc(db, 'staff_roles', toEmailKey(c.email)));
      onToast('info', `Akun pelatih ${c.nama} dihapus.`);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `coaches/${c.id}`);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await setDoc(doc(db, 'settings', 'club_config'), {
        ...sForm,
        minJerseyNumber: Number(sForm.minJerseyNumber),
        maxJerseyNumber: Number(sForm.maxJerseyNumber),
        minBirthYearGap: Number(sForm.minBirthYearGap),
        updatedAt: serverTimestamp(),
      });
      onToast('success', 'Pengaturan AJ WARRIOS berhasil disimpan.');
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/club_config');
    } finally {
      setSaving(false);
    }
  };

  if (mode === 'coach') {
    return (
      <div className="space-y-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl font-bold text-slate-900">Manajemen Coach / Pelatih</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Pelatih login aman menggunakan akun Google yang didaftarkan (tanpa menyimpan password teks biasa).
            </p>
          </div>
          {role === 'admin' && (
            <button type="button" onClick={openAddCoach} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] text-white text-xs font-semibold">
              <Plus className="w-4 h-4" /> Tambah Coach
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {coaches.length === 0 ? (
            <div className="md:col-span-2 lg:col-span-3 bg-white border border-dashed border-slate-300 rounded-xl p-12 text-center">
              <Shield className="w-8 h-8 text-slate-400 mx-auto mb-3" />
              <p className="text-sm font-semibold text-slate-700">Belum ada data coach terdaftar.</p>
            </div>
          ) : (
            coaches.map((c) => (
              <div key={c.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center gap-3">
                  <AthleteAvatar src={c.fotoUrl} name={c.nama} size="md" />
                  <div className="min-w-0 flex-1">
                    <h2 className="font-display text-base font-bold text-slate-900 truncate">{c.nama}</h2>
                    <div className="text-xs text-slate-500 truncate">{c.email}</div>
                  </div>
                </div>
                <div className="text-xs text-slate-600 space-y-1">
                  <div>WhatsApp: <span className="font-mono">{c.noWhatsApp || '-'}</span></div>
                  <div>Peran: <span className="font-semibold capitalize">{c.role}</span> · Status: <span className={c.status === 'Aktif' ? 'text-emerald-700 font-semibold' : 'text-red-600 font-semibold'}>{c.status}</span></div>
                </div>
                {role === 'admin' && (
                  <div className="flex justify-end gap-3 pt-3 border-t border-slate-100 text-xs">
                    <button type="button" onClick={() => openEditCoach(c)} className="font-semibold text-[#0066FF] hover:underline">Edit</button>
                    <button type="button" onClick={() => handleDeleteCoach(c)} className="inline-flex items-center gap-1 font-semibold text-red-600 hover:underline">
                      <Trash2 className="w-3 h-3" /> Hapus
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingCoach ? 'Edit Data Coach' : 'Tambah Coach Baru'} maxWidth="lg">
          <form onSubmit={handleSaveCoach} className="space-y-3.5 text-xs">
            <div className="flex items-center gap-3 pb-2 border-b border-slate-100">
              <AthleteAvatar src={cForm.fotoUrl} name={cForm.nama || 'C'} size="lg" />
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 font-semibold cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Upload Foto
                <input
                  type="file"
                  accept="image/jpeg,image/png"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const res = await uploadAcademyFile(file, 'coaches', true);
                    setCForm((prev) => ({ ...prev, fotoUrl: res.url }));
                  }}
                />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nama Lengkap *</label>
                <input required value={cForm.nama} onChange={(e) => setCForm({ ...cForm, nama: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Email Google *</label>
                <input required type="email" value={cForm.email} onChange={(e) => setCForm({ ...cForm, email: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Username</label>
                <input value={cForm.username} onChange={(e) => setCForm({ ...cForm, username: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nomor WhatsApp</label>
                <input value={cForm.noWhatsApp} onChange={(e) => setCForm({ ...cForm, noWhatsApp: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Hak Akses</label>
                <select value={cForm.role} onChange={(e) => setCForm({ ...cForm, role: e.target.value as 'coach' | 'admin' })} className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white">
                  <option value="coach">Coach</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Status Akun</label>
                <select value={cForm.status} onChange={(e) => setCForm({ ...cForm, status: e.target.value as 'Aktif' | 'Nonaktif' })} className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white">
                  <option value="Aktif">Aktif</option>
                  <option value="Nonaktif">Nonaktif</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Alamat</label>
                <textarea rows={2} value={cForm.alamat} onChange={(e) => setCForm({ ...cForm, alamat: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 font-semibold">Batal</button>
              <button type="submit" disabled={saving} className="px-5 py-2 rounded-lg bg-[#0066FF] text-white font-semibold">
                {saving ? 'Menyimpan...' : 'Simpan Coach'}
              </button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h1 className="font-display text-xl font-bold text-slate-900">Pengaturan Akademi &amp; Link Pendaftaran</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Atur identitas klub, status pendaftaran online, aturan nomor punggung, dan penanda tangan dokumen resmi.
        </p>
      </div>

      <form onSubmit={handleSaveSettings} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 text-xs">
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
          <div>
            <div className="font-bold text-slate-800 mb-1">Link Pendaftaran Utama (WhatsApp)</div>
            <div className="flex items-center gap-2">
              <input readOnly value={registrationLink} className="flex-1 px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-slate-700" />
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(registrationLink).catch(() => {});
                  onToast('success', 'Link disalin!');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0A0D12] text-white font-semibold"
              >
                <Copy className="w-3.5 h-3.5" /> Salin
              </button>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              URL Publik Aplikasi (Hasil Publish / Domain Resmi)
            </label>
            <input
              type="url"
              value={sForm.publicAppUrl || ''}
              onChange={(e) => setSForm({ ...sForm, publicAppUrl: e.target.value })}
              placeholder="https://ais-pre-..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-slate-700"
            />
            <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
              Jangan gunakan URL berawalan <code className="font-mono text-slate-700">ais-dev-</code> karena khusus pratinjau admin dan akan menampilkan error 403 di WhatsApp. Gunakan URL hasil <strong>Publish</strong> (atau domain resmi Anda).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block font-semibold text-slate-700 mb-1">Nama Klub</label>
            <input value={sForm.clubName} onChange={(e) => setSForm({ ...sForm, clubName: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-semibold text-slate-700 mb-1">Tagline</label>
            <input value={sForm.tagline} onChange={(e) => setSForm({ ...sForm, tagline: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Rentang Nomor Punggung Minimum</label>
            <input type="number" min={0} max={99} value={sForm.minJerseyNumber} onChange={(e) => setSForm({ ...sForm, minJerseyNumber: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono" />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Rentang Nomor Punggung Maksimum</label>
            <input type="number" min={1} max={999} value={sForm.maxJerseyNumber} onChange={(e) => setSForm({ ...sForm, maxJerseyNumber: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono" />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Selisih Minimal Tahun Lahir (Konflik Nomor)</label>
            <input type="number" min={1} max={10} value={sForm.minBirthYearGap} onChange={(e) => setSForm({ ...sForm, minBirthYearGap: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono" />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Nomor WhatsApp Admin</label>
            <input value={sForm.adminWhatsApp} onChange={(e) => setSForm({ ...sForm, adminWhatsApp: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono" />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-semibold text-slate-700 mb-1">Lokasi Latihan Utama</label>
            <input value={sForm.defaultLocation} onChange={(e) => setSForm({ ...sForm, defaultLocation: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Kota Tanda Tangan Dokumen</label>
            <input value={sForm.signCity} onChange={(e) => setSForm({ ...sForm, signCity: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Nama Penanda Tangan</label>
            <input value={sForm.signOfficialName} onChange={(e) => setSForm({ ...sForm, signOfficialName: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-semibold text-slate-700 mb-1">Jabatan Penanda Tangan</label>
            <input value={sForm.signOfficialTitle} onChange={(e) => setSForm({ ...sForm, signOfficialTitle: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
          </div>
          <label className="sm:col-span-2 flex items-center gap-2.5 pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={sForm.registrationOpen}
              onChange={(e) => setSForm({ ...sForm, registrationOpen: e.target.checked })}
            />
            <span className="font-semibold text-slate-800">Buka Formulir Pendaftaran Atlet Online</span>
          </label>
        </div>

        <div className="flex justify-end pt-3 border-t border-slate-200">
          <button type="submit" disabled={saving} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] text-white font-semibold">
            <Save className="w-4 h-4" />
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </div>
      </form>
    </div>
  );
}
