import type { DatingCharacter, ResultCard } from "./types";
import { getFirstTalkPlainText } from "./firstTalkTeaser";

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const lines: string[] = [];
  let current = "";
  for (const ch of Array.from(text)) {
    const candidate = current + ch;
    if (ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current);
      current = ch;
      if (lines.length >= maxLines - 1) break;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

/**
 * PRD v2.0 Section 6.2: 9:16 (900x1600) viral share result card PNG exporter.
 * Keeps character portrait blurred silhouette when !card.isCharacterRevealed!
 */
export async function downloadResultCardPng(
  card: ResultCard,
  character: DatingCharacter,
): Promise<void> {
  const W = 900;
  const H = 1600;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const isRevealed = Boolean(card.isCharacterRevealed);

  // 9:16 Base dark velvet gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#1A1324");
  bg.addColorStop(0.5, "#14101D");
  bg.addColorStop(1, "#241626");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(220, 180, 20, 220, 180, 520);
  glow.addColorStop(
    0,
    card.endingType === "EARLY_MATCH"
      ? "rgba(252, 211, 77, 0.24)"
      : "rgba(244, 169, 168, 0.26)",
  );
  glow.addColorStop(1, "rgba(244, 169, 168, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Outer card border
  drawRoundedRect(ctx, 36, 36, W - 72, H - 72, 40);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Header brand line
  ctx.fillStyle = "#F4A9A8";
  ctx.font = "600 22px Pretendard, Apple SD Gothic Neo, sans-serif";
  ctx.fillText("NEXT IS YOU · BLIND-TO-REVEAL", 76, 102);

  ctx.fillStyle = "rgba(255,255,255,0.65)";
  ctx.font = "600 22px Pretendard, Apple SD Gothic Neo, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(`EP.0${card.episode} / 03`, W - 76, 102);
  ctx.textAlign = "left";

  // Portrait block (taller for 9:16 framing)
  const imgBoxX = 76;
  const imgBoxY = 136;
  const imgBoxW = W - 152;
  const imgBoxH = 600;

  ctx.save();
  drawRoundedRect(ctx, imgBoxX, imgBoxY, imgBoxW, imgBoxH, 30);
  ctx.clip();

  const portraitSrc = isRevealed
    ? character.portraitUrl
    : character.blindPortraitUrl;
  const img =
    (await loadImage(portraitSrc)) ||
    (await loadImage(character.fallbackPortraitUrl));
  if (img) {
    if (!isRevealed) {
      ctx.filter = "blur(8px) brightness(0.85) contrast(1.08)";
    }
    const scale =
      Math.max(imgBoxW / img.width, imgBoxH / img.height) *
      (isRevealed ? 1 : 1.12);
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    const dx = imgBoxX + (imgBoxW - drawW) / 2;
    const dy = imgBoxY + Math.min(0, (imgBoxH - drawH) * 0.14);
    ctx.drawImage(img, dx, dy, drawW, drawH);
    ctx.filter = "none";
  } else {
    ctx.fillStyle = "#261E31";
    ctx.fillRect(imgBoxX, imgBoxY, imgBoxW, imgBoxH);
  }

  // Portrait fade
  const fade = ctx.createLinearGradient(0, imgBoxY + 260, 0, imgBoxY + imgBoxH);
  fade.addColorStop(0, "rgba(20, 16, 29, 0)");
  fade.addColorStop(1, "rgba(20, 16, 29, 0.94)");
  ctx.fillStyle = fade;
  ctx.fillRect(imgBoxX, imgBoxY, imgBoxW, imgBoxH);
  ctx.restore();

  // Status badge on portrait
  const badgeLabel =
    card.endingTier === "SECRET"
      ? `SECRET · ${card.endingTitle || "시크릿 엔딩"}`
      : card.endingTier === "SOME"
        ? `SOME · ${card.endingTitle || "아슬아슬한 썸 유지"}`
        : card.endingType === "FORCED_EXIT" || card.isForcedExit
          ? `BAD · ${card.endingTitle || "만남 조기 종료"}`
          : card.endingType === "EARLY_MATCH"
            ? "TRUE · FIRST MOVE 히든 매칭"
            : card.isFinalCouple
              ? `${card.endingTier || "COUPLE"} · ${card.endingTitle || "최종 커플 성사"}`
              : card.matched
                ? (isRevealed ? "NORMAL MATCH · 비주얼 공개" : "NORMAL MATCH · 얼굴 공개 대기")
                : !isRevealed
                  ? "BLIND FAILED · 블라인드 유지"
                  : "MISSED SIGNAL · 아쉽게 엇갈림";

  ctx.save();
  ctx.font = "700 20px Pretendard, Apple SD Gothic Neo, sans-serif";
  const badgeW = Math.min(imgBoxW - 52, ctx.measureText(badgeLabel).width + 44);
  drawRoundedRect(ctx, imgBoxX + 26, imgBoxY + 26, badgeW, 46, 23);
  ctx.fillStyle =
    card.endingTier === "SECRET" ||
    card.endingTier === "TRUE" ||
    card.endingType === "EARLY_MATCH"
      ? "rgba(252, 211, 77, 0.95)"
      : card.endingTier === "SOME"
        ? "rgba(139, 92, 246, 0.88)"
        : card.matched
          ? "rgba(244, 169, 168, 0.94)"
          : "rgba(30, 24, 40, 0.88)";
  ctx.fill();
  ctx.fillStyle =
    card.endingTier === "SOME"
      ? "#F5F3FF"
      : card.matched ||
          card.endingTier === "SECRET" ||
          card.endingTier === "TRUE"
        ? "#2A1520"
        : "#F3E8EE";
  ctx.fillText(badgeLabel, imgBoxX + 48, imgBoxY + 56, badgeW - 36);
  ctx.restore();

  // If still blind, draw subtle centered lock text
  if (!isRevealed) {
    ctx.save();
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(255, 245, 245, 0.88)";
    ctx.font = "600 26px Pretendard, Apple SD Gothic Neo, sans-serif";
    ctx.fillText("BLIND · 얼굴 비공개 유지", W / 2, imgBoxY + imgBoxH / 2 - 8);
    ctx.fillStyle = "rgba(229, 213, 222, 0.72)";
    ctx.font = "400 20px Pretendard, Apple SD Gothic Neo, sans-serif";
    ctx.fillText(
      "1화 매칭 성공 시 블러가 해제됩니다",
      W / 2,
      imgBoxY + imgBoxH / 2 + 28,
    );
    ctx.restore();
  }

  // Character name & episode title on bottom of portrait
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 42px Georgia, serif";
  ctx.fillText(character.name, imgBoxX + 30, imgBoxY + imgBoxH - 64);

  ctx.fillStyle = "#E5D5DE";
  ctx.font = "400 22px Pretendard, Apple SD Gothic Neo, sans-serif";
  ctx.fillText(card.episodeTitle, imgBoxX + 30, imgBoxY + imgBoxH - 26);

  // Inner Thought quote box
  const quoteY = 774;
  drawRoundedRect(ctx, 76, quoteY, W - 152, 188, 26);
  ctx.fillStyle = "rgba(244, 169, 168, 0.09)";
  ctx.fill();
  ctx.strokeStyle = "rgba(244, 169, 168, 0.3)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = "#F4A9A8";
  ctx.font = "600 20px Pretendard, Apple SD Gothic Neo, sans-serif";
  ctx.fillText(`${character.name}의 속마음 인터뷰`, 108, quoteY + 46);

  ctx.fillStyle = "#FFF7F5";
  ctx.font = "600 34px Georgia, Apple SD Gothic Neo, serif";
  const quoteLines = wrapText(ctx, `“${card.innerThought}”`, W - 216, 2);
  quoteLines.forEach((line, i) => {
    ctx.fillText(line, 108, quoteY + 104 + i * 48);
  });

  // Remembered point & Highlight reason
  const detailY = 994;
  drawRoundedRect(ctx, 76, detailY, W - 152, 280, 26);
  ctx.fillStyle = "rgba(255, 255, 255, 0.04)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
  ctx.stroke();

  ctx.fillStyle = "#D4B8C4";
  ctx.font = "600 20px Pretendard, Apple SD Gothic Neo, sans-serif";
  ctx.fillText("기억된 포인트", 108, detailY + 48);

  ctx.fillStyle = "#F7EFF3";
  ctx.font = "400 25px Pretendard, Apple SD Gothic Neo, sans-serif";
  const remLines = wrapText(ctx, card.rememberedPoint, W - 216, 2);
  remLines.forEach((line, i) => {
    ctx.fillText(line, 108, detailY + 88 + i * 36);
  });

  ctx.fillStyle = "#D4B8C4";
  ctx.font = "600 20px Pretendard, Apple SD Gothic Neo, sans-serif";
  ctx.fillText(
    card.epilogue?.afterHoursText
      ? `그날 밤 첫 톡 (${card.epilogue.afterHoursTime})`
      : "호감 변화 핵심 이유",
    108,
    detailY + 180,
  );

  ctx.fillStyle = "#F7EFF3";
  ctx.font = "400 24px Pretendard, Apple SD Gothic Neo, sans-serif";
  const hiLines = wrapText(
    ctx,
    card.epilogue?.afterHoursText
      ? `“${getFirstTalkPlainText(card)}”`
      : card.highlightReason,
    W - 216,
    2,
  );
  hiLines.forEach((line, i) => {
    ctx.fillText(line, 108, detailY + 220 + i * 36);
  });

  // Final Affinity gauge
  const gaugeY = 1316;
  ctx.fillStyle = "#D4B8C4";
  ctx.font = "600 22px Pretendard, Apple SD Gothic Neo, sans-serif";
  ctx.fillText("최종 호감도", 76, gaugeY + 28);

  ctx.textAlign = "right";
  ctx.fillStyle = "#FFF7F5";
  ctx.font = "700 36px Pretendard, Apple SD Gothic Neo, sans-serif";
  ctx.fillText(`${card.finalAffinity}점`, W - 76, gaugeY + 30);
  ctx.textAlign = "left";

  const barW = W - 152;
  drawRoundedRect(ctx, 76, gaugeY + 54, barW, 20, 10);
  ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
  ctx.fill();

  const fillW = Math.max(20, (barW * Math.min(100, card.finalAffinity)) / 100);
  drawRoundedRect(ctx, 76, gaugeY + 54, fillW, 20, 10);
  ctx.fillStyle =
    card.endingType === "EARLY_MATCH"
      ? "#FCD34D"
      : card.matched
        ? "#F4A9A8"
        : "#9CA3AF";
  ctx.fill();

  const tickX = 76 + (barW * card.passScore) / 100;
  ctx.fillStyle = "#FFF7F5";
  ctx.fillRect(tickX - 1.5, gaugeY + 46, 3, 36);

  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.font = "400 19px Pretendard, Apple SD Gothic Neo, sans-serif";
  ctx.fillText(
    `매칭 커트라인 ${card.passScore}점`,
    Math.min(W - 240, Math.max(76, tickX - 60)),
    gaugeY + 110,
  );

  // Footer
  ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
  ctx.font = "500 20px Pretendard, Apple SD Gothic Neo, sans-serif";
  ctx.fillText("다음은 너 (Next Is You) · 블라인드 인터랙티브 소개팅", 76, H - 76);

  const link = document.createElement("a");
  link.href = canvas.toDataURL("image/png");
  link.download = `다음은너-${character.name}-EP0${card.episode}.png`;
  link.click();
}
