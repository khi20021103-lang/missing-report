import { useCallback, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  AlertCircle,
  LogIn,
  LogOut,
  ShieldCheck,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LostItemSection } from './components/LostItemSection';
import { RetentionCalculator } from './components/RetentionCalculator';
import { auth, googleProvider, isWhitelistedAdmin } from './firebase';

interface TopAlert {
  id: number;
  message: string;
}

export default function App() {
  const [adminUser, setAdminUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [topAlert, setTopAlert] = useState<TopAlert | null>(null);
  const [isAlertExiting, setIsAlertExiting] = useState(false);

  const showTopAlert = useCallback((message: string) => {
    setIsAlertExiting(false);
    setTopAlert({ id: Date.now(), message });
  }, []);

  const dismissTopAlert = useCallback(() => {
    setIsAlertExiting(true);
  }, []);

  useEffect(() => {
    if (!topAlert || isAlertExiting) return;
    const timer = window.setTimeout(() => {
      setIsAlertExiting(true);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [topAlert, isAlertExiting]);

  useEffect(() => {
    if (!isAlertExiting) return;
    const exitTimer = window.setTimeout(() => {
      setTopAlert(null);
      setIsAlertExiting(false);
    }, 250);
    return () => window.clearTimeout(exitTimer);
  }, [isAlertExiting]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(
      auth,
      (user) => {
        if (user) {
          if (isWhitelistedAdmin(user)) {
            setAdminUser(user);
          } else {
            const deniedEmail = user.email ?? '알 수 없는 계정';
            setAdminUser(null);
            showTopAlert(
              `관리자 계정이 아닙니다(${deniedEmail}). 허용된 계정으로만 접근할 수 있습니다.`,
            );
            void signOut(auth);
          }
        } else {
          setAdminUser(null);
        }
        setAuthReady(true);
      },
      () => {
        setAdminUser(null);
        setAuthReady(true);
      },
    );

    return unsubscribe;
  }, [showTopAlert]);

  const handleAdminLogin = async () => {
    if (isSigningIn) return;
    setIsSigningIn(true);

    try {
      const credential = await signInWithPopup(auth, googleProvider);
      if (!isWhitelistedAdmin(credential.user)) {
        const deniedEmail = credential.user.email ?? '알 수 없는 계정';
        await signOut(auth);
        setAdminUser(null);
        showTopAlert(
          `관리자 계정이 아닙니다(${deniedEmail}). 허용된 계정으로만 접근할 수 있습니다.`,
        );
      }
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code === 'auth/unauthorized-domain') {
        const host = window.location.hostname || '현재 도메인';
        showTopAlert(
          `현재 도메인(${host})이 Firebase 승인 도메인에 등록되지 않았습니다. Firebase Console에서 승인 도메인에 추가해 주세요.`,
        );
      } else if (code === 'auth/operation-not-supported-in-this-environment') {
        showTopAlert(
          '로컬 파일(file://) 환경에서는 Google 로그인이 제한됩니다. GitHub Pages 등 웹 서버에서 실행해 주세요.',
        );
      } else if (
        code !== 'auth/popup-closed-by-user' &&
        code !== 'auth/cancelled-popup-request'
      ) {
        showTopAlert(
          'Google 로그인을 완료하지 못했습니다. 팝업 차단 설정을 확인한 뒤 다시 시도해 주세요.',
        );
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleAdminLogout = async () => {
    await signOut(auth);
    setAdminUser(null);
  };

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
        {/* Top Red Alert Banner (slides down on enter, fades out after 3 seconds) */}
        {topAlert && (
          <div className="fixed top-4 inset-x-0 z-50 px-4 flex justify-center pointer-events-none">
            <div
              key={topAlert.id}
              role="alert"
              aria-live="assertive"
              className={`pointer-events-auto w-full max-w-2xl bg-rose-600 text-white border border-rose-700 rounded-xl shadow-lg px-4 py-3 flex items-center justify-between gap-3 transition-opacity duration-250 ease-out ${
                isAlertExiting ? 'opacity-0' : 'animate-alert-enter'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
                <p className="text-sm font-medium leading-snug break-words">
                  {topAlert.message}
                </p>
              </div>
              <button
                type="button"
                aria-label="알림 닫기"
                onClick={dismissTopAlert}
                className="p-1 rounded-lg text-rose-100 hover:text-white hover:bg-rose-700 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Top Bar Contract: Brand wordmark — Nav links — Primary action */}
        <header className="bg-white border-b border-slate-200">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
            <div className="flex items-baseline gap-2.5 whitespace-nowrap shrink-0">
              <a
                href="#top"
                className="text-base font-bold tracking-tight text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
              >
                분실물 관리 데스크
              </a>
              <span className="text-xs font-medium text-slate-500">
                제작자:강해인
              </span>
            </div>

            <nav
              aria-label="주요 섹션 이동"
              className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
            >
              <a
                href="#register-form"
                className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                분실물 등록
              </a>
              <a
                href="#lost-list"
                className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                등록 목록
              </a>
              <a
                href="#retention-calculator"
                className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                보관 기한 판정기
              </a>
            </nav>

            <div className="flex items-center gap-3 shrink-0">
              {authReady && adminUser ? (
                <div className="flex items-center gap-2.5">
                  <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                    관리자 ({adminUser.email})
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleAdminLogout()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 whitespace-nowrap shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    로그아웃
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!authReady || isSigningIn}
                  onClick={() => void handleAdminLogin()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 whitespace-nowrap shrink-0"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  {isSigningIn ? '로그인 중...' : '관리자 로그인'}
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Main Workspace */}
        <main
          id="top"
          className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6"
        >
          <div className="space-y-1.5 max-w-2xl">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
              분실물 등록·목록 및 보관 기한 판정
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              습득 물품의 기본 정보만 등록해 반환 상태를 관리하고, 보관 기한(연습용 가정)을
              기준으로 이관 대상 여부를 계산합니다.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7">
              <LostItemSection
                isAdmin={Boolean(adminUser)}
                onNotifyError={showTopAlert}
              />
            </div>
            <div className="lg:col-span-5">
              <RetentionCalculator />
            </div>
          </div>
        </main>

        {/* Quiet Footer */}
        <footer className="border-t border-slate-200 bg-white">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
            <span>분실물 관리 데스크 · 보관 기한 기준은 연습용 가정치입니다.</span>
            <span>이름·연락처·학번 등 개인정보 입력을 받지 않습니다.</span>
          </div>
        </footer>
      </div>
    </ErrorBoundary>
  );
}
