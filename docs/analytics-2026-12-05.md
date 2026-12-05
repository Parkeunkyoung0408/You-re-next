# GA 전환 추적 보완 — 2026-12-05

속성: 다음너 웹 (567039993), 측정 ID: G-NH6LJ4EXVL.

## 수집 이벤트

| 이벤트 | 의미 | 매개변수 |
| --- | --- | --- |
| trial_click | 랜딩에서 체험 링크 클릭 | cta_location, character_id(있는 경우) |
| character_select | 랜딩의 지정 캐릭터 링크 또는 로비 카드 선택 | cta_location, character_id |
| episode_start | 대화 회차 생성 | character_id, episode, episode_run_id, demo_mode |
| first_message | 해당 회차의 첫 메시지에 서버가 정상 응답 | character_id, episode, episode_run_id, demo_mode |
| episode_end | 해당 회차 종료 | 기존 매개변수 + episode_run_id |
| login_start | 카카오 로그인 시작 | method, context |
| login | 인증 서버가 확인한 로그인 완료 후 사이트 복귀 | method |
| waitlist_channel_click | 카카오 채널 이동 버튼 클릭 | source, character_id, episode, intent |

첫 메시지는 전송 실패를 세지 않는다. 회차마다 새 episode_run_id를 만들고 첫 메시지/완료는 탭 세션 내에서 회차당 한 번만 기록한다. 기존 저장 회차에는 ID가 없을 수 있다. episode_run_id는 고유값이 많으므로 GA 맞춤 측정기준으로 등록하지 않는다.

카카오 채널 클릭은 채널 추가/알림 구독 완료가 아니다. 현재 채널 가입 완료를 조회하거나 수집하지 않는다.

## GA 관리 화면

- 주요 이벤트 추가: first_message, login (기본 금액 없음, 이벤트마다 집계).
- 기존 purchase, begin_checkout, face_reveal, episode_end 유지.
- 이벤트 범위 맞춤 측정기준 추가: cta_location, demo_mode.
- 기존 character_id, episode, ending_type, matched, method, state, payment_type 유지.
- 주요 이벤트 합계는 서로 다른 단계의 합계이며 구매 건수/고유 전환 사용자 수가 아니다.

## 테스트 방문 제외

- 로컬 개발, Vercel preview에서 GA 스크립트를 로드하지 않는다.
- 운영 QA 시작 링크: https://you-re-next.vercel.app/?analytics_test=1
- utm_source=qa 또는 utm_medium=verification도 제외한다.
- 제외 표시는 sessionStorage에 유지되어 같은 탭에서 이동/새로고침/카카오 인증 복귀 후에도 수집하지 않는다.
- QA는 전용 탭에서 진행하고 종료 후 탭을 닫는다. 일반 운영 방문은 새 탭에서 시작한다.
- 인증 콜백에서는 GA를 초기화하지 않고, 완료 정보를 인증정보 없이 임시 저장한 뒤 복귀 페이지에서 한 번 기록한다.
- 내부 IP를 모르므로 IP 필터는 변경하지 않는다. QA 링크 없이 운영 사이트에 접속하면 내부 방문도 집계될 수 있다.
- 기존 데이터는 삭제/소급 변경하지 않는다.

## 숏폼 마케팅 실험

오늘 게시한다면 영상 한 편으로 대화 진입을 확인한다. 주요 지표는 조회수만이 아니라 trial_click → episode_start → first_message → episode_end 사용자 흐름이다. 로그인은 무료 1화 시작의 필수 단계가 아니므로 별도 흐름으로 분석한다. 캐릭터 선택 없이 기본 캐릭터로 바로 시작할 수도 있으므로 character_select를 필수 퍼널 단계로 두지 않는다.

YouTube 프로필 전용 링크:
https://you-re-next.vercel.app/?utm_source=youtube&utm_medium=organic_social&utm_campaign=s1_launch&utm_content=20261205_profile

공유 프로필 링크는 여러 영상에서 접근할 수 있으므로 이 링크만으로 특정 영상의 기여를 확정할 수 없다. 개별 영상 전용 랜딩 경로를 실제로 제공할 때만 utm_content를 영상 ID로 분리한다. Shorts 설명과 댓글의 외부 URL은 클릭되지 않으므로 영상에는 '프로필 링크에서 로그인 없이 1화 체험'을 안내한다.

출처: https://support.google.com/youtube/answer/13748639

기존 분석(11/28~12/4): 사용자 14명, 첫 대화 시작 사용자 2명, 완료 사용자 1명. 유튜브 소스 5세션, 평균 참여 15초. 테스트가 섞인 소표본이므로 채널 성패나 최적 게시 시간을 단정하지 않는다.
