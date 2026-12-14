import type {
  ExamConfig,
  ExamStoreState,
  PublicInfo,
  PublicQuestion,
  Question,
  StudentAnswerValue,
  StudentRecord,
  StudentSession,
  Subject,
  ViolationLog,
} from '../types';

export async function fetchPublicInfo(): Promise<PublicInfo> {
  const res = await fetch('/api/public-info');
  if (!res.ok) throw new Error('Gagal memuat informasi asesmen.');
  return res.json();
}

export async function loginOperator(payload: {
  username: string;
  password: string;
}): Promise<{ token: string; state: ExamStoreState }> {
  const res = await fetch('/api/operator/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Username atau password Operator salah.');
  }
  return res.json();
}

export async function logoutOperator(token: string): Promise<void> {
  await fetch('/api/operator/logout', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  }).catch(() => {});
}

export async function fetchOperatorState(token: string): Promise<ExamStoreState> {
  const res = await fetch('/api/operator/state', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal memuat data Operator.');
  }
  return res.json();
}

export async function parseQuestionsDocument(
  token: string,
  payload: { fileName: string; mimeType: string; base64Data: string },
): Promise<{ questions: Question[] }> {
  const res = await fetch('/api/operator/parse-questions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal membaca file soal.');
  }
  return res.json();
}

export async function addStudent(
  token: string,
  payload: { nama: string; nisn: string; kelas: string },
): Promise<{ student: StudentRecord; students: StudentRecord[] }> {
  const res = await fetch('/api/operator/students', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal menambahkan data murid.');
  }
  return res.json();
}

export async function bulkAddStudents(
  token: string,
  students: Array<{ nama: string; nisn: string; kelas: string }>,
): Promise<{ addedCount: number; students: StudentRecord[] }> {
  const res = await fetch('/api/operator/students/bulk', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ students }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal mengimpor data murid.');
  }
  return res.json();
}

export async function updateStudent(
  token: string,
  id: string,
  payload: { nama: string; nisn: string; kelas: string },
): Promise<{ student: StudentRecord; students: StudentRecord[] }> {
  const res = await fetch(`/api/operator/students/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal memperbarui data murid.');
  }
  return res.json();
}

export async function deleteStudent(
  token: string,
  id: string,
): Promise<{ students: StudentRecord[] }> {
  const res = await fetch(`/api/operator/students/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('Gagal menghapus data murid.');
  return res.json();
}

export async function updateSubject(
  token: string,
  subjectId: string,
  payload: {
    token?: string;
    active?: boolean;
    durationSeconds?: number;
    questions?: Question[];
  },
): Promise<{ subject: Subject; subjects: Subject[] }> {
  const res = await fetch(`/api/operator/subjects/${encodeURIComponent(subjectId)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal menyimpan mata pelajaran.');
  }
  return res.json();
}

export async function updateSessionGrades(
  token: string,
  sessionId: string,
  questionScores: Record<string, number>,
): Promise<{ session: StudentSession }> {
  const res = await fetch(`/api/operator/sessions/${encodeURIComponent(sessionId)}/grade`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ questionScores }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal memperbarui nilai esai.');
  }
  return res.json();
}

export async function saveExamConfig(
  token: string,
  config: Partial<ExamConfig>,
): Promise<{ config: ExamConfig }> {
  const res = await fetch('/api/operator/config', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(config),
  });
  if (!res.ok) throw new Error('Gagal menyimpan pengaturan ujian.');
  return res.json();
}

export async function unlockStudentSession(
  token: string,
  sessionId: string,
): Promise<{ session: StudentSession }> {
  const res = await fetch(`/api/operator/sessions/${encodeURIComponent(sessionId)}/unlock`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('Gagal membuka kunci ujian murid.');
  return res.json();
}

export async function clearAllExamData(token: string): Promise<void> {
  const res = await fetch('/api/operator/data', {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('Gagal menghapus data ujian.');
}

export async function startStudentSession(payload: {
  nama: string;
  nisn: string;
  token: string;
}): Promise<{
  session: StudentSession;
  config: ExamConfig;
  subject: { id: string; name: string; durationSeconds: number; token: string };
  questions: PublicQuestion[];
}> {
  const res = await fetch('/api/sessions/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal masuk ruang ujian.');
  }
  return res.json();
}

export async function reportViolation(payload: {
  sessionId: string;
  aksi: string;
}): Promise<{ session: StudentSession; violation: ViolationLog }> {
  const res = await fetch('/api/violations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Gagal mencatat pelanggaran.');
  return res.json();
}

export async function submitStudentExam(
  sessionId: string,
  answers: Record<string, StudentAnswerValue>,
): Promise<{ session: StudentSession }> {
  const res = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ answers }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal mengumpulkan jawaban.');
  }
  return res.json();
}
