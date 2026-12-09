import React, { useState } from 'react';
import { AlertCircle, Calculator, CheckCircle2 } from 'lucide-react';

interface RetentionResult {
  elapsedDays: number;
  retentionDays: number;
  remainingDays: number;
  isTransferTarget: boolean;
  foundDate: string;
  baseDate: string;
}

function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseUtcDateMillis(dateStr: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = Date.UTC(year, month - 1, day);
  return Number.isNaN(utc) ? null : utc;
}

function getValidationErrors(
  foundDate: string,
  baseDate: string,
  retentionDaysInput: string,
): { dateOrderError: string | null; retentionDaysError: string | null } {
  let dateOrderError: string | null = null;
  let retentionDaysError: string | null = null;

  if (foundDate && baseDate) {
    const foundUtc = parseUtcDateMillis(foundDate);
    const baseUtc = parseUtcDateMillis(baseDate);
    if (foundUtc !== null && baseUtc !== null && baseUtc < foundUtc) {
      dateOrderError =
        '기준일이 습득일보다 빠릅니다. 습득일과 같거나 이후 날짜를 선택해 주세요.';
    }
  }

  const trimmedDays = retentionDaysInput.trim();
  if (trimmedDays !== '') {
    const retentionDays = Number(trimmedDays);
    if (!Number.isFinite(retentionDays) || retentionDays <= 0) {
      retentionDaysError =
        '보관 기한(일)은 0 이하일 수 없습니다. 1일 이상의 정수를 입력해 주세요.';
    } else if (!Number.isInteger(retentionDays)) {
      retentionDaysError = '보관 기한(일)은 소수점 없는 정수로 입력해 주세요.';
    }
  }

  return { dateOrderError, retentionDaysError };
}

export function RetentionCalculator() {
  const [foundDate, setFoundDate] = useState('');
  const [baseDate, setBaseDate] = useState(getTodayDateString);
  const [retentionDaysInput, setRetentionDaysInput] = useState('14');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<RetentionResult | null>(null);

  const { dateOrderError, retentionDaysError } = getValidationErrors(
    foundDate,
    baseDate,
    retentionDaysInput,
  );

  const handleCalculate = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitError(null);

    if (!foundDate || !baseDate || !retentionDaysInput.trim()) {
      setSubmitError('습득일, 기준일, 보관 기한(일)을 모두 입력해 주세요.');
      setResult(null);
      return;
    }

    const foundUtc = parseUtcDateMillis(foundDate);
    const baseUtc = parseUtcDateMillis(baseDate);
    if (foundUtc === null || baseUtc === null) {
      setSubmitError('유효한 날짜 형식을 선택해 주세요.');
      setResult(null);
      return;
    }

    const elapsedDays = Math.round((baseUtc - foundUtc) / 86_400_000);
    if (elapsedDays < 0) {
      setSubmitError(
        '기준일이 습득일보다 빠릅니다. 습득일과 같거나 이후 날짜로 수정해 주세요.',
      );
      setResult(null);
      return;
    }

    const retentionDays = Number(retentionDaysInput.trim());
    if (!Number.isFinite(retentionDays) || retentionDays <= 0) {
      setSubmitError(
        '보관 기한(일)은 0 이하로 설정할 수 없습니다. 1일 이상의 값을 입력해 주세요.',
      );
      setResult(null);
      return;
    }
    if (!Number.isInteger(retentionDays)) {
      setSubmitError('보관 기한(일)은 정수로 입력해 주세요.');
      setResult(null);
      return;
    }

    const isTransferTarget = elapsedDays >= retentionDays;
    const remainingDays = retentionDays - elapsedDays;

    setResult({
      elapsedDays,
      retentionDays,
      remainingDays,
      isTransferTarget,
      foundDate,
      baseDate,
    });
  };

  return (
    <section
      id="retention-calculator"
      aria-labelledby="retention-heading"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
    >
      <div className="p-6 space-y-5">
        <div>
          <h2
            id="retention-heading"
            className="text-lg font-semibold text-slate-900"
          >
            기능 B. 보관 기한 판정기
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            습득일과 기준일 차이로 이관 대상 여부를 판정합니다. (보관 기한은 연습용 가정)
          </p>
        </div>

        <form onSubmit={handleCalculate} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="found-date"
              className="block text-sm font-medium text-slate-700"
            >
              습득일
            </label>
            <input
              id="found-date"
              name="foundDate"
              type="date"
              required
              value={foundDate}
              onChange={(e) => {
                setFoundDate(e.target.value);
                setSubmitError(null);
                setResult(null);
              }}
              className={`w-full h-11 px-3.5 text-sm font-mono tabular-nums text-slate-900 bg-white border rounded-lg focus:outline-none focus:ring-2 transition-colors ${
                dateOrderError
                  ? 'border-rose-500 focus:border-rose-600 focus:ring-rose-500/20'
                  : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/20'
              }`}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="base-date"
              className="block text-sm font-medium text-slate-700"
            >
              기준일
            </label>
            <input
              id="base-date"
              name="baseDate"
              type="date"
              required
              value={baseDate}
              aria-invalid={Boolean(dateOrderError)}
              aria-describedby={dateOrderError ? 'base-date-error' : undefined}
              onChange={(e) => {
                setBaseDate(e.target.value);
                setSubmitError(null);
                setResult(null);
              }}
              className={`w-full h-11 px-3.5 text-sm font-mono tabular-nums text-slate-900 bg-white border rounded-lg focus:outline-none focus:ring-2 transition-colors ${
                dateOrderError
                  ? 'border-rose-500 focus:border-rose-600 focus:ring-rose-500/20'
                  : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/20'
              }`}
            />
            {dateOrderError && (
              <p
                id="base-date-error"
                role="alert"
                className="text-xs text-rose-600 font-medium"
              >
                {dateOrderError}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="retention-days"
              className="block text-sm font-medium text-slate-700"
            >
              보관 기한(일)
            </label>
            <input
              id="retention-days"
              name="retentionDays"
              type="number"
              min={1}
              max={3650}
              step={1}
              required
              value={retentionDaysInput}
              aria-invalid={Boolean(retentionDaysError)}
              aria-describedby={
                retentionDaysError ? 'retention-days-error' : undefined
              }
              onChange={(e) => {
                setRetentionDaysInput(e.target.value);
                setSubmitError(null);
                setResult(null);
              }}
              placeholder="예: 14"
              className={`w-full h-11 px-3.5 text-sm font-mono tabular-nums text-slate-900 bg-white border rounded-lg placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-colors ${
                retentionDaysError
                  ? 'border-rose-500 focus:border-rose-600 focus:ring-rose-500/20'
                  : 'border-slate-300 focus:border-blue-600 focus:ring-blue-600/20'
              }`}
            />
            {retentionDaysError && (
              <p
                id="retention-days-error"
                role="alert"
                className="text-xs text-rose-600 font-medium"
              >
                {retentionDaysError}
              </p>
            )}
          </div>

          {submitError && !dateOrderError && !retentionDaysError && (
            <p role="alert" className="text-sm text-rose-600 font-medium">
              {submitError}
            </p>
          )}

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 h-11 px-5 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 whitespace-nowrap shrink-0"
          >
            <Calculator className="w-4 h-4" aria-hidden="true" />
            계산하기
          </button>
        </form>
      </div>

      {/* Hairline Divider */}
      <div className="border-t border-slate-200" />

      {/* Result Area */}
      <div className="p-6 bg-slate-50/70 space-y-4">
        {result ? (
          <div className="space-y-4" aria-live="polite">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-medium text-slate-500">판정 결과</p>
                <div
                  className={`inline-flex items-center gap-2 text-2xl font-bold tracking-tight ${
                    result.isTransferTarget
                      ? 'text-rose-700'
                      : 'text-emerald-700'
                  }`}
                >
                  {result.isTransferTarget ? (
                    <AlertCircle className="w-6 h-6 shrink-0" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="w-6 h-6 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {result.isTransferTarget ? '이관 대상' : '보관 중'}
                  </span>
                </div>
              </div>

              {!result.isTransferTarget && (
                <div className="text-right">
                  <p className="text-xs font-medium text-slate-500">남은 일수</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                    {result.remainingDays}일
                  </p>
                </div>
              )}
            </div>

            <div className="border-t border-slate-200 pt-3 grid grid-cols-3 gap-3 text-xs">
              <div>
                <p className="text-slate-500">경과일</p>
                <p className="mt-0.5 font-semibold font-mono tabular-nums text-slate-900">
                  {result.elapsedDays}일
                </p>
              </div>
              <div>
                <p className="text-slate-500">보관 기한</p>
                <p className="mt-0.5 font-semibold font-mono tabular-nums text-slate-900">
                  {result.retentionDays}일
                </p>
              </div>
              <div>
                <p className="text-slate-500">
                  {result.isTransferTarget ? '초과 일수' : '남은 일수'}
                </p>
                <p className="mt-0.5 font-semibold font-mono tabular-nums text-slate-900">
                  {result.isTransferTarget
                    ? `${Math.abs(result.remainingDays)}일`
                    : `${result.remainingDays}일`}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-500 font-mono tabular-nums">
              {result.baseDate} − {result.foundDate} = {result.elapsedDays}일 경과
              {result.isTransferTarget
                ? ` (기준 ${result.retentionDays}일 이상 → 이관 대상)`
                : ` (남은 일수 ${result.retentionDays} − ${result.elapsedDays} = ${result.remainingDays}일)`}
            </p>
          </div>
        ) : (
          <div className="space-y-1.5 text-sm text-slate-600">
            <p className="font-medium text-slate-800">판정 대기 중</p>
            <p className="text-xs text-slate-500 leading-relaxed">
              습득일, 기준일, 보관 기한(일)을 입력하고 계산하기를 누르면 경과일과
              이관 대상 여부(또는 남은 일수)가 표시됩니다.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
