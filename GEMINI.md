# 「다음은 너 (Next Is You)」 개발 가이드 (v2.1)

## Project Overview
- **Goal**: 얼굴을 가린 채 오직 6턴의 대화만으로 설렘을 확인하고, 매칭에 성공해야 얼굴이 열리는 **블라인드 인터랙티브 소개팅 + 기억 연결 2·3화 대면 데이트 + 둘만의 로맨스 웹소설 & AI 장면 삽화** 서비스.
- **Art & UX Direction**: Magic UI 옵시디언 다크(`#09090B`) 미니멀 시스템 + 한국 현대물 세미 리얼리스틱 웹툰 감성. 이모지 및 장식 아이콘 전면 배제.
- **Monetization (MVP 확정안)**:
  - **FREE (0원)**: 로그인 없이 3명 전원 1화 블라인드 소개팅(6턴) + 초반 2턴 속마음 맛보기 + 매칭 시 얼굴 공개(Reveal) + 9:16 결과 카드.
  - **SEASON 1 ALL PASS (단건 3,900원 · 얼리버드 / 정가 5,900원)**: 2·3화 대면 데이트 + 전 턴 속마음 + 미선택 2명 올루트·라이벌 환승 분기 + 4챕터 로맨스 웹소설(남주 1인칭 외전 포함) + AI 장면 삽화 생성권 2장.

## Tech Stack
- Next.js 16 (App Router, TypeScript)
- Tailwind CSS v4 + Magic UI primitives (`components/ui/magic-ui.tsx`)
- Google Gemini API (`@google/genai`) — 구조화 JSON 채팅, 오프닝, 웹소설, 장면 삽화
- `sharp` — 정적 블라인드/공개 WebP 변환 및 서버 AI 삽화 WebP 압축
- Supabase (Auth + DB + Storage `novel-illustrations`) — 서버 진실 공급원 (`supabase/schema.sql`)
- 토스페이먼츠 / 포트원 V2 — 단건 결제 승인 검증 (`/api/payments/confirm`)

## Routes & Architecture
- **Frontend Routes**:
  - `app/page.tsx` (`components/landing/LandingPage.tsx`): 마케팅 랜딩페이지 (인터랙티브 Blind-to-Reveal 미리보기, 출연진 실루엣, 2-티어 요금표, FAQ, PG 심사용 푸터).
  - `app/play/page.tsx` (`components/dating/DatingApp.tsx`): 본 서비스 (블라인드 로비, 소개팅 채팅, 최종 선택, 엔딩 도감, 로맨스 웹소설 리더).
  - `app/terms/page.tsx`, `app/privacy/page.tsx`: PG 심사 필수 이용약관·환불 규정·개인정보처리방침.
- **Core Dating Engine (`lib/dating/`)**:
  - `types.ts`: Zod 요청/응답 스키마 및 시즌·소설 데이터 모델.
  - `characters.ts`: 시즌 1 출연진 3명 (`*_blind.webp` / `*_reveal.webp` 완전 분리).
  - `scoring.ts`: 호감도 클램핑, 감정 시그널, 이모지 필터, 기억 압축.
  - `prompts.ts`: 프리픽스 캐싱 최적화 시스템 프롬프트, 오프닝·에필로그 프롬프트.
  - `endings.ts`: 6티어 멀티 엔딩, 시즌 최종 선택, 라이벌 비밀 톡 판정.
  - `demoEngine.ts`: 0원 데모 모드 턴 엔진 및 결정론적 폴백.
  - `engine.ts`: 위 4개 모듈의 배럴 re-export.
  - `storage.ts` & `illustrationStore.ts`: 브라우저 상태 저장 + IndexedDB 삽화 영구 저장.
- **Security, Rate Limit, Entitlements & Payments**:
  - `lib/aiServer.ts`: 프로덕션 `Origin`/`Referer` 검증, `legacyStudioDisabledResponse()`(구 스튜디오 API 7개 `410 Gone` 차단), 모델 폴백 재시도.
  - `lib/rateLimit.ts`: 엔드포인트별 IP 슬라이딩 윈도우 Rate Limit (`429 Retry-After`).
  - `lib/supabaseServer.ts` & `lib/entitlements.ts`: Supabase Auth 검증, `season_1_pass` & `illustration_credits` 서버 강제, Storage 업로드.
  - `app/api/dating/*`: 활성 데이팅 API 4종 (`chat`, `opening`, `novel`, `novel/illustrate`).
  - `app/api/entitlements/route.ts` & `app/api/payments/confirm/route.ts`: 권한 조회 및 PG 단건 결제 검증.
