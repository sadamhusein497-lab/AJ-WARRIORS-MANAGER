import { useMemo } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  Bell,
  Copy,
  Share2,
  Users,
  UserCheck,
  UserPlus,
  Clock,
  Shield,
  Shirt,
  CalendarDays,
  CheckCircle2,
  Trophy,
  Award,
} from 'lucide-react';
import type {
  Achievement,
  Athlete,
  AttendanceRecord,
  Coach,
  DashboardTab,
  GroupMembership,
  JerseyOrder,
  Registration,
  Tournament,
  TrainingGroup,
  UserRole,
} from '../../types';

interface DashboardHomeTabProps {
  role: UserRole;
  athletes: Athlete[];
  registrations: Registration[];
  coaches: Coach[];
  jerseyOrders: JerseyOrder[];
  groups: TrainingGroup[];
  memberships: GroupMembership[];
  attendance: AttendanceRecord[];
  tournaments: Tournament[];
  achievements: Achievement[];
  registrationLink: string;
  onNavigate: (tab: DashboardTab) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

const CHART_COLORS = ['#0066FF', '#0A0D12', '#10B981', '#F59E0B', '#64748B', '#3B82F6'];

export function DashboardHomeTab({
  role,
  athletes,
  registrations,
  coaches,
  jerseyOrders,
  groups,
  memberships,
  attendance,
  tournaments,
  achievements,
  registrationLink,
  onNavigate,
  onToast,
}: DashboardHomeTabProps) {
  const activeAthletes = useMemo(() => athletes.filter((a) => a.statusAtlet === 'Aktif'), [athletes]);
  const pendingRegs = useMemo(
    () => registrations.filter((r) => r.status === 'Menunggu Verifikasi' || r.status === 'Perlu Perbaikan Data'),
    [registrations],
  );
  const unprocessedOrders = useMemo(
    () => jerseyOrders.filter((o) => o.statusPesanan === 'Pesanan Baru' || o.statusPesanan === 'Menunggu Konfirmasi'),
    [jerseyOrders],
  );

  // Latest session attendance count
  const latestAttendanceDate = useMemo(() => {
    if (attendance.length === 0) return '';
    return [...attendance].sort((a, b) => b.tanggal.localeCompare(a.tanggal))[0].tanggal;
  }, [attendance]);

  const latestPresentCount = useMemo(
    () =>
      latestAttendanceDate
        ? attendance.filter((r) => r.tanggal === latestAttendanceDate && r.status === 'Hadir').length
        : 0,
    [attendance, latestAttendanceDate],
  );

  const currentMonthStr = new Date().toISOString().slice(0, 7);
  const monthAttPct = useMemo(() => {
    const monthRecs = attendance.filter((r) => r.bulan === currentMonthStr);
    if (monthRecs.length === 0) return 0;
    const present = monthRecs.filter((r) => r.status === 'Hadir').length;
    return Math.round((present / monthRecs.length) * 100);
  }, [attendance, currentMonthStr]);

  // Chart 1: Athletes by birth year
  const birthYearData = useMemo(() => {
    const map = new Map<number, number>();
    athletes.forEach((a) => map.set(a.tahunLahir, (map.get(a.tahunLahir) || 0) + 1));
    return Array.from(map.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([tahun, jumlah]) => ({ tahun: String(tahun), jumlah }));
  }, [athletes]);

  // Chart 2: Registrations per month
  const regByMonthData = useMemo(() => {
    const map = new Map<string, number>();
    registrations.forEach((r) => {
      const m = r.registrationNumber?.slice(4, 8);
      const label = m && m.length === 4 ? `20${m.slice(0, 2)}-${m.slice(2, 4)}` : currentMonthStr;
      map.set(label, (map.get(label) || 0) + 1);
    });
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([bulan, jumlah]) => ({ bulan, jumlah }));
  }, [registrations, currentMonthStr]);

  // Chart 3: Jersey orders by colorway
  const jerseyColorData = useMemo(() => {
    const map = new Map<string, number>();
    jerseyOrders
      .filter((o) => o.statusPesanan !== 'Dibatalkan')
      .forEach((o) => map.set(o.warnaJersey, (map.get(o.warnaJersey) || 0) + o.jumlah));
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [jerseyOrders]);

  // Chart 4: Athletes per group
  const groupData = useMemo(() => {
    return groups.map((g) => ({
      nama: g.nama.replace('Kelompok ', 'K'),
      jumlah: memberships.filter((m) => m.groupId === g.id).length,
    }));
  }, [groups, memberships]);

  // Chart 5: Attendance % per month
  const attMonthData = useMemo(() => {
    const map = new Map<string, { hadir: number; total: number }>();
    attendance.forEach((r) => {
      const cur = map.get(r.bulan) || { hadir: 0, total: 0 };
      cur.total += 1;
      if (r.status === 'Hadir') cur.hadir += 1;
      map.set(r.bulan, cur);
    });
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([bulan, st]) => ({ bulan, persen: st.total ? Math.round((st.hadir / st.total) * 100) : 0 }));
  }, [attendance]);

  // Chart 6: Tournament history by level
  const tournamentData = useMemo(() => {
    const map = new Map<string, number>();
    tournaments.forEach((t) => map.set(t.tingkat, (map.get(t.tingkat) || 0) + 1));
    return Array.from(map.entries()).map(([tingkat, jumlah]) => ({ tingkat, jumlah }));
  }, [tournaments]);

  // Chart 7: Achievements recap
  const achievementData = useMemo(() => {
    const map = new Map<string, number>();
    achievements.forEach((a) => map.set(a.jenisPrestasi, (map.get(a.jenisPrestasi) || 0) + 1));
    return Array.from(map.entries()).map(([jenis, jumlah]) => ({ jenis, jumlah }));
  }, [achievements]);

  // Notifications
  const notifications = useMemo(() => {
    const items: { title: string; detail: string; target: DashboardTab }[] = [];
    if (role === 'admin' && pendingRegs.length > 0) {
      items.push({
        title: `${pendingRegs.length} pendaftaran menunggu verifikasi`,
        detail: 'Periksa biodata, foto, dan dokumen rapor calon atlet.',
        target: 'pendaftaran',
      });
    }
    const missingDocs = registrations.filter((r) => !r.hasRapor);
    if (role === 'admin' && missingDocs.length > 0) {
      items.push({
        title: `${missingDocs.length} pendaftar belum melampirkan rapor`,
        detail: 'Hubungi orang tua untuk melengkapi dokumen identitas.',
        target: 'pendaftaran',
      });
    }
    if (role === 'admin' && unprocessedOrders.length > 0) {
      items.push({
        title: `${unprocessedOrders.length} pesanan jersey belum diproses`,
        detail: 'Tinjau ukuran Kids/Dewasa dan konfirmasi ke produksi.',
        target: 'jersey',
      });
    }
    const upcomingTournaments = tournaments.filter(
      (t) => t.status === 'Persiapan' || t.status === 'Akan Berlangsung',
    );
    if (upcomingTournaments.length > 0) {
      items.push({
        title: `${upcomingTournaments.length} turnamen sedang disiapkan`,
        detail: upcomingTournaments[0].namaTurnamen,
        target: 'turnamen',
      });
    }
    const missingPhoto = athletes.filter((a) => !a.fotoUrl);
    if (missingPhoto.length > 0) {
      items.push({
        title: `${missingPhoto.length} data atlet perlu foto terbaru`,
        detail: 'Lengkapi foto profil agar dokumen turnamen siap cetak.',
        target: 'atlet',
      });
    }
    return items;
  }, [role, pendingRegs, registrations, unprocessedOrders, tournaments, athletes]);

  const handleCopyLink = () => {
    navigator.clipboard.writeText(registrationLink).catch(() => {});
    onToast('success', 'Link pendaftaran berhasil disalin.');
  };

  const handleShareWhatsApp = () => {
    const text = encodeURIComponent(
      `Pendaftaran Atlet Baru AJ WARRIOS FUTSAL ACADEMY.\nSilakan isi formulir melalui tautan resmi berikut:\n${registrationLink}`,
    );
    const a = document.createElement('a');
    a.href = `https://wa.me/?text=${text}`;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.click();
  };

  const kpis = [
    { label: 'Total Atlet', value: athletes.length, icon: Users, tab: 'atlet' as DashboardTab },
    { label: 'Atlet Aktif', value: activeAthletes.length, icon: UserCheck, tab: 'atlet' as DashboardTab },
    ...(role === 'admin'
      ? [
          { label: 'Pendaftar Baru', value: registrations.length, icon: UserPlus, tab: 'pendaftaran' as DashboardTab },
          { label: 'Menunggu Verifikasi', value: pendingRegs.length, icon: Clock, tab: 'pendaftaran' as DashboardTab },
        ]
      : []),
    { label: 'Total Coach', value: coaches.length, icon: Shield, tab: 'coach' as DashboardTab },
    { label: 'Total Pesanan Jersey', value: jerseyOrders.length, icon: Shirt, tab: 'jersey' as DashboardTab },
    { label: 'Jersey Belum Diproses', value: unprocessedOrders.length, icon: Shirt, tab: 'jersey' as DashboardTab },
    { label: 'Kelompok Latihan', value: groups.length, icon: CalendarDays, tab: 'kelompok' as DashboardTab },
    { label: 'Hadir Latihan Terakhir', value: latestPresentCount, icon: CheckCircle2, tab: 'kehadiran' as DashboardTab },
    { label: 'Kehadiran Bulan Ini', value: `${monthAttPct}%`, icon: CheckCircle2, tab: 'kehadiran' as DashboardTab },
    { label: 'Total Turnamen', value: tournaments.length, icon: Trophy, tab: 'turnamen' as DashboardTab },
    { label: 'Total Prestasi Klub', value: achievements.length, icon: Award, tab: 'prestasi' as DashboardTab },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Quick Registration Link Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Dashboard {role === 'admin' ? 'Administrator' : 'Coach'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Ringkasan real-time database AJ WARRIOS Futsal Academy.
          </p>
        </div>

        {role === 'admin' && (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs font-mono text-slate-600 truncate max-w-xs">
              {registrationLink}
            </div>
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" />
              Salin Link
            </button>
            <button
              type="button"
              onClick={handleShareWhatsApp}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] text-white text-xs font-semibold whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5" />
              Bagikan WhatsApp
            </button>
          </div>
        )}
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <button
              key={k.label}
              type="button"
              onClick={() => onNavigate(k.tab)}
              className="bg-white border border-slate-200 hover:border-[#0066FF]/50 rounded-xl p-4 text-left transition-colors"
            >
              <div className="flex items-center justify-between text-slate-400 mb-2">
                <span className="text-[11px] font-medium text-slate-500 leading-tight">{k.label}</span>
                <Icon className="w-3.5 h-3.5 shrink-0" />
              </div>
              <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums">{k.value}</div>
            </button>
          );
        })}
      </div>

      {/* Notifications Panel */}
      {notifications.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <Bell className="w-4 h-4 text-[#0066FF]" />
            <h2 className="font-display text-base font-bold text-slate-900">Perlu Perhatian</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {notifications.map((n, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => onNavigate(n.target)}
                className="w-full py-2.5 flex items-center justify-between gap-4 text-left hover:bg-slate-50 px-2 rounded-lg transition-colors"
              >
                <div>
                  <div className="text-sm font-semibold text-slate-800">{n.title}</div>
                  <div className="text-xs text-slate-500">{n.detail}</div>
                </div>
                <span className="text-xs font-semibold text-[#0066FF] whitespace-nowrap">Buka &rarr;</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Charts Grid (7 Requested Charts) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ChartCard title="1. Jumlah Atlet Berdasarkan Tahun Lahir" empty={birthYearData.length === 0}>
          <ResponsiveContainer width="100%" height={230}>
            <BarChart data={birthYearData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="tahun" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="jumlah" fill="#0066FF" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="2. Pendaftaran Atlet per Bulan" empty={regByMonthData.length === 0}>
          <ResponsiveContainer width="100%" height={230}>
            <LineChart data={regByMonthData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="bulan" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Line type="monotone" dataKey="jumlah" stroke="#0066FF" strokeWidth={2.5} dot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="3. Statistik Pesanan Jersey" empty={jerseyColorData.length === 0}>
          <ResponsiveContainer width="100%" height={230}>
            <PieChart>
              <Pie
                data={jerseyColorData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                outerRadius={78}
                label={({ name, value }) => `${name}: ${value}`}
              >
                {jerseyColorData.map((_, i) => (
                  <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="4. Statistik Atlet Berdasarkan Kelompok" empty={groupData.length === 0}>
          <ResponsiveContainer width="100%" height={230}>
            <BarChart data={groupData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="nama" tick={{ fontSize: 10 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="jumlah" fill="#0A0D12" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="5. Kehadiran Atlet per Bulan (%)" empty={attMonthData.length === 0}>
          <ResponsiveContainer width="100%" height={230}>
            <LineChart data={attMonthData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="bulan" tick={{ fontSize: 11 }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Line type="monotone" dataKey="persen" stroke="#10B981" strokeWidth={2.5} dot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="6. Riwayat Keikutsertaan Turnamen" empty={tournamentData.length === 0}>
          <ResponsiveContainer width="100%" height={230}>
            <BarChart data={tournamentData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="tingkat" tick={{ fontSize: 10 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="jumlah" fill="#3B82F6" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <div className="lg:col-span-2">
          <ChartCard title="7. Rekap Prestasi Atlet & Klub" empty={achievementData.length === 0}>
            <ResponsiveContainer width="100%" height={230}>
              <BarChart data={achievementData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="jenis" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="jumlah" fill="#F59E0B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>
      </div>
    </div>
  );
}

function ChartCard({
  title,
  empty,
  children,
}: {
  title: string;
  empty: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <h3 className="font-display text-sm font-bold text-slate-900 mb-4">{title}</h3>
      {empty ? (
        <div className="h-[230px] flex items-center justify-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
          Belum ada data untuk ditampilkan pada grafik ini.
        </div>
      ) : (
        children
      )}
    </div>
  );
}
