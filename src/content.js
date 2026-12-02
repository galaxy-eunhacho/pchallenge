// 화면에 나오는 모든 문구·문항·채점 기준을 한곳에 모은 파일.
// 문구를 바꾸고 싶으면 이 파일만 고치면 된다.

// ── 문항 ─────────────────────────────────────────────
// slots: 채점하는 '핵심 소리 칸'.
//   word   : 문장에서 몇 번째 단어인지 (0부터)
//   target : 목표 소리 (Azure SAPI 기호, scoring.js의 normalize로 IPA도 허용)
//   at     : 'first' | 'last' — 단어 안에서 목표 소리가 처음/마지막으로 나오는 위치
//   hl     : 화면에서 밑줄을 그을 글자 (이번에 확인하는 소리). at:'last'면 뒤에서 찾는다
//   confusions : { 혼동 소리: 화면에 보여줄 '들린 형태' }
//   fallback   : 혼동 소리를 특정할 수 없을 때 보여줄 대표 오류 형태 (null이면 원래 단어 + 설명만)
//   cause  : 다르게 들렸을 때 단어 아래에 보여줄 한 줄 이유
//   tip    : 1분 연습 종류 (아래 TIPS)
export const QUESTIONS = [
  {
    id: 1, area: 'C', guide: '두 단어를 차례대로 읽어 주세요.',
    words: ['Sip', 'Zip'], sep: ' · ',
    slots: [
      { word: 0, target: 's', hl: 'S', confusions: { sh: 'Ship', z: 'Zip' }, fallback: 'Ship', tip: 'zj', cause: 'S가 \'쉬\'나 Z처럼 들렸어요' },
      { word: 1, target: 'z', hl: 'Z', confusions: { jh: 'Jip', s: 'Sip', ch: 'Chip' }, fallback: 'Jip', tip: 'zj', cause: 'Z에서 목 울림이 없거나 혀가 붙었어요' },
    ],
  },
  {
    id: 2, area: 'B', guide: '두 단어를 차례대로 읽어 주세요.',
    words: ['Seat', 'Sheet'], sep: ' · ',
    slots: [
      { word: 0, target: 's', hl: 'S', confusions: { sh: 'Sheet' }, fallback: 'Sheet', tip: 'ssh', cause: 'S가 \'쉬\'처럼 바뀌었어요' },
      { word: 1, target: 'sh', hl: 'Sh', confusions: { s: 'Seat' }, fallback: 'Seat', tip: 'ssh', cause: 'SH가 \'스\'처럼 납작해졌어요' },
    ],
  },
  {
    id: 3, area: 'A', guide: '두 단어를 차례대로 읽어 주세요.',
    words: ['Light', 'Right'], sep: ' · ',
    slots: [
      { word: 0, target: 'l', hl: 'L', confusions: { r: 'Right' }, fallback: 'Right', tip: 'lr', cause: 'L에서 혀끝이 잇몸에 닿지 않았어요' },
      { word: 1, target: 'r', hl: 'R', confusions: { l: 'Light' }, fallback: 'Light', tip: 'lr', cause: 'R에서 혀끝이 입천장에 닿았어요' },
    ],
  },
  {
    id: 4, area: 'D', guide: '두 단어를 차례대로 읽어 주세요.',
    words: ['Vest', 'Best'], sep: ' · ',
    slots: [
      { word: 0, target: 'v', hl: 'V', confusions: { b: 'Best', p: 'Pest' }, fallback: 'Best', tip: 'vb', cause: 'V에서 윗니가 아랫입술에 닿지 않았어요' },
      { word: 1, target: 'b', hl: 'B', confusions: { v: 'Vest' }, fallback: 'Vest', tip: 'vb', cause: 'B에서 두 입술이 붙지 않았어요' },
    ],
  },
  {
    id: 5, area: 'D', guide: '두 단어를 차례대로 읽어 주세요.',
    words: ['Ear', 'Year'], sep: ' · ',
    slots: [
      { word: 0, target: 'ihr', hl: 'Ear', confusions: { y: 'Year', l: 'Eel' }, fallback: null, tip: 'y', cause: '끝소리 R이 또렷하지 않았어요' },
      { word: 1, target: 'y', hl: 'Y', confusions: { ih: 'Ear', iy: 'Ear' }, fallback: 'Ear', tip: 'y', cause: 'Y의 \'이\' 미끄러짐이 약했어요' },
    ],
  },
  {
    id: 6, area: 'A', guide: '두 단어를 차례대로 읽어 주세요.',
    words: ['Appeal', 'Appear'], sep: ' · ',
    slots: [
      { word: 0, target: 'l', at: 'last', hl: 'l', confusions: { r: 'Appear', er: 'Appear' }, fallback: 'Appear', tip: 'lr', cause: '끝소리 L에서 혀끝이 닿지 않았어요' },
      { word: 1, target: 'ihr', at: 'last', hl: 'r', confusions: { l: 'Appeal' }, fallback: 'Appeal', tip: 'lr', cause: '끝소리 R에서 혀끝이 닿았어요' },
    ],
  },
  {
    id: 7, area: 'C', guide: '두 단어를 차례대로 읽어 주세요.',
    words: ['Pressure', 'Measure'], sep: ' · ',
    slots: [
      { word: 0, target: 'sh', hl: 'ss', confusions: { zh: 'Prezhure', s: 'Presser' }, fallback: 'Presser', tip: 'zh', cause: '가운데 소리가 \'쉬\'로 나지 않았어요' },
      { word: 1, target: 'zh', hl: 's', confusions: { jh: 'Mejer', sh: 'Mesher', z: 'Mezer' }, fallback: 'Mejer', tip: 'zh', cause: '가운데 소리가 떨림 없는 \'ㅈ\'로 났어요' },
    ],
  },
  {
    id: 8, area: 'B', guide: '문장을 자연스럽게 읽어 주세요.',
    words: ['She', 'sees', 'cheese.'], sep: ' ',
    slots: [
      // accept: 정답으로 같이 인정하는 소리. 문장 첫 She의 SH는 원어민도 'ch'(tʃ)처럼 들리는 일이 많음
      //   (실제 원어민 Ramona tʃ100·ʃ93, ElevenLabs 2명, 한국인 바르게 읽은 4건). 한국인 She 오류는 s(See)라 영향 없음 (2026-11-18)
      { word: 0, target: 'sh', accept: ['ch'], hl: 'Sh', confusions: { s: 'See' }, fallback: 'See', tip: 'ssh', cause: 'SH가 \'스\'처럼 납작해졌어요' },
      { word: 1, target: 's', hl: 's', confusions: { sh: 'shees' }, fallback: 'shees', tip: 'ssh', cause: 'S가 \'쉬\'처럼 바뀌었어요' },
      { word: 2, target: 'ch', hl: 'ch', confusions: { sh: 'sheese.', jh: 'jeese.' }, fallback: 'sheese.', tip: 'ssh', cause: 'CH가 다른 소리로 들렸어요' },
      { word: 2, target: 'z', at: 'last', hl: 's', confusions: { s: 'cheece.' }, fallback: 'cheece.', tip: 'zj', cause: '끝소리 Z에서 목 울림이 꺼졌어요' },
    ],
  },
  {
    id: 9, area: 'C', guide: '세 단어를 차례대로 읽어 주세요.',
    words: ['Cousin,', 'casual,', 'magic'], sep: ' ',
    slots: [
      { word: 0, target: 'z', hl: 's', confusions: { jh: 'Cujin,', s: 'Cusin,' }, fallback: 'Cujin,', tip: 'zj', cause: 'Z가 \'ㅈ\'로 바뀌었어요' },
      { word: 1, target: 'zh', hl: 's', confusions: { jh: 'cajual,', sh: 'cashual,' }, fallback: 'cajual,', tip: 'zh', cause: '가운데 소리가 떨림 없는 \'ㅈ\'로 났어요' },
      { word: 2, target: 'jh', hl: 'g', confusions: { zh: 'mazhic', z: 'mazic' }, fallback: 'mazic', tip: 'j', cause: 'g가 혀를 꽉 붙이지 않은 약한 \'즈\'로 나서 Z처럼 들렸어요' },
    ],
  },
  {
    id: 10, area: 'A', guide: '두 단어를 차례대로 읽어 주세요.',
    words: ['Walk', 'Work'], sep: ' · ',
    slots: [
      { word: 0, target: 'ao', hl: 'al', confusions: { er: 'Work' }, fallback: 'Work', tip: 'er', cause: '입을 크게 벌리지 않아 혀가 말렸어요' },
      { word: 1, target: 'er', hl: 'or', confusions: { ao: 'Walk', aa: 'Walk', ow: 'Woke' }, fallback: 'Walk', tip: 'er', cause: '혀를 말아 올리지 않았어요' },
    ],
  },
];

// 반환 형태: 표시용 원문 ("Sip · Zip", "She sees cheese.")
export const questionText = (q) => q.words.join(q.sep);
// Azure에 보낼 기준 문장 (구두점 제거, 공백 구분)
export const referenceText = (q) => q.words.map((w) => w.replace(/[^A-Za-z']/g, '')).join(' ');

// ── 근육 영역 ─────────────────────────────────────────
export const AREAS = {
  A: { name: '혀끝 근육', sounds: 'L·R 소리', why: '혀끝을 띄우고 말아 올리는 힘이 아직 약해요.' },
  B: { name: '혀 모양 근육', sounds: 'S·SH 소리', why: '혀 모양을 바꿔 S와 SH를 나누는 힘이 아직 약해요.' },
  C: { name: '목 울림 근육', sounds: 'Z·J 소리', why: '목의 떨림을 켜고 끄는 힘이 아직 약해요.' },
  D: { name: '입 모양 근육', sounds: 'V·Y 소리', why: '윗니로 입술을 물거나, 혀를 미끄러뜨리는 힘이 아직 약해요.' },
};

// ── 1분 연습 (틀린 소리 짝별) ──────────────────────────
// steps: ① 자세 → ② 소리만 → ③ 단어로. {word}는 내가 틀린 단어로 바뀐다.
// 한글로 영어 소리를 흉내 내면 오히려 한국어 소리가 나기 쉬워서, 입·혀 위치를 먼저 설명한다.
export const TIPS = {
  zj: {
    title: 'Z 소리: 목을 울리는 \'즈\'', word: 'Zip',
    steps: [
      '손가락을 목에 가볍게 대고, 혀끝은 윗니 뒤 잇몸 가까이에 두되 닿지 않게 해요.',
      '\'스—\' 하고 바람을 내다가, 혀는 그대로 둔 채 목만 울려 \'즈—\'로 바꿔요. 손끝이 떨리면 Z예요. 5번 번갈아 해요.',
      '{word}를 5번 읽어요. 혀를 입천장에 붙이면 \'ㅈ\'가 되니, 떨리는 \'즈—\'로 바로 시작해요.',
    ],
  },
  zh: {
    title: 'Measure의 S: 떨리는 \'쉬\'', word: 'Measure',
    steps: [
      '입술을 뽀뽀하듯 살짝 앞으로 내밀고 \'쉬—\' 하고 바람을 내요.',
      '입 모양은 그대로 두고 목만 울려요. 떨리는 \'쉬—\'가 이 소리예요. 혀는 어디에도 닿지 않아요. 3초씩 5번.',
      '{word}를 천천히 5번. 가운데 소리를 떨리는 \'쉬—\'로 길게 늘였다가 점점 빠르게 읽어요.',
    ],
  },
  ssh: {
    title: 'S와 SH: 웃는 입과 내민 입', word: 'Seat',
    steps: [
      '입꼬리를 옆으로 살짝 당기고, 혀끝은 아랫니 뒤에 둬요. \'스—\' 하고 바람 소리만 3초. 이게 S예요.',
      '이번엔 입술을 동그랗게 앞으로 내밀고 \'쉬—\' 3초. 이게 SH예요. 두 소리를 5번 번갈아 내요.',
      '{word}를 5번 읽어요. S에선 웃는 입, SH에선 내민 입을 지켜요.',
    ],
  },
  lr: {
    title: 'L과 R: 혀끝이 닿느냐, 떠 있느냐', word: 'Right',
    steps: [
      'L: 혀끝을 윗니 뒤 잇몸에 꾹 붙이고 \'을—\' 하고 3초 소리 내요.',
      'R: 입술을 조금 둥글게 모으고, 혀끝을 살짝 뒤로 당겨 어디에도 닿지 않게 띄운 채 3초 소리 내요. L과 R을 5번 번갈아 해요.',
      '{word}를 5번 읽어요. L에선 혀끝이 닿고, R에선 떠 있는지 확인해요.',
    ],
  },
  er: {
    title: 'Walk와 Work: 입을 벌리느냐, 혀를 마느냐', word: 'Work',
    steps: [
      'Walk: 턱을 아래로 크게 내리고 \'워—\'에서 입을 활짝 벌려요. 혀는 바닥에 편하게 둬요.',
      'Work: 입은 작게, 혀 가운데를 뒤로 당겨 동그랗게 말아 올린 채 소리 내요. 혀가 말리면 소리가 둥글게 울려요. 두 단어를 5번 번갈아 해요.',
      '{word}를 5번 읽어요. 입 모양과 혀 위치가 단어마다 바뀌는지 느껴 봐요.',
    ],
  },
  vb: {
    title: 'V와 B: 이로 물기, 입술 붙이기', word: 'Vest',
    steps: [
      '윗니를 아랫입술 안쪽에 가볍게 얹어요. 두 입술은 서로 닿지 않아요.',
      '그 상태로 바람을 내보내며 목을 울려요. 입술이 간질간질 떨리면 V예요. B는 두 입술을 붙였다 떼며 내요. 5번 번갈아 해요.',
      '{word}를 5번 읽어요. V는 이로 입술을 물고, B는 두 입술을 붙여요.',
    ],
  },
  j: {
    title: 'J 소리: 혀를 붙였다 떼는 \'쥐\'', word: 'magic',
    steps: [
      '입술을 살짝 앞으로 내밀고, 혀 앞부분을 윗니 뒤 잇몸 바로 뒤 입천장에 꾹 붙여요.',
      '붙인 혀를 확 떼면서 목을 울려 \'쥐\'라고 소리 내요. 혀가 닿지 않고 \'즈\'처럼 새어 나오면 Z가 돼요. 5번 반복해요.',
      '{word}를 5번 읽어요. \'쥐\' 소리 자리에서 혀가 입천장에 꼭 붙었다 떨어지는지 느껴 봐요.',
    ],
  },
  y: {
    title: 'Ear와 Year: \'이\'에서 미끄러지기', word: 'Year',
    steps: [
      '\'이\' 입 모양을 만들고, 혀 가운데를 입천장 쪽으로 바짝 올려요.',
      '그 자리에서 다음 소리로 재빨리 미끄러지듯 넘어가요. 이 미끄러짐이 Y예요. Year엔 있고 Ear엔 없어요.',
      '{word}를 5번 읽어요. Ear와 Year를 번갈아 읽으며 차이를 느껴 봐요.',
    ],
  },
};

// ── 레벨 ─────────────────────────────────────────────
export const LEVELS = {
  5: { ko: '원어민급 코어', en: 'Core Master', line: '영어 소리 근육이 탄탄해요. 원어민도 헷갈림 없이 알아들을 수 있어요.' },
  4: { ko: '탄탄한 코어', en: 'Strong Core', line: '대부분의 소리를 정확하게 구별해요. 남은 한두 개 근육만 다듬으면 돼요.' },
  3: { ko: '자라는 코어', en: 'Building Core', line: '기본 근육은 잘 움직여요. 몇 가지 소리에 한국어 습관이 남아 있어요.' },
  2: { ko: '깨어나는 코어', en: 'Waking Core', line: '영어 소리 근육이 깨어나기 시작했어요. 아직은 비슷한 소리가 자주 섞여요.' },
  1: { ko: '잠든 코어', en: 'Sleeping Core', line: '아직 한국어 근육으로 영어를 말하고 있어요. 근육을 깨우면 변화가 가장 빨리 느껴지는 단계예요.' },
};

export const QUESTION_STATUS = { good: '정확해요', near: '거의 맞았어요', off: '다르게 들렸어요' };
export const MARK_ICON = { good: '✓', near: '△', off: '✕' };
export const AREA_STATUS = { strong: '튼튼해요', almost: '조금만 더', train: '훈련이 필요해요' };

// ── 선택 설문 (결과 화면 맨 아래) ───────────────────────
export const SURVEY = {
  lead: '더 좋은 발음 수업을 만드는 데 도움이 돼요. (선택)',
  questions: [
    { key: 'age_band', title: '나이대를 알려주세요', options: ['10대', '20대', '30대', '40대', '50대 이상'] },
    { key: 'purpose', title: '영어를 주로 어디에 쓰고 싶으세요?', options: ['업무·회의', '여행', '시험·면접', '유학·이민', '취미·자기계발'] },
  ],
  thanks: '알려주셔서 고마워요!',
};

// ── 동의 ─────────────────────────────────────────────
export const CONSENTS = [
  { key: 'voice', label: '[필수] 음성 분석에 동의해요',
    detail: '내 목소리는 발음 분석을 위해 Microsoft Azure 음성 서비스로 전송돼요. 분석에만 쓰이고, 녹음 파일은 저장하지 않아요.' },
  { key: 'stats', label: '[필수] 진단 결과의 익명 통계 활용에 동의해요',
    detail: '이름·연락처 없이, 어떤 소리를 어떻게 발음했는지와 레벨 결과만 익명으로 모아 발음 수업 개발과 소개 자료에 활용해요. 데이터는 Cloudflare에 보관돼요.' },
  { key: 'age14', label: '[필수] 만 14세 이상이에요',
    detail: '만 14세 미만은 보호자 동의가 필요해서 이 테스트에 참여할 수 없어요.' },
];

export const CLASS_URL = ''; // 발음 수업 안내 페이지 (추후 연결)
export const CLASS_PENDING = '수업 안내 페이지를 준비하고 있어요. 관심 가져 주셔서 고마워요!';

// ── 검증 모드 2회차: 일부러 틀리게 읽기 (채점이 오류를 잡는지 확인) ──
// say: 화면에 보여줄 안내, read: 실제로 읽을 형태, expect: 단어별로 '다르게 들림'이 나와야 하는지
export const CALIB_WRONG = {
  1: { say: 'Zip을 한국어 \'집\'처럼 읽어 주세요.', read: 'Sip · 집', expect: ['good', 'off'] },
  2: { say: 'Seat를 \'쉬트\'처럼 읽어 주세요. (둘 다 Sheet처럼)', read: '쉬트 · Sheet', expect: ['off', 'good'] },
  3: { say: 'Right를 혀끝을 붙여 Light처럼 읽어 주세요.', read: 'Light · Light', expect: ['good', 'off'] },
  4: { say: 'Vest를 한국어 \'베스트\'처럼 읽어 주세요.', read: '베스트 · Best', expect: ['off', 'good'] },
  5: { say: 'Year를 \'이어\'처럼 Ear와 똑같이 읽어 주세요.', read: 'Ear · 이어', expect: ['good', 'off'] },
  6: { say: 'Appear를 Appeal처럼 \'어필\'로 읽어 주세요.', read: 'Appeal · 어필', expect: ['good', 'off'] },
  7: { say: 'Measure를 한국어 \'메저\'처럼 읽어 주세요.', read: 'Pressure · 메저', expect: ['good', 'off'] },
  8: { say: 'sees를 \'쉬즈\'처럼 읽어 주세요.', read: 'She 쉬즈 cheese.', expect: ['good', 'off', 'good'] },
  9: { say: 'Cousin을 한국어 \'커진\'처럼 읽어 주세요.', read: '커진, casual, magic', expect: ['off', 'good', 'good'] },
  10: { say: 'Walk를 Park로 바꿔 읽어 주세요. (단어를 바꿔 읽었을 때 확인)', read: 'Park · Work', expect: ['off', 'good'] },
};
