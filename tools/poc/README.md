# Azure 발음 평가 PoC 도구 (2026-11-16)

Azure 키는 클라우드 세션의 네트워크 비밀값으로 등록되어 있어, 요청에 `Ocp-Apim-Subscription-Key: proxy-injected`를 넣으면 프록시가 실제 키로 바꿔 준다.

| 파일 | 하는 일 |
|---|---|
| `make-fixtures.mjs` | Azure TTS로 문항별 음성 4종(원어민 여/남, 한국어 억양, 일부러 틀림) 생성 → 발음 평가 REST → JSON 저장. 작업 폴더에서 실행 후 JSON을 `tests/fixtures/azure-poc/`로 복사 |
| `eval-fixtures.mjs` | 저장된 JSON을 현재 채점 규칙으로 판정해 문항별 ●◐○와 레벨 출력 (JSON이 있는 폴더에서 실행) |
| `live-browser-test.cjs` | 실제 앱 화면 + 가짜 마이크(wav 파일) + 실제 Azure로 Q1 녹음·판정 확인. `node live-browser-test.cjs 음성.wav` (wrangler dev 실행 중이어야 함) |

PoC 결과 요약은 `handoff.md` 6-2 참고.
