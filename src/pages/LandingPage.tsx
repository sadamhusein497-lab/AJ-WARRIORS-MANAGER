import { useState } from 'react';
import {
  ArrowRight,
  Calendar,
  ShieldCheck,
  Trophy,
  UserPlus,
  Users,
  Shirt,
  ClipboardCheck,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { ASSETS } from '../lib/constants';
import type { ClubSettings } from '../types';

interface LandingPageProps {
  settings: ClubSettings;
  authLoading: boolean;
  authError: string | null;
  onLoginAdmin: () => void;
  onLoginCoach: () => void;
  onOpenRegistration: () => void;
}

export function LandingPage({
  settings,
  authLoading,
  authError,
  onLoginAdmin,
  onLoginCoach,
  onOpenRegistration,
}: LandingPageProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-[#07090D] text-white flex flex-col">
      {/* Top Bar — clean 3-zone contract */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#07090D]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a href="#top" className="font-display font-bold text-lg tracking-tight text-white whitespace-nowrap shrink-0">
            AJ WARRIOS
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
            <a href="#program" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Program
            </a>
            <a href="#jadwal" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Jadwal
            </a>
            <a href="#jersey" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Jersey
            </a>
            <a href="#portal" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Portal Staf
            </a>
          </nav>

          <button
            type="button"
            onClick={onOpenRegistration}
            className="px-4 py-2 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            Daftar Atlet Baru
          </button>
        </div>
      </header>

      {/* Hero Section */}
      <section id="top" className="relative flex-1 flex items-center overflow-hidden min-h-[600px]">
        {!heroImgFailed ? (
          <img
            src={ASSETS.heroArena}
            alt="Sesi latihan AJ WARRIOS Futsal Academy"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#0A192F] via-[#07090D] to-[#001F4D]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#07090D] via-[#07090D]/85 to-[#07090D]/45" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#07090D] via-transparent to-transparent" />

        <div className="relative z-10 max-w-7xl mx-auto px-6 py-20 w-full">
          <div className="max-w-2xl">
            <div className="mb-8">
              <BrandLogo size="xl" showText subtitle="Futsal Academy Management System" dark />
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.05] text-white [text-wrap:balance]">
              {settings.clubName}
            </h1>

            <p className="mt-5 text-lg sm:text-xl text-slate-300 font-medium max-w-xl leading-relaxed">
              &ldquo;{settings.tagline}&rdquo;
            </p>

            <p className="mt-3 text-sm text-slate-400 max-w-lg leading-relaxed">
              Platform terpadu untuk pendaftaran atlet online tanpa akun, manajemen nomor punggung otomatis,
              pemesanan jersey, pembagian 8 kelompok latihan, absensi, turnamen, dan pencatatan prestasi klub.
            </p>

            {authError && (
              <div className="mt-6 p-3.5 rounded-lg bg-red-500/15 border border-red-500/40 text-red-200 text-sm max-w-lg">
                {authError}
              </div>
            )}

            {/* 3 Primary Entry Actions requested in spec */}
            <div className="mt-9 flex flex-col sm:flex-row flex-wrap gap-3">
              <button
                type="button"
                onClick={onOpenRegistration}
                className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <UserPlus className="w-4 h-4" />
                Pendaftaran Atlet Baru
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onLoginAdmin}
                disabled={authLoading}
                className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-lg bg-white text-[#0A0D12] hover:bg-slate-200 disabled:opacity-60 text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <ShieldCheck className="w-4 h-4" />
                Login Administrator
              </button>

              <button
                type="button"
                onClick={onLoginCoach}
                disabled={authLoading}
                className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/20 text-white disabled:opacity-60 text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <Users className="w-4 h-4" />
                Login Coach
              </button>
            </div>

            <div className="mt-6 text-xs text-slate-400">
              Orang tua/wali dapat langsung mendaftarkan atlet tanpa perlu membuat akun.
            </div>
          </div>
        </div>
      </section>

      {/* Full-width Academy Pillars Strip */}
      <section id="program" className="bg-[#0B0F17] border-t border-white/10">
        <div className="max-w-7xl mx-auto px-6 py-16">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            <div className="border-t border-white/15 pt-5">
              <UserPlus className="w-5 h-5 text-[#3B82F6] mb-3" />
              <h2 className="font-display text-base font-bold text-white">Pendaftaran Online</h2>
              <p className="mt-2 text-sm text-slate-400 leading-relaxed">
                Formulir mandiri ramah smartphone untuk orang tua lengkap dengan unggah foto dan dokumen identitas siswa.
              </p>
            </div>
            <div className="border-t border-white/15 pt-5">
              <Shirt className="w-5 h-5 text-[#3B82F6] mb-3" />
              <h2 className="font-display text-base font-bold text-white">Nomor Punggung Otomatis</h2>
              <p className="mt-2 text-sm text-slate-400 leading-relaxed">
                Validasi otomatis selisih minimal {settings.minBirthYearGap} tahun lahir sehingga tidak terjadi benturan nomor punggung.
              </p>
            </div>
            <div className="border-t border-white/15 pt-5">
              <ClipboardCheck className="w-5 h-5 text-[#3B82F6] mb-3" />
              <h2 className="font-display text-base font-bold text-white">Absensi Terintegrasi</h2>
              <p className="mt-2 text-sm text-slate-400 leading-relaxed">
                Pencatatan kehadiran real-time per kelompok latihan dengan rekap bulanan, grafik, dan ekspor laporan.
              </p>
            </div>
            <div className="border-t border-white/15 pt-5">
              <Trophy className="w-5 h-5 text-[#3B82F6] mb-3" />
              <h2 className="font-display text-base font-bold text-white">Turnamen &amp; Dokumen</h2>
              <p className="mt-2 text-sm text-slate-400 leading-relaxed">
                Pilih skuad dari database utama dan cetak 5+ template dokumen resmi peserta turnamen secara otomatis.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Schedule Preview */}
      <section id="jadwal" className="bg-[#07090D] border-t border-white/10">
        <div className="max-w-7xl mx-auto px-6 py-16">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-medium text-[#3B82F6] mb-1">Jadwal Akademi</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                8 Kelompok Latihan Terstruktur
              </h2>
            </div>
            <p className="text-sm text-slate-400">
              Lokasi utama · {settings.defaultLocation}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              { day: 'Selasa', count: '3 Kelompok', desc: 'Kelompok 1, 2, dan 3 · 15:30 – 20:30 WIB' },
              { day: 'Kamis', count: '3 Kelompok', desc: 'Kelompok 1, 2, dan 3 · 15:30 – 20:30 WIB' },
              { day: 'Sabtu', count: '2 Kelompok', desc: 'Kelompok 1 dan 2 · 08:00 – 12:00 WIB' },
            ].map((item) => (
              <div key={item.day} className="bg-[#0F141F] border border-white/10 rounded-xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <span className="font-display text-xl font-bold text-white">{item.day}</span>
                  <Calendar className="w-4 h-4 text-[#3B82F6]" />
                </div>
                <div className="text-sm font-semibold text-slate-200">{item.count}</div>
                <div className="text-xs text-slate-400 mt-1 tabular-nums">{item.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Jersey Showcase */}
      <section id="jersey" className="bg-[#0B0F17] border-t border-white/10">
        <div className="max-w-7xl mx-auto px-6 py-16">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-medium text-[#3B82F6] mb-1">Kostum Resmi</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                Pilihan Jersey AJ WARRIOS
              </h2>
            </div>
            <p className="text-sm text-slate-400">
              Ukuran Kids (16–28) &amp; Dewasa (XS–XXXL)
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-[#0F141F] border border-white/10 rounded-xl overflow-hidden">
              <div className="aspect-[4/3] bg-slate-900 overflow-hidden">
                <img
                  src={ASSETS.jerseyBlueBlack}
                  alt="Jersey AJ WARRIOS Biru Hitam"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-5 flex items-center justify-between">
                <div>
                  <h3 className="font-display text-lg font-bold text-white">Biru Hitam</h3>
                  <p className="text-xs text-slate-400 mt-0.5">Set Utama · Baju &amp; Celana</p>
                </div>
                <button
                  type="button"
                  onClick={onOpenRegistration}
                  className="text-xs font-semibold text-[#3B82F6] hover:text-white transition-colors whitespace-nowrap"
                >
                  Pesan saat daftar &rarr;
                </button>
              </div>
            </div>

            <div className="bg-[#0F141F] border border-white/10 rounded-xl overflow-hidden">
              <div className="aspect-[4/3] bg-slate-200 overflow-hidden">
                <img
                  src={ASSETS.jerseyWhiteGreen}
                  alt="Jersey AJ WARRIOS Putih Hijau"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-5 flex items-center justify-between">
                <div>
                  <h3 className="font-display text-lg font-bold text-white">Putih Hijau</h3>
                  <p className="text-xs text-slate-400 mt-0.5">Set Alternatif · Baju &amp; Celana</p>
                </div>
                <button
                  type="button"
                  onClick={onOpenRegistration}
                  className="text-xs font-semibold text-[#3B82F6] hover:text-white transition-colors whitespace-nowrap"
                >
                  Pesan saat daftar &rarr;
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Staff Portal Footer */}
      <footer id="portal" className="bg-[#07090D] border-t border-white/10">
        <div className="max-w-7xl mx-auto px-6 py-10 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-xs text-slate-400">
            &copy; {new Date().getFullYear()} {settings.clubName}. {settings.tagline}
          </div>
          <div className="flex items-center gap-5 text-xs font-medium text-slate-300">
            <button type="button" onClick={onOpenRegistration} className="hover:text-white transition-colors">
              Formulir Pendaftaran
            </button>
            <button type="button" onClick={onLoginCoach} className="hover:text-white transition-colors">
              Akses Coach
            </button>
            <button type="button" onClick={onLoginAdmin} className="hover:text-white transition-colors">
              Akses Administrator
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
