import { GoogleGenAI, Type } from '@google/genai';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import mammoth from 'mammoth';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import type {
  ExamConfig,
  ExamStoreState,
  MatchingPair,
  PublicQuestion,
  Question,
  QuestionType,
  StudentAnswerValue,
  StudentRecord,
  StudentSession,
  Subject,
  ViolationLog,
} from './src/types.ts';

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_FILE = path.join(DATA_DIR, 'exam-store.json');
const SUPABASE_URL = process.env.SUPABASE_URL?.replace(/\/$/, '');
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const OPERATOR_USERNAME = process.env.OPERATOR_USERNAME || (process.env.VERCEL ? '' : 'asesmensatap11');
const OPERATOR_PASSWORD = process.env.OPERATOR_PASSWORD || (process.env.VERCEL ? '' : '@SMPsatap11');
const OPERATOR_TOKEN_SECRET = process.env.OPERATOR_TOKEN_SECRET || OPERATOR_PASSWORD;

const DEFAULT_CONFIG: ExamConfig = {
  schoolName: 'SD-SMP SATAP Negeri 11 Rarowatu Utara',
  examTitle: 'Asesmen Sumatif Sekolah',
  maxViolations: 3,
  randomizeQuestions: true,
};

const DEFAULT_STUDENTS: StudentRecord[] = [
  { id: 'stu-1', nama: 'Riyan', nisn: '0091234567', kelas: '9' },
  { id: 'stu-2', nama: 'Alya Putri', nisn: '0097654321', kelas: '8' },
];

function makePg(
  id: string,
  q: string,
  options: string[],
  correctIndex: number,
  points = 10,
): Question {
  return {
    id,
    type: 'pg',
    q,
    points,
    options,
    correctIndex,
    correctIndices: [correctIndex],
    pairs: [],
  };
}

const DEFAULT_SUBJECTS: Subject[] = [
  {
    id: 'sub-bind',
    name: 'Bahasa Indonesia',
    token: 'BIND11',
    active: true,
    durationSeconds: 900,
    questions: [
      makePg(
        'bind-1',
        'Kalimat utama pada sebuah paragraf deduktif terletak di bagian...',
        ['Awal paragraf', 'Tengah paragraf', 'Akhir paragraf', 'Judul bacaan'],
        0,
        10,
      ),
      makePg(
        'bind-2',
        'Penulisan kata baku yang tepat berikut ini adalah...',
        ['Aktifitas', 'Aktivitas', 'Resiko', 'Apotik'],
        1,
        10,
      ),
    ],
  },
  {
    id: 'sub-bing',
    name: 'Bahasa Inggris',
    token: 'BING11',
    active: true,
    durationSeconds: 900,
    questions: [
      makePg(
        'bing-1',
        "Bahasa Inggris dari kata 'Membaca' adalah...",
        ['Write', 'Read', 'Speak', 'Listen'],
        1,
        10,
      ),
      makePg(
        'bing-2',
        'She ... to school every morning by bicycle.',
        ['go', 'goes', 'going', 'went'],
        1,
        10,
      ),
    ],
  },
  {
    id: 'sub-ipa',
    name: 'Ilmu Pengetahuan Alam (IPA)',
    token: 'IPA11',
    active: true,
    durationSeconds: 900,
    questions: [
      makePg(
        'ipa-1',
        'Bagian sel tumbuhan yang berfungsi sebagai tempat berlangsungnya fotosintesis adalah...',
        ['Mitokondria', 'Kloroplas', 'Vakuola', 'Ribosom'],
        1,
        10,
      ),
      makePg(
        'ipa-2',
        'Satuan Internasional (SI) untuk besaran gaya adalah...',
        ['Joule', 'Watt', 'Newton', 'Pascal'],
        2,
        10,
      ),
    ],
  },
  {
    id: 'sub-ips',
    name: 'Ilmu Pengetahuan Sosial (IPS)',
    token: 'IPS11',
    active: true,
    durationSeconds: 900,
    questions: [
      makePg(
        'ips-1',
        'Ibukota Kabupaten Bombana adalah...',
        ['Rumbia', 'Kendari', 'Bau-Bau', 'Kolaka'],
        0,
        10,
      ),
      makePg(
        'ips-2',
        'Pulau terbesar di Indonesia adalah...',
        ['Jawa', 'Sumatera', 'Kalimantan', 'Sulawesi'],
        2,
        10,
      ),
    ],
  },
  {
    id: 'sub-mtk',
    name: 'Matematika',
    token: 'MTK11',
    active: true,
    durationSeconds: 900,
    questions: [
      makePg('mtk-1', 'Hasil dari 5 x 8 adalah...', ['35', '40', '45', '30'], 1, 10),
      makePg(
        'mtk-2',
        'Jika 3x + 4 = 19, maka nilai x adalah...',
        ['3', '4', '5', '6'],
        2,
        10,
      ),
    ],
  },
  {
    id: 'sub-pkn',
    name: 'Pendidikan Pancasila',
    token: 'PPKN11',
    active: true,
    durationSeconds: 900,
    questions: [
      makePg(
        'pkn-1',
        'Pancasila sila pertama berbunyi...',
        [
          'Kemanusiaan yang adil dan beradab',
          'Ketuhanan Yang Maha Esa',
          'Persatuan Indonesia',
          'Keadilan sosial bagi seluruh rakyat Indonesia',
        ],
        1,
        10,
      ),
    ],
  },
  {
    id: 'sub-pai',
    name: 'Pendidikan Agama Islam',
    token: 'PAI11',
    active: true,
    durationSeconds: 900,
    questions: [
      makePg(
        'pai-1',
        'Rukun Islam yang pertama adalah...',
        [
          'Mendirikan shalat',
          'Mengucapkan dua kalimat syahadat',
          'Menunaikan zakat',
          'Berpuasa di bulan Ramadhan',
        ],
        1,
        10,
      ),
    ],
  },
  {
    id: 'sub-sbd',
    name: 'Seni Budaya',
    token: 'SBD11',
    active: true,
    durationSeconds: 900,
    questions: [
      makePg(
        'sbd-1',
        'Alat musik tradisional yang dimainkan dengan cara digoyangkan dari Jawa Barat adalah...',
        ['Gamelan', 'Angklung', 'Sasando', 'Kolintang'],
        1,
        10,
      ),
    ],
  },
  {
    id: 'sub-pjok',
    name: 'PJOK',
    token: 'PJOK11',
    active: true,
    durationSeconds: 900,
    questions: [
      makePg(
        'pjok-1',
        'Jumlah pemain satu regu dalam permainan bola voli di lapangan adalah...',
        ['5 orang', '6 orang', '9 orang', '11 orang'],
        1,
        10,
      ),
    ],
  },
  {
    id: 'sub-inf',
    name: 'Informatika',
    token: 'INF11',
    active: true,
    durationSeconds: 900,
    questions: [
      makePg(
        'inf-1',
        'Perangkat keras komputer yang berfungsi sebagai otak pemrosesan data adalah...',
        ['Monitor', 'CPU', 'Keyboard', 'Printer'],
        1,
        10,
      ),
    ],
  },
  {
    id: 'sub-mulok',
    name: 'Mulok',
    token: 'MLK11',
    active: true,
    durationSeconds: 900,
    questions: [
      makePg(
        'mulok-1',
        'Salah satu tujuan pembelajaran Muatan Lokal (Mulok) di sekolah adalah...',
        [
          'Melestarikan budaya dan potensi daerah setempat',
          'Menghapus pelajaran wajib nasional',
          'Mengganti seluruh mata pelajaran eksakta',
          'Membatasi kreativitas siswa',
        ],
        0,
        10,
      ),
    ],
  },
  {
    id: 'sub-kka',
    name: 'Koding dan Kecerdasan Artifisial (KKA)',
    token: 'KKA11',
    active: true,
    durationSeconds: 900,
    questions: [
      makePg(
        'kka-1',
        'Urutan langkah logis dan terstruktur untuk menyelesaikan suatu masalah dalam pemrograman disebut...',
        ['Algoritma', 'Browser', 'Hardware', 'Jaringan'],
        0,
        10,
      ),
      makePg(
        'kka-2',
        'Kemampuan sistem komputer untuk belajar dari data dan mengenali pola disebut...',
        ['Cloud Storage', 'Machine Learning', 'Spreadsheet', 'Word Processor'],
        1,
        10,
      ),
    ],
  },
];

function sanitizeImageUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('data:image/')) {
    if (trimmed.length > 2_600_000) return undefined;
    return trimmed;
  }
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/')) {
    return trimmed.slice(0, 1000);
  }
  return undefined;
}

function normalizeQuestion(raw: Partial<Question>, fallbackId: string): Question {
  const validTypes: QuestionType[] = ['pg', 'pg_kompleks', 'menjodohkan', 'esai'];
  const qType: QuestionType = validTypes.includes(raw.type as QuestionType)
    ? (raw.type as QuestionType)
    : 'pg';

  const rawPoints = Number(raw.points);
  const points = Number.isFinite(rawPoints) && rawPoints > 0 ? Math.min(1000, Math.round(rawPoints)) : 10;

  const rawOptions = Array.isArray(raw.options)
    ? raw.options.map((opt) => String(opt ?? '').trim())
    : [];
  const options =
    qType === 'pg' || qType === 'pg_kompleks'
      ? (rawOptions.length >= 2 ? rawOptions : ['Pilihan A', 'Pilihan B', 'Pilihan C', 'Pilihan D'])
      : [];

  const rawCorrectIdx = Number(raw.correctIndex);
  const correctIndex =
    options.length > 0 && Number.isInteger(rawCorrectIdx) && rawCorrectIdx >= 0 && rawCorrectIdx < options.length
      ? rawCorrectIdx
      : 0;

  const rawCorrectIndices = Array.isArray(raw.correctIndices)
    ? raw.correctIndices
        .map((n) => Number(n))
        .filter((n) => Number.isInteger(n) && n >= 0 && n < options.length)
    : [];
  const correctIndices =
    rawCorrectIndices.length > 0 ? Array.from(new Set(rawCorrectIndices)) : [correctIndex];

  const rawPairs = Array.isArray(raw.pairs) ? raw.pairs : [];
  const pairs: MatchingPair[] = rawPairs
    .map((p) => {
      const obj = p as Partial<MatchingPair>;
      return {
        left: String(obj?.left ?? '').trim(),
        right: String(obj?.right ?? '').trim(),
      };
    })
    .filter((p) => p.left.length > 0 || p.right.length > 0);

  return {
    id: String(raw.id || fallbackId),
    type: qType,
    q: String(raw.q ?? '').trim(),
    points,
    imageUrl: sanitizeImageUrl(raw.imageUrl),
    options,
    correctIndex,
    correctIndices,
    pairs:
      qType === 'menjodohkan' && pairs.length === 0
        ? [
            { left: 'Pernyataan 1', right: 'Pasangan 1' },
            { left: 'Pernyataan 2', right: 'Pasangan 2' },
          ]
        : pairs,
    answerKeyText: typeof raw.answerKeyText === 'string' ? raw.answerKeyText.trim() : undefined,
  };
}

function createInitialState(): ExamStoreState {
  return {
    config: { ...DEFAULT_CONFIG },
    students: DEFAULT_STUDENTS.map((s) => ({ ...s })),
    subjects: DEFAULT_SUBJECTS.map((sub) => ({
      ...sub,
      questions: sub.questions.map((q) => normalizeQuestion(q, q.id)),
    })),
    sessions: [],
    violations: [],
  };
}

function loadStore(): ExamStoreState {
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<ExamStoreState>;
      if (Array.isArray(parsed.subjects) && parsed.subjects.length > 0) {
        return {
          config: { ...DEFAULT_CONFIG, ...(parsed.config || {}) },
          students: Array.isArray(parsed.students) ? parsed.students : DEFAULT_STUDENTS,
          subjects: parsed.subjects.map((sub) => ({
            ...sub,
            questions: Array.isArray(sub.questions)
              ? sub.questions.map((q, idx) => normalizeQuestion(q, `${sub.id}-q-${idx}`))
              : [],
          })),
          sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
          violations: Array.isArray(parsed.violations) ? parsed.violations : [],
        };
      }
    }
  } catch (err) {
    console.warn('Gagal memuat data tersimpan, memakai data bawaan:', err);
  }
  return createInitialState();
}

let store: ExamStoreState = createInitialState();
let pendingSave: Promise<void> = Promise.resolve();

function normalizeStoredState(parsed: Partial<ExamStoreState>): ExamStoreState {
  if (!Array.isArray(parsed.subjects) || parsed.subjects.length === 0) return createInitialState();
  return {
    config: { ...DEFAULT_CONFIG, ...(parsed.config || {}) },
    students: Array.isArray(parsed.students) ? parsed.students : DEFAULT_STUDENTS,
    subjects: parsed.subjects.map((sub) => ({
      ...sub,
      questions: Array.isArray(sub.questions)
        ? sub.questions.map((q, idx) => normalizeQuestion(q, `${sub.id}-q-${idx}`))
        : [],
    })),
    sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
    violations: Array.isArray(parsed.violations) ? parsed.violations : [],
  };
}

async function loadPersistentStore(): Promise<void> {
  if (process.env.VERCEL && (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY)) {
    throw new Error('SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY belum diatur.');
  }
  if (SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY) {
    const response = await fetch(
      `${SUPABASE_URL}/rest/v1/exam_app_state?select=state&id=eq.1`,
      { headers: { apikey: SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}` } },
    );
    if (!response.ok) throw new Error(`Supabase gagal membaca data (${response.status}).`);
    const rows = await response.json() as Array<{ state: Partial<ExamStoreState> }>;
    if (rows.length > 0 && rows[0].state) {
      store = normalizeStoredState(rows[0].state);
    } else {
      store = createInitialState();
      await savePersistentStore(store);
    }
    return;
  }

  // Penyimpanan file hanya dipakai saat menjalankan aplikasi di komputer sendiri.
  try {
    if (fs.existsSync(STORE_FILE)) {
      store = normalizeStoredState(JSON.parse(fs.readFileSync(STORE_FILE, 'utf-8')) as Partial<ExamStoreState>);
    } else {
      store = createInitialState();
    }
  } catch (err) {
    console.warn('Gagal membaca penyimpanan lokal, memakai data awal:', err);
    store = createInitialState();
  }
}

async function savePersistentStore(state: ExamStoreState): Promise<void> {
  if (SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY) {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/exam_app_state?on_conflict=id`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify({ id: 1, state, updated_at: new Date().toISOString() }),
    });
    if (!response.ok) throw new Error(`Supabase gagal menyimpan data (${response.status}): ${await response.text()}`);
    return;
  }

  // Fallback lokal untuk pengembangan di komputer, bukan untuk penyimpanan Vercel.
  if (process.env.VERCEL) throw new Error('SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib diatur di Vercel.');
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(STORE_FILE, JSON.stringify(state, null, 2), 'utf-8');
}

function persistStore(state: ExamStoreState): void {
  pendingSave = pendingSave
    .catch(() => {})
    .then(() => savePersistentStore(state))
    .catch((err) => { console.error('Gagal menyimpan data permanen:', err); throw err; });
}

const operatorSseClients = new Set<express.Response>();
const studentSseClients = new Map<string, Set<express.Response>>();

function broadcastOperatorState(): void {
  const payload = `data: ${JSON.stringify({ type: 'state_update', state: store })}\n\n`;
  for (const client of operatorSseClients) {
    try {
      client.write(payload);
    } catch {
      operatorSseClients.delete(client);
    }
  }
}

function broadcastStudentSession(session: StudentSession): void {
  const clients = studentSseClients.get(session.id);
  if (!clients) return;
  const payload = `data: ${JSON.stringify({ type: 'session_update', session })}\n\n`;
  for (const client of clients) {
    try {
      client.write(payload);
    } catch {
      clients.delete(client);
    }
  }
}

function formatWaktuId(date: Date): string {
  return date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZone: 'Asia/Makassar',
  });
}

function extractOperatorToken(req: express.Request): string {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (typeof req.query.token === 'string') {
    return req.query.token.trim();
  }
  return '';
}

function createOperatorToken(): string {
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + 12 * 60 * 60 * 1000 })).toString('base64url');
  const signature = crypto.createHmac('sha256', OPERATOR_TOKEN_SECRET).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

function isValidOperatorToken(token: string): boolean {
  if (!OPERATOR_TOKEN_SECRET) return false;
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return false;
  const expected = crypto.createHmac('sha256', OPERATOR_TOKEN_SECRET).update(payload).digest();
  let actual: Buffer;
  try { actual = Buffer.from(signature, 'base64url'); } catch { return false; }
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { exp?: number };
    return typeof data.exp === 'number' && data.exp > Date.now();
  } catch { return false; }
}

function requireOperator(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
): void {
  const token = extractOperatorToken(req);
  if (!token || !isValidOperatorToken(token)) {
    res
      .status(401)
      .json({ error: 'Sesi Operator tidak valid atau telah berakhir. Silakan login ulang.' });
    return;
  }
  next();
}

function scoreQuestion(
  q: Question,
  answer: StudentAnswerValue | undefined,
): { earned: number; isFullyCorrect: boolean } {
  const maxPts = q.points > 0 ? q.points : 10;

  if (q.type === 'pg') {
    const ok = typeof answer === 'number' && answer === q.correctIndex;
    return { earned: ok ? maxPts : 0, isFullyCorrect: ok };
  }

  if (q.type === 'pg_kompleks') {
    const selected = Array.isArray(answer) ? answer : [];
    const correctSet = new Set(q.correctIndices);
    if (correctSet.size === 0) return { earned: 0, isFullyCorrect: false };

    let hits = 0;
    let wrongs = 0;
    for (const idx of new Set(selected)) {
      if (correctSet.has(idx)) hits += 1;
      else wrongs += 1;
    }

    const ratio = Math.max(0, (hits - wrongs) / correctSet.size);
    const earned = Math.round(ratio * maxPts * 10) / 10;
    const isFullyCorrect = hits === correctSet.size && wrongs === 0;
    return { earned, isFullyCorrect };
  }

  if (q.type === 'menjodohkan') {
    if (q.pairs.length === 0) return { earned: 0, isFullyCorrect: false };
    const map =
      answer && typeof answer === 'object' && !Array.isArray(answer)
        ? (answer as Record<number, string>)
        : {};

    let matched = 0;
    q.pairs.forEach((pair, idx) => {
      if ((map[idx] ?? '').trim() === pair.right.trim()) {
        matched += 1;
      }
    });
    const earned = Math.round((matched / q.pairs.length) * maxPts * 10) / 10;
    return { earned, isFullyCorrect: matched === q.pairs.length };
  }

  // Esai: penilaian awal berbasis kunci referensi (Guru dapat menyempurnakan skor di Rekap Nilai)
  const ansText = typeof answer === 'string' ? answer.trim().toLowerCase() : '';
  const keyText = (q.answerKeyText ?? '').trim().toLowerCase();
  if (!ansText || !keyText) {
    return { earned: 0, isFullyCorrect: false };
  }
  if (ansText === keyText) {
    return { earned: maxPts, isFullyCorrect: true };
  }
  const keywords = Array.from(
    new Set(
      keyText
        .split(/[^a-z0-9]+/i)
        .map((w) => w.trim())
        .filter((w) => w.length >= 3),
    ),
  );
  if (keywords.length === 0) {
    return { earned: ansText.includes(keyText) ? maxPts : 0, isFullyCorrect: ansText.includes(keyText) };
  }
  const hitCount = keywords.filter((kw) => ansText.includes(kw)).length;
  const ratio = hitCount / keywords.length;
  const earned = Math.round(ratio * maxPts * 10) / 10;
  return { earned, isFullyCorrect: ratio >= 0.85 };
}

async function parseQuestionsWithGemini(
  fileName: string,
  mimeType: string,
  buffer: Buffer,
): Promise<Question[]> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi pada server.');
  }

  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const lowerName = fileName.toLowerCase();
  const isPdf = mimeType === 'application/pdf' || lowerName.endsWith('.pdf');
  const isDocx =
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    lowerName.endsWith('.docx');
  const isTxt = mimeType.startsWith('text/') || lowerName.endsWith('.txt');

  const promptText = `Ekstrak semua soal ujian dari dokumen ini menjadi array JSON terstruktur dalam bahasa Indonesia.
Aturan ekstraksi:
1. Tentukan jenis soal ("type") yang paling sesuai:
   - "pg": Pilihan Ganda biasa (1 jawaban benar, opsi A/B/C/D).
   - "pg_kompleks": Pilihan Ganda Kompleks (lebih dari 1 jawaban benar, atau ada instruksi "pilih lebih dari satu" / "jawaban benar lebih dari satu").
   - "menjodohkan": Soal menjodohkan / memasangkan kolom kiri dan kanan.
   - "esai": Soal esai / uraian / isian singkat tanpa pilihan ganda.
2. Untuk "points": jika dokumen mencantumkan bobot/poin (misal "Skor: 20", "(15 poin)"), gunakan angka tersebut. Jika tidak disebutkan, beri default 10 untuk pg, 15 untuk pg_kompleks/menjodohkan, dan 20 untuk esai.
3. Untuk "pg" dan "pg_kompleks":
   - Isi "options" dengan teks pilihan jawaban (tanpa huruf A./B./C./D. di depannya bila memungkinkan).
   - Isi "correctIndex" (indeks 0-based untuk pg) dan "correctIndices" (array indeks 0-based untuk pg_kompleks). Jika kunci jawaban ditandai (misalnya cetak tebal, tanda *, atau bagian Kunci Jawaban di akhir dokumen), cocokkan dengan tepat! Jika tidak tercantum kunci jawaban sama sekali, tebak jawaban yang paling benar secara akademis.
4. Untuk "menjodohkan":
   - Isi "pairs" berisi daftar pasangan { "left": "...", "right": "..." }.
5. Untuk "esai":
   - Isi "answerKeyText" dengan kunci/pedoman jawaban singkat bila tersedia atau ringkasan jawaban benar.`;

  let contents: Parameters<typeof ai.models.generateContent>[0]['contents'];

  if (isPdf) {
    contents = {
      parts: [
        {
          inlineData: {
            mimeType: 'application/pdf',
            data: buffer.toString('base64'),
          },
        },
        { text: promptText },
      ],
    };
  } else if (isDocx) {
    const extracted = await mammoth.extractRawText({ buffer });
    const rawText = extracted.value.trim();
    if (!rawText) {
      throw new Error('Dokumen Word kosong atau tidak mengandung teks soal yang dapat dibaca.');
    }
    contents = `${promptText}\n\nIsi Dokumen:\n${rawText}`;
  } else if (isTxt) {
    const rawText = buffer.toString('utf-8').trim();
    if (!rawText) {
      throw new Error('File teks kosong.');
    }
    contents = `${promptText}\n\nIsi Dokumen:\n${rawText}`;
  } else {
    throw new Error(
      'Format file tidak didukung. Gunakan file Word (.docx) atau PDF (.pdf).',
    );
  }

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            type: {
              type: Type.STRING,
              description: "Salah satu dari: 'pg', 'pg_kompleks', 'menjodohkan', 'esai'",
            },
            q: {
              type: Type.STRING,
              description: 'Teks pertanyaan soal',
            },
            points: {
              type: Type.INTEGER,
              description: 'Bobot poin soal',
            },
            options: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Pilihan jawaban untuk pg atau pg_kompleks',
            },
            correctIndex: {
              type: Type.INTEGER,
              description: 'Indeks jawaban benar 0-based untuk pg',
            },
            correctIndices: {
              type: Type.ARRAY,
              items: { type: Type.INTEGER },
              description: 'Daftar indeks jawaban benar 0-based untuk pg_kompleks',
            },
            pairs: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  left: { type: Type.STRING },
                  right: { type: Type.STRING },
                },
              },
              description: 'Pasangan untuk soal menjodohkan',
            },
            answerKeyText: {
              type: Type.STRING,
              description: 'Kunci/pedoman jawaban untuk soal esai',
            },
          },
          required: ['type', 'q', 'points'],
        },
      },
    },
  });

  const jsonStr = (response.text ?? '[]').trim();
  const parsedList = JSON.parse(jsonStr) as Array<Partial<Question>>;
  if (!Array.isArray(parsedList) || parsedList.length === 0) {
    throw new Error('Tidak ada soal yang berhasil dikenali dari dokumen tersebut.');
  }

  return parsedList
    .map((item, idx) =>
      normalizeQuestion(item, `imp-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`),
    )
    .filter((q) => q.q.length > 0);
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  // Setiap permintaan membaca kondisi terbaru dari database permanen.
  app.use(async (_req, res, next) => {
    try {
      await loadPersistentStore();
      const originalJson = res.json.bind(res);
      res.json = ((body?: any) => {
        return pendingSave.then(() => originalJson(body)).catch((err) => {
          console.error(err);
          pendingSave = Promise.resolve();
          if (!res.headersSent) res.status(500);
          return originalJson({ error: 'Data gagal disimpan. Periksa pengaturan database Supabase.' });
        });
      }) as typeof res.json;
      next();
    } catch (err) {
      console.error('Gagal memuat database:', err);
      res.status(503).json({ error: 'Database belum terhubung. Periksa pengaturan Supabase di Vercel.' });
    }
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/public-info', (_req, res) => {
    res.json({
      config: store.config,
      activeSubjectCount: store.subjects.filter((s) => s.active).length,
      studentCount: store.students.length,
    });
  });

  app.post('/api/operator/login', (req, res) => {
    const username = String(req.body?.username ?? '').trim();
    const password = String(req.body?.password ?? '');

    if (!OPERATOR_USERNAME || !OPERATOR_PASSWORD || !OPERATOR_TOKEN_SECRET || username !== OPERATOR_USERNAME || password !== OPERATOR_PASSWORD) {
      res.status(401).json({
        error: 'Username atau password Operator/Guru salah. Akses ditolak.',
      });
      return;
    }

    const token = createOperatorToken();
    res.json({ token, state: store });
  });

  app.post('/api/operator/logout', (req, res) => {
    // Token berlaku maksimal 12 jam; browser menghapus token saat logout.
    res.json({ ok: true });
  });

  app.get('/api/operator/state', requireOperator, (_req, res) => {
    res.json(store);
  });

  app.get('/api/operator/events', requireOperator, (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    operatorSseClients.add(res);
    res.write(`data: ${JSON.stringify({ type: 'state_update', state: store })}\n\n`);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        operatorSseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      operatorSseClients.delete(res);
    });
  });

  // Ekstrak soal otomatis dari file Word (.docx) atau PDF (.pdf)
  app.post('/api/operator/parse-questions', requireOperator, async (req, res) => {
    try {
      const fileName = String(req.body?.fileName ?? 'dokumen').trim();
      const mimeType = String(req.body?.mimeType ?? '').trim();
      const base64Data = String(req.body?.base64Data ?? '').trim();

      if (!base64Data) {
        res.status(400).json({ error: 'File tidak boleh kosong.' });
        return;
      }

      const buffer = Buffer.from(base64Data, 'base64');
      if (buffer.byteLength > 12 * 1024 * 1024) {
        res.status(400).json({ error: 'Ukuran file maksimal 12 MB.' });
        return;
      }

      const questions = await parseQuestionsWithGemini(fileName, mimeType, buffer);
      res.json({ questions });
    } catch (err) {
      console.error('Gagal memproses file soal:', err);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membaca soal dari dokumen.',
      });
    }
  });

  // CRUD Data Murid
  app.post('/api/operator/students', requireOperator, (req, res) => {
    const nama = String(req.body?.nama ?? '').trim().slice(0, 80);
    const nisn = String(req.body?.nisn ?? '').trim().slice(0, 30);
    const kelas = String(req.body?.kelas ?? '').trim().slice(0, 30);

    if (!nama || !nisn || !kelas) {
      res.status(400).json({ error: 'Nama lengkap, NISN, dan Kelas wajib diisi.' });
      return;
    }

    const duplicate = store.students.find((s) => s.nisn === nisn);
    if (duplicate) {
      res.status(409).json({ error: `NISN ${nisn} sudah terdaftar atas nama ${duplicate.nama}.` });
      return;
    }

    const student: StudentRecord = {
      id: `stu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      nama,
      nisn,
      kelas,
    };
    store.students.push(student);
    persistStore(store);
    broadcastOperatorState();
    res.json({ student, students: store.students });
  });

  app.post('/api/operator/students/bulk', requireOperator, (req, res) => {
    const items = req.body?.students;
    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'Daftar murid kosong.' });
      return;
    }

    let addedCount = 0;
    for (const raw of items) {
      const nama = String(raw?.nama ?? '').trim().slice(0, 80);
      const nisn = String(raw?.nisn ?? '').trim().slice(0, 30);
      const kelas = String(raw?.kelas ?? '').trim().slice(0, 30) || '-';
      if (!nama || !nisn) continue;
      if (store.students.some((s) => s.nisn === nisn)) continue;
      store.students.push({
        id: `stu-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        nama,
        nisn,
        kelas,
      });
      addedCount += 1;
    }

    persistStore(store);
    broadcastOperatorState();
    res.json({ addedCount, students: store.students });
  });

  app.put('/api/operator/students/:id', requireOperator, (req, res) => {
    const { id } = req.params;
    const student = store.students.find((s) => s.id === id);
    if (!student) {
      res.status(404).json({ error: 'Data murid tidak ditemukan.' });
      return;
    }

    const nama = String(req.body?.nama ?? student.nama).trim().slice(0, 80);
    const nisn = String(req.body?.nisn ?? student.nisn).trim().slice(0, 30);
    const kelas = String(req.body?.kelas ?? student.kelas).trim().slice(0, 30);

    if (!nama || !nisn || !kelas) {
      res.status(400).json({ error: 'Nama, NISN, dan Kelas tidak boleh kosong.' });
      return;
    }

    const conflict = store.students.find((s) => s.nisn === nisn && s.id !== id);
    if (conflict) {
      res.status(409).json({ error: `NISN ${nisn} sudah digunakan oleh ${conflict.nama}.` });
      return;
    }

    student.nama = nama;
    student.nisn = nisn;
    student.kelas = kelas;

    persistStore(store);
    broadcastOperatorState();
    res.json({ student, students: store.students });
  });

  app.delete('/api/operator/students/:id', requireOperator, (req, res) => {
    const { id } = req.params;
    store.students = store.students.filter((s) => s.id !== id);
    persistStore(store);
    broadcastOperatorState();
    res.json({ students: store.students });
  });

  // Pengaturan Mata Pelajaran, Token & Bank Soal
  app.put('/api/operator/subjects/:id', requireOperator, (req, res) => {
    const { id } = req.params;
    const subject = store.subjects.find((sub) => sub.id === id);
    if (!subject) {
      res.status(404).json({ error: 'Mata pelajaran tidak ditemukan.' });
      return;
    }

    const token = String(req.body?.token ?? subject.token)
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 20);
    if (!token) {
      res.status(400).json({ error: 'Token mata pelajaran tidak boleh kosong.' });
      return;
    }

    const tokenConflict = store.subjects.find(
      (sub) => sub.id !== id && sub.token.toUpperCase() === token,
    );
    if (tokenConflict) {
      res.status(409).json({
        error: `Token "${token}" sudah digunakan pada mata pelajaran ${tokenConflict.name}.`,
      });
      return;
    }

    const duration = Number(req.body?.durationSeconds);
    const active = typeof req.body?.active === 'boolean' ? req.body.active : subject.active;
    const incomingQuestions = req.body?.questions;

    let updatedQuestions = subject.questions;
    if (Array.isArray(incomingQuestions)) {
      updatedQuestions = incomingQuestions
        .filter((item) => String(item?.q ?? '').trim().length > 0)
        .map((item, idx) =>
          normalizeQuestion(item as Partial<Question>, `${id}-q-${Date.now()}-${idx}`),
        );
    }

    subject.token = token;
    subject.active = active;
    if (Number.isFinite(duration) && duration >= 60 && duration <= 10800) {
      subject.durationSeconds = Math.round(duration);
    }
    subject.questions = updatedQuestions;

    persistStore(store);
    broadcastOperatorState();
    res.json({ subject, subjects: store.subjects });
  });

  // Penyesuaian nilai Esai / per-soal oleh Guru/Operator
  app.put('/api/operator/sessions/:id/grade', requireOperator, (req, res) => {
    const { id } = req.params;
    const session = store.sessions.find((s) => s.id === id);
    if (!session) {
      res.status(404).json({ error: 'Sesi ujian tidak ditemukan.' });
      return;
    }

    const subject = store.subjects.find((sub) => sub.id === session.subjectId);
    const questionScores = (req.body?.questionScores ?? {}) as Record<string, number>;

    const nextScores: Record<string, number> = { ...(session.questionScores || {}) };
    let earnedPoints = 0;
    let maxPoints = 0;
    let correctCount = 0;

    if (subject) {
      for (const q of subject.questions) {
        const qMax = q.points > 0 ? q.points : 10;
        maxPoints += qMax;
        const val = Number(questionScores[q.id] ?? nextScores[q.id] ?? 0);
        const clamped = Number.isFinite(val) ? Math.max(0, Math.min(qMax, Math.round(val * 10) / 10)) : 0;
        nextScores[q.id] = clamped;
        earnedPoints += clamped;
        if (clamped >= qMax) correctCount += 1;
      }
    }

    session.questionScores = nextScores;
    session.earnedPoints = Math.round(earnedPoints * 10) / 10;
    session.maxPoints = maxPoints;
    session.correctCount = correctCount;
    session.score = maxPoints > 0 ? Math.round((earnedPoints / maxPoints) * 100) : 0;

    persistStore(store);
    broadcastOperatorState();
    res.json({ session });
  });

  app.put('/api/operator/config', requireOperator, (req, res) => {
    const body = req.body ?? {};
    const maxVio = Number(body.maxViolations);

    store.config = {
      schoolName:
        String(body.schoolName ?? store.config.schoolName).trim().slice(0, 100) ||
        DEFAULT_CONFIG.schoolName,
      examTitle:
        String(body.examTitle ?? store.config.examTitle).trim().slice(0, 100) ||
        DEFAULT_CONFIG.examTitle,
      maxViolations:
        Number.isFinite(maxVio) && maxVio >= 1 && maxVio <= 10
          ? Math.round(maxVio)
          : store.config.maxViolations,
      randomizeQuestions:
        typeof body.randomizeQuestions === 'boolean'
          ? body.randomizeQuestions
          : store.config.randomizeQuestions,
    };

    persistStore(store);
    broadcastOperatorState();
    res.json({ config: store.config });
  });

  app.post('/api/operator/sessions/:id/unlock', requireOperator, (req, res) => {
    const { id } = req.params;
    const session = store.sessions.find((s) => s.id === id);
    if (!session) {
      res.status(404).json({ error: 'Sesi murid tidak ditemukan.' });
      return;
    }

    session.status = 'active';
    session.violationsCount = 0;
    session.lastActivityAt = new Date().toISOString();

    persistStore(store);
    broadcastOperatorState();
    broadcastStudentSession(session);
    res.json({ session });
  });

  app.delete('/api/operator/data', requireOperator, (_req, res) => {
    store.sessions = [];
    store.violations = [];
    persistStore(store);
    broadcastOperatorState();
    res.json({ ok: true });
  });

  // Endpoint Murid
  app.post('/api/sessions/start', (req, res) => {
    const namaInput = String(req.body?.nama ?? '').trim();
    const nisnInput = String(req.body?.nisn ?? '').trim();
    const tokenInput = String(req.body?.token ?? '').trim().toUpperCase();

    if (!namaInput || !nisnInput || !tokenInput) {
      res.status(400).json({ error: 'Nama (Username), NISN (Password), dan Token Ujian wajib diisi.' });
      return;
    }

    const matchedStudent = store.students.find(
      (stu) =>
        stu.nama.trim().toLowerCase() === namaInput.toLowerCase() &&
        stu.nisn.trim() === nisnInput,
    );

    if (!matchedStudent) {
      res.status(401).json({
        error: 'Nama murid atau NISN tidak cocok dengan Data Murid sekolah. Periksa kembali atau hubungi Operator.',
      });
      return;
    }

    const matchedSubject = store.subjects.find(
      (sub) => sub.token.trim().toUpperCase() === tokenInput,
    );

    if (!matchedSubject) {
      res.status(404).json({
        error: `Token "${tokenInput}" tidak ditemukan. Periksa kembali token mata pelajaran dari Guru/Operator.`,
      });
      return;
    }

    if (!matchedSubject.active) {
      res.status(403).json({
        error: `Ujian untuk mata pelajaran ${matchedSubject.name} sedang dinonaktifkan oleh Operator.`,
      });
      return;
    }

    if (matchedSubject.questions.length === 0) {
      res.status(400).json({
        error: `Mata pelajaran ${matchedSubject.name} belum memiliki soal. Hubungi Guru/Operator.`,
      });
      return;
    }

    const nowIso = new Date().toISOString();
    let session = store.sessions.find(
      (s) =>
        s.studentId === matchedStudent.id &&
        s.subjectId === matchedSubject.id &&
        s.status !== 'submitted',
    );

    if (!session) {
      session = {
        id: `ses-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        studentId: matchedStudent.id,
        nama: matchedStudent.nama,
        nisn: matchedStudent.nisn,
        kelas: matchedStudent.kelas,
        subjectId: matchedSubject.id,
        subjectName: matchedSubject.name,
        tokenUsed: matchedSubject.token,
        status: 'active',
        violationsCount: 0,
        startedAt: nowIso,
        lastActivityAt: nowIso,
      };
      store.sessions.unshift(session);
    } else {
      session.lastActivityAt = nowIso;
    }

    const publicQuestions: PublicQuestion[] = matchedSubject.questions.map((q) => {
      if (q.type === 'menjodohkan') {
        const leftItems = q.pairs.map((p) => p.left);
        const rightOptions = q.pairs.map((p) => p.right).sort(() => Math.random() - 0.5);
        return {
          id: q.id,
          type: q.type,
          q: q.q,
          points: q.points,
          imageUrl: q.imageUrl,
          options: [],
          leftItems,
          rightOptions,
        };
      }
      return {
        id: q.id,
        type: q.type,
        q: q.q,
        points: q.points,
        imageUrl: q.imageUrl,
        options: q.options,
      };
    });

    persistStore(store);
    broadcastOperatorState();
    res.json({
      session,
      config: store.config,
      subject: {
        id: matchedSubject.id,
        name: matchedSubject.name,
        durationSeconds: matchedSubject.durationSeconds,
        token: matchedSubject.token,
      },
      questions: publicQuestions,
    });
  });

  app.get('/api/sessions/:id/events', (req, res) => {
    const { id } = req.params;
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    let set = studentSseClients.get(id);
    if (!set) {
      set = new Set();
      studentSseClients.set(id, set);
    }
    set.add(res);

    const existing = store.sessions.find((s) => s.id === id);
    if (existing) {
      res.write(`data: ${JSON.stringify({ type: 'session_update', session: existing })}\n\n`);
    }

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        set?.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      set?.delete(res);
      if (set && set.size === 0) {
        studentSseClients.delete(id);
      }
    });
  });

  app.post('/api/violations', (req, res) => {
    const sessionId = String(req.body?.sessionId ?? '').trim();
    const aksi = String(req.body?.aksi ?? '').trim().slice(0, 140) || 'Pelanggaran Terdeteksi';

    const session = store.sessions.find((s) => s.id === sessionId);
    if (!session) {
      res.status(404).json({ error: 'Sesi ujian tidak ditemukan.' });
      return;
    }

    const now = new Date();
    if (session.status !== 'submitted') {
      session.violationsCount += 1;
      session.lastActivityAt = now.toISOString();
      if (session.violationsCount >= store.config.maxViolations) {
        session.status = 'locked';
      }
    }

    const log: ViolationLog = {
      id: `vio-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      sessionId: session.id,
      nama: session.nama,
      nisn: session.nisn,
      kelas: session.kelas,
      subjectName: session.subjectName,
      aksi,
      violationNumber: session.violationsCount,
      waktu: formatWaktuId(now),
      timestamp: now.toISOString(),
    };
    store.violations.unshift(log);

    persistStore(store);
    broadcastOperatorState();
    broadcastStudentSession(session);
    res.json({ session, violation: log });
  });

  app.post('/api/sessions/:id/submit', (req, res) => {
    const { id } = req.params;
    const answers = (req.body?.answers ?? {}) as Record<string, StudentAnswerValue>;
    const session = store.sessions.find((s) => s.id === id);

    if (!session) {
      res.status(404).json({ error: 'Sesi ujian tidak ditemukan.' });
      return;
    }

    if (session.status === 'locked') {
      res.status(403).json({ error: 'Sesi ujian terkunci karena pelanggaran.' });
      return;
    }

    const subject = store.subjects.find((sub) => sub.id === session.subjectId);
    const subjectQuestions = subject ? subject.questions : [];

    let correctCount = 0;
    let earnedPoints = 0;
    let maxPoints = 0;
    const questionScores: Record<string, number> = {};

    for (const q of subjectQuestions) {
      const qMax = q.points > 0 ? q.points : 10;
      maxPoints += qMax;
      const resScore = scoreQuestion(q, answers[q.id]);
      questionScores[q.id] = resScore.earned;
      earnedPoints += resScore.earned;
      if (resScore.isFullyCorrect) correctCount += 1;
    }

    const totalQuestions = subjectQuestions.length;
    const score = maxPoints > 0 ? Math.round((earnedPoints / maxPoints) * 100) : 0;
    const nowIso = new Date().toISOString();

    session.status = 'submitted';
    session.correctCount = correctCount;
    session.totalQuestions = totalQuestions;
    session.earnedPoints = Math.round(earnedPoints * 10) / 10;
    session.maxPoints = maxPoints;
    session.score = score;
    session.answers = answers;
    session.questionScores = questionScores;
    session.submittedAt = nowIso;
    session.lastActivityAt = nowIso;

    persistStore(store);
    broadcastOperatorState();
    broadcastStudentSession(session);
    res.json({ session });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

const app = await createApp();
export default app;

// Di Vercel, app dipanggil sebagai serverless function. Di komputer sendiri, jalankan server biasa.
if (!process.env.VERCEL) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server Asesmen Sumatif berjalan di http://localhost:${PORT}`);
  });
}
