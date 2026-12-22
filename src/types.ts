export type UserRole = 'admin' | 'coach' | 'guest';

export type Gender = 'Laki-laki' | 'Perempuan';

export type RegistrationStatus =
  | 'Menunggu Verifikasi'
  | 'Diterima'
  | 'Ditolak'
  | 'Perlu Perbaikan Data'
  | 'Atlet Aktif';

export type AthleteStatus = 'Aktif' | 'Nonaktif';

export type JerseyCategory = 'Kids' | 'Dewasa';
export type JerseyColorChoice = 'Biru Hitam' | 'Putih Hijau' | 'Kedua-duanya';
export type JerseyColorItem = 'Biru Hitam' | 'Putih Hijau';
export type JerseyOrderStatus =
  | 'Pesanan Baru'
  | 'Menunggu Konfirmasi'
  | 'Diproses'
  | 'Selesai'
  | 'Dibatalkan';

export type TrainingDay = 'Selasa' | 'Kamis' | 'Sabtu';
export type AttendanceStatus = 'Hadir' | 'Izin' | 'Sakit' | 'Alpa';

export type TournamentLevel =
  | 'Antar sekolah'
  | 'Antar klub'
  | 'Kecamatan'
  | 'Kabupaten/Kota'
  | 'Provinsi'
  | 'Nasional'
  | 'Internasional';

export type TournamentStatus =
  | 'Persiapan'
  | 'Akan Berlangsung'
  | 'Sedang Berlangsung'
  | 'Selesai'
  | 'Dibatalkan';

export type FutsalPosition =
  | 'Goalkeeper/GK'
  | 'Anchor'
  | 'Flank'
  | 'Pivot'
  | 'Belum Ditentukan';

export interface ClubSettings {
  clubName: string;
  tagline: string;
  registrationOpen: boolean;
  minJerseyNumber: number;
  maxJerseyNumber: number;
  minBirthYearGap: number;
  adminWhatsApp: string;
  defaultLocation: string;
  signCity: string;
  signOfficialName: string;
  signOfficialTitle: string;
  publicAppUrl?: string;
  updatedAt?: unknown;
}

export interface Registration {
  id: string;
  registrationNumber: string;
  namaLengkap: string;
  namaPanggilan: string;
  jenisKelamin: Gender;
  tempatLahir: string;
  tanggalLahir: string;
  tahunLahir: number;
  nisn?: string;
  namaSekolah: string;
  kelas: string;
  alamatLengkap: string;
  namaAyah: string;
  namaIbu: string;
  namaWali?: string;
  noWhatsAppOrtu: string;
  noWhatsAppAlt?: string;
  fotoUrl?: string;
  hasRapor?: boolean;
  hasAkta?: boolean;
  hasKK?: boolean;
  wantsJersey: boolean;
  namaPunggung?: string;
  nomorPunggung?: number;
  kategoriUkuranJersey?: JerseyCategory | '';
  ukuranJersey?: string;
  jenisJersey?: JerseyColorChoice | '';
  status: RegistrationStatus;
  catatanAdmin?: string;
  athleteId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Athlete {
  id: string;
  registrationId?: string;
  registrationNumber?: string;
  namaLengkap: string;
  namaPanggilan?: string;
  jenisKelamin: Gender;
  tempatLahir: string;
  tanggalLahir: string;
  tahunLahir: number;
  nisn?: string;
  namaSekolah: string;
  kelas: string;
  alamatLengkap?: string;
  namaAyah?: string;
  namaIbu?: string;
  namaWali?: string;
  noWhatsAppOrtu?: string;
  noWhatsAppAlt?: string;
  fotoUrl?: string;
  nomorPunggung?: number;
  namaPunggung?: string;
  kategoriUkuranJersey?: JerseyCategory | '';
  ukuranJersey?: string;
  jenisJersey?: string;
  statusAtlet: AthleteStatus;
  allowMultiDay?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AthleteDoc {
  id: string;
  regId?: string;
  athleteId?: string;
  docType: 'rapor' | 'akta' | 'kk';
  fileName: string;
  mimeType: string;
  fileSize?: number;
  fileUrl: string;
  storagePath?: string;
  uploadedAt?: unknown;
}

export interface AthleteHistory {
  id: string;
  athleteId: string;
  athleteName?: string;
  changeType: string;
  description: string;
  actorName?: string;
  actorEmail?: string;
  createdAt?: unknown;
}

export interface NumberRegistryEntry {
  id: string;
  nomorPunggung: number;
  tahunLahir: number;
  status: 'locked' | 'confirmed' | 'cancelled';
  refId: string;
  refType: 'registration' | 'athlete' | 'order';
  lockedUntilMs?: number;
  updatedAt?: unknown;
}

export interface JerseyOrder {
  id: string;
  orderGroupId?: string;
  regId?: string;
  athleteId?: string;
  namaAtlet: string;
  namaPunggung: string;
  nomorPunggung: number;
  tahunLahir: number;
  kategoriUkuran: JerseyCategory;
  ukuran: string;
  warnaJersey: JerseyColorItem;
  jumlah: number;
  tanggalPemesanan: string;
  statusPesanan: JerseyOrderStatus;
  catatan?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Coach {
  id: string;
  nama: string;
  fotoUrl?: string;
  noWhatsApp?: string;
  alamat?: string;
  email: string;
  username?: string;
  status: 'Aktif' | 'Nonaktif';
  role: 'coach' | 'admin';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TrainingGroup {
  id: string;
  nama: string;
  hari: TrainingDay;
  urutan: number;
  jamMulai: string;
  jamSelesai: string;
  lokasi: string;
  coachId?: string;
  coachNama?: string;
  kapasitasMaks: number;
  catatan?: string;
  updatedAt?: unknown;
}

export interface GroupMembership {
  id: string;
  groupId: string;
  groupNama: string;
  hari: TrainingDay;
  athleteId: string;
  athleteNama: string;
  tahunLahir: number;
  nomorPunggung?: number;
  fotoUrl?: string;
  addedBy?: string;
  joinedAt?: unknown;
}

export interface AttendanceRecord {
  id: string;
  athleteId: string;
  athleteNama: string;
  tanggal: string;
  bulan: string;
  tahun: number;
  hari: TrainingDay;
  groupId: string;
  groupNama: string;
  status: AttendanceStatus;
  coachNama: string;
  coachEmail?: string;
  keterangan?: string;
  waktuPencatatan?: unknown;
  updatedAt?: unknown;
}

export interface Tournament {
  id: string;
  namaTurnamen: string;
  penyelenggara: string;
  tingkat: string;
  lokasi: string;
  tanggalPelaksanaan: string;
  kategoriUsia?: string;
  kategoriKompetisi?: string;
  coachPendamping?: string;
  status: TournamentStatus;
  hasilPertandingan?: string;
  catatan?: string;
  createdBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TournamentParticipant {
  id: string;
  tournamentId: string;
  athleteId: string;
  namaLengkap: string;
  tempatLahir?: string;
  tanggalLahir?: string;
  tahunLahir: number;
  jenisKelamin?: string;
  sekolah?: string;
  kelas?: string;
  fotoUrl?: string;
  nomorPunggungUtama?: number;
  nomorPunggungTurnamen?: number;
  posisi: FutsalPosition;
  statusPeserta?: string;
  catatan?: string;
  addedAt?: unknown;
}

export interface TournamentDocument {
  id: string;
  tournamentId: string;
  namaTurnamen: string;
  templateType: string;
  templateTitle: string;
  format?: string;
  participantCount: number;
  createdBy?: string;
  createdAt?: unknown;
}

export interface Achievement {
  id: string;
  tournamentId?: string;
  namaTurnamen: string;
  targetType: 'Tim' | 'Individu';
  athleteId?: string;
  namaTarget: string;
  tanggal: string;
  tingkatKompetisi: string;
  jenisPrestasi: string;
  keterangan?: string;
  buktiUrl?: string;
  createdBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type DashboardTab =
  | 'beranda'
  | 'pendaftaran'
  | 'atlet'
  | 'jersey'
  | 'nomor'
  | 'kelompok'
  | 'jadwal'
  | 'kehadiran'
  | 'turnamen'
  | 'prestasi'
  | 'coach'
  | 'pengaturan';
