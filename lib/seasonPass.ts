/**
 * AI 장면 삽화 기능 스위치. Gemini 무료 등급은 이미지 생성 한도가 0이라 꺼 둔다.
 * 유료 등급으로 바꾼 뒤 NEXT_PUBLIC_ENABLE_NOVEL_ILLUSTRATION=true 로 다시 켠다
 * (켤 때 이용약관 제2조의 패스 구성 문구도 함께 되돌릴 것).
 */
export const NOVEL_ILLUSTRATION_ENABLED =
  process.env.NEXT_PUBLIC_ENABLE_NOVEL_ILLUSTRATION === "true";

/** 서버·클라이언트 공용 상품 정보 (서버 전용 모듈을 import하지 않도록 분리) */
export const SEASON_1_PASS_PRODUCT = {
  code: "SEASON_1_ALL_PASS",
  name: "다음은 너 시즌 1 올인원 패스",
  priceKrw: 3900,
  illustrationCredits: 2,
} as const;

export const SEASON_1_PASS_FEATURES = [
  "매칭에 성공한 모든 상대의 얼굴 공개",
  "선택한 상대 2·3화 대면 데이트 + 6종 엔딩 & 그날 밤 첫 톡",
  "전 회차·전 턴 실시간 속마음 무제한 해금",
  "미선택 2명 올루트 + 밤 11시 라이벌 환승 분기",
  "둘만의 4챕터 로맨스 웹소설 (남주인공 1인칭 외전 포함 · HTML 소장)",
] as const;
