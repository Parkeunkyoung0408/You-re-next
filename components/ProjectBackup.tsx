"use client";
import { useState } from "react";
import { useStudio } from "./StudioProvider";
import {
  bundleMedia,
  restoreManifest,
  unzipOwnArchive,
  zipFiles,
} from "@/lib/archive";
import { recoverStudio } from "@/lib/studio";
import { download } from "@/lib/clientMedia";
import { formatBytes } from "@/lib/mediaAssets";

export default function ProjectBackup() {
  const { state, restoreState, storageInfo, generatingCardIds, expressionQueue } =
    useStudio();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const generating =
    expressionQueue.running ||
    generatingCardIds.length > 0 ||
    state.messages.some((m) => m.status === "streaming") ||
    Object.values(state.expressions).some((e) => e?.status === "generating") ||
    state.cards.some((c) => c.imageStatus === "generating");

  async function backup() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { manifest, files } = await bundleMedia(state);
      files.set(
        "project.json",
        new TextEncoder().encode(JSON.stringify(manifest)),
      );
      const blob = zipFiles(files);
      download(blob, "persona-studio-backup.zip");
      setNotice(
        `백업 ZIP을 저장했어요. (이미지 ${Math.max(0, files.size - 1)}개 · ${formatBytes(blob.size)})`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "백업 실패");
    } finally {
      setBusy(false);
    }
  }

  async function restore(file: File) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const files = await unzipOwnArchive(file);
      const json = files.get("project.json");
      if (!json) throw new Error("project.json이 없는 백업입니다.");
      const next = recoverStudio(
        await restoreManifest(
          JSON.parse(new TextDecoder().decode(json)),
          files,
        ),
      );
      if (
        window.confirm(
          "현재 프로젝트를 백업 내용으로 교체할까요? 먼저 현재 프로젝트의 백업을 권장합니다.",
        )
      ) {
        restoreState(next);
        const exprCount = Object.values(next.expressions).filter(
          (e) => e?.image,
        ).length;
        setNotice(
          `백업을 복원했어요. (대화 ${next.messages.length}개 · 표정 ${exprCount}개 · 카드 ${next.cards.length}개)`,
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "복원 실패");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-end gap-2 px-4 pt-2.5 sm:px-6">
      <span className="mr-auto text-[11px] text-slate-500">
        로컬 자동 저장
        {storageInfo && storageInfo.usageBytes > 0
          ? ` · 사용 ${formatBytes(storageInfo.usageBytes)}`
          : ""}
        <span className="hidden sm:inline"> · 데이터 삭제 전 ZIP 백업 권장</span>
      </span>

      <button
        type="button"
        className="studio-button py-1 text-[11px]"
        disabled={busy || generating}
        onClick={backup}
      >
        {busy ? "처리 중…" : "프로젝트 백업"}
      </button>
      <label className="studio-button cursor-pointer py-1 text-[11px]">
        백업 복원
        <input
          className="sr-only"
          aria-label="프로젝트 백업 복원"
          type="file"
          accept=".zip"
          disabled={busy || generating}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void restore(f);
          }}
        />
      </label>

      {storageInfo?.isLowSpace && (
        <p
          role="alert"
          className="w-full rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
        >
          브라우저 저장 공간이 80% 이상 찼습니다 ({formatBytes(storageInfo.usageBytes)} /{" "}
          {formatBytes(storageInfo.quotaBytes)}). 프로젝트 ZIP 백업을 내려받은 뒤
          불필요한 카드나 후보 이미지를 정리해 주세요.
        </p>
      )}
      {notice && (
        <p role="status" className="w-full text-right text-xs text-emerald-300">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="w-full text-right text-xs text-rose-300">
          {error}
        </p>
      )}
    </div>
  );
}
