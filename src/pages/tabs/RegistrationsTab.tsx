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
import {
  CheckCircle2,
  Copy,
  Eye,
  FileDown,
  Search,
  Share2,
  XCircle,
  AlertTriangle,
  Loader2,
} from 'lucide-react';
import { AthleteAvatar } from '../../components/AthleteAvatar';
import { Modal } from '../../components/Modal';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { formatTanggalID, makeSafeId } from '../../lib/constants';
import type { AthleteDoc, Registration, RegistrationStatus } from '../../types';

interface RegistrationsTabProps {
  registrations: Registration[];
  registrationLink: string;
  actorName: string;
  actorEmail: string;
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function RegistrationsTab({
  registrations,
  registrationLink,
  actorName,
  actorEmail,
  onRefresh,
  onToast,
}: RegistrationsTabProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [selected, setSelected] = useState<Registration | null>(null);
  const [docs, setDocs] = useState<AthleteDoc[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [adminNote, setAdminNote] = useState('');
  const [processing, setProcessing] = useState(false);

  const filtered = useMemo(() => {
    return registrations.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          r.namaLengkap.toLowerCase().includes(q) ||
          r.registrationNumber.toLowerCase().includes(q) ||
          r.namaSekolah.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [registrations, search, statusFilter]);

  const openDetail = async (reg: Registration) => {
    setSelected(reg);
    setAdminNote(reg.catatanAdmin || '');
    setDocs([]);
    setLoadingDocs(true);
    try {
      const q = query(collection(db, 'athlete_docs'), where('regId', '==', reg.id));
      const snap = await getDocs(q);
      setDocs(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AthleteDoc, 'id'>) })));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'athlete_docs');
    } finally {
      setLoadingDocs(false);
    }
  };

  const handleAcceptAndPromote = async (reg: Registration) => {
    if (reg.athleteId) {
      onToast('info', 'Pendaftar ini sudah masuk ke database atlet utama.');
      return;
    }
    setProcessing(true);
    try {
      const athleteId = makeSafeId('ath');
      const batch = writeBatch(db);

      // 1. Create verified athlete record
      const athleteData: Record<string, unknown> = {
        registrationId: reg.id,
        registrationNumber: reg.registrationNumber,
        namaLengkap: reg.namaLengkap,
        namaPanggilan: reg.namaPanggilan,
        jenisKelamin: reg.jenisKelamin,
        tempatLahir: reg.tempatLahir,
        tanggalLahir: reg.tanggalLahir,
        tahunLahir: reg.tahunLahir,
        nisn: reg.nisn || '',
        namaSekolah: reg.namaSekolah,
        kelas: reg.kelas,
        alamatLengkap: reg.alamatLengkap,
        namaAyah: reg.namaAyah,
        namaIbu: reg.namaIbu,
        namaWali: reg.namaWali || '',
        noWhatsAppOrtu: reg.noWhatsAppOrtu,
        noWhatsAppAlt: reg.noWhatsAppAlt || '',
        fotoUrl: reg.fotoUrl || '',
        statusAtlet: 'Aktif',
        allowMultiDay: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (reg.wantsJersey && reg.nomorPunggung) {
        athleteData.nomorPunggung = reg.nomorPunggung;
        athleteData.namaPunggung = reg.namaPunggung || '';
        athleteData.kategoriUkuranJersey = reg.kategoriUkuranJersey || '';
        athleteData.ukuranJersey = reg.ukuranJersey || '';
        athleteData.jenisJersey = reg.jenisJersey || '';
      }

      batch.set(doc(db, 'athletes', athleteId), athleteData);

      // 2. Update registration status & link athleteId
      batch.update(doc(db, 'registrations', reg.id), {
        status: 'Atlet Aktif',
        athleteId,
        catatanAdmin: adminNote.trim(),
        updatedAt: serverTimestamp(),
      });

      // 3. Link uploaded documents to athleteId
      for (const d of docs) {
        batch.update(doc(db, 'athlete_docs', d.id), {
          athleteId,
        });
      }

      // 4. Confirm jersey number registry if present
      if (reg.wantsJersey && reg.nomorPunggung) {
        const regSnap = await getDocs(
          query(collection(db, 'number_registry'), where('refId', '==', reg.id)),
        );
        regSnap.docs.forEach((entryDoc) => {
          batch.update(doc(db, 'number_registry', entryDoc.id), {
            status: 'confirmed',
            refId: athleteId,
            refType: 'athlete',
            updatedAt: serverTimestamp(),
          });
        });

        const ordSnap = await getDocs(
          query(collection(db, 'jersey_orders'), where('regId', '==', reg.id)),
        );
        ordSnap.docs.forEach((ordDoc) => {
          batch.update(doc(db, 'jersey_orders', ordDoc.id), {
            athleteId,
            statusPesanan: 'Menunggu Konfirmasi',
            updatedAt: serverTimestamp(),
          });
        });
      }

      // 5. Audit history
      batch.set(doc(db, 'athlete_history', makeSafeId('hist')), {
        athleteId,
        athleteName: reg.namaLengkap,
        changeType: 'verifikasi',
        description: `Pendaftaran ${reg.registrationNumber} diverifikasi dan diaktifkan sebagai atlet AJ WARRIOS.`,
        actorName,
        actorEmail,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      onToast('success', `${reg.namaLengkap} resmi diterima & masuk database atlet!`);
      setSelected(null);
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal memverifikasi pendaftaran.');
    } finally {
      setProcessing(false);
    }
  };

  const handleUpdateStatus = async (reg: Registration, nextStatus: RegistrationStatus) => {
    setProcessing(true);
    try {
      await updateDoc(doc(db, 'registrations', reg.id), {
        status: nextStatus,
        catatanAdmin: adminNote.trim(),
        updatedAt: serverTimestamp(),
      });

      // If rejected, release any locked jersey number
      if (nextStatus === 'Ditolak' && reg.wantsJersey) {
        const regSnap = await getDocs(
          query(collection(db, 'number_registry'), where('refId', '==', reg.id)),
        );
        const batch = writeBatch(db);
        regSnap.docs.forEach((d) => {
          batch.update(doc(db, 'number_registry', d.id), {
            status: 'cancelled',
            updatedAt: serverTimestamp(),
          });
        });
        await batch.commit();
      }

      onToast('success', `Status pendaftaran diubah menjadi ${nextStatus}.`);
      setSelected(null);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `registrations/${reg.id}`);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">Verifikasi Pendaftaran Online</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Tinjau data calon atlet, periksa dokumen rapor/akta/KK, lalu aktifkan ke database utama.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(registrationLink).catch(() => {});
              onToast('success', 'Link pendaftaran berhasil disalin.');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <Copy className="w-3.5 h-3.5" />
            Salin Link Form
          </button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(
              `Link Pendaftaran Atlet AJ WARRIOS:\n${registrationLink}`,
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] text-white text-xs font-semibold"
          >
            <Share2 className="w-3.5 h-3.5" />
            Kirim via WhatsApp
          </a>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, nomor registrasi, atau sekolah..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:border-[#0066FF]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:border-[#0066FF]"
        >
          <option value="ALL">Semua Status</option>
          <option value="Menunggu Verifikasi">Menunggu Verifikasi</option>
          <option value="Perlu Perbaikan Data">Perlu Perbaikan Data</option>
          <option value="Diterima">Diterima</option>
          <option value="Atlet Aktif">Atlet Aktif</option>
          <option value="Ditolak">Ditolak</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">No. Registrasi</th>
                <th className="py-3 px-4">Calon Atlet</th>
                <th className="py-3 px-4">Thn Lahir</th>
                <th className="py-3 px-4">Sekolah</th>
                <th className="py-3 px-4">Jersey</th>
                <th className="py-3 px-4">Dokumen</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-sm text-slate-400">
                    Belum ada data pendaftaran yang cocok.
                  </td>
                </tr>
              ) : (
                filtered.map((reg) => (
                  <tr key={reg.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0066FF] tabular-nums whitespace-nowrap">
                      {reg.registrationNumber}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <AthleteAvatar src={reg.fotoUrl} name={reg.namaLengkap} size="sm" />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">{reg.namaLengkap}</div>
                          <div className="text-xs text-slate-500">{reg.noWhatsAppOrtu}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums">{reg.tahunLahir}</td>
                    <td className="py-3 px-4 text-xs text-slate-700">{reg.namaSekolah} · {reg.kelas}</td>
                    <td className="py-3 px-4 text-xs">
                      {reg.wantsJersey ? (
                        <span className="font-mono font-semibold text-slate-800">
                          #{reg.nomorPunggung} · {reg.ukuranJersey}
                        </span>
                      ) : (
                        <span className="text-slate-400">Tidak pesan</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {[reg.hasRapor ? 'Rapor' : null, reg.hasAkta ? 'Akta' : null, reg.hasKK ? 'KK' : null]
                        .filter(Boolean)
                        .join(' · ') || 'Belum ada'}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                      <span
                        className={
                          reg.status === 'Atlet Aktif' || reg.status === 'Diterima'
                            ? 'text-emerald-700'
                            : reg.status === 'Ditolak'
                              ? 'text-red-600'
                              : reg.status === 'Perlu Perbaikan Data'
                                ? 'text-amber-700'
                                : 'text-[#0066FF]'
                        }
                      >
                        {reg.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openDetail(reg)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:border-[#0066FF] hover:text-[#0066FF] text-xs font-semibold text-slate-700 transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Periksa
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Verification Modal */}
      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Verifikasi: ${selected.namaLengkap}` : ''}
        subtitle={selected ? `${selected.registrationNumber} · Status: ${selected.status}` : ''}
        maxWidth="3xl"
      >
        {selected && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row gap-5">
              <AthleteAvatar src={selected.fotoUrl} name={selected.namaLengkap} size="xl" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs flex-1">
                <InfoRow label="Nama Panggilan" value={selected.namaPanggilan} />
                <InfoRow label="Jenis Kelamin" value={selected.jenisKelamin} />
                <InfoRow
                  label="TTL"
                  value={`${selected.tempatLahir}, ${formatTanggalID(selected.tanggalLahir)} (${selected.tahunLahir})`}
                />
                <InfoRow label="NISN" value={selected.nisn || '-'} />
                <InfoRow label="Sekolah / Kelas" value={`${selected.namaSekolah} · ${selected.kelas}`} />
                <InfoRow label="WhatsApp Ortu" value={selected.noWhatsAppOrtu} />
                <InfoRow label="Ayah / Ibu" value={`${selected.namaAyah} / ${selected.namaIbu}`} />
                <InfoRow label="Wali" value={selected.namaWali || '-'} />
                <div className="sm:col-span-2">
                  <InfoRow label="Alamat" value={selected.alamatLengkap} />
                </div>
              </div>
            </div>

            {selected.wantsJersey && (
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 text-xs grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <div className="text-slate-500">Nama Punggung</div>
                  <div className="font-bold text-slate-900 mt-0.5">{selected.namaPunggung || '-'}</div>
                </div>
                <div>
                  <div className="text-slate-500">Nomor Punggung</div>
                  <div className="font-mono font-bold text-[#0066FF] mt-0.5">#{selected.nomorPunggung}</div>
                </div>
                <div>
                  <div className="text-slate-500">Ukuran</div>
                  <div className="font-bold text-slate-900 mt-0.5">
                    {selected.kategoriUkuranJersey} · {selected.ukuranJersey}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Pilihan Jersey</div>
                  <div className="font-bold text-slate-900 mt-0.5">{selected.jenisJersey}</div>
                </div>
              </div>
            )}

            {/* Private Documents */}
            <div>
              <h3 className="text-xs font-bold text-slate-800 mb-2.5">Dokumen Identitas (Privat)</h3>
              {loadingDocs ? (
                <div className="text-xs text-slate-500 flex items-center gap-2 py-4">
                  <Loader2 className="w-4 h-4 animate-spin" /> Memuat dokumen...
                </div>
              ) : docs.length === 0 ? (
                <div className="text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg p-4">
                  Tidak ada dokumen yang tersimpan.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {docs.map((d) => (
                    <div key={d.id} className="border border-slate-200 rounded-lg p-3 bg-white">
                      <div className="text-xs font-semibold uppercase text-slate-700 mb-2">
                        {d.docType === 'rapor' ? 'Rapor Siswa' : d.docType === 'akta' ? 'Akta Kelahiran' : 'Kartu Keluarga'}
                      </div>
                      {d.mimeType.startsWith('image/') && (
                        <img
                          src={d.fileUrl}
                          alt={d.fileName}
                          className="w-full h-28 object-cover rounded border border-slate-100 mb-2"
                        />
                      )}
                      <div className="text-[11px] text-slate-500 truncate mb-2">{d.fileName}</div>
                      <a
                        href={d.fileUrl}
                        download={d.fileName}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0066FF] hover:underline"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                        Unduh / Lihat
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Catatan Administrator
              </label>
              <textarea
                rows={2}
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                placeholder="Tambahkan catatan verifikasi atau keterangan perbaikan data..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-[#0066FF]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                disabled={processing}
                onClick={() => handleUpdateStatus(selected, 'Ditolak')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold"
              >
                <XCircle className="w-3.5 h-3.5" />
                Tolak
              </button>
              <button
                type="button"
                disabled={processing}
                onClick={() => handleUpdateStatus(selected, 'Perlu Perbaikan Data')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-amber-300 text-amber-800 hover:bg-amber-50 text-xs font-semibold"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                Perlu Perbaikan
              </button>
              {!selected.athleteId && (
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => handleAcceptAndPromote(selected)}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-60"
                >
                  {processing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  Terima &amp; Aktifkan Atlet
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span className="text-slate-500">{label}: </span>
      <span className="font-semibold text-slate-800">{value}</span>
    </div>
  );
}
