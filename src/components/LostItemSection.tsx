import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import { CheckCircle2, Clock, PackageCheck, Plus } from 'lucide-react';
import {
  db,
  handleFirestoreError,
  LOST_ITEM_LIMITS,
  LOST_ITEMS_COLLECTION,
  OperationType,
  type LostItemRecord,
  type LostItemStatus,
} from '../firebase';

type FilterMode = '전체' | LostItemStatus;

const CATEGORY_SUGGESTIONS = [
  '전자기기',
  '지갑·카드',
  '가방·의류',
  '우산·생활용품',
  '도서·문구',
  '열쇠·액세서리',
];

function formatTimestamp(ts: Timestamp | null | undefined): string {
  if (!ts) {
    return '방금 등록';
  }
  const date = ts.toDate();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day} ${hours}:${minutes}`;
}

export function LostItemSection() {
  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState('');
  const [foundLocation, setFoundLocation] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [items, setItems] = useState<LostItemRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<FilterMode>('전체');
  const [fatalError, setFatalError] = useState<Error | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  useEffect(() => {
    const itemsQuery = query(
      collection(db, LOST_ITEMS_COLLECTION),
      orderBy('createdAt', 'desc'),
      limit(LOST_ITEM_LIMITS.queryLimit),
    );

    const unsubscribe = onSnapshot(
      itemsQuery,
      (snapshot) => {
        const nextItems: LostItemRecord[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          return {
            id: docSnap.id,
            itemName: String(data.itemName ?? ''),
            category: String(data.category ?? ''),
            foundLocation: String(data.foundLocation ?? ''),
            status: data.status === '반환 완료' ? '반환 완료' : '보관중',
            createdAt: (data.createdAt as Timestamp | null) ?? null,
            returnedAt: (data.returnedAt as Timestamp | null | undefined) ?? null,
          };
        });
        setItems(nextItems);
        setIsLoading(false);
      },
      (error) => {
        setIsLoading(false);
        try {
          handleFirestoreError(error, OperationType.LIST, LOST_ITEMS_COLLECTION);
        } catch (wrapped) {
          setFatalError(
            wrapped instanceof Error ? wrapped : new Error(String(wrapped)),
          );
        }
      },
    );

    return unsubscribe;
  }, []);

  const counts = useMemo(() => {
    let keeping = 0;
    let returned = 0;
    for (const item of items) {
      if (item.status === '보관중') {
        keeping += 1;
      } else {
        returned += 1;
      }
    }
    return {
      all: items.length,
      keeping,
      returned,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    if (filterMode === '전체') {
      return items;
    }
    return items.filter((item) => item.status === filterMode);
  }, [items, filterMode]);

  const handleRegister = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);

    const trimmedName = itemName.trim();
    const trimmedCategory = category.trim();
    const trimmedLocation = foundLocation.trim();

    if (!trimmedName || !trimmedCategory || !trimmedLocation) {
      setFormError('물품명, 분류, 발견 장소를 모두 입력해 주세요.');
      return;
    }

    if (
      trimmedName.length > LOST_ITEM_LIMITS.itemNameMax ||
      trimmedCategory.length > LOST_ITEM_LIMITS.categoryMax ||
      trimmedLocation.length > LOST_ITEM_LIMITS.foundLocationMax
    ) {
      setFormError('입력 가능한 최대 글자 수를 초과했습니다.');
      return;
    }

    setIsSubmitting(true);
    try {
      await addDoc(collection(db, LOST_ITEMS_COLLECTION), {
        itemName: trimmedName,
        category: trimmedCategory,
        foundLocation: trimmedLocation,
        status: '보관중',
        createdAt: serverTimestamp(),
      });
      setItemName('');
      setCategory('');
      setFoundLocation('');
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.CREATE, LOST_ITEMS_COLLECTION);
      } catch (wrapped) {
        setFatalError(
          wrapped instanceof Error ? wrapped : new Error(String(wrapped)),
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMarkReturned = async (item: LostItemRecord) => {
    if (item.status !== '보관중' || updatingId === item.id) {
      return;
    }

    setUpdatingId(item.id);
    const targetPath = `${LOST_ITEMS_COLLECTION}/${item.id}`;
    try {
      await updateDoc(doc(db, LOST_ITEMS_COLLECTION, item.id), {
        status: '반환 완료',
        returnedAt: serverTimestamp(),
      });
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.UPDATE, targetPath);
      } catch (wrapped) {
        setFatalError(
          wrapped instanceof Error ? wrapped : new Error(String(wrapped)),
        );
      }
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <section
      id="lost-items"
      aria-labelledby="lost-items-heading"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
    >
      {/* Section Header & Registration Form */}
      <div id="register-form" className="p-6 space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2
              id="lost-items-heading"
              className="text-lg font-semibold text-slate-900"
            >
              기능 A. 분실물 등록 · 목록
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              개인정보(이름·연락처·학번) 없이 물품 정보만 등록해 Firestore에 저장합니다.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-600 font-mono tabular-nums">
            <span>보관중 {counts.keeping}건</span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span>반환 완료 {counts.returned}건</span>
          </div>
        </div>

        <form onSubmit={handleRegister} noValidate className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="item-name"
                className="block text-sm font-medium text-slate-700"
              >
                물품명
              </label>
              <input
                id="item-name"
                name="itemName"
                type="text"
                required
                maxLength={LOST_ITEM_LIMITS.itemNameMax}
                value={itemName}
                onChange={(e) => {
                  setItemName(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="예: 무선 이어폰"
                className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 transition-colors"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="item-category"
                className="block text-sm font-medium text-slate-700"
              >
                분류
              </label>
              <input
                id="item-category"
                name="category"
                type="text"
                list="category-suggestions"
                required
                maxLength={LOST_ITEM_LIMITS.categoryMax}
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="예: 전자기기"
                className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 transition-colors"
              />
              <datalist id="category-suggestions">
                {CATEGORY_SUGGESTIONS.map((suggestion) => (
                  <option key={suggestion} value={suggestion} />
                ))}
              </datalist>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="found-location"
                className="block text-sm font-medium text-slate-700"
              >
                발견 장소
              </label>
              <input
                id="found-location"
                name="foundLocation"
                type="text"
                required
                maxLength={LOST_ITEM_LIMITS.foundLocationMax}
                value={foundLocation}
                onChange={(e) => {
                  setFoundLocation(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="예: 중앙도서관 2층"
                className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 transition-colors"
              />
            </div>
          </div>

          {formError && (
            <p role="alert" className="text-sm text-rose-600 font-medium">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-between gap-4 pt-1">
            <span className="text-xs text-slate-500">
              등록 시 기본 상태는 ‘보관중’으로 시작합니다.
            </span>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center justify-center gap-2 h-11 px-5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              {isSubmitting ? '등록 중...' : '등록하기'}
            </button>
          </div>
        </form>
      </div>

      {/* Hairline Divider */}
      <div className="border-t border-slate-200" />

      {/* List Header & Filter Tabs */}
      <div id="lost-list" className="px-6 py-4 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200">
        <h3 className="text-sm font-semibold text-slate-800">
          등록된 분실물 목록
        </h3>

        <div
          role="group"
          aria-label="보관 상태 필터"
          className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg"
        >
          {(['전체', '보관중', '반환 완료'] as FilterMode[]).map((mode) => {
            const count =
              mode === '전체'
                ? counts.all
                : mode === '보관중'
                  ? counts.keeping
                  : counts.returned;
            const active = filterMode === mode;

            return (
              <button
                key={mode}
                type="button"
                onClick={() => setFilterMode(mode)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mode} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* List Body */}
      <div className="divide-y divide-slate-200">
        {isLoading ? (
          <div className="p-6 space-y-3" aria-label="목록 불러오는 중">
            {[0, 1, 2].map((skeleton) => (
              <div
                key={skeleton}
                className="h-14 bg-slate-100 rounded-lg animate-pulse"
              />
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2">
            <PackageCheck
              className="w-8 h-8 text-slate-300 mx-auto"
              aria-hidden="true"
            />
            <p className="text-sm font-medium text-slate-700">
              {items.length === 0
                ? '등록된 분실물이 아직 없습니다'
                : `${filterMode} 상태의 분실물이 없습니다`}
            </p>
            <p className="text-xs text-slate-500">
              {items.length === 0
                ? '위 입력칸에 물품명, 분류, 발견 장소를 입력하고 등록하기를 눌러 주세요.'
                : '다른 상태 탭을 선택해 전체 목록을 확인할 수 있습니다.'}
            </p>
          </div>
        ) : (
          filteredItems.map((item) => {
            const isReturned = item.status === '반환 완료';
            const isUpdating = updatingId === item.id;

            return (
              <div
                key={item.id}
                className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="text-sm font-semibold text-slate-900 break-words">
                      {item.itemName}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap shrink-0 ${
                        isReturned ? 'text-emerald-700' : 'text-blue-700'
                      }`}
                    >
                      {isReturned ? (
                        <CheckCircle2
                          className="w-3.5 h-3.5"
                          aria-hidden="true"
                        />
                      ) : (
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      {item.status}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span>{item.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.foundLocation}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {formatTimestamp(item.createdAt)}
                    </span>
                  </div>
                </div>

                <div className="shrink-0 flex items-center">
                  {isReturned ? (
                    <span className="text-xs text-slate-400 font-mono tabular-nums whitespace-nowrap">
                      {item.returnedAt
                        ? `반환 ${formatTimestamp(item.returnedAt)}`
                        : '반환 처리됨'}
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() => void handleMarkReturned(item)}
                      className="h-10 px-4 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 hover:border-slate-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 whitespace-nowrap shrink-0"
                    >
                      {isUpdating ? '처리 중...' : '반환 완료'}
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
