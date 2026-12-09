import { ErrorBoundary } from './components/ErrorBoundary';
import { LostItemSection } from './components/LostItemSection';
import { RetentionCalculator } from './components/RetentionCalculator';

export default function App() {
  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
        {/* Top Bar Contract: Brand wordmark — Nav links — Primary action */}
        <header className="bg-white border-b border-slate-200">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
            <a
              href="#top"
              className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
            >
              분실물 관리 데스크
            </a>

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

            <div className="flex items-center shrink-0">
              <a
                href="#retention-calculator"
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 whitespace-nowrap shrink-0"
              >
                기한 판정하기
              </a>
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
              <LostItemSection />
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
