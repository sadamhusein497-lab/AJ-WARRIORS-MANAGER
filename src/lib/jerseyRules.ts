import type { Athlete, NumberRegistryEntry } from '../types';

export interface NumberAvailability {
  number: number;
  available: boolean;
  reason?: string;
  conflictingYear?: number;
  conflictingStatus?: 'locked' | 'confirmed' | 'active';
}

/**
 * Evaluates jersey number availability using the absolute birth-year gap rule:
 * Same number cannot be used if |birthYearA - birthYearB| < minGap (default 3).
 */
export function evaluateJerseyNumbers(params: {
  birthYear: number;
  minNumber: number;
  maxNumber: number;
  minGap: number;
  registryEntries: NumberRegistryEntry[];
  athletes?: Athlete[];
  excludeRefId?: string;
}): NumberAvailability[] {
  const {
    birthYear,
    minNumber,
    maxNumber,
    minGap,
    registryEntries,
    athletes = [],
    excludeRefId,
  } = params;
  const now = Date.now();
  const result: NumberAvailability[] = [];

  for (let num = minNumber; num <= maxNumber; num++) {
    let conflict: NumberAvailability | null = null;

    // 1. Check non-PII number registry (active locks + confirmed reservations)
    for (const entry of registryEntries) {
      if (entry.nomorPunggung !== num) continue;
      if (entry.status === 'cancelled') continue;
      if (excludeRefId && entry.refId === excludeRefId) continue;
      if (entry.status === 'locked' && entry.lockedUntilMs && entry.lockedUntilMs < now) {
        continue; // expired temporary lock
      }
      const gap = Math.abs(entry.tahunLahir - birthYear);
      if (gap < minGap) {
        conflict = {
          number: num,
          available: false,
          conflictingYear: entry.tahunLahir,
          conflictingStatus: entry.status === 'locked' ? 'locked' : 'confirmed',
          reason:
            entry.status === 'locked'
              ? `Sedang dikunci sementara oleh kelahiran ${entry.tahunLahir}`
              : `Digunakan atlet kelahiran ${entry.tahunLahir} (selisih ${gap} thn < ${minGap} thn)`,
        };
        break;
      }
    }

    // 2. Also cross-check active athletes list if available (admin/coach view)
    if (!conflict && athletes.length > 0) {
      for (const ath of athletes) {
        if (ath.statusAtlet !== 'Aktif') continue;
        if (ath.nomorPunggung !== num) continue;
        if (excludeRefId && ath.id === excludeRefId) continue;
        const gap = Math.abs(ath.tahunLahir - birthYear);
        if (gap < minGap) {
          conflict = {
            number: num,
            available: false,
            conflictingYear: ath.tahunLahir,
            conflictingStatus: 'active',
            reason: `Dipakai ${ath.namaLengkap} (${ath.tahunLahir}, selisih ${gap} thn)`,
          };
          break;
        }
      }
    }

    if (conflict) {
      result.push(conflict);
    } else {
      result.push({ number: num, available: true });
    }
  }

  return result;
}
