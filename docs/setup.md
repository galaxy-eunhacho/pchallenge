# 설치·실행·배포 안내

## 지금 상태
- **체험 모드:** Azure 키가 없으면 자동으로 체험 모드가 돼요. 녹음은 진짜로 하지만, 결과는 예시(무작위)로 나와요.
  화면 흐름 전체(인트로 → 마이크 → 10문항 → 결과 → 선택 설문)를 확인할 수 있어요.
- 주소 끝에 `?demo`를 붙이면 Azure 키가 있어도 체험 모드로 열려요.

## 파일 구조
| 위치 | 내용 |
|---|---|
| `src/content.js` | **모든 문구·문항·레벨·팁·설문.** 문구 수정은 이 파일만 고치면 돼요 |
| `src/scoring.js` | 채점 규칙 (칸별 판정, 레벨 기준값 `CONFIG`) |
| `src/main.js` | 화면 흐름 |
| `src/style.css` | 디자인 |
| `src/assess.js` | Azure 발음 평가 연결 |
| `src/recorder.js` | 마이크 녹음·음량 표시 |
| `src/inapp.js` | 인스타·카톡 앱 안 브라우저 대응 |
| `worker/index.js` | 서버 (Azure 출입증 발급, 데이터 저장) |
| `migrations/0001_init.sql` | 데이터베이스 구조 |
| `public/privacy.html` | 개인정보 처리방침 초안 (법률 검토 필요) |
| `tests/` | 채점 자동 검사 (`npm test`) |

## 개발자용 명령
```bash
npm install
npm test                 # 채점 로직 검사
npm run dev              # 화면만 (체험 모드)
npm run preview          # 화면 + 서버 함께 (http://localhost:8787)
npm run db:init:local    # 로컬 데이터베이스 만들기 (처음 한 번)
```

## 사용자가 할 일 ① Azure (실제 발음 분석 켜기)
1. https://portal.azure.com 가입 (신용카드 필요, 무료 등급 사용 가능)
2. 상단 검색창에 **Speech services** → **만들기**
3. 지역(Region): **Korea Central**, 가격 책정 계층: **Free F0** (테스트용)
4. 만들어지면 **키 및 엔드포인트** 메뉴에서 **키 1**을 복사 → Claude가 안내하는 안전한 방법으로 등록
   (채팅창에 키를 붙여 넣지 마세요)

## 사용자가 할 일 ② Cloudflare (인터넷에 공개)
데이터베이스는 첫 배포 때 자동으로 만들어지고(이름 `pron-challenge-db`), 표도 Worker가 자동으로 만든다.
1. dash.cloudflare.com → **Workers & Pages → 만들기(Create) → Import a repository** → GitHub 연결 → `pchallenge` 선택
2. 설정: 이름 `pron-challenge` (wrangler.jsonc의 name과 같아야 함), 빌드 명령 `npm run build`, 배포 명령 `npx wrangler deploy`
3. 배포 브랜치: **`main`** 으로 지정
   (생성 화면에 없으면: Worker → 설정 → 빌드 → 분기 제어(Branch control) → 프로덕션 분기)
4. Worker → **설정 → 변수 및 비밀(Variables and Secrets) → 추가** → 유형 **비밀(Secret)**, 이름 `AZURE_SPEECH_KEY`, 값 = Azure 키 1 → 배포
5. 주소: `https://pron-challenge.<계정 하위 도메인>.workers.dev` (Worker 개요 화면에 표시)
6. (선택) 봇 방지: Turnstile 위젯 생성 → `TURNSTILE_SECRET`(비밀), `TURNSTILE_SITE_KEY`
