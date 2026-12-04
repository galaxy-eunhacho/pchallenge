# 인수인계 (handoff.md)

_최종 갱신: 2026-12-04 · 세션 2 (일차 구성·녹음 저장 범위 확정, '자세' 단계 대안 논의 중)_

## 1. 프로젝트 한 줄 요약
영어 **문장**을 읽으면 AI 발음 평가(Azure)가 한국인 특유의 혼동을 소리 단위로 잡아 보여 주는 「발음 챌린지」.
자매 프로젝트 「발음 코어 진단 테스트」(`galaxy-eunhacho/ptest`, 단어 10문항, 배포 https://pron-core.pstudents.workers.dev)는 **그대로 유지**하고, 챌린지는 이 저장소에서 따로 만든다.

## 2. 핵심 문서
- `docs/core-test-handoff.md` — **코어 테스트의 전체 인수인계(복사본).** 채점 방식, Azure 검증 결과, 원어민·한국인 검증 기록, ElevenLabs 시험 결과가 다 있음. 필요한 장만 골라 읽기
- `docs/core-test-plan.md` — 코어 테스트 기획안 (디자인 시스템 6장, 데이터 14장 등)
- `docs/setup.md` — 파일 구조, 실행 명령, Azure·Cloudflare 설정 방법 (이름은 챌린지용으로 바꿔 둠)

## 3. 확정된 결정 (✅)
- 코어 테스트는 그대로, 챌린지는 별도 저장소(이 저장소)·별도 Cloudflare Worker `pron-challenge`·별도 DB `pron-challenge-db`
- **클라우드 환경은 코어 테스트와 같은 'Self Test' 공유** (사용자 확인 2026-12-02). Azure·ElevenLabs 키 그대로 사용. 챌린지 사이트 배포 후 기록 내보내기 등이 필요하면 허용 호스트 `pron-challenge.pstudents.workers.dev` 추가 필요(update_environment)
- **4일차 = F/V vs P/B** (2026-12-04). z/ʒ/dʒ는 일단 제외
- **매일 4단계 틀: 풀기 → 자세 → 스스로 확인 → 연습** (2026-12-04). 단 '자세'에서 본인 입술 촬영 영상은 쓰지 않음 → 대안 논의 중(5장)
- **녹음 저장 1차 범위 = 저장 + 본인 재생 + 코치 목록** (2026-12-04)
- 출발점 = 코어 테스트 코드 전체 복사 (2026-12-02, ptest main 기준). 지금은 내용이 코어 테스트와 같음(10문항 단어형)

## 4. 문장형 챌린지 설계 메모 (ptest 세션6 논의)
- **재사용 가능:** 채점은 '단어'가 아니라 '어느 단어의 어느 소리 칸'을 보는 방식이라 문장에도 적용됨(코어 테스트 Q8 She sees cheese.가 이미 문장). 녹음·Azure 연결·Worker·D1·검증 모드(?calib/?native)·내보내기·ElevenLabs 시험 도구(`tools/poc/`)·재채점 도구·한국인 오류 지식·1분 연습·디자인
- **다시 확인할 것:** ① 기준값(`src/scoring.js` CONFIG)은 단어로 맞춘 것 → 문장으로 원어민 오탐 재확인(ElevenLabs 재실행 + 원어민 몇 명) ② 문장에선 원어민도 소리가 바뀜(연결 발음: is she→ɪʒʃi, 문장 첫소리 She→tʃ 사례, 약하게 읽는 기능어) ③ 단어 바꿔 읽기 감지(checkOnset)는 단어 기준 → 문장에서 재검증 ④ 녹음 최대 7~10초 → 문장 길이에 맞게 ⑤ '들린 단어' 표시를 문장용으로
- **문장 만들기 원칙(제안):** 확인 소리는 강세 받는 내용어 첫소리에 / 문장 맨 첫 단어는 피함 / 뒤에 y·sh가 오는 단어 경계 피함 / 한 문장 안에 짝 소리 둘 다(예: Sue zips…) / 문장당 확인 칸 2~4개, 6~10단어
- 코어 테스트에서 확인된 한국인 대표 오류: magic→mazic, Year→Ear, Measure→Mejer, Sip→Ship, Appeal→Appear, cheese 끝소리, Vest→Best, Cousin→'커진'

## 5. 미결 사항 (사용자 답 대기)
- **'자세' 단계 방법 (2026-12-04 논의, 작업 보류 지시):** Claude 제안 = ① 입 모양 그림(옆 단면 혀·이·입술 + 정면 입술, SVG, Claude 제작 가능) ② 몸으로 느끼는 체크(휴지·손바닥 바람, 목 떨림, 윗니-아랫입술 닿는 느낌) ③ 원어민/코치 입 클로즈업 짧은 영상(제작 부담) ④ 카메라를 거울처럼만 쓰기(녹화 X) ⑤ 한국어 비슷한 소리 비유+금지 비유. **추천 = ①+② 조합, ③은 나중.** 사용자에게 물은 것: 입술 촬영을 뺀 이유(부담/개인정보/제작), 그림 제작자(Claude SVG vs 코치)
- 챌린지 형식: 시간 제한? 점수 공유·순위? 단계별 난이도? 혀 꼬임 문장?
- 문장 초안 (Claude가 만들기로 할지)
- **Azure 키 분리 여부:** 사용자 질문 '다른 아이디로 쓰면 무료 5시간 두 배?' → 답: 사용량 늘리려고 계정 여러 개 만드는 건 Microsoft 무료 약관 위반 소지(계정 정지 위험)라 비권장. 권장 = 같은 계정에 챌린지용 Speech 리소스 따로 만들어 사용량 분리, 부족하면 유료 S0(쓴 만큼). F0이 구독당 1개인지·S0 정확한 단가는 미확인 → Azure 가격 페이지로 확인
- 결과 화면에 레벨을 보여 줄지 (코어 테스트는 점수 숨김, 단계 1~5만)

## 6. 다음 할 일
1. **사용자: 새 세션은 저장소 `pchallenge` + 환경 'Self Test'로 시작**
2. **사용자: Cloudflare 연결** — Workers & Pages → 만들기 → Import a repository → `pchallenge` → 이름 `pron-challenge`, 빌드 `npm run build`, 배포 `npx wrangler deploy`, 프로덕션 분기 `main` → 비밀값 `AZURE_SPEECH_KEY`(코어 테스트와 같은 Azure 키 사용 가능, 무료 월 5시간 공유 주의) → 주소 `https://pron-challenge.pstudents.workers.dev`
3. 챌린지 형식 확정 → 문장 초안 → `src/content.js` 문항 교체 → ElevenLabs로 원어민 오탐 점검 → 기준값 조정

## 7. 주요 파일
- `src/content.js` 문항·문구 / `src/scoring.js` 채점 / `src/main.js` 화면 흐름 / `src/assess.js` Azure / `src/recorder.js` 녹음
- `worker/index.js` 서버 / `migrations/0001_init.sql` DB / `tests/` 자동 검사(`npm test` 20개 통과, `npx vite build` 통과 — 2026-12-02)
- `public/audio/` 원어민 발음 mp3(코어 테스트 단어용) / `tools/audio/make-audio.mjs` 만드는 도구

## 8. 지금까지 한 일
- 2026-12-02: 비공개 저장소 생성, ptest main 코드 복사, Worker·DB 이름 변경, 코어 테스트 전용 문구 검토 도구(docs/copy-review, tools/copy, feedback-review) 제외, CLAUDE.md·handoff.md 작성

- 2026-12-04: 4일차 F/V vs P/B·4단계 틀·녹음 저장 범위 확정, '자세' 대안 5가지 제안(코드 작업 없음)

## 9. 다음 세션 추천
- 챌린지 형식·문장 초안 논의: **Sonnet 5.5 · medium**
- 문장 채점 구현·ElevenLabs 재검증: **Opus 5.5 · high**
