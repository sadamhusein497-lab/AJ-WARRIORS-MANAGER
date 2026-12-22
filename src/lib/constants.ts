import type {
  ClubSettings,
  FutsalPosition,
  JerseyCategory,
  TournamentLevel,
  TrainingGroup,
} from '../types';

export const ASSETS = {
  logo: '/src/assets/images/aj_warrios_logo_1797952672988.jpg',
  heroArena: '/src/assets/images/hero_futsal_arena_1797952671353.jpg',
  jerseyBlueBlack: '/src/assets/images/jersey_blue_black_1797952671706.jpg',
  jerseyWhiteGreen: '/src/assets/images/jersey_white_green_1797952675065.jpg',
};

export const BOOTSTRAPPED_ADMIN_EMAIL = 'sadam.husein497@guru.sma.belajar.id';

export const DEFAULT_PUBLIC_APP_URL =
  'https://ais-pre-zwpucl2dnc34d4yaiqjjns-34330422525.asia-northeast1.run.app';

export const DEFAULT_CLUB_SETTINGS: ClubSettings = {
  clubName: 'AJ WARRIOS FUTSAL ACADEMY',
  tagline: 'Building Skills, Character, and Champions.',
  registrationOpen: true,
  minJerseyNumber: 1,
  maxJerseyNumber: 99,
  minBirthYearGap: 3,
  adminWhatsApp: '6281234567890',
  defaultLocation: 'GOR AJ WARRIOS Arena',
  signCity: 'Jakarta',
  signOfficialName: 'Sadam Husein',
  signOfficialTitle: 'Kepala Akademi AJ WARRIOS',
  publicAppUrl: DEFAULT_PUBLIC_APP_URL,
};

/**
 * Generates the public registration link for WhatsApp sharing.
 * Avoids using private AI Studio development preview URLs (`ais-dev-*`)
 * which return 403 to unauthenticated external visitors.
 */
export function buildRegistrationLink(configuredUrl?: string): string {
  const clean = (url: string) => url.trim().replace(/\/+$/, '');
  if (configuredUrl && configuredUrl.trim() && !configuredUrl.includes('ais-dev-')) {
    return `${clean(configuredUrl)}/?page=daftar`;
  }
  if (typeof window !== 'undefined' && window.location.origin && !window.location.origin.includes('ais-dev-')) {
    return `${clean(window.location.origin)}/?page=daftar`;
  }
  return `${DEFAULT_PUBLIC_APP_URL}/?page=daftar`;
}

export const JERSEY_SIZES: Record<JerseyCategory, string[]> = {
  Kids: ['Kids 16', 'Kids 18', 'Kids 20', 'Kids 22', 'Kids 24', 'Kids 26', 'Kids 28'],
  Dewasa: ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'],
};

export const DEFAULT_TRAINING_GROUPS: TrainingGroup[] = [
  { id: 'selasa_1', nama: 'Selasa Kelompok 1', hari: 'Selasa', urutan: 1, jamMulai: '15:30', jamSelesai: '17:00', lokasi: 'Lapangan Utama AJ WARRIOS', kapasitasMaks: 20, coachNama: 'Belum Ditentukan', catatan: 'Latihan dasar teknik & kontrol bola.' },
  { id: 'selasa_2', nama: 'Selasa Kelompok 2', hari: 'Selasa', urutan: 2, jamMulai: '17:00', jamSelesai: '18:30', lokasi: 'Lapangan Utama AJ WARRIOS', kapasitasMaks: 20, coachNama: 'Belum Ditentukan', catatan: 'Latihan passing, rotasi, dan agility.' },
  { id: 'selasa_3', nama: 'Selasa Kelompok 3', hari: 'Selasa', urutan: 3, jamMulai: '19:00', jamSelesai: '20:30', lokasi: 'Lapangan Utama AJ WARRIOS', kapasitasMaks: 20, coachNama: 'Belum Ditentukan', catatan: 'Latihan taktik tim dan finishing.' },
  { id: 'kamis_1', nama: 'Kamis Kelompok 1', hari: 'Kamis', urutan: 1, jamMulai: '15:30', jamSelesai: '17:00', lokasi: 'Lapangan Utama AJ WARRIOS', kapasitasMaks: 20, coachNama: 'Belum Ditentukan', catatan: 'Drilling fundamental & mini game.' },
  { id: 'kamis_2', nama: 'Kamis Kelompok 2', hari: 'Kamis', urutan: 2, jamMulai: '17:00', jamSelesai: '18:30', lokasi: 'Lapangan Utama AJ WARRIOS', kapasitasMaks: 20, coachNama: 'Belum Ditentukan', catatan: 'Latihan transisi menyerang dan bertahan.' },
  { id: 'kamis_3', nama: 'Kamis Kelompok 3', hari: 'Kamis', urutan: 3, jamMulai: '19:00', jamSelesai: '20:30', lokasi: 'Lapangan Utama AJ WARRIOS', kapasitasMaks: 20, coachNama: 'Belum Ditentukan', catatan: 'Simulasi pertandingan dan set-piece.' },
  { id: 'sabtu_1', nama: 'Sabtu Kelompok 1', hari: 'Sabtu', urutan: 1, jamMulai: '08:00', jamSelesai: '10:00', lokasi: 'Lapangan Utama AJ WARRIOS', kapasitasMaks: 24, coachNama: 'Belum Ditentukan', catatan: 'Sesi pagi pembinaan usia dini.' },
  { id: 'sabtu_2', nama: 'Sabtu Kelompok 2', hari: 'Sabtu', urutan: 2, jamMulai: '10:00', jamSelesai: '12:00', lokasi: 'Lapangan Utama AJ WARRIOS', kapasitasMaks: 24, coachNama: 'Belum Ditentukan', catatan: 'Sesi uji tanding internal dan evaluasi.' },
];

export const TOURNAMENT_LEVELS: TournamentLevel[] = [
  'Antar sekolah',
  'Antar klub',
  'Kecamatan',
  'Kabupaten/Kota',
  'Provinsi',
  'Nasional',
  'Internasional',
];

export const FUTSAL_POSITIONS: FutsalPosition[] = [
  'Goalkeeper/GK',
  'Anchor',
  'Flank',
  'Pivot',
  'Belum Ditentukan',
];

export const ACHIEVEMENT_TYPES = [
  'Juara 1',
  'Juara 2',
  'Juara 3',
  'Semifinal',
  'Perempat final',
  'Fase grup',
  'Partisipasi',
  'Top Skor',
  'Pemain Terbaik',
  'Kiper Terbaik',
  'Tim Fair Play',
  'Prestasi Khusus',
];

export const LOCK_DURATION_MS = 15 * 60 * 1000; // 15 minutes temporary lock during submission

export function toEmailKey(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
}

export function generateRegistrationNumber(): string {
  const now = new Date();
  const y = now.getFullYear().toString().slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `AJW-${y}${m}${d}-${rand}`;
}

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).substring(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function formatTanggalID(isoDate?: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const bulan = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ];
  const mIdx = parseInt(parts[1], 10) - 1;
  return `${parseInt(parts[2], 10)} ${bulan[mIdx] || parts[1]} ${parts[0]}`;
}

export function getDayNameID(isoDate: string): 'Selasa' | 'Kamis' | 'Sabtu' | string {
  const dt = new Date(`${isoDate}T00:00:00`);
  const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  return days[dt.getDay()] || 'Selasa';
}
