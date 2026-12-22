import { useCallback, useEffect, useState } from 'react';
import {
  collection,
  getDocs,
  limit,
  query,
  where,
} from 'firebase/firestore';
import {
  Award,
  Calendar,
  ClipboardCheck,
  Hash,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  Shield,
  Shirt,
  Trophy,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { db } from '../lib/firebase';
import { buildRegistrationLink } from '../lib/constants';
import { DashboardHomeTab } from './tabs/DashboardHomeTab';
import { RegistrationsTab } from './tabs/RegistrationsTab';
import { AthletesTab } from './tabs/AthletesTab';
import { JerseyOrdersTab } from './tabs/JerseyOrdersTab';
import { JerseyNumbersTab } from './tabs/JerseyNumbersTab';
import { GroupsAndScheduleTab } from './tabs/GroupsAndScheduleTab';
import { AttendanceTab } from './tabs/AttendanceTab';
import { TournamentsTab } from './tabs/TournamentsTab';
import { AchievementsTab } from './tabs/AchievementsTab';
import { CoachesAndSettingsTab } from './tabs/CoachesAndSettingsTab';
import type {
  Achievement,
  Athlete,
  AttendanceRecord,
  ClubSettings,
  Coach,
  DashboardTab,
  GroupMembership,
  JerseyOrder,
  NumberRegistryEntry,
  Registration,
  Tournament,
  TournamentDocument,
  TournamentParticipant,
  TrainingGroup,
  UserRole,
} from '../types';

interface DashboardShellProps {
  role: UserRole;
  userEmail: string;
  userName: string;
  settings: ClubSettings;
  onRefreshSettings: () => Promise<void>;
  onLogout: () => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function DashboardShell({
  role,
  userEmail,
  userName,
  settings,
  onRefreshSettings,
  onLogout,
  onToast,
}: DashboardShellProps) {
  const [activeTab, setActiveTab] = useState<DashboardTab>('beranda');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const [athletes, setAthletes] = useState<Athlete[]>([]);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [jerseyOrders, setJerseyOrders] = useState<JerseyOrder[]>([]);
  const [registryEntries, setRegistryEntries] = useState<NumberRegistryEntry[]>([]);
  const [coaches, setCoaches] = useState<Coach[]>([]);
  const [groups, setGroups] = useState<TrainingGroup[]>([]);
  const [memberships, setMemberships] = useState<GroupMembership[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [participants, setParticipants] = useState<TournamentParticipant[]>([]);
  const [archivedDocs, setArchivedDocs] = useState<TournamentDocument[]>([]);
  const [achievements, setAchievements] = useState<Achievement[]>([]);

  const registrationLink = buildRegistrationLink(settings.publicAppUrl);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const fetchList = async <T extends { id: string }>(q: ReturnType<typeof query>): Promise<T[]> => {
        const snap = await getDocs(q);
        return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as T);
      };

      const tasks: Promise<void>[] = [
        fetchList<Athlete>(
          query(collection(db, 'athletes'), where('statusAtlet', 'in', ['Aktif', 'Nonaktif']), limit(300)),
        ).then(setAthletes),
        fetchList<JerseyOrder>(
          query(
            collection(db, 'jersey_orders'),
            where('statusPesanan', 'in', ['Pesanan Baru', 'Menunggu Konfirmasi', 'Diproses', 'Selesai', 'Dibatalkan']),
            limit(300),
          ),
        ).then(setJerseyOrders),
        fetchList<NumberRegistryEntry>(
          query(collection(db, 'number_registry'), where('status', 'in', ['locked', 'confirmed', 'cancelled']), limit(400)),
        ).then(setRegistryEntries),
        fetchList<Coach>(
          query(collection(db, 'coaches'), where('status', 'in', ['Aktif', 'Nonaktif']), limit(100)),
        ).then(setCoaches),
        fetchList<TrainingGroup>(
          query(collection(db, 'training_groups'), where('hari', 'in', ['Selasa', 'Kamis', 'Sabtu']), limit(20)),
        ).then(setGroups),
        fetchList<GroupMembership>(
          query(collection(db, 'group_memberships'), where('hari', 'in', ['Selasa', 'Kamis', 'Sabtu']), limit(500)),
        ).then(setMemberships),
        fetchList<AttendanceRecord>(
          query(collection(db, 'attendance_records'), where('status', 'in', ['Hadir', 'Izin', 'Sakit', 'Alpa']), limit(500)),
        ).then(setAttendance),
        fetchList<Tournament>(
          query(
            collection(db, 'tournaments'),
            where('status', 'in', ['Persiapan', 'Akan Berlangsung', 'Sedang Berlangsung', 'Selesai', 'Dibatalkan']),
            limit(100),
          ),
        ).then(setTournaments),
        fetchList<TournamentParticipant>(
          query(
            collection(db, 'tournament_participants'),
            where('posisi', 'in', ['Goalkeeper/GK', 'Anchor', 'Flank', 'Pivot', 'Belum Ditentukan']),
            limit(400),
          ),
        ).then(setParticipants),
        fetchList<TournamentDocument>(
          query(collection(db, 'tournament_documents'), where('tournamentId', '!=', ''), limit(200)),
        ).then(setArchivedDocs),
        fetchList<Achievement>(
          query(collection(db, 'achievements'), where('targetType', 'in', ['Tim', 'Individu']), limit(200)),
        ).then(setAchievements),
      ];

      if (role === 'admin') {
        tasks.push(
          fetchList<Registration>(query(collection(db, 'registrations'), limit(300))).then(setRegistrations),
        );
      }

      await Promise.all(tasks);
      await onRefreshSettings();
    } catch (err) {
      console.error('Gagal memuat data dashboard:', err);
      onToast('error', 'Sebagian data gagal dimuat. Periksa koneksi atau izin akses.');
    } finally {
      setLoading(false);
    }
  }, [role, onRefreshSettings, onToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const navItems: { id: DashboardTab; label: string; icon: typeof LayoutDashboard; adminOnly?: boolean }[] = [
    { id: 'beranda', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'pendaftaran', label: 'Pendaftaran Online', icon: UserCheck, adminOnly: true },
    { id: 'atlet', label: 'Database Atlet', icon: Users },
    { id: 'jersey', label: 'Pesanan Jersey', icon: Shirt },
    { id: 'nomor', label: 'Nomor Punggung', icon: Hash },
    { id: 'kelompok', label: 'Kelompok Latihan', icon: Users },
    { id: 'jadwal', label: 'Jadwal Latihan', icon: Calendar },
    { id: 'kehadiran', label: 'Kehadiran Atlet', icon: ClipboardCheck },
    { id: 'turnamen', label: 'Lomba & Turnamen', icon: Trophy },
    { id: 'prestasi', label: 'Prestasi Atlet', icon: Award },
    { id: 'coach', label: 'Manajemen Coach', icon: Shield, adminOnly: true },
    { id: 'pengaturan', label: 'Pengaturan', icon: Settings, adminOnly: true },
  ];

  const visibleNav = navItems.filter((n) => !n.adminOnly || role === 'admin');
  const pendingCount = registrations.filter((r) => r.status === 'Menunggu Verifikasi').length;

  const selectTab = (id: DashboardTab) => {
    setActiveTab(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 bg-[#0A0D12] text-white flex-col shrink-0 sticky top-0 h-screen no-print">
        <div className="px-5 h-16 flex items-center border-b border-white/10">
          <BrandLogo size="sm" showText subtitle={role === 'admin' ? 'Administrator' : 'Portal Coach'} dark />
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#0066FF] text-white'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'pendaftaran' && pendingCount > 0 && (
                  <span className="font-mono text-[10px] font-bold bg-white/20 px-1.5 py-0.5 rounded">
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="text-xs">
            <div className="font-semibold text-white truncate">{userName}</div>
            <div className="text-[11px] text-slate-400 truncate">{userEmail}</div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-black/60" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-72 max-w-[82vw] bg-[#0A0D12] text-white flex flex-col h-full z-10">
            <div className="px-5 h-16 flex items-center justify-between border-b border-white/10">
              <BrandLogo size="sm" showText subtitle={role === 'admin' ? 'Admin' : 'Coach'} dark />
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectTab(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold ${
                      active ? 'bg-[#0066FF] text-white' : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/10">
              <button
                type="button"
                onClick={onLogout}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-white/10 text-xs font-semibold text-white"
              >
                <LogOut className="w-3.5 h-3.5" />
                Keluar
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg hover:bg-slate-100 text-slate-700"
              aria-label="Buka menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs text-slate-500 truncate">
              AJ WARRIOS <span className="mx-1">/</span>{' '}
              <span className="font-semibold text-slate-900">
                {navItems.find((n) => n.id === activeTab)?.label}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Muat Ulang Data
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1400px] w-full mx-auto">
          {loading && athletes.length === 0 ? (
            <div className="space-y-4">
              <div className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-20 bg-white border border-slate-200 rounded-xl animate-pulse" />
                ))}
              </div>
              <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
            </div>
          ) : (
            <>
              {activeTab === 'beranda' && (
                <DashboardHomeTab
                  role={role}
                  athletes={athletes}
                  registrations={registrations}
                  coaches={coaches}
                  jerseyOrders={jerseyOrders}
                  groups={groups}
                  memberships={memberships}
                  attendance={attendance}
                  tournaments={tournaments}
                  achievements={achievements}
                  registrationLink={registrationLink}
                  onNavigate={setActiveTab}
                  onToast={onToast}
                />
              )}
              {activeTab === 'pendaftaran' && role === 'admin' && (
                <RegistrationsTab
                  registrations={registrations}
                  registrationLink={registrationLink}
                  actorName={userName}
                  actorEmail={userEmail}
                  onRefresh={loadAll}
                  onToast={onToast}
                />
              )}
              {activeTab === 'atlet' && (
                <AthletesTab
                  role={role}
                  athletes={athletes}
                  groups={groups}
                  memberships={memberships}
                  attendance={attendance}
                  participants={participants}
                  achievements={achievements}
                  settings={settings}
                  actorName={userName}
                  actorEmail={userEmail}
                  onRefresh={loadAll}
                  onToast={onToast}
                />
              )}
              {activeTab === 'jersey' && (
                <JerseyOrdersTab
                  role={role}
                  orders={jerseyOrders}
                  athletes={athletes}
                  settings={settings}
                  onRefresh={loadAll}
                  onToast={onToast}
                />
              )}
              {activeTab === 'nomor' && (
                <JerseyNumbersTab
                  role={role}
                  athletes={athletes}
                  registryEntries={registryEntries}
                  settings={settings}
                  onRefresh={loadAll}
                  onToast={onToast}
                />
              )}
              {(activeTab === 'kelompok' || activeTab === 'jadwal') && (
                <GroupsAndScheduleTab
                  mode={activeTab}
                  role={role}
                  groups={groups}
                  athletes={athletes}
                  coaches={coaches}
                  memberships={memberships}
                  actorName={userName}
                  actorEmail={userEmail}
                  onRefresh={loadAll}
                  onToast={onToast}
                />
              )}
              {activeTab === 'kehadiran' && (
                <AttendanceTab
                  athletes={athletes}
                  groups={groups}
                  memberships={memberships}
                  attendance={attendance}
                  settings={settings}
                  actorName={userName}
                  actorEmail={userEmail}
                  onRefresh={loadAll}
                  onToast={onToast}
                />
              )}
              {activeTab === 'turnamen' && (
                <TournamentsTab
                  role={role}
                  tournaments={tournaments}
                  participants={participants}
                  archivedDocs={archivedDocs}
                  athletes={athletes}
                  groups={groups}
                  memberships={memberships}
                  settings={settings}
                  actorName={userName}
                  onRefresh={loadAll}
                  onToast={onToast}
                />
              )}
              {activeTab === 'prestasi' && (
                <AchievementsTab
                  role={role}
                  achievements={achievements}
                  tournaments={tournaments}
                  athletes={athletes}
                  actorName={userName}
                  onRefresh={loadAll}
                  onToast={onToast}
                />
              )}
              {(activeTab === 'coach' || activeTab === 'pengaturan') && role === 'admin' && (
                <CoachesAndSettingsTab
                  mode={activeTab}
                  role={role}
                  coaches={coaches}
                  settings={settings}
                  registrationLink={registrationLink}
                  onRefresh={loadAll}
                  onToast={onToast}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
