import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Lock,
  LogOut,
  Maximize2,
  Send,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { bunyiAlarm } from '../lib/alarm';
import { reportViolation, submitStudentExam } from '../lib/api';
import type {
  ExamConfig,
  PublicQuestion,
  QuestionType,
  StudentAnswerValue,
  StudentSession,
} from '../types';

interface ExamViewProps {
  initialSession: StudentSession;
  config: ExamConfig;
  durationSeconds: number;
  questions: PublicQuestion[];
  onExitToLogin: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  pg: 'Pilihan Ganda',
  pg_kompleks: 'Pilihan Ganda Kompleks',
  menjodohkan: 'Menjodohkan',
  esai: 'Esai / Uraian',
};

function isQuestionAnswered(
  q: PublicQuestion,
  ans: StudentAnswerValue | undefined,
): boolean {
  if (ans === undefined || ans === null) return false;
  if (q.type === 'pg') return typeof ans === 'number';
  if (q.type === 'pg_kompleks') return Array.isArray(ans) && ans.length > 0;
  if (q.type === 'menjodohkan') {
    if (typeof ans !== 'object' || Array.isArray(ans)) return false;
    const totalLeft = q.leftItems?.length ?? 0;
    const filled = Object.values(ans).filter((v) => String(v || '').trim().length > 0).length;
    return totalLeft > 0 ? filled === totalLeft : filled > 0;
  }
  if (q.type === 'esai') return typeof ans === 'string' && ans.trim().length > 0;
  return false;
}

export function ExamView({
  initialSession,
  config,
  durationSeconds,
  questions,
  onExitToLogin,
}: ExamViewProps) {
  const [session, setSession] = useState<StudentSession>(initialSession);
  const [examQuestions] = useState<PublicQuestion[]>(() => {
    if (!config.randomizeQuestions) return questions;
    return [...questions].sort(() => Math.random() - 0.5);
  });
  const [answers, setAnswers] = useState<Record<string, StudentAnswerValue>>({});
  const [remainingSeconds, setRemainingSeconds] = useState<number>(durationSeconds);
  const [warningBanner, setWarningBanner] = useState<{
    aksi: string;
    count: number;
  } | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false,
  );
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const sessionRef = useRef(session);
  sessionRef.current = session;
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const wasFullscreenRef = useRef<boolean>(false);
  const lastViolationAtRef = useRef<Record<string, number>>({});
  const autoSubmittedRef = useRef<boolean>(false);
  const warningTimerRef = useRef<number | null>(null);

  const requestFullscreenSafe = useCallback(async () => {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        wasFullscreenRef.current = true;
        setIsFullscreen(true);
      }
    } catch {
      // Browser dapat menolak fullscreen otomatis jika tidak ada interaksi langsung
    }
  }, []);

  useEffect(() => {
    requestFullscreenSafe();
  }, [requestFullscreenSafe]);

  useEffect(() => {
    const eventSource = new EventSource(
      `/api/sessions/${encodeURIComponent(initialSession.id)}/events`,
    );
    eventSource.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data) as {
          type: string;
          session: StudentSession;
        };
        if (parsed.type === 'session_update' && parsed.session) {
          setSession(parsed.session);
        }
      } catch {
        // Abaikan pesan yang tidak valid
      }
    };
    return () => {
      eventSource.close();
    };
  }, [initialSession.id]);

  const triggerViolation = useCallback(
    async (aksi: string) => {
      const current = sessionRef.current;
      if (current.status !== 'active') return;

      const now = Date.now();
      const lastTime = lastViolationAtRef.current[aksi] ?? 0;
      if (now - lastTime < 1500) return;
      lastViolationAtRef.current[aksi] = now;

      bunyiAlarm();

      const optimisticCount = current.violationsCount + 1;
      setWarningBanner({ aksi, count: optimisticCount });
      if (warningTimerRef.current) {
        window.clearTimeout(warningTimerRef.current);
      }
      warningTimerRef.current = window.setTimeout(() => {
        setWarningBanner(null);
      }, 4500);

      try {
        const res = await reportViolation({
          sessionId: current.id,
          aksi,
        });
        setSession(res.session);
      } catch {
        setSession((prev) => ({
          ...prev,
          violationsCount: optimisticCount,
          status: optimisticCount >= config.maxViolations ? 'locked' : prev.status,
        }));
      }
    },
    [config.maxViolations],
  );

  const handleFinalSubmit = useCallback(async () => {
    const current = sessionRef.current;
    if (current.status !== 'active' || submitting) return;

    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await submitStudentExam(current.id, answersRef.current);
      setSession(res.session);
      setShowConfirmModal(false);
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Gagal mengumpulkan jawaban.');
    } finally {
      setSubmitting(false);
    }
  }, [submitting]);

  useEffect(() => {
    if (session.status !== 'active') return;
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          if (!autoSubmittedRef.current) {
            autoSubmittedRef.current = true;
            void handleFinalSubmit();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [session.status, handleFinalSubmit]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden && sessionRef.current.status === 'active') {
        void triggerViolation('Keluar dari Tab Ujian / Ganti Aplikasi');
      }
    };

    const handleFullscreenChange = () => {
      const activeFs = Boolean(document.fullscreenElement);
      setIsFullscreen(activeFs);
      if (activeFs) {
        wasFullscreenRef.current = true;
      } else if (wasFullscreenRef.current && sessionRef.current.status === 'active') {
        void triggerViolation('Keluar dari Mode Fullscreen');
      }
    };

    const handleCopy = (e: ClipboardEvent) => {
      if (sessionRef.current.status !== 'active') return;
      e.preventDefault();
      void triggerViolation('Mencoba Copy Soal');
    };

    const handleCut = (e: ClipboardEvent) => {
      if (sessionRef.current.status !== 'active') return;
      e.preventDefault();
      void triggerViolation('Mencoba Cut Soal');
    };

    const handlePaste = (e: ClipboardEvent) => {
      if (sessionRef.current.status !== 'active') return;
      e.preventDefault();
    };

    const handleContextMenu = (e: MouseEvent) => {
      if (sessionRef.current.status !== 'active') return;
      e.preventDefault();
      void triggerViolation('Klik Kanan / Mencoba Buka Menu');
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (sessionRef.current.status !== 'active') return;
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && ['c', 'x', 'u', 's', 'p'].includes(key)) {
        e.preventDefault();
        void triggerViolation(`Pintasan Keyboard Dilarang (${e.key.toUpperCase()})`);
      } else if (e.key === 'F12') {
        e.preventDefault();
        void triggerViolation('Mencoba Membuka Alat Pengembang (F12)');
      }
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (sessionRef.current.status === 'active') {
        void triggerViolation('Mencoba Menutup / Refresh Halaman');
        e.preventDefault();
        e.returnValue = '';
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('copy', handleCopy);
    document.addEventListener('cut', handleCut);
    document.addEventListener('paste', handlePaste);
    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('copy', handleCopy);
      document.removeEventListener('cut', handleCut);
      document.removeEventListener('paste', handlePaste);
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [triggerViolation]);

  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;
  const formattedTime = `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
  const answeredCount = examQuestions.filter((q) => isQuestionAnswered(q, answers[q.id])).length;
  const totalExamPoints = examQuestions.reduce((acc, q) => acc + (q.points || 10), 0);

  if (session.status === 'locked') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-red-50 via-[#F8FAFC] to-slate-100 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-lg bg-white border border-red-200 rounded-2xl p-6 sm:p-8 text-center shadow-sm">
          <div className="w-14 h-14 mx-auto mb-4 rounded-xl bg-red-50 border border-red-200 flex items-center justify-center text-red-700">
            <Lock className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-bold text-red-700 mb-2">Ujian Terkunci</h1>
          <p className="text-sm text-slate-600 leading-relaxed mb-5">
            Sesi ujian terkunci otomatis karena mencapai batas maksimal pelanggaran (
            <span className="font-mono font-semibold text-red-700">
              {session.violationsCount}/{config.maxViolations}
            </span>
            ).
          </p>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-left text-sm space-y-1.5 mb-5">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Nama Murid</span>
              <span className="font-semibold text-slate-900">{session.nama}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">NISN / Kelas</span>
              <span className="font-mono font-semibold text-slate-900">
                {session.nisn} · Kelas {session.kelas}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Mata Pelajaran</span>
              <span className="font-semibold text-blue-800">{session.subjectName}</span>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-600 mb-6">
            Hubungi Guru / Operator. Jika Operator membuka kunci melalui Dashboard, layar ujian ini
            akan aktif kembali secara otomatis.
          </p>

          <button
            type="button"
            onClick={onExitToLogin}
            className="min-h-[44px] px-5 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Kembali ke Halaman Masuk</span>
          </button>
        </div>
      </div>
    );
  }

  if (session.status === 'submitted') {
    const nilai = session.score ?? 0;
    const earned = session.earnedPoints ?? 0;
    const maxPts = session.maxPoints ?? totalExamPoints;

    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-[#F8FAFC] to-sky-50 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Jawaban Berhasil Dikumpulkan</h1>
              <p className="text-sm text-slate-500">{config.schoolName}</p>
            </div>
          </div>

          <div className="border-y border-slate-200 py-5 my-5 grid grid-cols-2 gap-4">
            <div>
              <p className="text-xs text-slate-500 mb-1">Nama Murid</p>
              <p className="text-sm font-bold text-slate-900">{session.nama}</p>
              <p className="text-xs font-mono text-slate-600 mt-0.5">
                NISN: {session.nisn} · Kelas {session.kelas}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 mb-1">Mata Pelajaran</p>
              <p className="text-sm font-bold text-blue-800">{session.subjectName}</p>
              <p className="text-xs font-mono text-slate-500 mt-0.5">Token: {session.tokenUsed}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500 mb-1">Perolehan Poin</p>
              <p className="text-lg font-bold font-mono tabular-nums text-slate-900">
                {earned} / {maxPts} Poin
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 mb-1">Nilai Sementara</p>
              <p className="text-3xl font-bold font-mono tabular-nums text-emerald-700">{nilai}</p>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs sm:text-sm p-3 rounded-lg bg-slate-50 border border-slate-200 mb-6">
            <span className="text-slate-600">Catatan Pelanggaran</span>
            <span
              className={`font-mono font-bold tabular-nums ${
                session.violationsCount > 0 ? 'text-amber-700' : 'text-emerald-700'
              }`}
            >
              {session.violationsCount} kali
            </span>
          </div>

          <button
            type="button"
            onClick={onExitToLogin}
            className="w-full min-h-[44px] px-5 py-2.5 rounded-lg bg-[#1E40AF] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            Selesai & Keluar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F7FB] text-slate-900 exam-protected flex flex-col">
      {warningBanner && (
        <div
          role="alert"
          className="fixed top-3 left-3 right-3 max-w-2xl mx-auto z-50 bg-red-50 border-2 border-red-600 text-red-900 rounded-xl px-4 py-3 shadow-lg flex items-start gap-3"
        >
          <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-bold text-red-800">
              Indikasi Kecurangan Terdeteksi — Pelanggaran ke-{warningBanner.count}
            </p>
            <p className="text-red-700">
              {warningBanner.aksi}. Aktivitas Anda terekam otomatis di Dashboard Operator.
            </p>
          </div>
        </div>
      )}

      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="h-1 bg-gradient-to-r from-[#1E40AF] via-[#0EA5E9] to-[#10B981]" />
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm sm:text-base font-bold text-slate-900 truncate">
              <UserCheck className="w-4 h-4 text-blue-700 shrink-0" />
              <span className="truncate">{session.nama}</span>
              <span className="text-slate-300 font-normal" aria-hidden="true">
                ·
              </span>
              <span className="text-xs sm:text-sm font-mono font-semibold text-slate-600 shrink-0">
                NISN {session.nisn}
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-600 mt-0.5 truncate">
              <span className="font-semibold text-blue-800 truncate">{session.subjectName}</span>
              <span aria-hidden="true">·</span>
              <span className="shrink-0">Kelas {session.kelas}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {!isFullscreen && (
              <button
                type="button"
                onClick={requestFullscreenSafe}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Layar Penuh</span>
              </button>
            )}

            <div
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs sm:text-sm font-mono font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                remainingSeconds <= 60
                  ? 'bg-red-50 border-red-200 text-red-700'
                  : 'bg-sky-50 border-sky-200 text-sky-900'
              }`}
              title="Sisa waktu ujian"
            >
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>{formattedTime}</span>
            </div>

            <div
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs sm:text-sm font-mono font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                session.violationsCount > 0
                  ? 'bg-red-50 border-red-200 text-red-700'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>
                {session.violationsCount}/{config.maxViolations}
              </span>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-800">
                <BookOpen className="w-4 h-4" />
                <span>{config.examTitle}</span>
              </div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900">{session.subjectName}</h1>
              <p className="text-xs sm:text-sm text-slate-600">
                Peserta: <span className="font-semibold text-slate-900">{session.nama}</span> ·
                NISN: <span className="font-mono font-semibold text-slate-900">{session.nisn}</span>{' '}
                · Kelas <span className="font-semibold text-slate-900">{session.kelas}</span>
              </p>
            </div>
            <div className="text-left sm:text-right shrink-0">
              <p className="text-xs text-slate-500">Total Bobot · Terjawab</p>
              <p className="text-base font-bold font-mono tabular-nums text-blue-800">
                {totalExamPoints} Poin · {answeredCount}/{examQuestions.length}
              </p>
            </div>
          </div>

          {examQuestions.map((item, idx) => {
            const currentAnswer = answers[item.id];
            return (
              <section
                key={item.id}
                id={`soal-${idx + 1}`}
                className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 scroll-mt-24"
              >
                <div className="flex items-start gap-3 mb-4">
                  <span className="w-7 h-7 rounded-md bg-blue-50 border border-blue-200 text-blue-800 font-mono text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                    {idx + 1}
                  </span>
                  <div className="flex-1 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-blue-800">
                        {QUESTION_TYPE_LABELS[item.type]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-amber-700 tabular-nums">
                        Bobot: {item.points} Poin
                      </span>
                    </div>

                    <h2 className="text-base font-semibold text-slate-900 leading-relaxed">
                      {item.q}
                    </h2>

                    {item.imageUrl && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-2 inline-block max-w-full">
                        <img
                          src={item.imageUrl}
                          alt={`Gambar ilustrasi soal nomor ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="max-h-72 w-auto rounded object-contain"
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* MODEL 1: PILIHAN GANDA */}
                {item.type === 'pg' && (
                  <div className="space-y-2.5 pl-0 sm:pl-10">
                    {item.options.map((opt, optIdx) => {
                      const isSelected = currentAnswer === optIdx;
                      return (
                        <label
                          key={optIdx}
                          className={`min-h-[46px] flex items-center gap-3 px-4 py-3 rounded-lg border text-sm cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-blue-50/90 border-blue-700 text-slate-900 font-medium'
                              : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100/80 hover:border-slate-300'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`question-${item.id}`}
                            value={optIdx}
                            checked={isSelected}
                            onChange={() =>
                              setAnswers((prev) => ({
                                ...prev,
                                [item.id]: optIdx,
                              }))
                            }
                            className="sr-only"
                          />
                          <span
                            className={`w-6 h-6 rounded-md font-mono text-xs font-bold flex items-center justify-center shrink-0 border ${
                              isSelected
                                ? 'bg-[#1E40AF] border-[#1E40AF] text-white'
                                : 'bg-white border-slate-300 text-slate-600'
                            }`}
                          >
                            {OPTION_LETTERS[optIdx] || optIdx + 1}
                          </span>
                          <span className="leading-snug">{opt}</span>
                        </label>
                      );
                    })}
                  </div>
                )}

                {/* MODEL 2: PILIHAN GANDA KOMPLEKS */}
                {item.type === 'pg_kompleks' && (
                  <div className="space-y-2.5 pl-0 sm:pl-10">
                    <p className="text-xs text-slate-500">
                      Pilih satu atau lebih jawaban yang benar.
                    </p>
                    {item.options.map((opt, optIdx) => {
                      const selectedList = Array.isArray(currentAnswer) ? currentAnswer : [];
                      const isChecked = selectedList.includes(optIdx);
                      return (
                        <label
                          key={optIdx}
                          className={`min-h-[46px] flex items-center gap-3 px-4 py-3 rounded-lg border text-sm cursor-pointer transition-colors ${
                            isChecked
                              ? 'bg-emerald-50/80 border-emerald-700 text-slate-900 font-medium'
                              : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100/80 hover:border-slate-300'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => {
                              setAnswers((prev) => {
                                const prevArr = Array.isArray(prev[item.id])
                                  ? (prev[item.id] as number[])
                                  : [];
                                const nextArr = isChecked
                                  ? prevArr.filter((x) => x !== optIdx)
                                  : [...prevArr, optIdx];
                                return { ...prev, [item.id]: nextArr };
                              });
                            }}
                            className="sr-only"
                          />
                          <span
                            className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 border ${
                              isChecked
                                ? 'bg-emerald-700 border-emerald-700 text-white'
                                : 'bg-white border-slate-300 text-slate-400'
                            }`}
                          >
                            {isChecked ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : (
                              <span className="font-mono text-xs font-bold text-slate-500">
                                {OPTION_LETTERS[optIdx] || optIdx + 1}
                              </span>
                            )}
                          </span>
                          <span className="leading-snug">{opt}</span>
                        </label>
                      );
                    })}
                  </div>
                )}

                {/* MODEL 3: MENJODOHKAN */}
                {item.type === 'menjodohkan' && (
                  <div className="space-y-3 pl-0 sm:pl-10">
                    <p className="text-xs text-slate-500">
                      Pasangkan setiap pernyataan di sebelah kiri dengan jawaban yang sesuai di sebelah kanan.
                    </p>
                    <div className="space-y-2.5">
                      {(item.leftItems || []).map((leftText, pairIdx) => {
                        const mapVal =
                          currentAnswer &&
                          typeof currentAnswer === 'object' &&
                          !Array.isArray(currentAnswer)
                            ? (currentAnswer as Record<number, string>)
                            : {};
                        const chosenRight = mapVal[pairIdx] ?? '';
                        return (
                          <div
                            key={pairIdx}
                            className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center p-3 rounded-lg bg-slate-50 border border-slate-200"
                          >
                            <div className="text-sm font-medium text-slate-800 flex items-center gap-2">
                              <span className="font-mono text-xs text-slate-400">
                                {pairIdx + 1}.
                              </span>
                              <span>{leftText}</span>
                            </div>
                            <select
                              value={chosenRight}
                              onChange={(e) => {
                                const val = e.target.value;
                                setAnswers((prev) => {
                                  const prevMap =
                                    prev[item.id] &&
                                    typeof prev[item.id] === 'object' &&
                                    !Array.isArray(prev[item.id])
                                      ? (prev[item.id] as Record<number, string>)
                                      : {};
                                  return {
                                    ...prev,
                                    [item.id]: { ...prevMap, [pairIdx]: val },
                                  };
                                });
                              }}
                              className="min-h-[42px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700"
                            >
                              <option value="">-- Pilih Pasangan --</option>
                              {(item.rightOptions || []).map((rightOpt, rIdx) => (
                                <option key={rIdx} value={rightOpt}>
                                  {rightOpt}
                                </option>
                              ))}
                            </select>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* MODEL 4: ESAI / URAIAN */}
                {item.type === 'esai' && (
                  <div className="pl-0 sm:pl-10 space-y-2">
                    <textarea
                      rows={4}
                      value={typeof currentAnswer === 'string' ? currentAnswer : ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setAnswers((prev) => ({
                          ...prev,
                          [item.id]: val,
                        }));
                      }}
                      placeholder="Tuliskan jawaban uraian Anda dengan lengkap dan jelas..."
                      className="w-full p-3.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700 select-text"
                    />
                  </div>
                )}
              </section>
            );
          })}
        </div>

        <aside className="lg:col-span-4 lg:sticky lg:top-24 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <div>
            <h2 className="text-sm font-bold text-slate-900 mb-1">Navigasi Nomor Soal</h2>
            <p className="text-xs text-slate-500">
              Klik nomor untuk melompat ke soal tertentu.
            </p>
          </div>

          <div className="grid grid-cols-5 gap-2">
            {examQuestions.map((q, idx) => {
              const isAnswered = isQuestionAnswered(q, answers[q.id]);
              return (
                <a
                  key={q.id}
                  href={`#soal-${idx + 1}`}
                  className={`min-h-[40px] rounded-lg border font-mono text-xs font-bold flex items-center justify-center transition-colors tabular-nums ${
                    isAnswered
                      ? 'bg-[#1E40AF] border-[#1E40AF] text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {idx + 1}
                </a>
              );
            })}
          </div>

          <div className="pt-4 border-t border-slate-200 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Progres Pengerjaan</span>
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                {answeredCount}/{examQuestions.length}
              </span>
            </div>
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#1E40AF] to-[#10B981] transition-all duration-200"
                style={{
                  width: `${
                    examQuestions.length > 0 ? (answeredCount / examQuestions.length) * 100 : 0
                  }%`,
                }}
              />
            </div>

            {submitError && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {submitError}
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowConfirmModal(true)}
              className="w-full min-h-[46px] px-4 py-3 rounded-lg bg-[#1E40AF] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <Send className="w-4 h-4 shrink-0" />
              <span>Kumpulkan Jawaban</span>
            </button>
          </div>
        </aside>
      </main>

      {showConfirmModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900 mb-2">Kumpulkan Jawaban Ujian?</h2>
            <p className="text-sm text-slate-600 leading-relaxed mb-4">
              Anda telah menjawab{' '}
              <span className="font-semibold text-slate-900 tabular-nums">
                {answeredCount} dari {examQuestions.length}
              </span>{' '}
              soal untuk mata pelajaran{' '}
              <span className="font-semibold text-blue-800">{session.subjectName}</span>.{' '}
              {answeredCount < examQuestions.length
                ? 'Masih ada soal yang belum dijawab. Yakin ingin mengumpulkan sekarang?'
                : 'Semua soal telah dijawab. Jawaban tidak dapat diubah setelah dikumpulkan.'}
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowConfirmModal(false)}
                className="min-h-[42px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 cursor-pointer"
              >
                Periksa Lagi
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleFinalSubmit}
                className="min-h-[42px] px-4 py-2 rounded-lg bg-[#1E40AF] hover:bg-[#1D4ED8] disabled:opacity-60 text-sm font-semibold text-white cursor-pointer"
              >
                {submitting ? 'Mengirim...' : 'Ya, Kumpulkan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
