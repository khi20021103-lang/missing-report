import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import {
  CheckCircle2,
  Clock,
  ImagePlus,
  Lock,
  PackageCheck,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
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
  '기타',
];

async function compressImageToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('이미지 파일(JPG, PNG, WEBP 등)만 업로드할 수 있습니다.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('이미지를 불러오지 못했습니다.'));
      element.src = objectUrl;
    });

    const attempts: Array<{ maxDim: number; quality: number }> = [
      { maxDim: 640, quality: 0.72 },
      { maxDim: 480, quality: 0.58 },
      { maxDim: 360, quality: 0.45 },
    ];

    for (const { maxDim, quality } of attempts) {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('브라우저에서 이미지 처리를 지원하지 않습니다.');
      }
      ctx.drawImage(img, 0, 0, width, height);

      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length <= LOST_ITEM_LIMITS.maxPhotoDataLength) {
        return dataUrl;
      }
    }

    throw new Error('사진 용량이 너무 커서 압축 후에도 업로드할 수 없습니다.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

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

interface LostItemSectionProps {
  isAdmin: boolean;
  onNotifyError: (message: string) => void;
}

export function LostItemSection({
  isAdmin,
  onNotifyError,
}: LostItemSectionProps) {
  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState('');
  const [foundLocation, setFoundLocation] = useState('');
  const [storageLocation, setStorageLocation] = useState('');
  const [enablePhotoUpload, setEnablePhotoUpload] = useState(false);
  const [photos, setPhotos] = useState<string[]>([]);
  const [isProcessingPhotos, setIsProcessingPhotos] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [items, setItems] = useState<LostItemRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<FilterMode>('전체');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('전체');
  const [previewPhoto, setPreviewPhoto] = useState<{
    src: string;
    alt: string;
  } | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  useEffect(() => {
    if (!previewPhoto) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPreviewPhoto(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewPhoto]);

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
          const parsedPhotos = Array.isArray(data.photos)
            ? data.photos.filter(
                (entry): entry is string => typeof entry === 'string',
              )
            : [];
          return {
            id: docSnap.id,
            itemName: String(data.itemName ?? ''),
            category: String(data.category ?? ''),
            foundLocation: String(data.foundLocation ?? ''),
            storageLocation:
              typeof data.storageLocation === 'string' &&
              data.storageLocation.trim()
                ? data.storageLocation
                : undefined,
            status: data.status === '반환 완료' ? '반환 완료' : '보관중',
            photos: parsedPhotos,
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

  const categoryOptions = useMemo(() => {
    const unique = new Set<string>();
    for (const item of items) {
      const trimmed = item.category.trim();
      if (trimmed) {
        unique.add(trimmed);
      }
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b, 'ko'));
  }, [items]);

  const filteredItems = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (filterMode !== '전체' && item.status !== filterMode) {
        return false;
      }
      if (selectedCategory !== '전체' && item.category !== selectedCategory) {
        return false;
      }
      if (
        normalizedQuery &&
        !item.itemName.toLowerCase().includes(normalizedQuery)
      ) {
        return false;
      }
      return true;
    });
  }, [items, filterMode, selectedCategory, searchQuery]);

  const hasActiveFilter =
    filterMode !== '전체' ||
    selectedCategory !== '전체' ||
    searchQuery.trim().length > 0;

  const handleResetFilters = () => {
    setFilterMode('전체');
    setSelectedCategory('전체');
    setSearchQuery('');
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const selectedFiles = Array.from(fileList);
    e.target.value = '';
    setPhotoError(null);

    const remainingSlots = LOST_ITEM_LIMITS.maxPhotos - photos.length;
    if (remainingSlots <= 0) {
      setPhotoError(`사진은 최대 ${LOST_ITEM_LIMITS.maxPhotos}장까지 업로드할 수 있습니다.`);
      return;
    }

    const filesToProcess = selectedFiles.slice(0, remainingSlots);
    if (selectedFiles.length > remainingSlots) {
      setPhotoError(
        `최대 ${LOST_ITEM_LIMITS.maxPhotos}장까지만 등록되어 초과한 사진은 제외되었습니다.`,
      );
    }

    setIsProcessingPhotos(true);
    try {
      const encodedPhotos: string[] = [];
      for (const file of filesToProcess) {
        const dataUrl = await compressImageToDataUrl(file);
        encodedPhotos.push(dataUrl);
      }
      setPhotos((prev) =>
        [...prev, ...encodedPhotos].slice(0, LOST_ITEM_LIMITS.maxPhotos),
      );
    } catch (error) {
      setPhotoError(
        error instanceof Error
          ? error.message
          : '사진을 처리하는 중 오류가 발생했습니다.',
      );
    } finally {
      setIsProcessingPhotos(false);
    }
  };

  const handleRemovePhoto = (indexToRemove: number) => {
    setPhotos((prev) => prev.filter((_, idx) => idx !== indexToRemove));
    setPhotoError(null);
  };

  const handleRegister = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);

    const trimmedName = itemName.trim();
    const trimmedCategory = category.trim();
    const trimmedLocation = foundLocation.trim();
    const trimmedStorageLocation = storageLocation.trim();

    if (
      !trimmedName ||
      !trimmedCategory ||
      !trimmedLocation ||
      !trimmedStorageLocation
    ) {
      setFormError('물품명, 분류, 발견 장소, 보관 장소를 모두 입력해 주세요.');
      return;
    }

    if (
      trimmedName.length > LOST_ITEM_LIMITS.itemNameMax ||
      trimmedCategory.length > LOST_ITEM_LIMITS.categoryMax ||
      trimmedLocation.length > LOST_ITEM_LIMITS.foundLocationMax ||
      trimmedStorageLocation.length > LOST_ITEM_LIMITS.storageLocationMax
    ) {
      setFormError('입력 가능한 최대 글자 수를 초과했습니다.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        itemName: trimmedName,
        category: trimmedCategory,
        foundLocation: trimmedLocation,
        storageLocation: trimmedStorageLocation,
        status: '보관중',
        createdAt: serverTimestamp(),
      };
      if (enablePhotoUpload && photos.length > 0) {
        payload.photos = photos.slice(0, LOST_ITEM_LIMITS.maxPhotos);
      }

      await addDoc(collection(db, LOST_ITEMS_COLLECTION), payload);
      setItemName('');
      setCategory('');
      setFoundLocation('');
      setStorageLocation('');
      setPhotos([]);
      setPhotoError(null);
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
    if (!isAdmin) {
      onNotifyError(
        '관리자 계정으로 로그인해야 반환 완료로 전환할 수 있습니다.',
      );
      return;
    }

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

  const handleDeleteReturned = async (item: LostItemRecord) => {
    if (item.status !== '반환 완료' || deletingId === item.id) {
      return;
    }

    if (!isAdmin) {
      onNotifyError(
        '관리자 계정으로 로그인해야 반환 완료된 분실물을 목록에서 삭제할 수 있습니다.',
      );
      return;
    }

    setDeletingId(item.id);
    const targetPath = `${LOST_ITEMS_COLLECTION}/${item.id}`;
    try {
      await deleteDoc(doc(db, LOST_ITEMS_COLLECTION, item.id));
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.DELETE, targetPath);
      } catch (wrapped) {
        setFatalError(
          wrapped instanceof Error ? wrapped : new Error(String(wrapped)),
        );
      }
    } finally {
      setDeletingId(null);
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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

            <div className="space-y-1.5">
              <label
                htmlFor="storage-location"
                className="block text-sm font-medium text-slate-700"
              >
                보관 장소
              </label>
              <input
                id="storage-location"
                name="storageLocation"
                type="text"
                required
                maxLength={LOST_ITEM_LIMITS.storageLocationMax}
                value={storageLocation}
                onChange={(e) => {
                  setStorageLocation(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="예: 학생회관 1층 보관함"
                className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 transition-colors"
              />
            </div>
          </div>

          {enablePhotoUpload && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <p className="text-sm font-medium text-slate-800">
                    사진 첨부 (최대 {LOST_ITEM_LIMITS.maxPhotos}장)
                  </p>
                  <p className="text-xs text-slate-500 font-mono tabular-nums">
                    현재 {photos.length} / {LOST_ITEM_LIMITS.maxPhotos}장 선택됨
                  </p>
                </div>

                <label
                  className={`inline-flex items-center gap-2 h-9 px-3.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                    photos.length >= LOST_ITEM_LIMITS.maxPhotos ||
                    isProcessingPhotos
                      ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                      : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100 cursor-pointer'
                  }`}
                >
                  <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isProcessingPhotos ? '압축 중...' : '사진 선택'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={
                      photos.length >= LOST_ITEM_LIMITS.maxPhotos ||
                      isProcessingPhotos
                    }
                    onChange={(e) => void handlePhotoSelect(e)}
                    className="sr-only"
                  />
                </label>
              </div>

              {photoError && (
                <p role="alert" className="text-xs text-rose-600 font-medium">
                  {photoError}
                </p>
              )}

              {photos.length > 0 && (
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {photos.map((photoSrc, index) => (
                    <div
                      key={`${photoSrc.slice(0, 32)}-${index}`}
                      className="relative w-20 h-20 rounded-lg overflow-hidden border border-slate-200 bg-white"
                    >
                      <img
                        src={photoSrc}
                        alt={`첨부 사진 미리보기 ${index + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        aria-label={`첨부 사진 ${index + 1} 삭제`}
                        onClick={() => handleRemovePhoto(index)}
                        className="absolute top-1 right-1 w-6 h-6 rounded-md bg-slate-900/75 text-white flex items-center justify-center hover:bg-slate-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {formError && (
            <p role="alert" className="text-sm text-rose-600 font-medium">
              {formError}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <span className="text-xs text-slate-500">
              등록 시 기본 상태는 ‘보관중’으로 시작합니다.
            </span>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 h-11 px-3.5 text-sm font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer select-none hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0">
                <input
                  id="toggle-photo-upload"
                  type="checkbox"
                  checked={enablePhotoUpload}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setEnablePhotoUpload(checked);
                    if (!checked) {
                      setPhotos([]);
                      setPhotoError(null);
                    }
                  }}
                  className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                <span>사진 업로드</span>
              </label>

              <button
                type="submit"
                disabled={isSubmitting || isProcessingPhotos}
                className="inline-flex items-center justify-center gap-2 h-11 px-5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                {isSubmitting ? '등록 중...' : '등록하기'}
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Hairline Divider */}
      <div className="border-t border-slate-200" />

      {/* List Header & Filters */}
      <div
        id="lost-list"
        className="px-6 py-4 bg-slate-50/70 space-y-3 border-b border-slate-200"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-800">
              등록된 분실물 목록
            </h3>
            {hasActiveFilter && !isLoading && (
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                ({filteredItems.length}건)
              </span>
            )}
          </div>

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

        {/* Search by Item Name & Filter by Category */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search
              className="w-4 h-4 text-slate-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id="item-search"
              type="text"
              aria-label="물품명 검색"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="물품명 검색..."
              className="w-full h-10 pl-9 pr-8 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="검색어 지우기"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              id="category-filter"
              aria-label="분류 필터"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="h-10 px-3 text-sm text-slate-800 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 transition-colors min-w-[140px]"
            >
              <option value="전체">전체 분류</option>
              {categoryOptions.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            {hasActiveFilter && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="h-10 px-3 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                초기화
              </button>
            )}
          </div>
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
          <div className="px-6 py-12 text-center space-y-3">
            <PackageCheck
              className="w-8 h-8 text-slate-300 mx-auto"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="text-sm font-medium text-slate-700">
                {items.length === 0
                  ? '등록된 분실물이 아직 없습니다'
                  : '검색 또는 필터 조건에 맞는 분실물이 없습니다'}
              </p>
              <p className="text-xs text-slate-500">
                {items.length === 0
                  ? '위 입력칸에 물품명, 분류, 발견 장소, 보관 장소를 입력하고 등록하기를 눌러 주세요.'
                  : '검색어를 바꾸거나 분류·상태 필터를 초기화해 보세요.'}
              </p>
            </div>
            {items.length > 0 && hasActiveFilter && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center justify-center h-9 px-3.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap"
              >
                필터 초기화
              </button>
            )}
          </div>
        ) : (
          filteredItems.map((item) => {
            const isReturned = item.status === '반환 완료';
            const isUpdating = updatingId === item.id;
            const isDeleting = deletingId === item.id;

            return (
              <div
                key={item.id}
                className="group px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors"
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
                    <span>발견: {item.foundLocation}</span>
                    {item.storageLocation && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>보관: {item.storageLocation}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {formatTimestamp(item.createdAt)}
                    </span>
                  </div>

                  {item.photos && item.photos.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-1.5">
                      {item.photos.map((photoSrc, idx) => (
                        <button
                          key={`${item.id}-photo-${idx}`}
                          type="button"
                          onClick={() =>
                            setPreviewPhoto({
                              src: photoSrc,
                              alt: `${item.itemName} 사진 ${idx + 1}`,
                            })
                          }
                          className="w-14 h-14 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 hover:border-blue-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                          aria-label={`${item.itemName} 사진 ${idx + 1} 크게 보기`}
                        >
                          <img
                            src={photoSrc}
                            alt={`${item.itemName} 사진 ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="shrink-0 flex items-center">
                  {isReturned ? (
                    <div className="flex items-center gap-2.5">
                      <span className="text-xs text-slate-400 font-mono tabular-nums whitespace-nowrap">
                        {item.returnedAt
                          ? `반환 ${formatTimestamp(item.returnedAt)}`
                          : '반환 처리됨'}
                      </span>
                      <button
                        type="button"
                        disabled={isDeleting}
                        aria-label={`${item.itemName} 목록에서 삭제`}
                        title="목록에서 삭제"
                        onClick={() => void handleDeleteReturned(item)}
                        className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-150 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 shrink-0"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() => void handleMarkReturned(item)}
                      className={`inline-flex items-center gap-1.5 h-10 px-4 text-xs font-semibold rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 whitespace-nowrap shrink-0 ${
                        isAdmin
                          ? 'text-slate-800 bg-white border-slate-300 hover:bg-slate-100 hover:border-slate-400 disabled:opacity-50 disabled:cursor-not-allowed'
                          : 'text-slate-600 bg-slate-50 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      {!isAdmin && (
                        <Lock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                      )}
                      {isUpdating ? '처리 중...' : '반환 완료'}
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Photo Lightbox Modal */}
      {previewPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewPhoto.alt}
          onClick={() => setPreviewPhoto(null)}
          className="fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-lg w-full bg-white rounded-xl border border-slate-200 overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-4">
              <span className="text-sm font-medium text-slate-800 truncate">
                {previewPhoto.alt}
              </span>
              <button
                type="button"
                aria-label="사진 미리보기 닫기"
                onClick={() => setPreviewPhoto(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="p-4 bg-slate-50 flex items-center justify-center">
              <img
                src={previewPhoto.src}
                alt={previewPhoto.alt}
                referrerPolicy="no-referrer"
                className="max-h-[70vh] w-auto rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}

    </section>
  );
}
