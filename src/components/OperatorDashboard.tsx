import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Download,
  FileUp,
  ImagePlus,
  KeyRound,
  Lock,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShieldAlert,
  Shuffle,
  Trash2,
  Unlock,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  addStudent,
  bulkAddStudents,
  clearAllExamData,
  deleteStudent,
  fetchOperatorState,
  parseQuestionsDocument,
  saveExamConfig,
  unlockStudentSession,
  updateSessionGrades,
  updateStudent,
  updateSubject,
} from '../lib/api';
import { compressImageToDataUrl } from '../lib/image';
import type {
  ExamConfig,
  ExamStoreState,
  Question,
  QuestionType,
  SessionStatus,
  StudentRecord,
  StudentSession,
} from '../types';

interface OperatorDashboardProps {
  operatorToken: string;
  initialState: ExamStoreState;
  onExitToLogin: () => void;
}

type DashboardTab = 'monitoring' | 'subjects' | 'students' | 'grades';
type StatusFilter = 'all' | SessionStatus;

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

const QUESTION_TYPE_OPTIONS: Array<{ value: QuestionType; label: string }> = [
  { value: 'pg', label: 'Pilihan Ganda' },
  { value: 'pg_kompleks', label: 'Pilihan Ganda Kompleks' },
  { value: 'menjodohkan', label: 'Menjodohkan' },
  { value: 'esai', label: 'Esai / Uraian' },
];

function createEmptyQuestion(subjectId: string, type: QuestionType = 'pg'): Question {
  return {
    id: `${subjectId || 'q'}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    q: '',
    points: type === 'esai' ? 20 : type === 'pg' ? 10 : 15,
    options: ['', '', '', ''],
    correctIndex: 0,
    correctIndices: [0],
    pairs: [
      { left: '', right: '' },
      { left: '', right: '' },
    ],
    answerKeyText: '',
  };
}

export function OperatorDashboard({
  operatorToken,
  initialState,
  onExitToLogin,
}: OperatorDashboardProps) {
  const [state, setState] = useState<ExamStoreState>(initialState);
  const [activeTab, setActiveTab] = useState<DashboardTab>('monitoring');

  // Filter pantauan & nilai
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [gradeSubjectFilter, setGradeSubjectFilter] = useState<string>('all');
  const [refreshing, setRefreshing] = useState(false);
  const [unlockingId, setUnlockingId] = useState<string | null>(null);
  const [showClearModal, setShowClearModal] = useState(false);
  const [clearing, setClearing] = useState(false);

  // Mata Pelajaran & Bank Soal state
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    initialState.subjects[0]?.id ?? '',
  );
  const selectedSubject = useMemo(
    () => state.subjects.find((s) => s.id === selectedSubjectId) ?? state.subjects[0],
    [state.subjects, selectedSubjectId],
  );
  const [draftToken, setDraftToken] = useState(selectedSubject?.token ?? '');
  const [draftActive, setDraftActive] = useState(selectedSubject?.active ?? true);
  const [draftDurationMin, setDraftDurationMin] = useState(
    Math.round((selectedSubject?.durationSeconds ?? 900) / 60),
  );
  const [draftQuestions, setDraftQuestions] = useState<Question[]>(
    selectedSubject?.questions ?? [],
  );
  const [savingSubject, setSavingSubject] = useState(false);
  const [importingDoc, setImportingDoc] = useState(false);
  const [importReplaceMode, setImportReplaceMode] = useState(false);

  // Pengaturan Umum
  const [draftConfig, setDraftConfig] = useState<ExamConfig>(initialState.config);
  const [savingConfig, setSavingConfig] = useState(false);

  // Data Murid state
  const [stuNama, setStuNama] = useState('');
  const [stuNisn, setStuNisn] = useState('');
  const [stuKelas, setStuKelas] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [savingStudent, setSavingStudent] = useState(false);
  const [editingStudent, setEditingStudent] = useState<StudentRecord | null>(null);
  const [bulkText, setBulkText] = useState('');
  const [showBulkPanel, setShowBulkPanel] = useState(false);

  // Modal Koreksi Nilai / Jawaban Esai
  const [reviewingSession, setReviewingSession] = useState<StudentSession | null>(null);
  const [draftReviewScores, setDraftReviewScores] = useState<Record<string, number>>({});
  const [savingReview, setSavingReview] = useState(false);

  const [feedbackMsg, setFeedbackMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setFeedbackMsg({ type, text });
    window.setTimeout(() => {
      setFeedbackMsg((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  useEffect(() => {
    if (!selectedSubject) return;
    setDraftToken(selectedSubject.token);
    setDraftActive(selectedSubject.active);
    setDraftDurationMin(Math.max(1, Math.round(selectedSubject.durationSeconds / 60)));
    setDraftQuestions(
      selectedSubject.questions.map((q) => ({
        ...q,
        options: q.options?.length ? [...q.options] : ['', '', '', ''],
        correctIndices: q.correctIndices?.length ? [...q.correctIndices] : [q.correctIndex ?? 0],
        pairs: q.pairs?.length
          ? q.pairs.map((p) => ({ ...p }))
          : [
              { left: '', right: '' },
              { left: '', right: '' },
            ],
      })),
    );
  }, [selectedSubject?.id]);

  useEffect(() => {
    const eventSource = new EventSource(
      `/api/operator/events?token=${encodeURIComponent(operatorToken)}`,
    );
    eventSource.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data) as {
          type: string;
          state: ExamStoreState;
        };
        if (parsed.type === 'state_update' && parsed.state) {
          setState(parsed.state);
        }
      } catch {
        // Abaikan event malformed
      }
    };
    return () => {
      eventSource.close();
    };
  }, [operatorToken]);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      const fresh = await fetchOperatorState(operatorToken);
      setState(fresh);
      showToast('success', 'Data pantauan diperbarui.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal memuat ulang data.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleUnlock = async (sessionId: string, nama: string) => {
    setUnlockingId(sessionId);
    try {
      await unlockStudentSession(operatorToken, sessionId);
      showToast('success', `Kunci ujian ${nama} berhasil dibuka.`);
    } catch {
      showToast('error', `Gagal membuka kunci ujian ${nama}.`);
    } finally {
      setUnlockingId(null);
    }
  };

  const handleClearData = async () => {
    setClearing(true);
    try {
      await clearAllExamData(operatorToken);
      setShowClearModal(false);
      showToast('success', 'Seluruh sesi ujian dan log pelanggaran telah dihapus.');
    } catch {
      showToast('error', 'Gagal menghapus data ujian.');
    } finally {
      setClearing(false);
    }
  };

  const handleRandomToken = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setDraftToken(code);
  };

  const handleAddQuestion = (type: QuestionType = 'pg') => {
    setDraftQuestions((prev) => [...prev, createEmptyQuestion(selectedSubject?.id || 'q', type)]);
  };

  const handleDocumentUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.docx') && !lower.endsWith('.pdf') && !lower.endsWith('.txt')) {
      showToast('error', 'Gunakan file Word (.docx) atau PDF (.pdf) untuk impor soal otomatis.');
      return;
    }

    setImportingDoc(true);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Gagal membaca file.'));
        reader.onload = () => {
          const result = String(reader.result || '');
          const commaIdx = result.indexOf(',');
          resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
        };
        reader.readAsDataURL(file);
      });

      const res = await parseQuestionsDocument(operatorToken, {
        fileName: file.name,
        mimeType: file.type,
        base64Data,
      });

      const normalized = res.questions.map((q) => ({
        ...q,
        options: q.options?.length ? q.options : ['', '', '', ''],
        correctIndices: q.correctIndices?.length ? q.correctIndices : [q.correctIndex ?? 0],
        pairs: q.pairs?.length
          ? q.pairs
          : [
              { left: '', right: '' },
              { left: '', right: '' },
            ],
      }));

      setDraftQuestions((prev) => (importReplaceMode ? normalized : [...prev, ...normalized]));
      showToast(
        'success',
        `${normalized.length} soal berhasil diinput otomatis dari "${file.name}". Periksa lalu klik Simpan Mapel & Soal.`,
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal mengekstrak soal dari dokumen.');
    } finally {
      setImportingDoc(false);
    }
  };

  const handleQuestionImageUpload = async (qIdx: number, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const dataUrl = await compressImageToDataUrl(file);
      setDraftQuestions((prev) =>
        prev.map((item, idx) => (idx === qIdx ? { ...item, imageUrl: dataUrl } : item)),
      );
      showToast('success', `Gambar soal nomor ${qIdx + 1} berhasil dimuat.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal memproses gambar.');
    }
  };

  const handleSaveSubject = async () => {
    if (!selectedSubject) return;
    const cleanedToken = draftToken.trim().toUpperCase();
    if (!cleanedToken) {
      showToast('error', 'Token mata pelajaran wajib diisi.');
      return;
    }

    setSavingSubject(true);
    try {
      const res = await updateSubject(operatorToken, selectedSubject.id, {
        token: cleanedToken,
        active: draftActive,
        durationSeconds: Math.max(60, draftDurationMin * 60),
        questions: draftQuestions,
      });
      setDraftToken(res.subject.token);
      setDraftQuestions(
        res.subject.questions.map((q) => ({
          ...q,
          options: q.options?.length ? [...q.options] : ['', '', '', ''],
          correctIndices: q.correctIndices?.length ? [...q.correctIndices] : [q.correctIndex ?? 0],
          pairs: q.pairs?.length
            ? q.pairs.map((p) => ({ ...p }))
            : [
                { left: '', right: '' },
                { left: '', right: '' },
              ],
        })),
      );
      showToast(
        'success',
        `Mata pelajaran ${res.subject.name} (Token: ${res.subject.token}) berhasil disimpan.`,
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal menyimpan mata pelajaran.');
    } finally {
      setSavingSubject(false);
    }
  };

  const handleSaveConfig = async () => {
    setSavingConfig(true);
    try {
      const res = await saveExamConfig(operatorToken, draftConfig);
      setDraftConfig(res.config);
      showToast('success', 'Pengaturan umum sekolah berhasil diperbarui.');
    } catch {
      showToast('error', 'Gagal menyimpan pengaturan umum.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleAddOrUpdateStudent = async (e: FormEvent) => {
    e.preventDefault();
    if (!stuNama.trim() || !stuNisn.trim() || !stuKelas.trim()) {
      showToast('error', 'Nama Lengkap, NISN, dan Kelas wajib diisi.');
      return;
    }
    setSavingStudent(true);
    try {
      if (editingStudent) {
        await updateStudent(operatorToken, editingStudent.id, {
          nama: stuNama.trim(),
          nisn: stuNisn.trim(),
          kelas: stuKelas.trim(),
        });
        showToast('success', `Data murid ${stuNama.trim()} berhasil diperbarui.`);
        setEditingStudent(null);
      } else {
        await addStudent(operatorToken, {
          nama: stuNama.trim(),
          nisn: stuNisn.trim(),
          kelas: stuKelas.trim(),
        });
        showToast('success', `Murid ${stuNama.trim()} berhasil ditambahkan.`);
      }
      setStuNama('');
      setStuNisn('');
      setStuKelas('');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal menyimpan data murid.');
    } finally {
      setSavingStudent(false);
    }
  };

  const handleBulkImport = async () => {
    const lines = bulkText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    const parsed = lines
      .map((line) => {
        const parts = line.includes('\t') ? line.split('\t') : line.split(/[,;]/);
        return {
          nama: (parts[0] ?? '').trim(),
          nisn: (parts[1] ?? '').trim(),
          kelas: (parts[2] ?? '').trim() || '-',
        };
      })
      .filter((item) => item.nama && item.nisn);

    if (parsed.length === 0) {
      showToast('error', 'Format tidak valid. Gunakan: Nama, NISN, Kelas per baris.');
      return;
    }

    setSavingStudent(true);
    try {
      const res = await bulkAddStudents(operatorToken, parsed);
      setBulkText('');
      setShowBulkPanel(false);
      showToast('success', `${res.addedCount} murid baru berhasil ditambahkan.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal mengimpor data murid.');
    } finally {
      setSavingStudent(false);
    }
  };

  const handleDeleteStudent = async (student: StudentRecord) => {
    try {
      await deleteStudent(operatorToken, student.id);
      showToast('success', `Data murid ${student.nama} telah dihapus.`);
    } catch {
      showToast('error', 'Gagal menghapus data murid.');
    }
  };

  const openReviewModal = (session: StudentSession) => {
    setReviewingSession(session);
    setDraftReviewScores({ ...(session.questionScores || {}) });
  };

  const handleSaveReviewGrades = async () => {
    if (!reviewingSession) return;
    setSavingReview(true);
    try {
      await updateSessionGrades(operatorToken, reviewingSession.id, draftReviewScores);
      setReviewingSession(null);
      showToast('success', `Nilai akhir ${reviewingSession.nama} berhasil diperbarui.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal menyimpan koreksi nilai.');
    } finally {
      setSavingReview(false);
    }
  };

  const handleDownloadViolationsCsv = () => {
    const header = ['Nama', 'NISN', 'Kelas', 'Mata Pelajaran', 'Pelanggaran', 'Ke', 'Waktu'];
    const rows = state.violations.map((v) => [
      `"${v.nama.replace(/"/g, '""')}"`,
      `"${v.nisn}"`,
      `"${v.kelas.replace(/"/g, '""')}"`,
      `"${v.subjectName.replace(/"/g, '""')}"`,
      `"${v.aksi.replace(/"/g, '""')}"`,
      String(v.violationNumber),
      `"${v.waktu}"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'log-pelanggaran-asesmen.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadGradesCsv = () => {
    const header = [
      'Nama',
      'NISN',
      'Kelas',
      'Mata Pelajaran',
      'Poin Diperoleh',
      'Poin Maksimal',
      'Nilai',
      'Pelanggaran',
      'Status',
    ];
    const rows = filteredSubmittedSessions.map((s) => [
      `"${s.nama.replace(/"/g, '""')}"`,
      `"${s.nisn}"`,
      `"${s.kelas.replace(/"/g, '""')}"`,
      `"${s.subjectName.replace(/"/g, '""')}"`,
      String(s.earnedPoints ?? 0),
      String(s.maxPoints ?? 0),
      String(s.score ?? 0),
      String(s.violationsCount),
      s.violationsCount === 0 ? '"Bersih"' : `"${s.violationsCount} Pelanggaran"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'rekap-nilai-asesmen.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const stats = useMemo(() => {
    const activeCount = state.sessions.filter((s) => s.status === 'active').length;
    const submittedCount = state.sessions.filter((s) => s.status === 'submitted').length;
    const lockedCount = state.sessions.filter((s) => s.status === 'locked').length;
    const totalViolations = state.violations.length;
    return { activeCount, submittedCount, lockedCount, totalViolations };
  }, [state.sessions, state.violations]);

  const totalDraftPoints = useMemo(
    () => draftQuestions.reduce((sum, q) => sum + (Number(q.points) || 0), 0),
    [draftQuestions],
  );

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.sessions.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.nama.toLowerCase().includes(q) ||
        s.nisn.toLowerCase().includes(q) ||
        s.kelas.toLowerCase().includes(q) ||
        s.subjectName.toLowerCase().includes(q)
      );
    });
  }, [state.sessions, searchQuery, statusFilter]);

  const filteredViolations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.violations.filter((v) => {
      if (!q) return true;
      return (
        v.nama.toLowerCase().includes(q) ||
        v.nisn.toLowerCase().includes(q) ||
        v.kelas.toLowerCase().includes(q) ||
        v.subjectName.toLowerCase().includes(q) ||
        v.aksi.toLowerCase().includes(q)
      );
    });
  }, [state.violations, searchQuery]);

  const filteredSubmittedSessions = useMemo(() => {
    return state.sessions.filter((s) => {
      if (s.status !== 'submitted') return false;
      if (gradeSubjectFilter !== 'all' && s.subjectId !== gradeSubjectFilter) return false;
      return true;
    });
  }, [state.sessions, gradeSubjectFilter]);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return state.students;
    return state.students.filter(
      (s) =>
        s.nama.toLowerCase().includes(q) ||
        s.nisn.toLowerCase().includes(q) ||
        s.kelas.toLowerCase().includes(q),
    );
  }, [state.students, studentSearch]);

  const reviewingSubject = useMemo(() => {
    if (!reviewingSession) return undefined;
    return state.subjects.find((sub) => sub.id === reviewingSession.subjectId);
  }, [reviewingSession, state.subjects]);

  return (
    <div className="min-h-screen bg-[#F4F7FB] text-slate-900 flex flex-col">
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="h-1 bg-gradient-to-r from-[#1E40AF] via-[#10B981] to-[#F59E0B]" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <span className="text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Dashboard Operator
          </span>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('monitoring')}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'monitoring'
                  ? 'border-[#1E40AF] text-[#1E40AF] font-semibold'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Pantauan Langsung
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('subjects')}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'subjects'
                  ? 'border-[#1E40AF] text-[#1E40AF] font-semibold'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Mata Pelajaran & Soal
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('students')}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'students'
                  ? 'border-[#1E40AF] text-[#1E40AF] font-semibold'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Data Murid
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('grades')}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'grades'
                  ? 'border-[#1E40AF] text-[#1E40AF] font-semibold'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Rekap Nilai
            </button>
          </nav>

          <button
            type="button"
            onClick={onExitToLogin}
            className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-700 inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Keluar</span>
          </button>
        </div>

        <div className="flex md:hidden border-t border-slate-200 bg-white px-4 overflow-x-auto gap-5">
          {(
            [
              ['monitoring', 'Pantauan'],
              ['subjects', 'Mapel & Soal'],
              ['students', 'Data Murid'],
              ['grades', 'Rekap Nilai'],
            ] as const
          ).map(([tabKey, label]) => (
            <button
              key={tabKey}
              type="button"
              onClick={() => setActiveTab(tabKey)}
              className={`py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap shrink-0 ${
                activeTab === tabKey
                  ? 'border-[#1E40AF] text-[#1E40AF]'
                  : 'border-transparent text-slate-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">
              {state.config.schoolName} · {state.config.examTitle}
            </p>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
              {activeTab === 'monitoring' && 'Pantauan Ujian & Pelanggaran Langsung'}
              {activeTab === 'subjects' && 'Mata Pelajaran, Token & Bank Soal'}
              {activeTab === 'students' && 'Manajemen Data Murid & NISN'}
              {activeTab === 'grades' && 'Rekapitulasi & Koreksi Nilai Murid'}
            </h1>
          </div>

          {activeTab === 'monitoring' && (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleManualRefresh}
                disabled={refreshing}
                className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-700 inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                <span>Refresh Data</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadViolationsCsv}
                disabled={state.violations.length === 0}
                className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs sm:text-sm font-semibold text-slate-700 inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Unduh Log CSV</span>
              </button>
              <button
                type="button"
                onClick={() => setShowClearModal(true)}
                disabled={state.sessions.length === 0 && state.violations.length === 0}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Hapus Semua Data</span>
              </button>
            </div>
          )}
        </div>

        {feedbackMsg && (
          <div
            role="status"
            className={`px-4 py-3 rounded-lg border text-sm font-medium ${
              feedbackMsg.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            {feedbackMsg.text}
          </div>
        )}

        {/* TAB 1: PANTAUAN LANGSUNG */}
        {activeTab === 'monitoring' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-4 sm:p-5">
                <p className="text-xs font-semibold text-sky-900 mb-1">Sedang Mengerjakan</p>
                <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#1E40AF]">
                  {stats.activeCount}
                </p>
              </div>
              <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 sm:p-5">
                <p className="text-xs font-semibold text-emerald-900 mb-1">Sudah Mengumpulkan</p>
                <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-emerald-700">
                  {stats.submittedCount}
                </p>
              </div>
              <div className="bg-red-50/70 border border-red-200 rounded-xl p-4 sm:p-5">
                <p className="text-xs font-semibold text-red-900 mb-1">Terkunci (Pelanggaran)</p>
                <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-red-700">
                  {stats.lockedCount}
                </p>
              </div>
              <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 sm:p-5">
                <p className="text-xs font-semibold text-amber-900 mb-1">Total Pelanggaran</p>
                <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-amber-700">
                  {stats.totalViolations}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama, NISN, kelas, atau mata pelajaran..."
                  className="w-full min-h-[42px] pl-10 pr-4 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700"
                />
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg self-start sm:self-auto">
                {(
                  [
                    ['all', 'Semua'],
                    ['active', 'Mengerjakan'],
                    ['locked', 'Terkunci'],
                    ['submitted', 'Selesai'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setStatusFilter(val)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      statusFilter === val
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">Status Peserta Ujian</h2>
                <span className="text-xs text-slate-500 tabular-nums">
                  {filteredSessions.length} sesi
                </span>
              </div>

              {filteredSessions.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  Belum ada murid yang masuk ruang ujian atau sesuai filter.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4">Nama Murid</th>
                        <th className="py-3 px-4">NISN</th>
                        <th className="py-3 px-4">Kelas</th>
                        <th className="py-3 px-4">Mata Pelajaran</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Pelanggaran</th>
                        <th className="py-3 px-4 text-right">Nilai</th>
                        <th className="py-3 px-4 text-right">Tindakan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredSessions.map((s) => (
                        <tr key={s.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-semibold text-slate-900">{s.nama}</td>
                          <td className="py-3 px-4 font-mono text-xs text-slate-600">{s.nisn}</td>
                          <td className="py-3 px-4 text-slate-600">{s.kelas}</td>
                          <td className="py-3 px-4 font-medium text-blue-800">{s.subjectName}</td>
                          <td className="py-3 px-4">
                            {s.status === 'active' && (
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-800">
                                <ClipboardList className="w-3.5 h-3.5" />
                                <span>Mengerjakan</span>
                              </span>
                            )}
                            {s.status === 'locked' && (
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
                                <Lock className="w-3.5 h-3.5" />
                                <span>Terkunci</span>
                              </span>
                            )}
                            {s.status === 'submitted' && (
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Selesai</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            <span
                              className={
                                s.violationsCount > 0 ? 'font-bold text-red-700' : 'text-slate-600'
                              }
                            >
                              {s.violationsCount} / {state.config.maxViolations}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                            {typeof s.score === 'number' ? s.score : '—'}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {s.status === 'locked' ? (
                              <button
                                type="button"
                                disabled={unlockingId === s.id}
                                onClick={() => handleUnlock(s.id, s.nama)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#1E40AF] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                              >
                                <Unlock className="w-3.5 h-3.5" />
                                <span>{unlockingId === s.id ? 'Membuka...' : 'Buka Kunci'}</span>
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-red-600" />
                  <h2 className="text-sm font-bold text-slate-900">
                    Riwayat Pelanggaran Terekam (Live)
                  </h2>
                </div>
                <span className="text-xs text-slate-500 tabular-nums">
                  {filteredViolations.length} catatan
                </span>
              </div>

              {filteredViolations.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  Belum ada pelanggaran tercatat. Semua aktivitas peserta terpantau aman.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4">Nama & NISN</th>
                        <th className="py-3 px-4">Kelas</th>
                        <th className="py-3 px-4">Mata Pelajaran</th>
                        <th className="py-3 px-4">Jenis Pelanggaran</th>
                        <th className="py-3 px-4 text-right">Ke-</th>
                        <th className="py-3 px-4 text-right">Waktu</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredViolations.map((v) => (
                        <tr key={v.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4">
                            <p className="font-semibold text-slate-900">{v.nama}</p>
                            <p className="font-mono text-xs text-slate-500">{v.nisn}</p>
                          </td>
                          <td className="py-3 px-4 text-slate-600">{v.kelas}</td>
                          <td className="py-3 px-4 text-slate-700 font-medium">{v.subjectName}</td>
                          <td className="py-3 px-4 text-red-700 font-medium">
                            <span className="inline-flex items-center gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>{v.aksi}</span>
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                            {v.violationNumber}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                            {v.waktu}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: MATA PELAJARAN, TOKEN, IMPOR WORD/PDF & BANK SOAL */}
        {activeTab === 'subjects' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <aside className="lg:col-span-4 space-y-4">
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3.5 bg-gradient-to-r from-[#1E40AF] to-[#0284C7] text-white">
                  <h2 className="text-sm font-bold flex items-center gap-2">
                    <BookOpen className="w-4 h-4" />
                    <span>Daftar Mata Pelajaran ({state.subjects.length})</span>
                  </h2>
                  <p className="text-xs text-sky-100 mt-0.5">
                    Pilih mata pelajaran untuk mengatur Token dan Soal.
                  </p>
                </div>

                <div className="divide-y divide-slate-200 max-h-[540px] overflow-y-auto">
                  {state.subjects.map((sub) => {
                    const isSelected = sub.id === selectedSubject?.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setSelectedSubjectId(sub.id)}
                        className={`w-full text-left px-4 py-3 transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                          isSelected ? 'bg-blue-50' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <p
                            className={`text-sm font-semibold truncate ${
                              isSelected ? 'text-[#1E40AF]' : 'text-slate-900'
                            }`}
                          >
                            {sub.name}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                            {sub.questions.length} soal · {sub.active ? 'Aktif' : 'Nonaktif'}
                          </p>
                        </div>
                        <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-amber-50 border border-amber-200 text-amber-800 shrink-0">
                          {sub.token}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900 pb-2 border-b border-slate-200">
                  <Settings className="w-4 h-4 text-slate-600" />
                  <span>Pengaturan Umum Asesmen</span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Sekolah
                  </label>
                  <input
                    type="text"
                    value={draftConfig.schoolName}
                    onChange={(e) =>
                      setDraftConfig((prev) => ({ ...prev, schoolName: e.target.value }))
                    }
                    className="w-full min-h-[38px] px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Judul Asesmen
                  </label>
                  <input
                    type="text"
                    value={draftConfig.examTitle}
                    onChange={(e) =>
                      setDraftConfig((prev) => ({ ...prev, examTitle: e.target.value }))
                    }
                    className="w-full min-h-[38px] px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3 items-center">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Batas Curang
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={draftConfig.maxViolations}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          maxViolations: Math.max(1, Math.min(10, Number(e.target.value || 3))),
                        }))
                      }
                      className="w-full min-h-[38px] px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 pt-4 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftConfig.randomizeQuestions}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          randomizeQuestions: e.target.checked,
                        }))
                      }
                      className="w-4 h-4 accent-[#1E40AF]"
                    />
                    <span>Acak Soal</span>
                  </label>
                </div>

                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={handleSaveConfig}
                  className="w-full min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  {savingConfig ? 'Menyimpan...' : 'Simpan Pengaturan Umum'}
                </button>
              </div>
            </aside>

            {selectedSubject && (
              <div className="lg:col-span-8 space-y-5">
                {/* Pengaturan Mapel & Token */}
                <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                    <div>
                      <p className="text-xs font-semibold text-blue-700">Pengaturan Mata Pelajaran</p>
                      <h2 className="text-lg font-bold text-slate-900">{selectedSubject.name}</h2>
                    </div>

                    <button
                      type="button"
                      disabled={savingSubject}
                      onClick={handleSaveSubject}
                      className="min-h-[42px] px-5 py-2 rounded-lg bg-[#1E40AF] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      <span>{savingSubject ? 'Menyimpan...' : 'Simpan Mapel & Soal'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Token Ujian Mapel
                      </label>
                      <div className="flex gap-1.5">
                        <div className="relative flex-1">
                          <KeyRound className="w-4 h-4 text-amber-600 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={draftToken}
                            onChange={(e) => setDraftToken(e.target.value.toUpperCase())}
                            maxLength={20}
                            className="w-full min-h-[42px] pl-9 pr-3 py-2 text-sm font-mono font-bold uppercase bg-amber-50/50 border border-amber-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-600"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleRandomToken}
                          title="Acak Token Baru"
                          className="min-h-[42px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
                        >
                          <Shuffle className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Durasi Ujian (Menit)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={180}
                        value={draftDurationMin}
                        onChange={(e) =>
                          setDraftDurationMin(Math.max(1, Number(e.target.value || 15)))
                        }
                        className="w-full min-h-[42px] px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Status Akses Token
                      </label>
                      <button
                        type="button"
                        onClick={() => setDraftActive((prev) => !prev)}
                        className={`w-full min-h-[42px] px-3 py-2 rounded-lg border text-sm font-semibold cursor-pointer transition-colors ${
                          draftActive
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                            : 'bg-slate-100 border-slate-300 text-slate-600'
                        }`}
                      >
                        {draftActive ? 'Aktif (Bisa Diujikan)' : 'Nonaktif (Ditutup)'}
                      </button>
                    </div>
                  </div>
                </section>

                {/* Panel Impor Otomatis dari File Word (.docx) atau PDF (.pdf) */}
                <section className="bg-gradient-to-r from-sky-50 via-white to-emerald-50/70 border border-sky-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <FileUp className="w-4 h-4 text-[#1E40AF]" />
                      <span>Impor Soal Otomatis dari File Word (.docx) atau PDF (.pdf)</span>
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Unggah file naskah soal Anda. Pertanyaan, model soal, pilihan jawaban, kunci
                      jawaban, dan poin akan terinput otomatis ke daftar soal.
                    </p>
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 pt-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={importReplaceMode}
                        onChange={(e) => setImportReplaceMode(e.target.checked)}
                        className="w-3.5 h-3.5 accent-[#1E40AF]"
                      />
                      <span>Ganti seluruh soal yang ada saat impor (jika tidak dicentang, soal akan ditambahkan)</span>
                    </label>
                  </div>

                  <label
                    className={`min-h-[44px] px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer transition-colors ${
                      importingDoc ? 'opacity-60 pointer-events-none' : ''
                    }`}
                  >
                    <Upload className="w-4 h-4" />
                    <span>
                      {importingDoc ? 'Memproses Dokumen...' : 'Upload Word / PDF'}
                    </span>
                    <input
                      type="file"
                      accept=".docx,.pdf,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      onChange={handleDocumentUpload}
                      disabled={importingDoc}
                      className="sr-only"
                    />
                  </label>
                </section>

                {/* Daftar Soal */}
                <section className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        Bank Soal — {selectedSubject.name}
                      </h3>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {draftQuestions.length} Butir Soal · Total Bobot: {totalDraftPoints} Poin
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleAddQuestion('pg')}
                        className="min-h-[40px] px-3.5 py-2 rounded-lg border border-blue-300 bg-blue-50 hover:bg-blue-100 text-xs font-semibold text-blue-900 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Tambah Soal</span>
                      </button>
                    </div>
                  </div>

                  {draftQuestions.length === 0 ? (
                    <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
                      Belum ada soal pada mata pelajaran ini. Klik "Tambah Soal" atau unggah file
                      Word/PDF di atas.
                    </div>
                  ) : (
                    draftQuestions.map((question, qIdx) => (
                      <div
                        key={question.id}
                        className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
                      >
                        {/* Baris Kontrol Tipe Soal & Poin */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                          <div className="flex flex-wrap items-center gap-3">
                            <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-blue-50 text-blue-900 border border-blue-200 tabular-nums">
                              No. {qIdx + 1}
                            </span>

                            <div className="flex items-center gap-1.5">
                              <label className="text-xs font-semibold text-slate-600">
                                Model:
                              </label>
                              <select
                                value={question.type}
                                onChange={(e) => {
                                  const nextType = e.target.value as QuestionType;
                                  setDraftQuestions((prev) =>
                                    prev.map((item, idx) =>
                                      idx === qIdx ? { ...item, type: nextType } : item,
                                    ),
                                  );
                                }}
                                className="min-h-[36px] px-2.5 py-1 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-lg text-slate-800"
                              >
                                {QUESTION_TYPE_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <label className="text-xs font-semibold text-slate-600">
                                Poin:
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={1000}
                                value={question.points}
                                onChange={(e) => {
                                  const val = Math.max(1, Number(e.target.value || 1));
                                  setDraftQuestions((prev) =>
                                    prev.map((item, idx) =>
                                      idx === qIdx ? { ...item, points: val } : item,
                                    ),
                                  );
                                }}
                                className="w-20 min-h-[36px] px-2.5 py-1 text-xs font-mono font-bold bg-amber-50/60 border border-amber-300 rounded-lg text-amber-900 tabular-nums"
                              />
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setDraftQuestions((prev) => prev.filter((_, idx) => idx !== qIdx))
                            }
                            className="min-h-[36px] px-3 py-1 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                          >
                            Hapus Soal
                          </button>
                        </div>

                        {/* Pertanyaan & Gambar */}
                        <div className="space-y-3">
                          <textarea
                            rows={2}
                            value={question.q}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDraftQuestions((prev) =>
                                prev.map((item, idx) =>
                                  idx === qIdx ? { ...item, q: val } : item,
                                ),
                              );
                            }}
                            placeholder="Tulis teks pertanyaan atau instruksi soal..."
                            className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                          />

                          <div className="flex flex-wrap items-center gap-3">
                            <label className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-2 cursor-pointer">
                              <ImagePlus className="w-4 h-4 text-blue-700" />
                              <span>{question.imageUrl ? 'Ganti Gambar' : 'Tambah Gambar Soal'}</span>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => handleQuestionImageUpload(qIdx, e)}
                                className="sr-only"
                              />
                            </label>

                            {question.imageUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftQuestions((prev) =>
                                    prev.map((item, idx) =>
                                      idx === qIdx ? { ...item, imageUrl: undefined } : item,
                                    ),
                                  )
                                }
                                className="min-h-[36px] px-3 py-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>Hapus Gambar</span>
                              </button>
                            )}
                          </div>

                          {question.imageUrl && (
                            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2 inline-block max-w-full">
                              <img
                                src={question.imageUrl}
                                alt={`Pratinjau gambar soal ${qIdx + 1}`}
                                referrerPolicy="no-referrer"
                                className="max-h-52 w-auto rounded object-contain"
                              />
                            </div>
                          )}
                        </div>

                        {/* EDITOR: PILIHAN GANDA */}
                        {question.type === 'pg' && (
                          <div className="space-y-3">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {question.options.map((opt, optIdx) => {
                                const isCorrect = question.correctIndex === optIdx;
                                return (
                                  <div key={optIdx} className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setDraftQuestions((prev) =>
                                          prev.map((item, idx) =>
                                            idx === qIdx ? { ...item, correctIndex: optIdx } : item,
                                          ),
                                        )
                                      }
                                      title="Tandai sebagai kunci jawaban benar"
                                      className={`w-9 h-10 rounded-lg border font-mono text-xs font-bold shrink-0 cursor-pointer transition-colors ${
                                        isCorrect
                                          ? 'bg-emerald-600 border-emerald-600 text-white'
                                          : 'bg-slate-50 border-slate-300 text-slate-600 hover:bg-slate-100'
                                      }`}
                                    >
                                      {OPTION_LETTERS[optIdx] || optIdx + 1}
                                    </button>
                                    <input
                                      type="text"
                                      value={opt}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setDraftQuestions((prev) =>
                                          prev.map((item, idx) =>
                                            idx === qIdx
                                              ? {
                                                  ...item,
                                                  options: item.options.map((o, oIdx) =>
                                                    oIdx === optIdx ? val : o,
                                                  ),
                                                }
                                              : item,
                                          ),
                                        );
                                      }}
                                      placeholder={`Pilihan ${OPTION_LETTERS[optIdx] || optIdx + 1}`}
                                      className="flex-1 min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                                    />
                                  </div>
                                );
                              })}
                            </div>
                            <p className="text-xs text-slate-500">
                              Kunci jawaban benar:{' '}
                              <span className="font-semibold text-emerald-700">
                                Pilihan{' '}
                                {OPTION_LETTERS[question.correctIndex] || question.correctIndex + 1}
                              </span>{' '}
                              (klik huruf A/B/C/D untuk mengganti kunci).
                            </p>
                          </div>
                        )}

                        {/* EDITOR: PILIHAN GANDA KOMPLEKS */}
                        {question.type === 'pg_kompleks' && (
                          <div className="space-y-3">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {question.options.map((opt, optIdx) => {
                                const isChecked = (question.correctIndices || []).includes(optIdx);
                                return (
                                  <div key={optIdx} className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setDraftQuestions((prev) =>
                                          prev.map((item, idx) => {
                                            if (idx !== qIdx) return item;
                                            const current = item.correctIndices || [];
                                            const next = isChecked
                                              ? current.filter((x) => x !== optIdx)
                                              : [...current, optIdx];
                                            return {
                                              ...item,
                                              correctIndices: next.length > 0 ? next : [optIdx],
                                            };
                                          }),
                                        )
                                      }
                                      title="Centang salah satu atau lebih jawaban benar"
                                      className={`w-9 h-10 rounded-lg border font-mono text-xs font-bold shrink-0 cursor-pointer flex items-center justify-center transition-colors ${
                                        isChecked
                                          ? 'bg-emerald-600 border-emerald-600 text-white'
                                          : 'bg-slate-50 border-slate-300 text-slate-600 hover:bg-slate-100'
                                      }`}
                                    >
                                      {isChecked ? (
                                        <Check className="w-4 h-4" />
                                      ) : (
                                        OPTION_LETTERS[optIdx] || optIdx + 1
                                      )}
                                    </button>
                                    <input
                                      type="text"
                                      value={opt}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setDraftQuestions((prev) =>
                                          prev.map((item, idx) =>
                                            idx === qIdx
                                              ? {
                                                  ...item,
                                                  options: item.options.map((o, oIdx) =>
                                                    oIdx === optIdx ? val : o,
                                                  ),
                                                }
                                              : item,
                                          ),
                                        );
                                      }}
                                      placeholder={`Pilihan ${OPTION_LETTERS[optIdx] || optIdx + 1}`}
                                      className="flex-1 min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                                    />
                                  </div>
                                );
                              })}
                            </div>
                            <p className="text-xs text-slate-500">
                              Kunci jawaban kompleks (bisa lebih dari 1):{' '}
                              <span className="font-semibold text-emerald-700">
                                {(question.correctIndices || [])
                                  .slice()
                                  .sort((a, b) => a - b)
                                  .map((i) => OPTION_LETTERS[i] || i + 1)
                                  .join(', ')}
                              </span>
                            </p>
                          </div>
                        )}

                        {/* EDITOR: MENJODOHKAN */}
                        {question.type === 'menjodohkan' && (
                          <div className="space-y-3">
                            <div className="flex items-center justify-between">
                              <p className="text-xs font-semibold text-slate-600">
                                Daftar Pasangan (Sisi Kiri ↔ Jawaban Benar Sisi Kanan)
                              </p>
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftQuestions((prev) =>
                                    prev.map((item, idx) =>
                                      idx === qIdx
                                        ? {
                                            ...item,
                                            pairs: [...(item.pairs || []), { left: '', right: '' }],
                                          }
                                        : item,
                                    ),
                                  )
                                }
                                className="text-xs font-semibold text-blue-800 hover:underline inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Tambah Pasangan</span>
                              </button>
                            </div>

                            <div className="space-y-2">
                              {(question.pairs || []).map((pair, pIdx) => (
                                <div
                                  key={pIdx}
                                  className="grid grid-cols-1 sm:grid-cols-11 gap-2 items-center"
                                >
                                  <input
                                    type="text"
                                    value={pair.left}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setDraftQuestions((prev) =>
                                        prev.map((item, idx) =>
                                          idx === qIdx
                                            ? {
                                                ...item,
                                                pairs: item.pairs.map((p, i) =>
                                                  i === pIdx ? { ...p, left: val } : p,
                                                ),
                                              }
                                            : item,
                                        ),
                                      );
                                    }}
                                    placeholder={`Pernyataan Kiri ${pIdx + 1}`}
                                    className="sm:col-span-5 min-h-[38px] px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                                  />
                                  <span className="hidden sm:block sm:col-span-1 text-center text-slate-400 font-bold">
                                    ↔
                                  </span>
                                  <input
                                    type="text"
                                    value={pair.right}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setDraftQuestions((prev) =>
                                        prev.map((item, idx) =>
                                          idx === qIdx
                                            ? {
                                                ...item,
                                                pairs: item.pairs.map((p, i) =>
                                                  i === pIdx ? { ...p, right: val } : p,
                                                ),
                                              }
                                            : item,
                                        ),
                                      );
                                    }}
                                    placeholder={`Pasangan Kanan ${pIdx + 1}`}
                                    className="sm:col-span-4 min-h-[38px] px-3 py-1.5 text-sm border border-emerald-300 bg-emerald-50/40 rounded-lg"
                                  />
                                  {(question.pairs || []).length > 2 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setDraftQuestions((prev) =>
                                          prev.map((item, idx) =>
                                            idx === qIdx
                                              ? {
                                                  ...item,
                                                  pairs: item.pairs.filter((_, i) => i !== pIdx),
                                                }
                                              : item,
                                          ),
                                        )
                                      }
                                      className="sm:col-span-1 text-red-600 hover:text-red-800 p-1.5 flex justify-center cursor-pointer"
                                      title="Hapus pasangan"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                            <p className="text-xs text-slate-500">
                              Saat ujian berlangsung, pilihan di sebelah kanan akan diacak otomatis.
                            </p>
                          </div>
                        )}

                        {/* EDITOR: ESAI / URAIAN */}
                        {question.type === 'esai' && (
                          <div className="space-y-2">
                            <label className="block text-xs font-semibold text-slate-600">
                              Pedoman / Kata Kunci Jawaban Esai (Opsional untuk penilaian otomatis awal)
                            </label>
                            <textarea
                              rows={2}
                              value={question.answerKeyText || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setDraftQuestions((prev) =>
                                  prev.map((item, idx) =>
                                    idx === qIdx ? { ...item, answerKeyText: val } : item,
                                  ),
                                );
                              }}
                              placeholder="Tuliskan poin jawaban yang diharapkan..."
                              className="w-full px-3 py-2 text-sm bg-emerald-50/30 border border-emerald-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
                            />
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </section>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: DATA MURID */}
        {activeTab === 'students' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-emerald-700" />
                  <span>{editingStudent ? 'Edit Data Murid' : 'Input Data Murid'}</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setShowBulkPanel((prev) => !prev)}
                  className="text-xs font-semibold text-blue-800 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{showBulkPanel ? 'Form Satuan' : 'Impor Massal'}</span>
                </button>
              </div>

              {!showBulkPanel ? (
                <form onSubmit={handleAddOrUpdateStudent} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nama Lengkap (Username Murid)
                    </label>
                    <input
                      type="text"
                      value={stuNama}
                      onChange={(e) => setStuNama(e.target.value)}
                      placeholder="Contoh: Riyan"
                      maxLength={80}
                      className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      NISN (Password Murid)
                    </label>
                    <input
                      type="text"
                      value={stuNisn}
                      onChange={(e) => setStuNisn(e.target.value)}
                      placeholder="Contoh: 0091234567"
                      maxLength={30}
                      className="w-full min-h-[42px] px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Kelas</label>
                    <input
                      type="text"
                      value={stuKelas}
                      onChange={(e) => setStuKelas(e.target.value)}
                      placeholder="Contoh: 9 atau 7A"
                      maxLength={30}
                      className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
                    />
                  </div>

                  <div className="flex gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={savingStudent}
                      className="flex-1 min-h-[42px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                    >
                      {savingStudent
                        ? 'Menyimpan...'
                        : editingStudent
                          ? 'Simpan Perubahan'
                          : 'Simpan Data Murid'}
                    </button>
                    {editingStudent && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingStudent(null);
                          setStuNama('');
                          setStuNisn('');
                          setStuKelas('');
                        }}
                        className="min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 cursor-pointer"
                      >
                        Batal
                      </button>
                    )}
                  </div>
                </form>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Tempel daftar murid (satu murid per baris) dengan format:{' '}
                    <span className="font-mono font-semibold text-slate-800">
                      Nama, NISN, Kelas
                    </span>
                  </p>
                  <textarea
                    rows={6}
                    value={bulkText}
                    onChange={(e) => setBulkText(e.target.value)}
                    placeholder={'Budi Santoso, 0091112223, 9\nSiti Aminah, 0094445556, 9'}
                    className="w-full p-3 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                  <button
                    type="button"
                    disabled={savingStudent}
                    onClick={handleBulkImport}
                    className="w-full min-h-[42px] px-4 py-2 rounded-lg bg-[#1E40AF] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                  >
                    {savingStudent ? 'Mengimpor...' : 'Impor Data Murid'}
                  </button>
                </div>
              )}
            </section>

            <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-blue-800" />
                  <h2 className="text-sm font-bold text-slate-900">
                    Daftar Murid Terdaftar ({filteredStudents.length})
                  </h2>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Cari nama, NISN, atau kelas..."
                    className="w-full min-h-[38px] pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                </div>
              </div>

              {filteredStudents.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  Belum ada data murid terdaftar. Tambahkan murid menggunakan formulir di samping.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4">Username (Nama Lengkap)</th>
                        <th className="py-3 px-4">Password (NISN)</th>
                        <th className="py-3 px-4">Kelas</th>
                        <th className="py-3 px-4 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredStudents.map((stu) => (
                        <tr key={stu.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-semibold text-slate-900">{stu.nama}</td>
                          <td className="py-3 px-4 font-mono text-xs text-slate-700">{stu.nisn}</td>
                          <td className="py-3 px-4 text-slate-600">{stu.kelas}</td>
                          <td className="py-3 px-4 text-right space-x-2">
                            <button
                              type="button"
                              onClick={() => {
                                setShowBulkPanel(false);
                                setEditingStudent(stu);
                                setStuNama(stu.nama);
                                setStuNisn(stu.nisn);
                                setStuKelas(stu.kelas);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteStudent(stu)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-red-200 hover:bg-red-50 text-xs font-semibold text-red-700 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Hapus</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 4: REKAP NILAI & KOREKSI ESAI */}
        {activeTab === 'grades' && (
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Daftar Nilai Akhir Murid</h2>
                <p className="text-xs text-slate-500">
                  Nilai dihitung berdasarkan akumulasi poin tiap pertanyaan. Guru dapat mengoreksi
                  jawaban esai atau poin soal secara langsung.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={gradeSubjectFilter}
                  onChange={(e) => setGradeSubjectFilter(e.target.value)}
                  className="min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-medium text-slate-700"
                >
                  <option value="all">Semua Mata Pelajaran</option>
                  {state.subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleDownloadGradesCsv}
                  disabled={filteredSubmittedSessions.length === 0}
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-[#1E40AF] hover:bg-[#1D4ED8] disabled:opacity-50 text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh Rekap CSV</span>
                </button>
              </div>
            </div>

            {filteredSubmittedSessions.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                Belum ada murid yang mengumpulkan jawaban pada filter mata pelajaran ini.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Nama Murid</th>
                      <th className="py-3 px-4">NISN</th>
                      <th className="py-3 px-4">Kelas</th>
                      <th className="py-3 px-4">Mata Pelajaran</th>
                      <th className="py-3 px-4 text-right">Poin</th>
                      <th className="py-3 px-4 text-right">Nilai</th>
                      <th className="py-3 px-4">Integritas</th>
                      <th className="py-3 px-4 text-right">Koreksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredSubmittedSessions.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-semibold text-slate-900">{s.nama}</td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-600">{s.nisn}</td>
                        <td className="py-3 px-4 text-slate-600">{s.kelas}</td>
                        <td className="py-3 px-4 font-medium text-blue-800">{s.subjectName}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                          {s.earnedPoints ?? 0} / {s.maxPoints ?? 0}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-emerald-700">
                          {s.score ?? 0}
                        </td>
                        <td className="py-3 px-4">
                          {s.violationsCount === 0 ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Bersih</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              <span>{s.violationsCount}x Pelanggaran</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => openReviewModal(s)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            <ClipboardCheck className="w-3.5 h-3.5 text-blue-700" />
                            <span>Periksa</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Modal Koreksi Jawaban & Poin Murid */}
      {reviewingSession && reviewingSubject && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-2xl max-h-[90vh] bg-white border border-slate-200 rounded-2xl shadow-xl flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Koreksi Jawaban — {reviewingSession.nama}
                </h2>
                <p className="text-xs text-slate-500">
                  NISN {reviewingSession.nisn} · Kelas {reviewingSession.kelas} ·{' '}
                  {reviewingSession.subjectName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewingSession(null)}
                className="p-1.5 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              {reviewingSubject.questions.map((q, idx) => {
                const rawAns = reviewingSession.answers?.[q.id];
                let ansPreview = 'Tidak dijawab';
                if (q.type === 'pg' && typeof rawAns === 'number') {
                  ansPreview = `${OPTION_LETTERS[rawAns] || rawAns + 1}. ${q.options[rawAns] || ''}`;
                } else if (q.type === 'pg_kompleks' && Array.isArray(rawAns) && rawAns.length > 0) {
                  ansPreview = rawAns
                    .map((i) => `${OPTION_LETTERS[i] || i + 1}. ${q.options[i] || ''}`)
                    .join(' | ');
                } else if (
                  q.type === 'menjodohkan' &&
                  rawAns &&
                  typeof rawAns === 'object' &&
                  !Array.isArray(rawAns)
                ) {
                  ansPreview = q.pairs
                    .map(
                      (p, pIdx) =>
                        `${p.left} → ${(rawAns as Record<number, string>)[pIdx] || '-'}`,
                    )
                    .join('; ');
                } else if (q.type === 'esai' && typeof rawAns === 'string' && rawAns.trim()) {
                  ansPreview = rawAns;
                }

                const currentPts = draftReviewScores[q.id] ?? 0;

                return (
                  <div
                    key={q.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-semibold text-slate-900">
                        {idx + 1}. {q.q}
                      </p>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <input
                          type="number"
                          min={0}
                          max={q.points}
                          step={0.5}
                          value={currentPts}
                          onChange={(e) => {
                            const val = Math.max(
                              0,
                              Math.min(q.points, Number(e.target.value || 0)),
                            );
                            setDraftReviewScores((prev) => ({ ...prev, [q.id]: val }));
                          }}
                          className="w-16 px-2 py-1 text-xs font-mono font-bold border border-slate-300 rounded bg-white text-right tabular-nums"
                        />
                        <span className="text-xs font-mono text-slate-500">/ {q.points}</span>
                      </div>
                    </div>
                    <div className="text-xs text-slate-700 bg-white border border-slate-200 rounded-lg p-2.5">
                      <span className="font-semibold text-slate-500">Jawaban Murid: </span>
                      <span>{ansPreview}</span>
                    </div>
                    {q.type === 'esai' && q.answerKeyText && (
                      <p className="text-xs text-emerald-700">
                        <span className="font-semibold">Pedoman Jawaban:</span> {q.answerKeyText}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-2.5 bg-slate-50">
              <button
                type="button"
                disabled={savingReview}
                onClick={() => setReviewingSession(null)}
                className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-700 cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="button"
                disabled={savingReview}
                onClick={handleSaveReviewGrades}
                className="min-h-[40px] px-5 py-2 rounded-lg bg-[#1E40AF] hover:bg-[#1D4ED8] disabled:opacity-60 text-sm font-semibold text-white cursor-pointer"
              >
                {savingReview ? 'Menyimpan...' : 'Simpan Koreksi Nilai'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showClearModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900 mb-2">Hapus Semua Data Pantauan?</h2>
            <p className="text-sm text-slate-600 leading-relaxed mb-5">
              Seluruh sesi ujian aktif, nilai sementara, dan catatan pelanggaran akan dihapus. Data
              murid, daftar mata pelajaran, token, dan bank soal tetap aman.
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={clearing}
                onClick={() => setShowClearModal(false)}
                className="min-h-[42px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={clearing}
                onClick={handleClearData}
                className="min-h-[42px] px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-60 text-sm font-semibold text-white cursor-pointer"
              >
                {clearing ? 'Menghapus...' : 'Ya, Hapus Data'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
