export type UserRole = 'siswa' | 'operator';

export type QuestionType = 'pg' | 'pg_kompleks' | 'menjodohkan' | 'esai';

export interface MatchingPair {
  left: string;
  right: string;
}

export type StudentAnswerValue = number | number[] | Record<number, string> | string;

export interface StudentRecord {
  id: string;
  nama: string;
  nisn: string;
  kelas: string;
}

export interface Question {
  id: string;
  type: QuestionType;
  q: string;
  points: number;
  imageUrl?: string;
  options: string[];
  correctIndex: number;
  correctIndices: number[];
  pairs: MatchingPair[];
  answerKeyText?: string;
}

export interface PublicQuestion {
  id: string;
  type: QuestionType;
  q: string;
  points: number;
  imageUrl?: string;
  options: string[];
  leftItems?: string[];
  rightOptions?: string[];
}

export interface Subject {
  id: string;
  name: string;
  token: string;
  active: boolean;
  durationSeconds: number;
  questions: Question[];
}

export interface ExamConfig {
  schoolName: string;
  examTitle: string;
  maxViolations: number;
  randomizeQuestions: boolean;
}

export interface PublicInfo {
  config: ExamConfig;
  activeSubjectCount: number;
  studentCount: number;
}

export type SessionStatus = 'active' | 'locked' | 'submitted';

export interface StudentSession {
  id: string;
  studentId: string;
  nama: string;
  nisn: string;
  kelas: string;
  subjectId: string;
  subjectName: string;
  tokenUsed: string;
  status: SessionStatus;
  violationsCount: number;
  startedAt: string;
  submittedAt?: string;
  correctCount?: number;
  totalQuestions?: number;
  earnedPoints?: number;
  maxPoints?: number;
  score?: number;
  answers?: Record<string, StudentAnswerValue>;
  questionScores?: Record<string, number>;
  lastActivityAt: string;
}

export interface ViolationLog {
  id: string;
  sessionId: string;
  nama: string;
  nisn: string;
  kelas: string;
  subjectName: string;
  aksi: string;
  violationNumber: number;
  waktu: string;
  timestamp: string;
}

export interface ExamStoreState {
  config: ExamConfig;
  students: StudentRecord[];
  subjects: Subject[];
  sessions: StudentSession[];
  violations: ViolationLog[];
}
