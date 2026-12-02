# Persona Studio — M1~M4 구현 및 검증 안내

기준 문서: `persona_studio.md` (소규모 검증 범위 재설정 계획서, 2026-11-27)

## 마일스톤별 구현 요약

### M1. 코어 저장 기반 + 표정 5종·채팅 반응
- **IndexedDB & 미디어 자산 관리 (`lib/storage.ts`, `lib/mediaAssets.ts`)**:
  - `persona-studio` DB v2에서 `projects`와 `media_assets`(콘텐츠 해시 기반 Blob 중복 제거 및 미참조 고아 Blob 자동 정리) 저장소 운영(v1 인라인 Blob 하위 호환).
  - 업로드 및 AI 생성 이미지를 프리셋별 고정 해상도·WebP 압축률(`portrait` 1024px/0.84, `expression` 960px/0.82, `illustration` 1280px/0.82)로 정규화해 용량 초과와 백업 비대화 예방.
- **서버 입력 검증 (`lib/aiServer.ts`, `/api/persona`, `/api/chat`, `/api/expressions`, `/api/illustrate`, `/api/novel`)**:
  - 전 API 라우트에 동일 출처 검증(`validateOrigin`) 및 요청 크기 상한 적용.
  - 이미지 업로드·레퍼런스에 `sharp` 실제 포맷 디코딩 검증(PNG/JPG/WebP, 10MB 이하, 2천만 픽셀 이하) 적용.
- **스트리밍 감정 파서 & 호감도 1회 반영 (`lib/persona.ts`, `lib/studio.ts`, `components/ChatStage.tsx`)**:
  - 스트리밍 경계마다 `[MOOD: ... | AFFECTION: ...]` 태그 은닉 및 `computeAffection`의 메시지 ID 단위 1회 반영 가드(중단·스트리밍 응답 제외).
  - `getMoodStats`로 `surprised → neutral` 폴백 빈도 추적.
- **표정 5종 & 고정 외형 앵커 (`components/ExpressionSetEditor.tsx`, `components/PersonaEditorStage.tsx`, `app/api/expressions/route.ts`)**:
  - 5종(`neutral`, `smile`, `playful`, `shy`, `serious`) 순차 생성(동시 실행 1), 진행 표시 및 남은 대기열 중단, 직접 업로드 및 후보 확정.
  - `buildCharacterVisualAnchor`를 `/api/expressions`와 `/api/illustrate` 공통 입력으로 연결하고, 2단계에서 외형 고정 단서 편집 지원.
  - 채팅 중 200ms 크로스페이드 전환, `prefers-reduced-motion` 대응, 실패·미생성 시 기본 이미지 폴백.

### M2. 장면 카드 직접 저장·보관함·카드 삽화
- **직접 카드 저장 (`SceneCardSaveDialog`)**: 대화 시작 범위 확장(입력한 요약 유지), 대화 대사 및 원문 발췌 후보와 정확한 substring 오프셋 검증, `POST /api/cards/draft` 초안 제안 및 실패 시 수동 입력 폴백, 텍스트 카드 우선 저장.
- **보관함 & 상세 (`SceneCardLibrary`, `SceneCardDetail`)**: 유형/삽화 여부 필터링, `실제 원문 인용`(화자 표시)과 `장면 요약` 명확 분리, 카드 삭제 시 `findCardAssetImpact`로 연결된 웹소설 장면 및 참조 자산 영향 안내(배치된 삽화 이미지 보호).
- **백그라운드 카드 삽화 생성 (`StudioProvider.tsx`)**: 생성 상태와 락을 `StudioProvider`에 유지해 보관함을 닫고 채팅을 계속 진행할 수 있으며, 기존 확정 삽화는 후보 확정 전까지 유지.

### M3. 자동 카드 추천 + 웹소설 카드 연결·내보내기
- **10쌍 자동 추천 (`CardRecommendations`, `/api/cards/suggest`, `lib/cardServer.ts`)**: 완료된 대화 10쌍마다 최대 1건 제안, `sessionId + eventType + sourceMessageIds` 겹침 중복 억제, 평가 완료 ID 기록, 추천 켜기/끄기, 거절·미확정 사건 왜곡 방지 프롬프트.
- **웹소설 장면-카드 매핑 (`lib/novel.ts`, `components/WebNovelStage.tsx`)**: `matchCardsForScene`로 `sourceMessageIds`가 겹치는 확정 삽화 카드를 우선 추천(바로 배치 버튼)하고, 텍스트 전용 카드는 삽화 배치에서 제외.
- **오프라인 내보내기 (`lib/novel.ts`, `lib/archive.ts`)**:
  - 단일 HTML: 전체 HTML 이스케이프, 표지/활성 장면 이미지 Base64 내장, 선택 필터 유지.
  - Markdown ZIP: `buildNovelMarkdownBundle`로 표지 및 활성 장면 삽화만 `assets/` 폴더에 묶고 상대 경로 `novel.md` 생성.

### M4. 백업·복원 + 모바일 사용성·예외 복구
- **프로젝트 ZIP 백업/복원 (`components/ProjectBackup.tsx`, `lib/archive.ts`)**: `project.json` + `assets/` 무압축 ZIP 생성/복원, 스키마 버전·필수 필드·CRC32·경로·인용문 오프셋·이미지 자산 참조 무결성 검증.
- **모바일 UX (`app/page.tsx`, `components/ChatStage.tsx`, `app/globals.css`)**: 모바일 단계 이동 바, `100dvh` 기반 비간섭 채팅 레이아웃(추천 배너·초상화가 입력창을 가리지 않음), 상단 초상화 탭 확대 모달, 모바일 바텀시트 다이얼로그.
- **저장 공간 & 중단 복구 (`StudioProvider.tsx`, `components/ChatStage.tsx`)**: `navigator.storage.estimate()` 용량 표시 및 80% 초과·`QuotaExceededError` 안내, 새로고침 시 중단된 생성 작업 정리 배너(자동 유료 재호출 금지) 및 중단된 AI 응답 수동 `응답 다시 시도` 버튼 제공.

## 검증 명령

- `npm test`: M1~M4 핵심 로직 및 API 검증 단위 테스트
- `npx tsc --noEmit`: TypeScript 정적 타입 검사
- `npx next build --webpack`: 프로덕션 빌드 검증
