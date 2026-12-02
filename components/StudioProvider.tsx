"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type Dispatch,
  type SetStateAction,
} from "react";
import {
  emptyStudio,
  type ExpressionId,
  type RecoveryReport,
  type SceneCard,
  type Studio,
} from "@/lib/studio";
import {
  isQuotaExceededError,
  loadStudioWithReport,
  saveStudio,
} from "@/lib/storage";
import {
  estimateStorageUsage,
  normalizeDataUrlToWebp,
  type StorageEstimateInfo,
} from "@/lib/mediaAssets";
import { jsonRequest, referencePayload } from "@/lib/clientMedia";
import { parseAssistantMessage } from "@/lib/persona";

export interface ExpressionQueueState {
  running: boolean;
  current: number;
  total: number;
  activeId: ExpressionId | null;
  cancelling: boolean;
}

interface StudioContextValue {
  state: Studio;
  setState: Dispatch<SetStateAction<Studio>>;
  saveError: string | null;
  retrySave: () => void;
  restoreState: (next: Studio) => void;
  recoveryNotice: string | null;
  dismissRecoveryNotice: () => void;
  storageInfo: StorageEstimateInfo | null;
  expressionQueue: ExpressionQueueState;
  generateExpressions: (ids: ExpressionId[]) => Promise<void>;
  cancelExpressionQueue: () => void;
  generatingCardIds: string[];
  generateCardIllustration: (card: SceneCard, context: string) => Promise<void>;
}

const Context = createContext<StudioContextValue | null>(null);

export function useStudio() {
  const v = useContext(Context);
  if (!v) throw new Error("Studio provider missing");
  return v;
}

function buildRecoveryMessage(report: RecoveryReport): string | null {
  const parts: string[] = [];
  if (report.interruptedMessages > 0) {
    parts.push(`대화 응답 ${report.interruptedMessages}건`);
  }
  if (report.interruptedExpressions > 0) {
    parts.push(`표정 생성 ${report.interruptedExpressions}건`);
  }
  if (report.interruptedCards > 0) {
    parts.push(`카드 삽화 생성 ${report.interruptedCards}건`);
  }
  if (!parts.length) return null;
  return `새로고침 전 진행 중이던 작업(${parts.join(", ")})을 중단 상태로 안전하게 정리했어요. 자동 유료 재호출은 실행되지 않으며, 원할 때 직접 다시 시도할 수 있습니다.`;
}

export default function StudioProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Studio | null>(null);
  const [ready, setReady] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);
  const [storageInfo, setStorageInfo] = useState<StorageEstimateInfo | null>(
    null,
  );
  const [retry, setRetry] = useState(0);
  const loadFailed = useRef(false);

  // Persistent expression generation queue (concurrency 1)
  const exprLock = useRef(false);
  const exprCancelRequested = useRef(false);
  const [expressionQueue, setExpressionQueue] = useState<ExpressionQueueState>({
    running: false,
    current: 0,
    total: 0,
    activeId: null,
    cancelling: false,
  });

  // Persistent background card illustration jobs (continues even if library modal closes)
  const cardLocks = useRef(new Set<string>());
  const [generatingCardIds, setGeneratingCardIds] = useState<string[]>([]);

  const stateRef = useRef<Studio | null>(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const refreshStorage = useCallback(() => {
    void estimateStorageUsage().then((info) => {
      if (info) setStorageInfo(info);
    });
  }, []);

  useEffect(() => {
    let active = true;
    loadStudioWithReport()
      .then((loaded) => {
        if (!active) return;
        if (loaded) {
          setState(loaded.studio);
          setRecoveryNotice(buildRecoveryMessage(loaded.report));
        } else {
          setState(emptyStudio());
        }
        setReady(true);
        refreshStorage();
      })
      .catch(() => {
        if (active) {
          loadFailed.current = true;
          setSaveError(
            "저장 데이터를 읽지 못했어요. 기존 데이터를 보호하기 위해 자동 저장을 멈췄습니다. 다시 불러오거나 백업을 복원해 주세요.",
          );
          setState(emptyStudio());
          setReady(true);
        }
      });
    return () => {
      active = false;
    };
  }, [refreshStorage]);

  useEffect(() => {
    if (!ready || !state || loadFailed.current) return;
    let active = true;
    const timer = setTimeout(() => {
      saveStudio(state)
        .then(() => {
          if (active) {
            setSaveError(null);
            refreshStorage();
          }
        })
        .catch((error: unknown) => {
          if (!active) return;
          if (isQuotaExceededError(error)) {
            setSaveError(
              "브라우저 저장 공간이 부족해 저장하지 못했어요. 프로젝트 백업을 먼저 내려받은 뒤 불필요한 카드나 후보 이미지를 정리해 주세요.",
            );
          } else {
            setSaveError(
              error instanceof Error && error.message.startsWith("편집 중인")
                ? error.message
                : "로컬 저장에 실패했어요. 저장 공간을 확인하고 다시 저장하거나 백업을 내려받아 주세요.",
            );
          }
          refreshStorage();
        });
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [state, ready, retry, refreshStorage]);

  const generateExpressions = useCallback(async (ids: ExpressionId[]) => {
    const current = stateRef.current;
    if (exprLock.current || !current?.persona || !ids.length) return;
    exprLock.current = true;
    exprCancelRequested.current = false;
    const session = current.sessionId;
    const persona = current.persona;
    const baseImageUrl = current.imageUrl;

    const patchExpression = (
      id: ExpressionId,
      patch: Partial<NonNullable<Studio["expressions"]["neutral"]>>,
    ) => {
      setState((prev) => {
        if (!prev || prev.sessionId !== session) return prev;
        return {
          ...prev,
          expressions: {
            ...prev.expressions,
            [id]: { status: "idle", ...prev.expressions[id], ...patch },
          },
        };
      });
    };

    try {
      const ref = await referencePayload(baseImageUrl);
      for (let i = 0; i < ids.length; i++) {
        if (exprCancelRequested.current) break;
        if (stateRef.current?.sessionId !== session) break;
        const id = ids[i];
        setExpressionQueue({
          running: true,
          current: i + 1,
          total: ids.length,
          activeId: id,
          cancelling: false,
        });
        patchExpression(id, { status: "generating", error: undefined });
        try {
          const data = await jsonRequest("/api/expressions", {
            persona,
            expression: id,
            ...ref,
          });
          const optimized = await normalizeDataUrlToWebp(
            data.imageUrl,
            "expression",
          );
          patchExpression(id, {
            candidate: optimized,
            status: "ready",
            error: undefined,
          });
        } catch (e) {
          patchExpression(id, {
            status: "failed",
            error: e instanceof Error ? e.message : "생성 실패",
          });
        }
      }
    } catch (e) {
      const firstId = ids[0];
      if (firstId) {
        patchExpression(firstId, {
          status: "failed",
          error: e instanceof Error ? e.message : "기준 이미지를 읽지 못했어요.",
        });
      }
    } finally {
      exprLock.current = false;
      exprCancelRequested.current = false;
      setExpressionQueue({
        running: false,
        current: 0,
        total: 0,
        activeId: null,
        cancelling: false,
      });
    }
  }, []);

  const cancelExpressionQueue = useCallback(() => {
    if (!exprLock.current) return;
    exprCancelRequested.current = true;
    setExpressionQueue((prev) => ({ ...prev, cancelling: true }));
  }, []);

  const generateCardIllustration = useCallback(
    async (card: SceneCard, context: string) => {
      if (cardLocks.current.has(card.id)) return;
      cardLocks.current.add(card.id);
      setGeneratingCardIds([...cardLocks.current]);

      const patchCard = (changes: Partial<SceneCard>) => {
        setState((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            cards: prev.cards.map((c) =>
              c.id === card.id
                ? { ...c, ...changes, updatedAt: new Date().toISOString() }
                : c,
            ),
          };
        });
      };

      patchCard({ imageStatus: "generating", error: undefined });
      try {
        const ref = await referencePayload(card.referenceImage);
        const data = await jsonRequest("/api/illustrate", {
          persona: card.personaSnapshot,
          purpose: "card",
          prompt: `장면: ${card.summary}\n실제 대화: ${card.sourceMessagesSnapshot.map((m) => parseAssistantMessage(m.content).cleanText).join("\n")}\n추가 장면 설정: ${context}\n실제 대화에 없는 관계 변화나 행동을 추가하지 마세요. 사용자 외형이 미정이면 캐릭터 중심 구도, 사용자 얼굴 제외.`,
          aspectRatio: "4:3",
          ...ref,
        });
        const optimized = await normalizeDataUrlToWebp(
          data.imageUrl,
          "illustration",
        );
        patchCard({
          candidate: optimized,
          imageStatus: "ready",
          error: undefined,
        });
      } catch (e) {
        patchCard({
          imageStatus: "failed",
          error:
            e instanceof Error
              ? e.message
              : "이미지를 만들지 못했어요. 카드는 저장되어 있어요.",
        });
      } finally {
        cardLocks.current.delete(card.id);
        setGeneratingCardIds([...cardLocks.current]);
      }
    },
    [],
  );

  if (!state) {
    return (
      <p className="p-8 text-slate-300" role="status">
        저장된 프로젝트를 불러오는 중…
      </p>
    );
  }

  return (
    <Context.Provider
      value={{
        state,
        setState: setState as Dispatch<SetStateAction<Studio>>,
        saveError,
        recoveryNotice,
        dismissRecoveryNotice: () => setRecoveryNotice(null),
        storageInfo,
        expressionQueue,
        generateExpressions,
        cancelExpressionQueue,
        generatingCardIds,
        generateCardIllustration,
        restoreState: (next) => {
          loadFailed.current = false;
          setSaveError(null);
          setRecoveryNotice(null);
          setState(next);
        },
        retrySave: () => {
          if (loadFailed.current) location.reload();
          else setRetry((n) => n + 1);
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}
