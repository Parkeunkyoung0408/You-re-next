"use client";
import { useStudio } from "./StudioProvider";
import {
  EXPRESSIONS,
  EXPRESSION_LABELS,
  type ExpressionId,
} from "@/lib/studio";
import { readImage } from "@/lib/clientMedia";

export default function ExpressionSetEditor() {
  const {
    state,
    setState,
    expressionQueue,
    generateExpressions,
    cancelExpressionQueue,
  } = useStudio();

  const busy =
    expressionQueue.running ||
    Object.values(state.expressions).some((e) => e?.status === "generating");

  const missingIds = EXPRESSIONS.slice(1).filter(
    (id) => !state.expressions[id]?.image && !state.expressions[id]?.candidate,
  );

  const update = (
    id: ExpressionId,
    patch: Partial<NonNullable<typeof state.expressions.neutral>>,
    session = state.sessionId,
  ) =>
    setState((s) =>
      s.sessionId !== session
        ? s
        : {
            ...s,
            expressions: {
              ...s.expressions,
              [id]: { status: "idle", ...s.expressions[id], ...patch },
            },
          },
    );

  return (
    <section
      className="studio-panel mx-auto mb-6 max-w-6xl"
      aria-label="표정 세트"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">표정 세트 (5종)</h2>
          <p className="text-sm text-slate-400">
            기본·미소·장난·수줍음·진지함. 순차 생성(동시 1건) 또는 직접 업로드 후
            후보를 확인해 확정합니다.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {expressionQueue.running && (
            <span
              role="status"
              className="rounded-lg border border-sky-400/30 bg-sky-400/10 px-3 py-1.5 text-xs text-sky-200"
            >
              {expressionQueue.activeId
                ? `${EXPRESSION_LABELS[expressionQueue.activeId]} 생성 중`
                : "생성 중"}{" "}
              ({expressionQueue.current}/{expressionQueue.total})
            </span>
          )}
          {expressionQueue.running && expressionQueue.total > 1 && (
            <button
              type="button"
              className="studio-button"
              disabled={expressionQueue.cancelling}
              onClick={cancelExpressionQueue}
            >
              {expressionQueue.cancelling ? "중단 예약됨…" : "남은 생성 중단"}
            </button>
          )}
          <button
            type="button"
            className="studio-button"
            disabled={busy || !missingIds.length}
            onClick={() => void generateExpressions(missingIds)}
          >
            없는 표정 순차 생성 ({missingIds.length})
          </button>
        </div>
      </div>

      <p className="my-3 text-xs text-slate-400">
        생성 시 1단계 기준 이미지와 외형 고정 단서(헤어·눈매·의상·색감)가 외부
        AI로 전송됩니다. 생성 실패 시 채팅에서는 기본 이미지로 자동 폴백됩니다.
      </p>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
        {EXPRESSIONS.map((id) => {
          const item = state.expressions[id];
          const displaySrc = item?.candidate || item?.image || state.imageUrl;
          const statusLabel =
            item?.status === "generating"
              ? "표정 생성 중…"
              : item?.candidate
                ? "새 후보 · 확인 후 확정"
                : item?.status === "failed"
                  ? "생성 중단/실패 · 기본 이미지 폴백"
                  : item?.image || id === "neutral"
                    ? "확정 · 사용 중"
                    : "미생성 · 기본 이미지 표시";

          return (
            <div
              key={id}
              className="flex flex-col rounded-xl border border-white/10 bg-[#0B0E14]/70 p-3"
            >
              <div className="relative overflow-hidden rounded-lg">
                <img
                  className="aspect-[3/4] w-full rounded-lg object-cover object-top"
                  src={displaySrc}
                  alt={`${EXPRESSION_LABELS[id]} ${item?.candidate ? "후보" : "표정"}`}
                />
                {item?.candidate && (
                  <span className="absolute left-2 top-2 rounded-md bg-sky-400/90 px-1.5 py-0.5 text-[10px] font-semibold text-[#061018]">
                    후보
                  </span>
                )}
              </div>

              <h3 className="mt-2 text-sm font-medium text-white">
                {EXPRESSION_LABELS[id]}
              </h3>
              <p className="my-1 text-[11px] text-slate-400">{statusLabel}</p>

              {item?.error && (
                <p role="alert" className="mb-1 text-[11px] text-rose-300">
                  {item.error}
                </p>
              )}

              {item?.candidate && (
                <div className="mb-2 flex flex-wrap gap-1">
                  <button
                    type="button"
                    className="studio-button border-sky-400/50 bg-sky-400/15 text-sky-100"
                    onClick={() =>
                      update(id, {
                        image: item.candidate,
                        candidate: undefined,
                        status: "ready",
                        error: undefined,
                      })
                    }
                  >
                    이 표정 사용
                  </button>
                  <button
                    type="button"
                    className="studio-button"
                    onClick={() =>
                      update(id, {
                        candidate: undefined,
                        status: item.image ? "ready" : "idle",
                      })
                    }
                  >
                    후보 버리기
                  </button>
                </div>
              )}

              <div className="mt-auto flex flex-wrap gap-1 pt-1">
                <label className="studio-button cursor-pointer">
                  직접 올리기
                  <input
                    aria-label={`${EXPRESSION_LABELS[id]} 이미지 업로드`}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    disabled={busy}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (!f) return;
                      try {
                        update(id, {
                          candidate: await readImage(f, "expression"),
                          status: "ready",
                          error: undefined,
                        });
                      } catch (err) {
                        update(id, {
                          error:
                            err instanceof Error ? err.message : "업로드 실패",
                        });
                      }
                    }}
                  />
                </label>
                {id !== "neutral" && (
                  <button
                    type="button"
                    className="studio-button"
                    disabled={busy}
                    onClick={() => void generateExpressions([id])}
                  >
                    {item?.status === "failed"
                      ? "다시 시도"
                      : item?.image
                        ? "다시 생성"
                        : "생성"}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
