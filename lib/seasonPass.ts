/** 서버·클라이언트 공용 상품 정보 (서버 전용 모듈을 import하지 않도록 분리) */
export const SEASON_1_PASS_PRODUCT = {
  code: "SEASON_1_ALL_PASS",
  name: "다음은 너 시즌 1 올인원 패스",
  priceKrw: 3900,
  originalPriceKrw: 5900,
  illustrationCredits: 2,
} as const;

export const SEASON_1_PASS_FEATURES = [
  "선택한 상대 2·3화 대면 데이트 + 6종 엔딩 & 그날 밤 첫 톡",
  "전 회차·전 턴 실시간 속마음 무제한 해금",
  "미선택 2명 올루트 + 밤 11시 라이벌 환승 분기",
  "둘만의 4챕터 로맨스 웹소설 (남주인공 1인칭 외전 포함 · HTML 소장)",
] as const;
