import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  Athlete,
  AttendanceRecord,
  ClubSettings,
  JerseyOrder,
  Tournament,
  TournamentParticipant,
} from '../types';
import { formatTanggalID } from './constants';

export function exportToExcel(rows: Record<string, unknown>[], sheetName: string, fileName: string): void {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, `${fileName}.xlsx`);
}

function drawPdfHeader(doc: jsPDF, title: string, subtitle: string, settings?: ClubSettings): number {
  doc.setFillColor(10, 13, 18);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 28, 'F');
  doc.setFillColor(0, 102, 255);
  doc.rect(0, 28, doc.internal.pageSize.getWidth(), 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(settings?.clubName || 'AJ WARRIOS FUTSAL ACADEMY', 14, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(180, 205, 255);
  doc.text(settings?.tagline || 'Building Skills, Character, and Champions.', 14, 18);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(title, doc.internal.pageSize.getWidth() - 14, 13, { align: 'right' });
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text(subtitle, doc.internal.pageSize.getWidth() - 14, 19, { align: 'right' });

  doc.setTextColor(15, 23, 42);
  return 38;
}

export function exportAthletesPDF(athletes: Athlete[], settings?: ClubSettings): void {
  const doc = new jsPDF({ orientation: 'landscape' });
  const startY = drawPdfHeader(
    doc,
    'DATABASE ATLET',
    `Total: ${athletes.length} atlet · Dicetak ${new Date().toLocaleDateString('id-ID')}`,
    settings,
  );
  autoTable(doc, {
    startY,
    head: [['No', 'Nama Lengkap', 'JK', 'TTL', 'Thn', 'Sekolah', 'Kelas', 'No. Punggung', 'Nama Punggung', 'Status']],
    body: athletes.map((a, idx) => [
      idx + 1,
      a.namaLengkap,
      a.jenisKelamin === 'Laki-laki' ? 'L' : 'P',
      `${a.tempatLahir}, ${formatTanggalID(a.tanggalLahir)}`,
      a.tahunLahir,
      a.namaSekolah,
      a.kelas,
      a.nomorPunggung ? `#${a.nomorPunggung}` : '-',
      a.namaPunggung || '-',
      a.statusAtlet,
    ]),
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [10, 13, 18], textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: [244, 246, 249] },
  });
  doc.save(`AJ_WARRIOS_Database_Atlet_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportAthleteProfilePDF(
  athlete: Athlete,
  groups: string[],
  attendanceStats: { hadir: number; izin: number; sakit: number; alpa: number; persen: number },
  tournaments: string[],
  achievements: string[],
  settings?: ClubSettings,
): void {
  const doc = new jsPDF();
  let y = drawPdfHeader(
    doc,
    'BIODATA RESMI ATLET',
    `No. Reg: ${athlete.registrationNumber || '-'}`,
    settings,
  );

  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(athlete.namaLengkap.toUpperCase(), 14, y);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Nomor Punggung: ${athlete.nomorPunggung ? `#${athlete.nomorPunggung}` : 'Belum ditetapkan'}  ·  Nama Punggung: ${athlete.namaPunggung || '-'}  ·  Status: ${athlete.statusAtlet}`,
    14,
    y + 6,
  );

  y += 14;
  autoTable(doc, {
    startY: y,
    theme: 'grid',
    head: [['Data Identitas', 'Keterangan']],
    body: [
      ['Nama Lengkap', athlete.namaLengkap],
      ['Nama Panggilan', athlete.namaPanggilan || '-'],
      ['Jenis Kelamin', athlete.jenisKelamin],
      ['Tempat, Tanggal Lahir', `${athlete.tempatLahir}, ${formatTanggalID(athlete.tanggalLahir)} (${athlete.tahunLahir})`],
      ['NISN', athlete.nisn || '-'],
      ['Sekolah / Kelas', `${athlete.namaSekolah} · ${athlete.kelas}`],
      ['Alamat Lengkap', athlete.alamatLengkap || '-'],
      ['Nama Ayah / Ibu', `${athlete.namaAyah || '-'} / ${athlete.namaIbu || '-'}`],
      ['Nama Wali', athlete.namaWali || '-'],
      ['WhatsApp Orang Tua', `${athlete.noWhatsAppOrtu || '-'}${athlete.noWhatsAppAlt ? ` / ${athlete.noWhatsAppAlt}` : ''}`],
      ['Ukuran Jersey', athlete.ukuranJersey ? `${athlete.kategoriUkuranJersey || ''} - ${athlete.ukuranJersey} (${athlete.jenisJersey || '-'})` : '-'],
      ['Kelompok Latihan', groups.length > 0 ? groups.join(', ') : 'Belum masuk kelompok'],
      ['Ringkasan Kehadiran', `Hadir: ${attendanceStats.hadir} · Izin: ${attendanceStats.izin} · Sakit: ${attendanceStats.sakit} · Alpa: ${attendanceStats.alpa} (${attendanceStats.persen}%)`],
      ['Riwayat Turnamen', tournaments.length > 0 ? tournaments.join(', ') : 'Belum ada'],
      ['Riwayat Prestasi', achievements.length > 0 ? achievements.join(', ') : 'Belum ada'],
    ],
    styles: { fontSize: 9, cellPadding: 3 },
    headStyles: { fillColor: [0, 102, 255], textColor: [255, 255, 255] },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 55 } },
  });

  doc.save(`Profil_Atlet_${athlete.namaLengkap.replace(/[^a-zA-Z0-9]/g, '_')}.pdf`);
}

export function exportJerseyOrdersPDF(orders: JerseyOrder[], settings?: ClubSettings): void {
  const doc = new jsPDF({ orientation: 'landscape' });
  const startY = drawPdfHeader(
    doc,
    'REKAP PEMESANAN JERSEY',
    `Total Item: ${orders.length} · Dicetak ${new Date().toLocaleDateString('id-ID')}`,
    settings,
  );
  autoTable(doc, {
    startY,
    head: [['No', 'Nama Atlet', 'Nama Punggung', 'No', 'Thn', 'Kategori', 'Ukuran', 'Warna Jersey', 'Qty', 'Tgl Pesan', 'Status']],
    body: orders.map((o, idx) => [
      idx + 1,
      o.namaAtlet,
      o.namaPunggung,
      `#${o.nomorPunggung}`,
      o.tahunLahir,
      o.kategoriUkuran,
      o.ukuran,
      o.warnaJersey,
      o.jumlah,
      formatTanggalID(o.tanggalPemesanan),
      o.statusPesanan,
    ]),
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [10, 13, 18], textColor: [255, 255, 255] },
  });
  doc.save(`AJ_WARRIOS_Rekap_Jersey_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportAttendancePDF(
  records: AttendanceRecord[],
  titleSubtitle: string,
  settings?: ClubSettings,
): void {
  const doc = new jsPDF({ orientation: 'landscape' });
  const startY = drawPdfHeader(doc, 'LAPORAN KEHADIRAN ATLET', titleSubtitle, settings);
  autoTable(doc, {
    startY,
    head: [['No', 'Tanggal', 'Hari', 'Kelompok', 'Nama Atlet', 'Status', 'Coach', 'Keterangan']],
    body: records.map((r, idx) => [
      idx + 1,
      formatTanggalID(r.tanggal),
      r.hari,
      r.groupNama,
      r.athleteNama,
      r.status,
      r.coachNama,
      r.keterangan || '-',
    ]),
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [10, 13, 18], textColor: [255, 255, 255] },
  });
  doc.save(`AJ_WARRIOS_Kehadiran_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export type TournamentTemplateType =
  | 'sederhana'
  | 'foto'
  | 'biodata'
  | 'susunan'
  | 'surat'
  | 'nomor'
  | 'tahun';

export interface TournamentDocOptions {
  tournament: Tournament;
  participants: TournamentParticipant[];
  templateType: TournamentTemplateType;
  selectedFields: string[];
  settings?: ClubSettings;
  docDate?: string;
}

export function generateTournamentDocumentPDF(opts: TournamentDocOptions): void {
  const { tournament, participants, templateType, selectedFields, settings } = opts;
  const isLandscape = templateType === 'biodata' || templateType === 'foto' || selectedFields.length > 6;
  const doc = new jsPDF({ orientation: isLandscape ? 'landscape' : 'portrait' });

  const templateTitles: Record<TournamentTemplateType, string> = {
    sederhana: 'DAFTAR PESERTA SEDERHANA',
    foto: 'DAFTAR PESERTA DENGAN FOTO',
    biodata: 'BIODATA ATLET LENGKAP',
    susunan: 'SUSUNAN TIM RESMI',
    surat: 'SURAT PENGANTAR & DAFTAR ATLET',
    nomor: 'DAFTAR PEMAIN & NOMOR PUNGGUNG',
    tahun: 'DAFTAR PESERTA BERDASARKAN TAHUN LAHIR',
  };

  let y = drawPdfHeader(doc, templateTitles[templateType], tournament.namaTurnamen, settings);

  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`Turnamen: ${tournament.namaTurnamen}`, 14, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `Penyelenggara: ${tournament.penyelenggara}  ·  Tingkat: ${tournament.tingkat}  ·  Kategori: ${tournament.kategoriUsia || '-'} ${tournament.kategoriKompetisi || ''}`,
    14,
    y + 5,
  );
  doc.text(
    `Tanggal: ${formatTanggalID(tournament.tanggalPelaksanaan)}  ·  Lokasi: ${tournament.lokasi}  ·  Coach Pendamping: ${tournament.coachPendamping || '-'}`,
    14,
    y + 10,
  );
  y += 16;

  if (templateType === 'surat') {
    doc.setFontSize(9.5);
    const intro = `Dengan hormat, bersama surat ini kami manajemen ${settings?.clubName || 'AJ WARRIOS FUTSAL ACADEMY'} mengirimkan daftar resmi atlet yang akan berpartisipasi dalam kegiatan ${tournament.namaTurnamen} yang diselenggarakan oleh ${tournament.penyelenggara} pada tanggal ${formatTanggalID(tournament.tanggalPelaksanaan)} di ${tournament.lokasi}.`;
    const lines = doc.splitTextToSize(intro, doc.internal.pageSize.getWidth() - 28);
    doc.text(lines, 14, y);
    y += lines.length * 5 + 4;
  }

  const ordered =
    templateType === 'tahun'
      ? [...participants].sort((a, b) => a.tahunLahir - b.tahunLahir || a.namaLengkap.localeCompare(b.namaLengkap))
      : participants;

  const showField = (key: string) => selectedFields.includes(key);
  const head: string[] = ['No'];
  if (showField('foto')) head.push('Foto');
  if (showField('nama')) head.push('Nama Lengkap');
  if (showField('ttl')) head.push('Tempat, Tgl Lahir');
  if (showField('tahun')) head.push('Thn');
  if (showField('sekolah')) head.push('Sekolah');
  if (showField('kelas')) head.push('Kelas');
  if (showField('nomor')) head.push('No.');
  if (showField('posisi')) head.push('Posisi');

  const body = ordered.map((p, idx) => {
    const row: (string | number)[] = [idx + 1];
    if (showField('foto')) row.push(p.fotoUrl ? 'Ada' : '-');
    if (showField('nama')) row.push(p.namaLengkap);
    if (showField('ttl')) row.push(`${p.tempatLahir || '-'}, ${formatTanggalID(p.tanggalLahir)}`);
    if (showField('tahun')) row.push(p.tahunLahir);
    if (showField('sekolah')) row.push(p.sekolah || '-');
    if (showField('kelas')) row.push(p.kelas || '-');
    if (showField('nomor')) row.push(p.nomorPunggungTurnamen ?? p.nomorPunggungUtama ?? '-');
    if (showField('posisi')) row.push(p.posisi);
    return row;
  });

  const fotoColIdx = showField('foto') ? 1 : -1;

  autoTable(doc, {
    startY: y,
    head: [head],
    body,
    styles: {
      fontSize: 8.5,
      cellPadding: fotoColIdx >= 0 ? 4 : 2.5,
      minCellHeight: fotoColIdx >= 0 ? 14 : 8,
      valign: 'middle',
    },
    headStyles: { fillColor: [10, 13, 18], textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: [244, 246, 249] },
    didDrawCell: (data) => {
      if (fotoColIdx >= 0 && data.section === 'body' && data.column.index === fotoColIdx) {
        const p = ordered[data.row.index];
        if (p?.fotoUrl && p.fotoUrl.startsWith('data:image')) {
          try {
            doc.addImage(p.fotoUrl, 'JPEG', data.cell.x + 2, data.cell.y + 1.5, 10, 10);
          } catch {
            // ignore unsupported image encoding in PDF cell
          }
        }
      }
    },
  });

  const finalY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || y + 40) + 12;
  const pageWidth = doc.internal.pageSize.getWidth();
  const signCity = settings?.signCity || 'Jakarta';
  const docDateStr = formatTanggalID(opts.docDate || new Date().toISOString().slice(0, 10));

  if (finalY + 32 < doc.internal.pageSize.getHeight()) {
    doc.setFontSize(9);
    doc.text(`${signCity}, ${docDateStr}`, pageWidth - 65, finalY);
    doc.text(settings?.signOfficialTitle || 'Kepala Akademi AJ WARRIOS', pageWidth - 65, finalY + 5);
    doc.setFont('helvetica', 'bold');
    doc.text(settings?.signOfficialName || tournament.coachPendamping || '________________', pageWidth - 65, finalY + 24);
  }

  const safeTName = tournament.namaTurnamen.replace(/[^a-zA-Z0-9]/g, '_');
  doc.save(`AJ_WARRIOS_${templateType}_${safeTName}.pdf`);
}
