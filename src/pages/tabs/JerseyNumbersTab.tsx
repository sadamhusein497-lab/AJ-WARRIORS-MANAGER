import { useMemo, useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Unlock } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { evaluateJerseyNumbers } from '../../lib/jerseyRules';
import type { Athlete, ClubSettings, NumberRegistryEntry, UserRole } from '../../types';

interface JerseyNumbersTabProps {
  role: UserRole;
  athletes: Athlete[];
  registryEntries: NumberRegistryEntry[];
  settings: ClubSettings;
  onRefresh: () => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function JerseyNumbersTab({
  role,
  athletes,
  registryEntries,
  settings,
  onRefresh,
  onToast,
}: JerseyNumbersTabProps) {
  const [birthYear, setBirthYear] = useState(2016);
  const [selectedNum, setSelectedNum] = useState<number | null>(null);

  const matrix = useMemo(() => {
    return evaluateJerseyNumbers({
      birthYear,
      minNumber: settings.minJerseyNumber || 1,
      maxNumber: settings.maxJerseyNumber || 99,
      minGap: settings.minBirthYearGap || 3,
      registryEntries,
      athletes,
    });
  }, [birthYear, settings, registryEntries, athletes]);

  const availableCount = matrix.filter((m) => m.available).length;
  const blockedCount = matrix.length - availableCount;

  const activeLocks = useMemo(
    () => registryEntries.filter((e) => e.status === 'locked' || e.status === 'confirmed'),
    [registryEntries],
  );

  const handleRelease = async (entry: NumberRegistryEntry) => {
    try {
      await updateDoc(doc(db, 'number_registry', entry.id), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      onToast('success', `Nomor #${entry.nomorPunggung} (${entry.tahunLahir}) telah dilepaskan.`);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `number_registry/${entry.id}`);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            Sistem Nomor Punggung Otomatis
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Aturan aktif: selisih absolut tahun lahir minimal{' '}
            <strong className="text-slate-800">{settings.minBirthYearGap} tahun</strong> (rentang #{settings.minJerseyNumber}–#{settings.maxJerseyNumber}).
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label className="text-xs font-semibold text-slate-700 whitespace-nowrap">
            Simulasi Tahun Lahir:
          </label>
          <input
            type="number"
            min={1990}
            max={2030}
            value={birthYear}
            onChange={(e) => setBirthYear(Number(e.target.value) || 2016)}
            className="w-24 px-3 py-2 rounded-lg border border-slate-300 font-mono text-sm font-bold text-center tabular-nums"
          />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Nomor Tersedia ({birthYear})</div>
          <div className="font-mono text-2xl font-bold text-emerald-700 tabular-nums mt-1">{availableCount}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Bentrok / Terpakai</div>
          <div className="font-mono text-2xl font-bold text-red-600 tabular-nums mt-1">{blockedCount}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Reservasi Aktif</div>
          <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1">{activeLocks.length}</div>
        </div>
      </div>

      {/* Interactive Matrix */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="font-display text-sm font-bold text-slate-900">
            Peta Ketersediaan Nomor untuk Kelahiran {birthYear}
          </h2>
          <div className="flex items-center gap-4 text-[11px] font-medium text-slate-600">
            <span>Tersedia (putih)</span>
            <span className="text-red-600">Konflik &lt; {settings.minBirthYearGap} thn (merah)</span>
          </div>
        </div>

        <div className="grid grid-cols-5 sm:grid-cols-10 md:grid-cols-11 gap-2">
          {matrix.map((item) => (
            <button
              key={item.number}
              type="button"
              onClick={() => setSelectedNum(item.number)}
              className={`h-11 rounded-lg border font-mono text-sm font-bold tabular-nums transition-colors ${
                item.available
                  ? 'border-slate-200 bg-white text-slate-800 hover:border-[#0066FF] hover:text-[#0066FF]'
                  : 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
              } ${selectedNum === item.number ? 'ring-2 ring-[#0066FF]' : ''}`}
            >
              {item.number}
            </button>
          ))}
        </div>

        {selectedNum !== null && (() => {
          const info = matrix.find((m) => m.number === selectedNum);
          if (!info) return null;
          return (
            <div className="mt-4 p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="font-mono font-bold text-sm text-slate-900 mr-2">#{info.number}</span>
                {info.available ? (
                  <span className="text-emerald-700 font-semibold">
                    Tersedia untuk atlet kelahiran {birthYear} (tidak ada konflik &lt; {settings.minBirthYearGap} tahun).
                  </span>
                ) : (
                  <span className="text-red-700 font-semibold">
                    Tidak tersedia: {info.reason}
                  </span>
                )}
              </div>
              <button type="button" onClick={() => setSelectedNum(null)} className="text-slate-500 hover:text-slate-800 font-medium">
                Tutup
              </button>
            </div>
          );
        })()}
      </div>

      {/* Active Registry Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h2 className="font-display text-sm font-bold text-slate-900">Daftar Nomor Terkunci &amp; Terkonfirmasi</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                <th className="py-2.5 px-4">Nomor</th>
                <th className="py-2.5 px-4">Tahun Lahir</th>
                <th className="py-2.5 px-4">Tipe</th>
                <th className="py-2.5 px-4">Status</th>
                {role === 'admin' && <th className="py-2.5 px-4 text-right">Aksi Admin</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeLocks.length === 0 ? (
                <tr>
                  <td colSpan={role === 'admin' ? 5 : 4} className="py-8 text-center text-slate-400">
                    Belum ada nomor yang terdaftar.
                  </td>
                </tr>
              ) : (
                activeLocks
                  .sort((a, b) => a.nomorPunggung - b.nomorPunggung)
                  .map((e) => (
                    <tr key={e.id}>
                      <td className="py-2.5 px-4 font-mono font-bold text-[#0066FF]">#{e.nomorPunggung}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums">{e.tahunLahir}</td>
                      <td className="py-2.5 px-4 capitalize">{e.refType}</td>
                      <td className="py-2.5 px-4 font-semibold">
                        <span className={e.status === 'confirmed' ? 'text-emerald-700' : 'text-amber-700'}>
                          {e.status === 'confirmed' ? 'Terdaftar' : 'Terkunci Sementara'}
                        </span>
                      </td>
                      {role === 'admin' && (
                        <td className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleRelease(e)}
                            className="inline-flex items-center gap-1 text-red-600 hover:underline font-semibold"
                          >
                            <Unlock className="w-3.5 h-3.5" />
                            Lepaskan Nomor
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
