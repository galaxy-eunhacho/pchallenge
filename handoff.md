# 인수인계 (handoff.md)

_최종 갱신: 2026-12-02 · 세션 2 (①콘텐츠: 단어형 확정, 1주차 소리 시험, Day4 = please/pleasure/pledge 제안·시험 완료 → 사용자 확정 대기 후 ②사업성)_

## 1. 프로젝트 한 줄 요약
영어 **문장**을 읽으면 AI 발음 평가(Azure)가 한국인 특유의 혼동을 소리 단위로 잡아 보여 주는 「발음 챌린지」.
자매 프로젝트 「발음 코어 진단 테스트」(`galaxy-eunhacho/ptest`, 단어 10문항, 배포 https://pron-core.pstudents.workers.dev)는 **그대로 유지**하고, 챌린지는 이 저장소에서 따로 만든다.

## 2. 핵심 문서
- **`docs/challenge-plan-v1.md` — 사용자 1기 기획안 원문(2026-12-02).** 10일(1/4~1/15), 14,900원, 단어 비교 쌍, 1:1 수업 전환. 1주차 자음 5일 내용 포함
- `docs/core-test-handoff.md` — **코어 테스트의 전체 인수인계(복사본).** 채점 방식, Azure 검증 결과, 원어민·한국인 검증 기록, ElevenLabs 시험 결과가 다 있음. 필요한 장만 골라 읽기
- `docs/core-test-plan.md` — 코어 테스트 기획안 (디자인 시스템 6장, 데이터 14장 등)
- `docs/setup.md` — 파일 구조, 실행 명령, Azure·Cloudflare 설정 방법 (이름은 챌린지용으로 바꿔 둠)

## 3. 확정된 결정 (✅)
- 코어 테스트는 그대로, 챌린지는 별도 저장소(이 저장소)·별도 Cloudflare Worker `pron-challenge`·별도 DB `pron-challenge-db`
- **클라우드 환경은 코어 테스트와 같은 'Self Test' 공유** (사용자 확인 2026-12-02). Azure·ElevenLabs 키 그대로 사용. 챌린지 사이트 배포 후 기록 내보내기 등이 필요하면 허용 호스트 `pron-challenge.pstudents.workers.dev` 추가 필요(update_environment)
- 출발점 = 코어 테스트 코드 전체 복사 (2026-12-02, ptest main 기준). 지금은 내용이 코어 테스트와 같음(10문항 단어형)

## 3-1. 단계별 정리 대화 (사용자 요청: 한꺼번에 많이 말하지 말고 단계별로)
순서: ①콘텐츠 검토(진행 중) → ②사업성·참여 → ③리스크 → ④진행 순서(일정). 한 번에 한 단계, 핵심 3개 이내 + 질문 1~2개로.
- **① 콘텐츠 1차 의견 (세션2):**
  1. 기획안은 '문장'이 아니라 '단어 비교 쌍' → 코어 테스트 채점을 거의 그대로 재사용 가능(일정상 유리). 아래 4장 문장 메모는 사용자가 단어형 확정하면 보류
  2. AI가 못 잡을 위험: 코어 테스트에서 검증된 소리 = S/Z/SH, L/R, V/B, Y, ZH, Walk/Work(ER). **미검증 = TH(Day3), W(wood·white, Day5)**. 가짜 단어 zoot·tink·dis는 AI 정답 발음 불확실, **close(동사/형용사 발음 2개)는 AI가 어느 쪽을 정답으로 볼지 모름** → 시험 필요 또는 단어 교체
  3. 빠진 것/약한 내용: 한국인 대표 오류 **F/P·V/B 없음**(코어 테스트 Vest→Best 실측). Day5 white/right 혼동은 한국인 흔한 오류 아님(오히려 '화이트' h 추가). Day1 둘째 줄(모음 길이)은 주제와 무관. Day4 '받침처럼 끊어'는 오해 소지(받침=막고 끝, dʒ=막았다 바로 터뜨림)
  - 사용자 답: **(a) 단어형 확정 ✅** (b) 먼저 AI로 시험 → 아래 결과
- **1주차 소리 AI 시험 (세션2, `tools/poc/wk1-sounds.mjs`):** ElevenLabs 6목소리(미·영·호) × 바르게/일부러 틀리게 × 깨끗/휴대폰 잡음 → Azure → scoring.js (기준값 그대로, 264건, 약 1,900자 사용)
  - TH: think/thank를 s·t로 → 46/48 잡음, they/this를 d로 → 22/24(1 near). 바르게 읽었는데 틀림(오탐) 5건, **전부 휴대폰 잡음 조건**(Alice·Charlie·Roger). → 사용 가능, 잡음 오탐 주의
  - W: wood를 'ood'로 12/12, white를 right로 12/12, 오탐 0 → 사용 가능 (walk 칸은 호주 목소리 near — 코어 테스트와 같은 억양 특성)
  - F/P: fan→pan 12/12, 오탐 0(near 2) → 사용 가능
  - 가짜 단어: tink·dis 정상. zoot는 Azure 정답 발음이 'zoʊɔt'(이상하지만 z만 보므로 판정엔 문제 없음, 원어민 오디오는 따로 만들어야)
  - **close: Azure는 동사 발음(kloʊz)을 정답으로 봄** → 형용사(클로스)로 읽으면 7/12 틀림 판정 → 학습자가 형용사로 읽을 위험. 제안: 'rose'·'nose'처럼 발음 하나인 단어로 교체
  - **closure를 clojer로 읽기: 0/12 잡음** — 합성 음성이 'clojer'를 제대로 못 만든 것일 수 있어 판단 보류. 코어 테스트 Measure→Mejer는 실측으로 잡힘 → 제안: closure 대신 measure(검증됨)
  - 한계: 합성 원어민 음성이라 실제 한국인 TH(예: '띵크')는 1기 전 몇 명 실측 권장
  - 사용자 의견: rose는 r이 어려워 제외, nose는 좋지만 **close/closure/college처럼 첫소리·모음이 비슷한 세 단어 묶음**을 원함
  - **Claude 제안 Day4 = please / pleasure / pledge** (pliz / plɛʒɚ / plɛdʒ, 모두 pl로 시작, 뒤 둘은 같은 모음 ɛ, 발음 하나뿐). AI 시험 결과: 바르게 36/36 정상(오탐 0), pleasure→plejer 12/12 잡음(closure는 0/12였음), please→pleej 12/12 잡음. please 끝 z→s(pleece)는 0/12 못 잡음(원어민도 끝 z를 약하게 내서 원래 잡기 어려움, 한국인 주 오류 z→ㅈ은 잡힘). plejer로 읽은 녹음에서 pledge 칸이 near/off 4/12(드묾). 대안(미시험): fuse/fusion/huge
  - 사용자 확정 대기 → 이후 사용자가 z/ʒ/dʒ 날 자체를 뺄지 고민(아래)
- **세션2 사용자 질문 3개 (테스트·페이지 작업 없이 의견만 요청) → Claude 의견:**
  1. z/ʒ/dʒ 날: 챌린지는 '성취'가 목적이고 개근이 1:1 전환 조건 → 어렵고 판정 불확실한 3중 비교는 이탈 위험. **제안: Day4 = F/V vs P/B**(거울로 보이는 소리, 성공 체감 큼, AI 검증됨: V/B 실측·F/P 12/12). z/ʒ/dʒ는 출석과 무관한 '보너스 보스 단어'(예: pleasure)로 두거나 2기로. She sees cheese는 문장이고 Day1(S/SH/Z)과 겹쳐 비추천
  2. 연습법 보강: 필요함(테스트와 챌린지의 차이 = '어떻게'). 단 하루 5~10분 안. 매일 같은 틀: ①풀기 30초(입술·혀·턱 워밍업, 소리별 1개, 여러 날 재사용) ②자세(혀·입술 그림 1장 + 코치 입 정면 5~10초 영상) ③**스스로 확인하는 법**(목에 손=울림, 휴지 펄럭임=F/P, 거울=입술, 손가락=TH 혀끝) ④연습 단어 → 2차 녹음. 마사지·스트레칭은 발음 교정 근거는 약함 → '워밍업'으로 정직하게, '발음 근육' 브랜드엔 잘 맞음
  3. 녹음 저장: 필요함(전후 비교=성취감, 코치 원포인트=1:1 전환, 기준값 조정 데이터). 구현안: 녹음 압축본(10초 ≈ 수십 KB) → Worker → Cloudflare R2(무료 10GB면 충분) + D1 기록. 참가자 식별 = 결제 후 개인 코드/링크. 화면: 참가자 '내 녹음' 1차·2차 듣기, Day10에 Day1 단어 재측정 → 전후 비교, 코치용 목록(사람·날짜별 재생·AI 결과·메모). 주의: 목소리는 개인정보 → 가입 시 동의·보관 기간·삭제 요청. MVP는 저장+본인 재생+코치 목록, 비교 화면은 그다음
  - 사용자 답 대기: Day4 교체안, 연습 틀, 녹음 저장 MVP 범위- 참고(③④단계에서 다룰 것): 모집 오픈 12/21까지 19일, 시작 1/4까지 33일 — 앱 개발·검증·Cloudflare 연결 일정이 빠듯

## 4. 문장형 챌린지 설계 메모 (ptest 세션6 논의 — 사용자 기획안은 단어형이라 보류 가능)
- **재사용 가능:** 채점은 '단어'가 아니라 '어느 단어의 어느 소리 칸'을 보는 방식이라 문장에도 적용됨(코어 테스트 Q8 She sees cheese.가 이미 문장). 녹음·Azure 연결·Worker·D1·검증 모드(?calib/?native)·내보내기·ElevenLabs 시험 도구(`tools/poc/`)·재채점 도구·한국인 오류 지식·1분 연습·디자인
- **다시 확인할 것:** ① 기준값(`src/scoring.js` CONFIG)은 단어로 맞춘 것 → 문장으로 원어민 오탐 재확인(ElevenLabs 재실행 + 원어민 몇 명) ② 문장에선 원어민도 소리가 바뀜(연결 발음: is she→ɪʒʃi, 문장 첫소리 She→tʃ 사례, 약하게 읽는 기능어) ③ 단어 바꿔 읽기 감지(checkOnset)는 단어 기준 → 문장에서 재검증 ④ 녹음 최대 7~10초 → 문장 길이에 맞게 ⑤ '들린 단어' 표시를 문장용으로
- **문장 만들기 원칙(제안):** 확인 소리는 강세 받는 내용어 첫소리에 / 문장 맨 첫 단어는 피함 / 뒤에 y·sh가 오는 단어 경계 피함 / 한 문장 안에 짝 소리 둘 다(예: Sue zips…) / 문장당 확인 칸 2~4개, 6~10단어
- 코어 테스트에서 확인된 한국인 대표 오류: magic→mazic, Year→Ear, Measure→Mejer, Sip→Ship, Appeal→Appear, cheese 끝소리, Vest→Best, Cousin→'커진'

## 5. 미결 사항 (사용자 답 대기)
- Day4: F/V vs P/B로 교체? (z/ʒ/dʒ는 보너스·2기) / 매일 연습 4단 틀 동의? / 녹음 저장 MVP 범위 → 답 받으면 ②사업성으로
- 2주차 모음 5일 커리큘럼
- **Azure 키 분리 여부:** 사용자 질문 '다른 아이디로 쓰면 무료 5시간 두 배?' → 답: 사용량 늘리려고 계정 여러 개 만드는 건 Microsoft 무료 약관 위반 소지(계정 정지 위험)라 비권장. 권장 = 같은 계정에 챌린지용 Speech 리소스 따로 만들어 사용량 분리, 부족하면 유료 S0(쓴 만큼). F0이 구독당 1개인지·S0 정확한 단가는 미확인 → Azure 가격 페이지로 확인
- (기획안: 수료증에 등급 1~5단계 없음, Best·Focus Point 리포트로 결정됨)

## 6. 다음 할 일
1. ~~새 세션 시작~~ ✅ 세션 2에서 확인: 테스트 20개·빌드 통과, Azure·ElevenLabs 연결 정상(200)
2. **사용자: Cloudflare 연결** — Workers & Pages → 만들기 → Import a repository → `pchallenge` → 이름 `pron-challenge`, 빌드 `npm run build`, 배포 `npx wrangler deploy`, 프로덕션 분기 `main` → 비밀값 `AZURE_SPEECH_KEY`(코어 테스트와 같은 Azure 키 사용 가능, 무료 월 5시간 공유 주의) → 주소 `https://pron-challenge.pstudents.workers.dev`
3. 단계별 정리 대화 ①→④ 마치기 → 1주차 단어 확정 → 미검증 소리(TH·W 등) Azure/ElevenLabs 시험 → 앱을 10일 챌린지 구조(날짜별 문항·출석·리포트)로 개편

## 7. 주요 파일
- `src/content.js` 문항·문구 / `src/scoring.js` 채점 / `src/main.js` 화면 흐름 / `src/assess.js` Azure / `src/recorder.js` 녹음
- `worker/index.js` 서버 / `migrations/0001_init.sql` DB / `tests/` 자동 검사(`npm test` 20개 통과, `npx vite build` 통과 — 2026-12-02)
- `public/audio/` 원어민 발음 mp3(코어 테스트 단어용) / `tools/audio/make-audio.mjs` 만드는 도구

## 8. 지금까지 한 일
- 2026-12-02 세션 2: 1주차 미검증 소리 AI 시험(tools/poc/wk1-sounds.mjs) → TH·W·F/P 사용 가능, close·closure 문제
- 2026-12-02 세션 2: 사용자 1기 기획안 → docs/challenge-plan-v1.md 저장, 콘텐츠 1차 의견(3-1장)
- 2026-12-02 세션 2: 준비 상태 점검(npm test 통과, vite build 통과, Azure 토큰·ElevenLabs API 응답 200)
- 2026-12-02: 비공개 저장소 생성, ptest main 코드 복사, Worker·DB 이름 변경, 코어 테스트 전용 문구 검토 도구(docs/copy-review, tools/copy, feedback-review) 제외, CLAUDE.md·handoff.md 작성

## 9. 다음 세션 추천
- 기획 정리 대화(사업성·리스크·순서): **Opus 5.5 · medium** (판단 위주, 코드 작업 적음)
- 문장 채점 구현·ElevenLabs 재검증: **Opus 5.5 · high**
