"use client";

import { useEffect, useState } from "react";
import { getCharacterById } from "@/lib/dating/characters";
import {
  IDB_PREFIX,
  loadNovelIllustrationFromIdb,
  saveNovelIllustrationToIdb,
} from "@/lib/dating/illustrationStore";
import { NOVEL_ILLUSTRATION_ENABLED } from "@/lib/seasonPass";
import { exportDatingNovelHtml } from "@/lib/dating/novelBook";
import {
  AnimatedGradientText,
  BlurFade,
  BorderBeam,
  MagicCard,
  ShimmerButton,
  ShineBorder,
} from "@/components/ui/magic-ui";
import type { DatingNovelBook } from "@/lib/dating/types";

interface NovelReaderStageProps {
  revealedCharacterIds: string[];
  books: DatingNovelBook[];
  activeBookId: string | null;
  generatingBook: boolean;
  generationError: string;
  onSelectBook: (bookId: string) => void;
  onUpdateChapterIllustration: (
    bookId: string,
    chapterNumber: number,
    imageUrl: string,
  ) => void;
  onBackToLobby: () => void;
  onStartNewSeason: () => void;
}

export default function NovelReaderStage({
  revealedCharacterIds,
  books,
  activeBookId,
  generatingBook,
  generationError,
  onSelectBook,
  onUpdateChapterIllustration,
  onBackToLobby,
  onStartNewSeason,
}: NovelReaderStageProps) {
  const [illustratingKey, setIllustratingKey] = useState<string | null>(null);
  const [illusError, setIllusError] = useState("");
  const [activeChapterTab, setActiveChapterTab] = useState<number | "all">(
    "all",
  );
  const [resolvedImages, setResolvedImages] = useState<Record<string, string>>(
    {},
  );

  const activeBook =
    books.find((b) => b.id === activeBookId) || books[0] || null;

  useEffect(() => {
    if (!activeBook) return;
    let cancelled = false;
    const idbChapters = activeBook.chapters.filter((ch) =>
      ch.illustrationUrl?.startsWith(IDB_PREFIX),
    );
    if (idbChapters.length === 0) return;

    void Promise.all(
      idbChapters.map(async (ch) => {
        const ref = ch.illustrationUrl!;
        const dataUrl = await loadNovelIllustrationFromIdb(ref);
        return [ref, dataUrl] as const;
      }),
    ).then((entries) => {
      if (cancelled) return;
      setResolvedImages((prev) => {
        const next = { ...prev };
        for (const [ref, dataUrl] of entries) {
          if (dataUrl) next[ref] = dataUrl;
        }
        return next;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [activeBook]);

  if (generatingBook) {
    return (
      <BlurFade className="mx-auto max-w-2xl">
        <div className="relative overflow-hidden rounded-3xl border border-white/[0.1] bg-zinc-950/90 p-10 text-center shadow-2xl">
          <BorderBeam
            size={200}
            duration={7}
            colorFrom="#ffaa40"
            colorTo="#9c40ff"
          />
          <div className="relative z-10 flex flex-col items-center">
            <div className="h-10 w-10 animate-spin rounded-full border-2 border-white/15 border-t-[#fe8fb5]" />
            <h2 className="mt-5 text-2xl font-semibold tracking-tight text-white">
              두 사람만의 로맨스 웹소설을 집필하고 있어요...
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-zinc-400">
              1화 블라인드부터 3화 고백까지 실제로 나눈 대사와 기억, 그리고 남자
              주인공의 1인칭 시점 외전까지 총 4챕터의 단편으로 엮는 중입니다.
            </p>
          </div>
        </div>
      </BlurFade>
    );
  }

  if (!activeBook) {
    return (
      <BlurFade className="mx-auto max-w-2xl">
        <MagicCard className="p-10 text-center">
          <span className="inline-block rounded-full border border-white/[0.12] bg-white/[0.04] px-3 py-1 font-mono text-[10px] tracking-[0.16em] text-zinc-400">
            NOVEL LIBRARY
          </span>
          <h2 className="mt-4 text-xl font-semibold tracking-tight text-white">
            아직 집필된 둘만의 소설이 없어요
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            3화 대면 데이트를 마치고 엔딩 카드에서 「우리 둘만의 로맨스 소설
            엮기」를 누르면, 실제 대화 기록이 한 권의 웹소설로 완성됩니다.
          </p>
          {generationError && (
            <p className="mt-3 text-xs text-rose-300">{generationError}</p>
          )}
          <ShimmerButton
            type="button"
            onClick={onBackToLobby}
            className="mt-6"
          >
            블라인드 로비로 가기
          </ShimmerButton>
        </MagicCard>
      </BlurFade>
    );
  }

  const character = getCharacterById(activeBook.characterId);

  const handleGenerateIllustration = async (
    chapterNumber: number,
    scenePrompt: string,
  ) => {
    const key = `${activeBook.id}:${chapterNumber}`;
    setIllustratingKey(key);
    setIllusError("");
    try {
      const res = await fetch("/api/dating/novel/illustrate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          characterId: activeBook.characterId,
          scenePrompt,
          aspectRatio: "16:9",
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.imageUrl) {
        throw new Error(data.error || "장면 삽화를 생성하지 못했어요.");
      }
      let storedUrl: string = data.imageUrl;
      if (storedUrl.startsWith("data:")) {
        const idbRef = await saveNovelIllustrationToIdb(
          activeBook.id,
          chapterNumber,
          storedUrl,
        );
        if (idbRef.startsWith(IDB_PREFIX)) {
          setResolvedImages((prev) => ({ ...prev, [idbRef]: data.imageUrl }));
          storedUrl = idbRef;
        }
      }
      onUpdateChapterIllustration(activeBook.id, chapterNumber, storedUrl);
    } catch (err) {
      setIllusError(
        err instanceof Error
          ? err.message
          : "삽화 생성 중 오류가 발생했습니다.",
      );
    } finally {
      setIllustratingKey(null);
    }
  };

  const resolveChapterImageUrl = (raw?: string | null): string | null => {
    if (!raw) return null;
    if (raw.startsWith(IDB_PREFIX)) {
      return resolvedImages[raw] || null;
    }
    return raw;
  };

  const handleDownloadHtml = () => {
    if (!character) return;
    const hydratedBook: DatingNovelBook = {
      ...activeBook,
      chapters: activeBook.chapters.map((ch) => ({
        ...ch,
        illustrationUrl: resolveChapterImageUrl(ch.illustrationUrl),
      })),
    };
    const html = exportDatingNovelHtml(hydratedBook, character);
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `다음은너-소설-${activeBook.characterName}-${activeBook.bookTitle.slice(0, 16)}.html`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const visibleChapters =
    activeChapterTab === "all"
      ? activeBook.chapters
      : activeBook.chapters.filter((c) => c.chapterNumber === activeChapterTab);

  return (
    <BlurFade className="mx-auto max-w-4xl space-y-6">
      {/* Bookshelf Selector */}
      {books.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/[0.08] bg-zinc-950/80 p-3">
          <span className="px-2 font-mono text-[10px] font-semibold tracking-wider text-zinc-500">
            LIBRARY ({books.length})
          </span>
          {books.map((book) => (
            <button
              key={book.id}
              type="button"
              onClick={() => {
                onSelectBook(book.id);
                setActiveChapterTab("all");
              }}
              className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                book.id === activeBook.id
                  ? "bg-white text-zinc-950"
                  : "border border-white/[0.1] bg-white/[0.03] text-zinc-300 hover:bg-white/[0.08]"
              }`}
            >
              {book.characterName} · {book.bookTitle}
            </button>
          ))}
        </div>
      )}

      {/* Book Cover Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-white/[0.1] bg-zinc-950/85 p-6 shadow-2xl backdrop-blur-xl sm:p-8">
        <BorderBeam
          size={240}
          duration={13}
          colorFrom="#ffaa40"
          colorTo="#9c40ff"
        />

        <div className="relative z-10 grid gap-6 md:grid-cols-12 md:items-center">
          {character && (
            <div className="mx-auto w-44 shrink-0 md:col-span-4 md:w-full">
              <div className="relative overflow-hidden rounded-2xl border border-white/[0.14] bg-zinc-900 shadow-2xl">
                <div className="aspect-[3/4] w-full overflow-hidden">
                  <img
                    src={revealedCharacterIds.includes(character.id) ? character.portraitUrl : character.blindPortraitUrl}
                    alt={character.name}
                    onError={(e) => {
                      e.currentTarget.src = character.fallbackPortraitUrl;
                    }}
                    className="h-full w-full object-cover object-top"
                  />
                </div>
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#09090B] via-transparent to-transparent" />
                <div className="absolute bottom-3 left-3 right-3">
                  <p className="font-mono text-[10px] font-semibold tracking-widest text-[#fe8fb5]">
                    ROMANCE NOVEL
                  </p>
                  <p className="text-base font-semibold text-white">
                    {character.name}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="space-y-4 md:col-span-8">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-3 py-1 font-mono text-[10px] font-bold tracking-wider ${
                  activeBook.endingTier === "SECRET"
                    ? "bg-gradient-to-r from-[#ffaa40] to-[#fe8fb5] text-zinc-950"
                    : "border border-white/[0.14] bg-white/[0.06] text-zinc-200"
                }`}
              >
                {activeBook.endingTier} ENDING NOVEL
              </span>
              {activeBook.hadSwitchTwist && (
                <span className="rounded-full border border-amber-300/35 bg-amber-300/10 px-2.5 py-0.5 text-[10px] font-semibold text-amber-200">
                  환승 서사 반영
                </span>
              )}
            </div>

            <div>
              <h1 className="text-3xl font-semibold leading-tight tracking-tight text-white sm:text-4xl">
                <AnimatedGradientText>
                  {activeBook.bookTitle}
                </AnimatedGradientText>
              </h1>
              <p className="mt-1.5 text-xs font-medium text-zinc-400">
                {activeBook.subtitle}
              </p>
            </div>

            <p className="text-sm leading-relaxed text-zinc-300">
              {activeBook.logline}
            </p>

            <div className="flex flex-wrap gap-1.5">
              {activeBook.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-white/[0.1] bg-white/[0.04] px-2.5 py-0.5 text-[11px] text-zinc-300"
                >
                  {tag}
                </span>
              ))}
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <ShimmerButton
                type="button"
                onClick={handleDownloadHtml}
                className="px-4 py-2.5 text-xs"
              >
                소설책 HTML 소장하기
              </ShimmerButton>
              <button
                type="button"
                onClick={onBackToLobby}
                className="ny-secondary px-4 py-2.5 text-xs"
              >
                로비로
              </button>
              <button
                type="button"
                onClick={onStartNewSeason}
                className="ny-secondary px-4 py-2.5 text-xs"
              >
                새 시즌 시작
              </button>
            </div>
          </div>
        </div>
      </section>

      {illusError && (
        <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          {illusError}
        </div>
      )}

      {/* Chapter Navigation Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveChapterTab("all")}
          className={`rounded-xl px-3.5 py-2 text-xs font-medium transition ${
            activeChapterTab === "all"
              ? "bg-white text-zinc-950"
              : "border border-white/[0.1] bg-white/[0.03] text-zinc-300 hover:bg-white/[0.08]"
          }`}
        >
          전체 보기 ({activeBook.chapters.length}장)
        </button>
        {activeBook.chapters.map((ch) => (
          <button
            key={ch.chapterNumber}
            type="button"
            onClick={() => setActiveChapterTab(ch.chapterNumber)}
            className={`rounded-xl px-3.5 py-2 text-xs font-medium transition ${
              activeChapterTab === ch.chapterNumber
                ? ch.pov === "male_lead"
                  ? "bg-amber-300 text-zinc-950"
                  : "bg-white text-zinc-950"
                : ch.pov === "male_lead"
                  ? "border border-amber-300/35 bg-amber-300/10 text-amber-100 hover:bg-amber-300/20"
                  : "border border-white/[0.1] bg-white/[0.03] text-zinc-300 hover:bg-white/[0.08]"
            }`}
          >
            {ch.tag}
          </button>
        ))}
      </div>

      {/* Chapters Reader */}
      <div className="space-y-6">
        {visibleChapters.map((ch) => {
          const isSideStory = ch.pov === "male_lead";
          const isDrawing =
            illustratingKey === `${activeBook.id}:${ch.chapterNumber}`;

          return (
            <article
              key={ch.chapterNumber}
              className={`relative overflow-hidden rounded-3xl border p-6 shadow-xl backdrop-blur-xl sm:p-8 ${
                isSideStory
                  ? "border-amber-300/30 bg-zinc-950/90"
                  : "border-white/[0.09] bg-zinc-950/85"
              }`}
            >
              {isSideStory && (
                <ShineBorder shineColor={["#ffaa40", "#fe8fb5", "#9c40ff"]} />
              )}

              {/* Chapter Header */}
              <div className="relative z-10 flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.08] pb-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-wide ${
                        isSideStory
                          ? "bg-amber-300 text-zinc-950"
                          : "border border-white/[0.12] bg-white/[0.06] text-zinc-200"
                      }`}
                    >
                      {ch.tag}
                    </span>
                    <span className="text-[11px] text-zinc-500">
                      {isSideStory
                        ? `${activeBook.characterName} 1인칭 시점 보너스 외전`
                        : "본편 로맨스"}
                    </span>
                  </div>
                  <h2 className="text-2xl font-semibold tracking-tight text-white">
                    {ch.title}
                  </h2>
                </div>

                {NOVEL_ILLUSTRATION_ENABLED && (
                <button
                  type="button"
                  disabled={Boolean(illustratingKey)}
                  onClick={() =>
                    void handleGenerateIllustration(
                      ch.chapterNumber,
                      ch.illustrationPrompt,
                    )
                  }
                  className="rounded-xl border border-white/[0.14] bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:border-white/30 hover:bg-white/[0.09] disabled:opacity-50"
                >
                  {isDrawing
                    ? "AI 삽화 그리는 중..."
                    : ch.illustrationUrl
                      ? "이 장면 삽화 다시 그리기"
                      : "AI 장면 삽화 그리기"}
                </button>
                )}
              </div>

              {/* Optional Generated Scene Illustration */}
              {resolveChapterImageUrl(ch.illustrationUrl) && (
                <figure className="relative z-10 my-6 overflow-hidden rounded-2xl border border-white/[0.12] bg-black/50 shadow-2xl">
                  <img
                    src={resolveChapterImageUrl(ch.illustrationUrl) || ""}
                    alt={ch.illustrationCaption}
                    className="aspect-video w-full object-cover"
                  />
                  <figcaption className="border-t border-white/[0.08] bg-black/60 px-4 py-2.5 text-center text-xs italic text-zinc-400">
                    {ch.illustrationCaption}
                  </figcaption>
                </figure>
              )}

              {/* Highlight Quote */}
              <blockquote className="relative z-10 my-5 rounded-r-2xl border-l-2 border-[#fe8fb5] bg-white/[0.03] px-5 py-3.5 text-base italic leading-relaxed text-zinc-100">
                “{ch.quoteHighlight}”
              </blockquote>

              {/* Novel Paragraphs */}
              <div className="relative z-10 space-y-4 font-serif text-[16px] leading-[1.95] text-zinc-300 sm:text-[17px]">
                {ch.paragraphs.map((para, idx) => (
                  <p key={idx}>{para}</p>
                ))}
              </div>
            </article>
          );
        })}
      </div>

      {/* Author Note Footer */}
      <footer className="rounded-3xl border border-white/[0.08] bg-zinc-950/80 p-6 text-center">
        <p className="font-serif text-sm italic text-zinc-300">
          {activeBook.authorNote}
        </p>
      </footer>
    </BlurFade>
  );
}
