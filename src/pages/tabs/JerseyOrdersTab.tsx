import { useMemo, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { FileDown, FileSpreadsheet, Plus, Search } from 'lucide-react';
import { Modal } from '../../components/Modal';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { formatTanggalID, JERSEY_SIZES, makeSafeId } from '../../lib/constants';
import { exportJerseyOrdersPDF, exportToExcel } from '../../lib/exportUtils';
import type {
  Athlete,
  ClubSettings,
  JerseyCategory,
  JerseyColorChoice,
  JerseyOrder,
  JerseyOrderStatus,
  UserRole,
} from '../../types';

interface JerseyOrdersTabProps {
  role: UserRole;
  orders: JerseyOrder[];
  athletes: Athlete[];
  settings: ClubSettings;
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

const ORDER_STATUSES: JerseyOrderStatus[] = [
  'Pesanan Baru',
  'Menunggu Konfirmasi',
  'Diproses',
  'Selesai',
  'Dibatalkan',
];

export function JerseyOrdersTab({
  role,
  orders,
  athletes,
  settings,
  onRefresh,
  onToast,
}: JerseyOrdersTabProps) {
  const [search, setSearch] = useState('');
  const [colorFilter, setColorFilter] = useState('ALL');
  const [catFilter, setCatFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [addOpen, setAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    athleteId: '',
    namaAtlet: '',
    namaPunggung: '',
    nomorPunggung: '',
    tahunLahir: String(new Date().getFullYear() - 10),
    kategoriUkuran: 'Kids' as JerseyCategory,
    ukuran: 'Kids 20',
    warnaChoice: 'Biru Hitam' as JerseyColorChoice,
  });

  const filtered = useMemo(() => {
    return orders.filter((o) => {
      if (colorFilter !== 'ALL' && o.warnaJersey !== colorFilter) return false;
      if (catFilter !== 'ALL' && o.kategoriUkuran !== catFilter) return false;
      if (statusFilter !== 'ALL' && o.statusPesanan !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          o.namaAtlet.toLowerCase().includes(q) ||
          o.namaPunggung.toLowerCase().includes(q) ||
          String(o.nomorPunggung).includes(q)
        );
      }
      return true;
    });
  }, [orders, colorFilter, catFilter, statusFilter, search]);

  // Production recap (exclude Dibatalkan)
  const recap = useMemo(() => {
    const active = orders.filter((o) => o.statusPesanan !== 'Dibatalkan');
    const totalSet = active.reduce((sum, o) => sum + o.jumlah, 0);
    const byColor: Record<string, number> = {};
    const byCategory: Record<string, number> = {};
    const bySize: Record<string, number> = {};
    active.forEach((o) => {
      byColor[o.warnaJersey] = (byColor[o.warnaJersey] || 0) + o.jumlah;
      byCategory[o.kategoriUkuran] = (byCategory[o.kategoriUkuran] || 0) + o.jumlah;
      const key = `${o.kategoriUkuran} · ${o.ukuran}`;
      bySize[key] = (bySize[key] || 0) + o.jumlah;
    });
    return { totalSet, byColor, byCategory, bySize };
  }, [orders]);

  const handleStatusChange = async (order: JerseyOrder, nextStatus: JerseyOrderStatus) => {
    try {
      await updateDoc(doc(db, 'jersey_orders', order.id), {
        statusPesanan: nextStatus,
        updatedAt: serverTimestamp(),
      });

      // If cancelled, check if registry entry should be released
      if (nextStatus === 'Dibatalkan' && (order.regId || order.athleteId)) {
        const refId = order.athleteId || order.regId!;
        const otherActive = orders.some(
          (o) =>
            o.id !== order.id &&
            o.statusPesanan !== 'Dibatalkan' &&
            (o.athleteId === refId || o.regId === refId) &&
            o.nomorPunggung === order.nomorPunggung,
        );
        if (!otherActive) {
          const snap = await getDocs(
            query(collection(db, 'number_registry'), where('refId', '==', refId)),
          );
          const batch = writeBatch(db);
          snap.docs.forEach((d) => {
            if (d.data().nomorPunggung === order.nomorPunggung) {
              batch.update(doc(db, 'number_registry', d.id), {
                status: 'cancelled',
                updatedAt: serverTimestamp(),
              });
            }
          });
          await batch.commit();
        }
      }

      onToast('success', `Status pesanan diubah menjadi ${nextStatus}.`);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `jersey_orders/${order.id}`);
    }
  };

  const handleAddOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.namaAtlet.trim() || !form.namaPunggung.trim() || !form.nomorPunggung) {
      onToast('error', 'Lengkapi nama atlet, nama punggung, dan nomor punggung.');
      return;
    }
    setSaving(true);
    try {
      const colors: ('Biru Hitam' | 'Putih Hijau')[] =
        form.warnaChoice === 'Kedua-duanya' ? ['Biru Hitam', 'Putih Hijau'] : [form.warnaChoice];
      const orderGroupId = makeSafeId('ordgrp');
      const todayIso = new Date().toISOString().slice(0, 10);
      const batch = writeBatch(db);

      colors.forEach((c, idx) => {
        const ordId = makeSafeId(`ord_${idx}`);
        batch.set(doc(db, 'jersey_orders', ordId), {
          orderGroupId,
          athleteId: form.athleteId || '',
          namaAtlet: form.namaAtlet.trim(),
          namaPunggung: form.namaPunggung.trim().toUpperCase(),
          nomorPunggung: Number(form.nomorPunggung),
          tahunLahir: Number(form.tahunLahir),
          kategoriUkuran: form.kategoriUkuran,
          ukuran: form.ukuran,
          warnaJersey: c,
          jumlah: 1,
          tanggalPemesanan: todayIso,
          statusPesanan: 'Pesanan Baru',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      await batch.commit();
      onToast('success', `Pesanan jersey (${colors.length} set) berhasil ditambahkan.`);
      setAddOpen(false);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'jersey_orders');
    } finally {
      setSaving(false);
    }
  };

  const handleExportExcel = () => {
    exportToExcel(
      filtered.map((o, idx) => ({
        No: idx + 1,
        Nama_Atlet: o.namaAtlet,
        Nama_Punggung: o.namaPunggung,
        Nomor_Punggung: o.nomorPunggung,
        Tahun_Lahir: o.tahunLahir,
        Kategori: o.kategoriUkuran,
        Ukuran: o.ukuran,
        Warna_Jersey: o.warnaJersey,
        Jumlah: o.jumlah,
        Tanggal_Pemesanan: o.tanggalPemesanan,
        Status: o.statusPesanan,
      })),
      'Rekap Jersey',
      `AJ_WARRIOS_Rekap_Jersey_${new Date().toISOString().slice(0, 10)}`,
    );
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">Rekap Pemesanan Jersey</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Pesanan &ldquo;Kedua-duanya&rdquo; otomatis dipisah menjadi 2 item produksi agar mudah dihitung.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={handleExportExcel} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700">
            <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
          </button>
          <button type="button" onClick={() => exportJerseyOrdersPDF(filtered, settings)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700">
            <FileDown className="w-3.5 h-3.5" /> PDF
          </button>
          {role === 'admin' && (
            <button type="button" onClick={() => setAddOpen(true)} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] text-white text-xs font-semibold">
              <Plus className="w-3.5 h-3.5" /> Tambah Pesanan
            </button>
          )}
        </div>
      </div>

      {/* Automatic Production Recap */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Set Aktif</div>
          <div className="font-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">{recap.totalSet}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Biru Hitam / Putih Hijau</div>
          <div className="font-mono text-lg font-bold text-[#0066FF] mt-1 tabular-nums">
            {recap.byColor['Biru Hitam'] || 0} / {recap.byColor['Putih Hijau'] || 0}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Kids / Dewasa</div>
          <div className="font-mono text-lg font-bold text-slate-900 mt-1 tabular-nums">
            {recap.byCategory['Kids'] || 0} / {recap.byCategory['Dewasa'] || 0}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Rincian Ukuran</div>
          <div className="text-[11px] font-mono text-slate-700 mt-1 leading-relaxed">
            {Object.entries(recap.bySize).length > 0
              ? Object.entries(recap.bySize)
                  .map(([k, v]) => `${k}: ${v}`)
                  .join(' · ')
              : 'Belum ada'}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama / nomor..." className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 bg-white text-xs" />
        </div>
        <select value={colorFilter} onChange={(e) => setColorFilter(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs">
          <option value="ALL">Semua Warna</option>
          <option value="Biru Hitam">Biru Hitam</option>
          <option value="Putih Hijau">Putih Hijau</option>
        </select>
        <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs">
          <option value="ALL">Semua Kategori</option>
          <option value="Kids">Kids</option>
          <option value="Dewasa">Dewasa</option>
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs">
          <option value="ALL">Semua Status</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                <th className="py-3 px-3">Atlet</th>
                <th className="py-3 px-3">Nama Punggung</th>
                <th className="py-3 px-3">No.</th>
                <th className="py-3 px-3">Kategori</th>
                <th className="py-3 px-3">Ukuran</th>
                <th className="py-3 px-3">Warna Jersey</th>
                <th className="py-3 px-3">Qty</th>
                <th className="py-3 px-3">Tgl Pesan</th>
                <th className="py-3 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-sm text-slate-400">
                    Belum ada pesanan jersey.
                  </td>
                </tr>
              ) : (
                filtered.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-3 font-semibold text-slate-900">{o.namaAtlet}</td>
                    <td className="py-3 px-3 font-bold uppercase text-slate-800">{o.namaPunggung}</td>
                    <td className="py-3 px-3 font-mono font-bold text-[#0066FF] tabular-nums">#{o.nomorPunggung}</td>
                    <td className="py-3 px-3">{o.kategoriUkuran}</td>
                    <td className="py-3 px-3 font-semibold">{o.ukuran}</td>
                    <td className="py-3 px-3 font-medium">{o.warnaJersey}</td>
                    <td className="py-3 px-3 font-mono tabular-nums">{o.jumlah}</td>
                    <td className="py-3 px-3 tabular-nums whitespace-nowrap">{formatTanggalID(o.tanggalPemesanan)}</td>
                    <td className="py-3 px-3">
                      {role === 'admin' ? (
                        <select
                          value={o.statusPesanan}
                          onChange={(e) => handleStatusChange(o, e.target.value as JerseyOrderStatus)}
                          className="px-2 py-1 rounded border border-slate-200 bg-white text-xs font-semibold"
                        >
                          {ORDER_STATUSES.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      ) : (
                        <span className="font-semibold text-slate-700">{o.statusPesanan}</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Manual Order Modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Tambah Pesanan Jersey" maxWidth="lg">
        <form onSubmit={handleAddOrder} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Pilih Atlet (opsional)</label>
            <select
              value={form.athleteId}
              onChange={(e) => {
                const ath = athletes.find((a) => a.id === e.target.value);
                setForm({
                  ...form,
                  athleteId: e.target.value,
                  namaAtlet: ath?.namaLengkap || form.namaAtlet,
                  namaPunggung: ath?.namaPunggung || form.namaPunggung,
                  nomorPunggung: ath?.nomorPunggung ? String(ath.nomorPunggung) : form.nomorPunggung,
                  tahunLahir: ath ? String(ath.tahunLahir) : form.tahunLahir,
                });
              }}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
            >
              <option value="">-- Input manual / pilih dari database --</option>
              {athletes.map((a) => (
                <option key={a.id} value={a.id}>{a.namaLengkap} ({a.tahunLahir})</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Nama Atlet *</label>
              <input required value={form.namaAtlet} onChange={(e) => setForm({ ...form, namaAtlet: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Tahun Lahir *</label>
              <input required type="number" value={form.tahunLahir} onChange={(e) => setForm({ ...form, tahunLahir: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Nama Punggung *</label>
              <input required value={form.namaPunggung} onChange={(e) => setForm({ ...form, namaPunggung: e.target.value.toUpperCase() })} className="w-full px-3 py-2 rounded-lg border border-slate-300 uppercase" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Nomor Punggung *</label>
              <input required type="number" min={0} max={999} value={form.nomorPunggung} onChange={(e) => setForm({ ...form, nomorPunggung: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Kategori Ukuran *</label>
              <select
                value={form.kategoriUkuran}
                onChange={(e) => {
                  const cat = e.target.value as JerseyCategory;
                  setForm({ ...form, kategoriUkuran: cat, ukuran: JERSEY_SIZES[cat][0] });
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="Kids">Kids</option>
                <option value="Dewasa">Dewasa</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Ukuran *</label>
              <select value={form.ukuran} onChange={(e) => setForm({ ...form, ukuran: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white">
                {JERSEY_SIZES[form.kategoriUkuran].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div className="col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Pilihan Warna Jersey *</label>
              <select value={form.warnaChoice} onChange={(e) => setForm({ ...form, warnaChoice: e.target.value as JerseyColorChoice })} className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white">
                <option value="Biru Hitam">Biru Hitam</option>
                <option value="Putih Hijau">Putih Hijau</option>
                <option value="Kedua-duanya">Kedua-duanya (otomatis 2 item)</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setAddOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 font-semibold">Batal</button>
            <button type="submit" disabled={saving} className="px-5 py-2 rounded-lg bg-[#0066FF] text-white font-semibold">
              {saving ? 'Menyimpan...' : 'Simpan Pesanan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
