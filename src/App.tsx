import { useEffect, useState } from 'react';
import { ExamView } from './components/ExamView';
import { LoginView } from './components/LoginView';
import { OperatorDashboard } from './components/OperatorDashboard';
import {
  fetchPublicInfo,
  loginOperator,
  logoutOperator,
  startStudentSession,
} from './lib/api';
import type {
  ExamConfig,
  ExamStoreState,
  PublicInfo,
  PublicQuestion,
  StudentSession,
} from './types';

type ActiveScreen = 'login' | 'exam' | 'operator';

export default function App() {
  const [screen, setScreen] = useState<ActiveScreen>('login');
  const [publicInfo, setPublicInfo] = useState<PublicInfo | null>(null);

  // Student Exam state
  const [activeSession, setActiveSession] = useState<StudentSession | null>(null);
  const [examConfig, setExamConfig] = useState<ExamConfig | null>(null);
  const [examDuration, setExamDuration] = useState<number>(900);
  const [examQuestions, setExamQuestions] = useState<PublicQuestion[]>([]);

  // Operator state
  const [operatorToken, setOperatorToken] = useState<string | null>(null);
  const [operatorState, setOperatorState] = useState<ExamStoreState | null>(null);

  const [loading, setLoading] = useState(true);
  const [loginLoading, setLoginLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadPublic = async () => {
    try {
      const info = await fetchPublicInfo();
      setPublicInfo(info);
    } catch {
      setErrorMsg('Tidak dapat terhubung ke server ujian. Muat ulang halaman untuk mencoba lagi.');
    }
  };

  useEffect(() => {
    loadPublic().finally(() => setLoading(false));
  }, []);

  const handleStudentLogin = async ({
    nama,
    nisn,
    token,
  }: {
    nama: string;
    nisn: string;
    token: string;
  }) => {
    setErrorMsg(null);
    setLoginLoading(true);
    try {
      const res = await startStudentSession({ nama, nisn, token });
      setActiveSession(res.session);
      setExamConfig(res.config);
      setExamDuration(res.subject.durationSeconds);
      setExamQuestions(res.questions);
      setScreen('exam');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal masuk ke ruang asesmen.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleOperatorLogin = async ({
    username,
    password,
  }: {
    username: string;
    password: string;
  }) => {
    setErrorMsg(null);
    setLoginLoading(true);
    try {
      const res = await loginOperator({ username, password });
      setOperatorToken(res.token);
      setOperatorState(res.state);
      setScreen('operator');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Username atau password Operator salah.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleExitToLogin = async () => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    if (operatorToken) {
      await logoutOperator(operatorToken);
    }
    setActiveSession(null);
    setOperatorToken(null);
    setOperatorState(null);
    setErrorMsg(null);
    setScreen('login');
    await loadPublic();
  };

  if (loading || !publicInfo) {
    return (
      <div className="min-h-screen bg-[#F4F7FB] flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl px-6 py-5 text-sm font-medium text-slate-600">
          {errorMsg ? (
            <div className="space-y-3 text-center">
              <p className="text-red-700 font-semibold">{errorMsg}</p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-lg bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer"
              >
                Muat Ulang
              </button>
            </div>
          ) : (
            'Menyiapkan portal asesmen...'
          )}
        </div>
      </div>
    );
  }

  if (screen === 'exam' && activeSession && examConfig) {
    return (
      <ExamView
        initialSession={activeSession}
        config={examConfig}
        durationSeconds={examDuration}
        questions={examQuestions}
        onExitToLogin={handleExitToLogin}
      />
    );
  }

  if (screen === 'operator' && operatorToken && operatorState) {
    return (
      <OperatorDashboard
        operatorToken={operatorToken}
        initialState={operatorState}
        onExitToLogin={handleExitToLogin}
      />
    );
  }

  return (
    <LoginView
      publicInfo={publicInfo}
      loading={loginLoading}
      errorMsg={errorMsg}
      onStudentLogin={handleStudentLogin}
      onOperatorLogin={handleOperatorLogin}
    />
  );
}
