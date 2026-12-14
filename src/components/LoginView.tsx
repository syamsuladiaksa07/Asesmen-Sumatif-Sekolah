import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Lock,
  MonitorCheck,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { PublicInfo, UserRole } from '../types';

interface LoginViewProps {
  publicInfo: PublicInfo;
  loading: boolean;
  errorMsg: string | null;
  onStudentLogin: (payload: { nama: string; nisn: string; token: string }) => Promise<void>;
  onOperatorLogin: (payload: { username: string; password: string }) => Promise<void>;
}

const HERO_IMAGE_PATH = '/src/assets/images/edu_classroom_banner_1797262706618.jpg';

export function LoginView({
  publicInfo,
  loading,
  errorMsg,
  onStudentLogin,
  onOperatorLogin,
}: LoginViewProps) {
  const [peran, setPeran] = useState<UserRole>('siswa');

  // Form Murid
  const [nama, setNama] = useState('');
  const [nisn, setNisn] = useState('');
  const [token, setToken] = useState('');
  const [showNisn, setShowNisn] = useState(false);

  // Form Operator
  const [opUsername, setOpUsername] = useState('');
  const [opPassword, setOpPassword] = useState('');
  const [showOpPass, setShowOpPass] = useState(false);

  const [formError, setFormError] = useState<string | null>(null);
  const [imgError, setImgError] = useState(false);

  const { config, activeSubjectCount, studentCount } = publicInfo;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (peran === 'siswa') {
      if (!nama.trim()) {
        setFormError('Masukkan Username (Nama Lengkap) Anda terlebih dahulu.');
        return;
      }
      if (!nisn.trim()) {
        setFormError('Masukkan Password (NISN) Anda terlebih dahulu.');
        return;
      }
      if (!token.trim()) {
        setFormError('Masukkan Token Ujian mata pelajaran dari Guru atau Operator.');
        return;
      }
      await onStudentLogin({
        nama: nama.trim(),
        nisn: nisn.trim(),
        token: token.trim().toUpperCase(),
      });
    } else {
      if (!opUsername.trim() || !opPassword) {
        setFormError('Masukkan Username dan Password Operator / Guru.');
        return;
      }
      await onOperatorLogin({
        username: opUsername.trim(),
        password: opPassword,
      });
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-50 via-[#F8FAFC] to-amber-50/40 text-slate-900 flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-slate-200/80 bg-white/95 backdrop-blur-sm">
        <div className="h-1 bg-gradient-to-r from-[#1E40AF] via-[#0EA5E9] to-[#F59E0B]" />
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#1E40AF] text-white flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <span className="text-base sm:text-lg font-bold tracking-tight text-slate-900 truncate">
              {config.schoolName}
            </span>
          </div>
          <div className="hidden sm:flex items-center gap-3 text-sm text-slate-500 whitespace-nowrap shrink-0">
            <span className="font-medium text-blue-800">{config.examTitle}</span>
            <span aria-hidden="true">·</span>
            <span>Tahun Ajaran 2026/2027</span>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:px-6 lg:py-10">
        <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Kolom Kiri: Ilustrasi & Informasi Pendidikan */}
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between shadow-sm">
            <div>
              {/* Hero Illustration */}
              <div className="relative h-52 sm:h-64 bg-gradient-to-r from-sky-100 via-blue-50 to-amber-50 border-b border-slate-200 overflow-hidden">
                {!imgError ? (
                  <img
                    src={HERO_IMAGE_PATH}
                    alt="Ilustrasi pembelajaran digital dan asesmen sekolah"
                    referrerPolicy="no-referrer"
                    onError={() => setImgError(true)}
                    className="w-full h-full object-cover object-center"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-6 text-blue-900">
                    <GraduationCap className="w-14 h-14 mb-2 text-blue-700" />
                    <p className="font-bold text-lg">{config.examTitle}</p>
                  </div>
                )}
              </div>

              <div className="p-6 sm:p-8">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 mb-2">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Portal Asesmen Digital Terawasi</span>
                </div>

                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance mb-3">
                  {config.examTitle}
                </h1>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed mb-6">
                  Selamat datang di sistem evaluasi resmi{' '}
                  <span className="font-semibold text-slate-900">{config.schoolName}</span>.
                  Gunakan Username (Nama Lengkap), Password (NISN), dan Token Mata Pelajaran yang
                  diberikan pengawas.
                </p>

                {/* Highlight Statistik Pendidikan */}
                <div className="grid grid-cols-3 gap-3 py-4 px-4 rounded-xl bg-slate-50 border border-slate-200 mb-6">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-medium text-blue-800 mb-1">
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Mata Pelajaran</span>
                    </div>
                    <p className="text-lg font-bold font-mono tabular-nums text-slate-900">
                      {activeSubjectCount} Mapel
                    </p>
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 mb-1">
                      <Users className="w-3.5 h-3.5" />
                      <span>Murid Terdaftar</span>
                    </div>
                    <p className="text-lg font-bold font-mono tabular-nums text-slate-900">
                      {studentCount} Murid
                    </p>
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-medium text-amber-700 mb-1">
                      <Lock className="w-3.5 h-3.5" />
                      <span>Batas Curang</span>
                    </div>
                    <p className="text-lg font-bold font-mono tabular-nums text-slate-900">
                      Maks. {config.maxViolations}x
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5 text-sm text-slate-600">
                  <p className="font-semibold text-slate-900">Tata Tertib Ujian:</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs sm:text-sm">
                    <div className="p-3 rounded-lg bg-sky-50/70 border border-sky-200/80 text-slate-700">
                      Mode layar penuh aktif otomatis. Dilarang keluar tab atau membuka aplikasi
                      lain.
                    </div>
                    <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200/80 text-slate-700">
                      Mencoba salin teks, klik kanan, atau tutup halaman tercatat langsung ke Guru.
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-6 sm:px-8 py-4 bg-slate-50 border-t border-slate-200 text-xs text-slate-500 flex items-center justify-between">
              <span>Rarowatu Utara · Kabupaten Bombana · Sulawesi Tenggara</span>
              <span className="font-medium text-slate-600">Asesmen Berbasis Komputer</span>
            </div>
          </section>

          {/* Kolom Kanan: Formulir Login Murid / Operator */}
          <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col justify-center shadow-sm">
            <div className="mb-6">
              <h2 className="text-xl font-bold text-slate-900 mb-1">Masuk Ruang Asesmen</h2>
              <p className="text-sm text-slate-600">
                Pilih peran Anda dan masukkan kredensial yang sesuai.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Masuk Sebagai
                </label>
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg border border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      setPeran('siswa');
                      setFormError(null);
                    }}
                    className={`min-h-[42px] px-3 py-2 text-sm font-semibold rounded-md transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                      peran === 'siswa'
                        ? 'bg-[#1E40AF] text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <GraduationCap className="w-4 h-4 shrink-0" />
                    <span>Murid</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPeran('operator');
                      setFormError(null);
                    }}
                    className={`min-h-[42px] px-3 py-2 text-sm font-semibold rounded-md transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                      peran === 'operator'
                        ? 'bg-emerald-700 text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <MonitorCheck className="w-4 h-4 shrink-0" />
                    <span>Operator / Guru</span>
                  </button>
                </div>
              </div>

              {peran === 'siswa' ? (
                <>
                  <div>
                    <label
                      htmlFor="input-nama"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Username (Nama Lengkap Murid)
                    </label>
                    <input
                      id="input-nama"
                      type="text"
                      value={nama}
                      onChange={(e) => setNama(e.target.value)}
                      placeholder="Masukkan nama lengkap sesuai data sekolah"
                      maxLength={80}
                      autoComplete="username"
                      className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="input-nisn"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Password (NISN)
                    </label>
                    <div className="relative">
                      <input
                        id="input-nisn"
                        type={showNisn ? 'text' : 'password'}
                        value={nisn}
                        onChange={(e) => setNisn(e.target.value)}
                        placeholder="Masukkan nomor NISN Anda"
                        maxLength={30}
                        autoComplete="current-password"
                        className="w-full min-h-[44px] pl-3.5 pr-11 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNisn((prev) => !prev)}
                        aria-label={showNisn ? 'Sembunyikan NISN' : 'Lihat NISN'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        {showNisn ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="input-token"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Token Mata Pelajaran
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-amber-600 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="input-token"
                        type="text"
                        value={token}
                        onChange={(e) => setToken(e.target.value.toUpperCase())}
                        placeholder="Contoh: MTK11"
                        maxLength={20}
                        className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-sm font-mono font-bold tracking-wider uppercase bg-amber-50/40 border border-amber-300 rounded-lg text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:normal-case placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-600 focus:border-amber-600"
                      />
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Token akan mengarahkan langsung ke soal mata pelajaran yang diujikan.
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div className="p-3.5 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs sm:text-sm text-emerald-900">
                    Area khusus Guru & Operator sekolah untuk mengelola data murid, mata pelajaran,
                    token ujian, bank soal, dan pantauan pengawasan.
                  </div>

                  <div>
                    <label
                      htmlFor="op-username"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Username Operator / Guru
                    </label>
                    <input
                      id="op-username"
                      type="text"
                      value={opUsername}
                      onChange={(e) => setOpUsername(e.target.value)}
                      placeholder="Masukkan username operator"
                      autoComplete="username"
                      className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-700 focus:border-emerald-700"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="op-password"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Password Operator / Guru
                    </label>
                    <div className="relative">
                      <input
                        id="op-password"
                        type={showOpPass ? 'text' : 'password'}
                        value={opPassword}
                        onChange={(e) => setOpPassword(e.target.value)}
                        placeholder="Masukkan password operator"
                        autoComplete="current-password"
                        className="w-full min-h-[44px] pl-3.5 pr-11 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-700 focus:border-emerald-700"
                      />
                      <button
                        type="button"
                        onClick={() => setShowOpPass((prev) => !prev)}
                        aria-label={showOpPass ? 'Sembunyikan password' : 'Lihat password'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        {showOpPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </>
              )}

              {(formError || errorMsg) && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700 font-medium"
                >
                  {formError || errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className={`w-full min-h-[46px] px-5 py-3 rounded-lg text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60 ${
                  peran === 'siswa'
                    ? 'bg-[#1E40AF] hover:bg-[#1D4ED8]'
                    : 'bg-emerald-700 hover:bg-emerald-800'
                }`}
              >
                <span>
                  {loading
                    ? 'Memverifikasi...'
                    : peran === 'siswa'
                      ? 'Masuk Ruang Ujian'
                      : 'Masuk Dashboard Operator'}
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}
