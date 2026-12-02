-- 데이터 구조 (기획안 10장). 이름·연락처는 저장하지 않는다.
CREATE TABLE IF NOT EXISTS sessions (
  id            TEXT PRIMARY KEY,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL,
  completed_at  INTEGER,
  last_step     TEXT,
  utm_source    TEXT,
  utm_medium    TEXT,
  utm_campaign  TEXT,
  referrer      TEXT,
  device        TEXT,
  browser       TEXT,
  in_app        TEXT,
  demo          INTEGER DEFAULT 0,
  consents      TEXT,      -- JSON
  total         INTEGER,   -- 내부 점수 0~100 (화면 비노출)
  level         INTEGER,   -- 1~5
  areas         TEXT,      -- JSON {A:'strong',...}
  best          TEXT,      -- JSON 문항별 최고 기록
  duration_ms   INTEGER,
  class_clicked INTEGER DEFAULT 0,
  age_band      TEXT,      -- 선택 설문 ①
  purpose       TEXT       -- 선택 설문 ②
);

CREATE TABLE IF NOT EXISTS attempts (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id        TEXT NOT NULL,
  question          INTEGER NOT NULL,
  try_no            INTEGER,          -- 정상 시도 번호 (기술 실패는 NULL)
  technical_failure INTEGER DEFAULT 0,
  skipped           INTEGER DEFAULT 0,
  reason            TEXT,
  score             REAL,             -- 문항 점수 0~10
  status            TEXT,             -- good / near / off
  heard             TEXT,             -- 화면에 보여준 '들린 대로'
  slots             TEXT,             -- JSON 칸별 판정·정확도·들린 소리
  duration_ms       INTEGER,
  azure_status      TEXT,
  at                INTEGER
);
CREATE INDEX IF NOT EXISTS idx_attempts_session ON attempts(session_id);
CREATE INDEX IF NOT EXISTS idx_attempts_question ON attempts(question);

-- 단계별 이탈 분석용 기록
CREATE TABLE IF NOT EXISTS steps (
  session_id TEXT NOT NULL,
  step       TEXT NOT NULL,
  at         INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_steps_session ON steps(session_id);

-- 검증 모드(?calib) 시도 기록: 채점 기준 조정용. 음성은 저장하지 않고 Azure 분석 숫자(JSON)만.
-- round 1 = 평소대로 읽기, round 2 = 화면이 시킨 대로 일부러 틀리게 읽기
CREATE TABLE IF NOT EXISTS calib_attempts (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id  TEXT NOT NULL,
  nick        TEXT,
  round       INTEGER,
  question    INTEGER,
  try_no      INTEGER,
  tech        INTEGER DEFAULT 0,
  reason      TEXT,
  heard       TEXT,
  status      TEXT,
  device      TEXT,
  azure       TEXT,     -- Azure 발음 평가 JSON 전체
  at          INTEGER,
  grp         TEXT      -- 참여 그룹: native(?native 원어민 링크) / NULL·kor(?calib 한국인)
);
CREATE INDEX IF NOT EXISTS idx_calib_session ON calib_attempts(session_id)
