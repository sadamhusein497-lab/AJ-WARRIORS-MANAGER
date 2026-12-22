import { useEffect, useMemo, useState } from 'react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  CheckCheck,
  FileDown,
  FileSpreadsheet,
  Printer,
  Save,
} from 'lucide-react';
import { AthleteAvatar } from '../../components/AthleteAvatar';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { formatTanggalID } from '../../lib/constants';
import { exportAttendancePDF, exportToExcel } from '../../lib/exportUtils';
import type {
  Athlete,
  AttendanceRecord,
  AttendanceStatus,
  ClubSettings,
  GroupMembership,
  TrainingDay,
  TrainingGroup,
} from '../../types';

interface AttendanceTabProps {
  athletes: Athlete[];
  groups: TrainingGroup[];
  memberships: GroupMembership[];
  attendance: AttendanceRecord[];
  settings: ClubSettings;
  actorName: string;
  actorEmail: string;
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

const ATT_STATUSES: AttendanceStatus[] = ['Hadir', 'Izin', 'Sakit', 'Alpa'];

export function AttendanceTab({
  athletes,
  groups,
  memberships,
  attendance,
  settings,
  actorName,
  actorEmail,
  onRefresh,
  onToast,
}: AttendanceTabProps) {
  const [viewMode, setViewMode] = useState<'catat' | 'rekap'>('catat');
  const [tanggal, setTanggal] = useState(() => new Date().toISOString().slice(0, 10));
  const [hari, setHari] = useState<TrainingDay>('Selasa');
  const [groupId, setGroupId] = useState('');
  const [marks, setMarks] = useState<Record<string, { status: AttendanceStatus; note: string }>>({});
  const [saving, setSaving] = useState(false);

  // Recap filters
  const [filterGroup, setFilterGroup] = useState('ALL');
  const [filterMonth, setFilterMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [filterName, setFilterName] = useState('');

  const dayGroups = useMemo(() => groups.filter((g) => g.hari === hari), [groups, hari]);

  useEffect(() => {
    if (dayGroups.length > 0 && !dayGroups.some((g) => g.id === groupId)) {
      setGroupId(dayGroups[0].id);
    }
  }, [dayGroups, groupId]);

  const groupMembers = useMemo(
    () => memberships.filter((m) => m.groupId === groupId),
    [memberships, groupId],
  );

  // Load existing attendance marks for selected date & group
  useEffect(() => {
    const next: Record<string, { status: AttendanceStatus; note: string }> = {};
    groupMembers.forEach((m) => {
      const existing = attendance.find(
        (r) => r.tanggal === tanggal && r.groupId === groupId && r.athleteId === m.athleteId,
      );
      next[m.athleteId] = {
        status: existing?.status || 'Hadir',
        note: existing?.keterangan || '',
      };
    });
    setMarks(next);
  }, [tanggal, groupId, groupMembers, attendance]);

  const handleMarkAllPresent = () => {
    const next: Record<string, { status: AttendanceStatus; note: string }> = {};
    groupMembers.forEach((m) => {
      next[m.athleteId] = { status: 'Hadir', note: marks[m.athleteId]?.note || '' };
    });
    setMarks(next);
    onToast('info', 'Semua anggota ditandai Hadir. Klik Simpan Kehadiran.');
  };

  const handleSaveAttendance = async () => {
    const grp = groups.find((g) => g.id === groupId);
    if (!grp || groupMembers.length === 0) {
      onToast('error', 'Pilih kelompok yang memiliki anggota terlebih dahulu.');
      return;
    }
    setSaving(true);
    try {
      const batch = writeBatch(db);
      const bulan = tanggal.slice(0, 7);
      const tahun = parseInt(tanggal.slice(0, 4), 10);

      groupMembers.forEach((m) => {
        // Deterministic ID guarantees zero duplicate records for same session
        const recordId = `${tanggal}_${groupId}_${m.athleteId}`;
        const entry = marks[m.athleteId] || { status: 'Hadir' as AttendanceStatus, note: '' };
        batch.set(doc(db, 'attendance_records', recordId), {
          athleteId: m.athleteId,
          athleteNama: m.athleteNama,
          tanggal,
          bulan,
          tahun,
          hari,
          groupId: grp.id,
          groupNama: grp.nama,
          status: entry.status,
          coachNama: actorName,
          coachEmail: actorEmail,
          keterangan: entry.note.trim(),
          waktuPencatatan: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      await batch.commit();
      onToast('success', `Kehadiran ${grp.nama} (${formatTanggalID(tanggal)}) berhasil disimpan!`);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'attendance_records');
    } finally {
      setSaving(false);
    }
  };

  const filteredRecap = useMemo(() => {
    return attendance.filter((r) => {
      if (filterGroup !== 'ALL' && r.groupId !== filterGroup) return false;
      if (filterMonth && r.bulan !== filterMonth) return false;
      if (filterName.trim() && !r.athleteNama.toLowerCase().includes(filterName.toLowerCase())) return false;
      return true;
    });
  }, [attendance, filterGroup, filterMonth, filterName]);

  const kpi = useMemo(() => {
    const base = filteredRecap;
    const hadir = base.filter((r) => r.status === 'Hadir').length;
    const izin = base.filter((r) => r.status === 'Izin').length;
    const sakit = base.filter((r) => r.status === 'Sakit').length;
    const alpa = base.filter((r) => r.status === 'Alpa').length;
    const persen = base.length > 0 ? Math.round((hadir / base.length) * 100) : 0;
    return { hadir, izin, sakit, alpa, persen, total: base.length };
  }, [filteredRecap]);

  const chartData = useMemo(() => {
    return groups.map((g) => {
      const recs = attendance.filter((r) => r.groupId === g.id);
      const hadir = recs.filter((r) => r.status === 'Hadir').length;
      return {
        nama: g.nama.replace('Kelompok ', 'K'),
        persen: recs.length > 0 ? Math.round((hadir / recs.length) * 100) : 0,
      };
    });
  }, [groups, attendance]);

  const handleExportExcel = () => {
    exportToExcel(
      filteredRecap.map((r, idx) => ({
        No: idx + 1,
        Tanggal: r.tanggal,
        Hari: r.hari,
        Kelompok: r.groupNama,
        Nama_Atlet: r.athleteNama,
        Status: r.status,
        Coach: r.coachNama,
        Keterangan: r.keterangan || '',
      })),
      'Kehadiran Atlet',
      `AJ_WARRIOS_Kehadiran_${filterMonth || 'Semua'}`,
    );
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">Kehadiran Atlet</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Pencatatan absensi anti-duplikat per tanggal, kelompok, dan atlet.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setViewMode('catat')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              viewMode === 'catat' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Catat Kehadiran
          </button>
          <button
            type="button"
            onClick={() => setViewMode('rekap')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              viewMode === 'rekap' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Rekap &amp; Laporan
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] text-slate-500">Atlet Aktif</div>
          <div className="font-mono text-xl font-bold text-slate-900 mt-1 tabular-nums">
            {athletes.filter((a) => a.statusAtlet === 'Aktif').length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] text-slate-500">Hadir</div>
          <div className="font-mono text-xl font-bold text-emerald-700 mt-1 tabular-nums">{kpi.hadir}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] text-slate-500">Izin</div>
          <div className="font-mono text-xl font-bold text-amber-700 mt-1 tabular-nums">{kpi.izin}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] text-slate-500">Sakit</div>
          <div className="font-mono text-xl font-bold text-blue-700 mt-1 tabular-nums">{kpi.sakit}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] text-slate-500">Alpa</div>
          <div className="font-mono text-xl font-bold text-red-600 mt-1 tabular-nums">{kpi.alpa}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] text-slate-500">Persentase Hadir</div>
          <div className="font-mono text-xl font-bold text-[#0066FF] mt-1 tabular-nums">{kpi.persen}%</div>
        </div>
      </div>

      {viewMode === 'catat' ? (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Latihan</label>
              <input
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Hari Latihan</label>
              <select
                value={hari}
                onChange={(e) => setHari(e.target.value as TrainingDay)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
              >
                <option value="Selasa">Selasa</option>
                <option value="Kamis">Kamis</option>
                <option value="Sabtu">Sabtu</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kelompok Latihan</label>
              <select
                value={groupId}
                onChange={(e) => setGroupId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
              >
                {dayGroups.length === 0 ? (
                  <option value="">Belum ada kelompok</option>
                ) : (
                  dayGroups.map((g) => (
                    <option key={g.id} value={g.id}>{g.nama}</option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
            <span className="text-xs font-semibold text-slate-700 tabular-nums">
              Anggota Kelompok: {groupMembers.length} atlet
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleMarkAllPresent}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
              >
                <CheckCheck className="w-3.5 h-3.5 text-emerald-600" />
                Tandai Semua Hadir
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak
              </button>
              <button
                type="button"
                disabled={saving || groupMembers.length === 0}
                onClick={handleSaveAttendance}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] disabled:opacity-50 text-white text-xs font-semibold"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Menyimpan...' : 'Simpan Kehadiran'}
              </button>
            </div>
          </div>

          {groupMembers.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400 border border-dashed border-slate-200 rounded-lg">
              Belum ada atlet pada kelompok ini. Tambahkan anggota melalui menu Kelompok Latihan.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                    <th className="py-2.5 px-3">No</th>
                    <th className="py-2.5 px-3">Nama Atlet</th>
                    <th className="py-2.5 px-3">Status Kehadiran</th>
                    <th className="py-2.5 px-3">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {groupMembers.map((m, idx) => {
                    const st = marks[m.athleteId] || { status: 'Hadir' as AttendanceStatus, note: '' };
                    return (
                      <tr key={m.id}>
                        <td className="py-2.5 px-3 font-mono text-slate-500">{idx + 1}</td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2.5">
                            <AthleteAvatar src={m.fotoUrl} name={m.athleteNama} size="xs" />
                            <div>
                              <div className="font-semibold text-slate-900">{m.athleteNama}</div>
                              <div className="text-[11px] text-slate-400 font-mono">
                                {m.tahunLahir}{m.nomorPunggung ? ` · #${m.nomorPunggung}` : ''}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-wrap gap-1.5">
                            {ATT_STATUSES.map((opt) => (
                              <button
                                key={opt}
                                type="button"
                                onClick={() =>
                                  setMarks((prev) => ({
                                    ...prev,
                                    [m.athleteId]: { ...st, status: opt },
                                  }))
                                }
                                className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors ${
                                  st.status === opt
                                    ? opt === 'Hadir'
                                      ? 'bg-emerald-600 border-emerald-600 text-white'
                                      : opt === 'Izin'
                                        ? 'bg-amber-500 border-amber-500 text-white'
                                        : opt === 'Sakit'
                                          ? 'bg-blue-600 border-blue-600 text-white'
                                          : 'bg-red-600 border-red-600 text-white'
                                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                                }`}
                              >
                                {opt}
                              </button>
                            ))}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="text"
                            value={st.note}
                            onChange={(e) =>
                              setMarks((prev) => ({
                                ...prev,
                                [m.athleteId]: { ...st, note: e.target.value },
                              }))
                            }
                            placeholder="Catatan opsional..."
                            className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 text-xs"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1">
              <input
                type="month"
                value={filterMonth}
                onChange={(e) => setFilterMonth(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
              <select
                value={filterGroup}
                onChange={(e) => setFilterGroup(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
              >
                <option value="ALL">Semua Kelompok</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>{g.nama}</option>
                ))}
              </select>
              <input
                placeholder="Filter nama atlet..."
                value={filterName}
                onChange={(e) => setFilterName(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>

            <div className="flex gap-2">
              <button type="button" onClick={handleExportExcel} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700">
                <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
              </button>
              <button
                type="button"
                onClick={() =>
                  exportAttendancePDF(
                    filteredRecap,
                    `Bulan: ${filterMonth || 'Semua'} · Kelompok: ${filterGroup === 'ALL' ? 'Semua' : filterGroup}`,
                    settings,
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
              >
                <FileDown className="w-3.5 h-3.5" /> PDF
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="font-display text-sm font-bold text-slate-900 mb-3">
              Persentase Kehadiran per Kelompok
            </h3>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="nama" tick={{ fontSize: 10 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="persen" fill="#0066FF" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                    <th className="py-2.5 px-3">Tanggal</th>
                    <th className="py-2.5 px-3">Kelompok</th>
                    <th className="py-2.5 px-3">Nama Atlet</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Coach</th>
                    <th className="py-2.5 px-3">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRecap.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-400">
                        Belum ada riwayat kehadiran sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    filteredRecap
                      .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
                      .map((r) => (
                        <tr key={r.id}>
                          <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">{formatTanggalID(r.tanggal)}</td>
                          <td className="py-2.5 px-3">{r.groupNama}</td>
                          <td className="py-2.5 px-3 font-semibold text-slate-900">{r.athleteNama}</td>
                          <td className="py-2.5 px-3 font-semibold">
                            <span
                              className={
                                r.status === 'Hadir'
                                  ? 'text-emerald-700'
                                  : r.status === 'Izin'
                                    ? 'text-amber-700'
                                    : r.status === 'Sakit'
                                      ? 'text-blue-700'
                                      : 'text-red-600'
                              }
                            >
                              {r.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">{r.coachNama}</td>
                          <td className="py-2.5 px-3 text-slate-500">{r.keterangan || '-'}</td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
