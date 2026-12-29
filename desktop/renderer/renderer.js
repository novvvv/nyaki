// 냐키 화면 — main.js가 보내는 상태에 맞춰 표정 · 말풍선 · 채팅을 바꾼다.
// 캐릭터를 누르면 채팅 창이 열리고, 한 번 더 누르면 닫힌다. 채팅에서 "화면 읽기"(또는 ⌘⇧2)로
// 고른 화면은 오른쪽에 사진으로, 냐키는 왼쪽에서 읽은 글자 · 번역을 답으로 보내 준다.
// 번역 아래 파파고 · DeepL · 구글 아이콘은 원문을 넣은 채로 그 사이트를 연다.
// 읽은 것은 이 맥에만 남는다. 냐키 답의 "단어장에 추가"를 누르면 채팅을 덮는 폼이 열린다 — 웹 단어
// 추가 폼과 같은 칸(단어장 · 단어 · 의미 · 발음 · 설명 · 예문 · 예문 뜻 · 사진 · 태그 · 북마크)이고,
// 원문은 단어, 번역은 의미에 미리 채운다. 넣으면 냐키 단어장(nyaki.kr)에 단어가 생긴다(main.js · vocab.js).
// 로그인하면 아래 입력칸에서 냐키 AI에게 일본어를 물을 수 있다(main.js · ai.js → 서버 /v1/ai/chat). 질문 한 번에
// 티켓 한 장(무료도 출석 · 오늘 할 일로 받는다) — 머리말에 남은 장수, 마우스를 올리면 받는 법. 읽은 줄의 "물어보기"를 누르면 그 원문 · 번역을 질문에
// 붙여 보낸다. AI 문답은 이 실행 동안만 보인다(이 맥에도 서버에도 남기지 않는다).
// 끌면 옮기기. 투명한 자리는 클릭이 뒤 창으로 통과한다.
// 캐릭터는 냥키(사람 그림, 키 nyaki) 또는 냐키(하얀 고양이, 키 cat, 코드로 그림) — 냐키는 냥체로 말한다. 냐키는
// 아무것도 안 띄우고 가만히 두면 웅크렸다가 잠들고, 마우스를 올리면 일어선다.

const bubble = document.getElementById("bubble");
const bubbleBody = document.getElementById("bubble-body");
const bubbleActions = document.getElementById("bubble-actions");
const chat = document.getElementById("chat");
const chatList = document.getElementById("chat-list");
const chatNotice = document.getElementById("chat-notice");
const chatName = document.getElementById("chat-name");
const chatPlan = document.getElementById("chat-plan");
const chatLocked = document.getElementById("chat-locked");
const composer = document.getElementById("composer");
const composerLock = document.getElementById("composer-lock");
const composerContext = document.getElementById("composer-context");
const chatInput = document.getElementById("chat-input");
const chatSend = document.getElementById("chat-send");
const settingsSheet = document.getElementById("settings-sheet");
const saveSheet = document.getElementById("save-sheet");
const reviewSheet = document.getElementById("review-sheet");
const statsSheet = document.getElementById("stats-sheet");
const booksSheet = document.getElementById("books-sheet");
const figure = document.getElementById("nyaki");
const cat = document.getElementById("cat");

/** 표정 — 기다릴 때 normal, 읽는 동안 fighting, 다 읽으면 happy, 안 되면 angry. */
const MOODS = {
  normal: "../assets/nyaki/normal.webp",
  fighting: "../assets/nyaki/fighting.webp",
  happy: "../assets/nyaki/happy.webp",
  angry: "../assets/nyaki/angry.webp",
};

/** 처음 안내 · 로그인 소식 말풍선이 저절로 닫히기까지 */
const HINT_MS = 7000;

// ── 말 ──────────────────────────────────────────────────
// 냥키(사람, 키 "nyaki")는 "~요", 냐키(하얀 고양이, 키 "cat")는 냥체 — 한다체 끝에 냥을 붙인다
// (읽어 주겠다냥 · 골라 달라냥). 머리말 · 안내 · 폼의 도움말과 오류까지 화면에 보이는 문장은
// 모두 캐릭터가 하는 말로(버튼 · 칸 이름만 그대로). main.js가 주는 말은 main.js speak가 맞춘다.

const LINES = {
  nyaki: {
    hint: (key) => `저를 누르면 채팅이 열려요.\n${key}를 누르면 바로 화면 글자를 읽어 드릴게요.`,
    hello: "안녕하세요, 냥키예요.",
    greetingTitle: "무엇을 읽어 드릴까요?",
    greeting: "읽고 싶은 곳을 골라 주시면\n글자를 읽고 한국어로 옮겨 드릴게요.",
    chatLocked: "지금은 냥키가 대답할 수 없어요",
    chatLoggedOut: "웹 냐키 계정으로 로그인하면 물어볼 수 있어요",
    askPlaceholder: "일본어 단어나 문장을 물어보세요",
    askAboutPlaceholder: "이 글에서 궁금한 걸 물어보세요",
    noTickets: "티켓을 다 썼어요 · 출석하면 다시 받아요",
    answering: "답을 쓰는 중이에요",
    askOffline: "물어보지 못했어요. 티켓은 그대로예요.",
    clearArmed: "한 번 더 누르면 기록을 다 지울게요",
    accountLoading: "계정을 확인하는 중이에요…",
    accountIn: "웹 냐키 계정으로 로그인돼 있어요. 단어장에 넣은 단어는 이 계정에 들어가요.",
    accountWaiting: "브라우저에서 로그인을 마쳐 주세요.",
    accountOut: "로그인하면 고른 글자를 nyaki.kr 단어장에 바로 넣을 수 있어요.",
    historyHere: "채팅 기록은 이 맥에만 남아요. 최근 100줄까지예요.",
    historyAccount: "채팅 기록은 냐키 계정에 남아서 휴대폰(nyaki.kr/app)에서도 보여요. 최근 200줄까지예요.",
    askNotSaved: "답은 기록에 남기지 못했어요.",
    prefPhotoHelp: "켜 두면 고른 화면이 카드 사진 칸에 먼저 들어가 있어요.",
    prefExampleHelp: (on) =>
      on ? "읽은 글자는 예문, 번역은 예문 뜻에 넣어 드려요. 단어 · 의미는 직접 써 주세요." : "읽은 글자는 단어, 번역은 의미에 넣어 드려요.",
    skinHelp: (skin) =>
      skin === "nyaki" ? "흰 말풍선에 회색 채팅이에요." : "nyaki.kr 미니멀처럼 종이색 바탕에 먹색 글씨예요.",
    themeHelp: "시스템은 맥의 라이트 · 다크 설정을 따라가요.",
    emphasisHelp: "AI로 채울 때 예문에서 그 단어를 칠해 둬요. 활용된 꼴(食べた)도 찾아요.",
    burstHelp: "티켓을 쓸 때는 찢어지고, 받을 때는 가운데에서 날아와요. 끄면 남은 장수만 바뀌어요.",
    explainHelp: "캡처해서 읽으면 냐키가 바로 뜻과 중요한 단어 · 표현을 설명해 줘요. 한 번에 티켓 1장을 써요.",
    loginHelp: "맥에 로그인하면 냐키가 저절로 켜져요.",
    historyError: (message) => `기록을 불러오지 못했어요.\n${message}`,
    deleteError: "지우지 못했어요. 잠시 뒤에 다시 해 주세요.",
    clearError: "기록을 지우지 못했어요. 잠시 뒤에 다시 해 주세요.",
    photoIncluded: "사진도 붙였어요",
    formLoading: "단어장을 불러오는 중이에요…",
    formLogin: "단어장에 넣으려면 웹 냐키 계정으로 로그인해 주세요.",
    formError: (message) => `단어장을 불러오지 못했어요.\n${message}`,
    formNoBooks: "단어장이 아직 없어요.\nnyaki.kr에서 먼저 만들어 주세요.",
    photoHelp: "카드 앞면과 뒷면에 같이 보여 드려요. JPG · PNG · WebP, 10MB까지예요.",
    photoOff: "지금은 사진을 넣을 수 없어요.",
    photoFull: (limit) => `무료로 넣을 수 있는 사진 ${limit}장을 다 썼어요`,
    photoFullHelp: "Pro에서는 사진을 무제한으로 넣을 수 있어요. 다른 카드의 사진을 빼도 자리가 생겨요.",
    photoOpenError: "사진을 열지 못했어요.",
    captureError: "화면을 찍지 못했어요.",
    needBook: "단어장을 골라 주세요",
    needTerm: "단어를 써 주세요",
    needMeaning: "의미를 써 주세요",
    tooLong: (limit) => `${limit}자까지 넣을 수 있어요`,
    tooManyTags: (limit) => `태그는 ${limit}개까지 넣을 수 있어요`,
    tagTooLong: (limit) => `태그 하나는 ${limit}자까지예요`,
    addError: "단어를 넣지 못했어요. 잠시 뒤에 다시 해 주세요.",
    reading: "읽는 중이에요",
    read: "읽어 왔어요.",
    added: (book) => `${book || "단어장"}에 추가했어요.`,
    empty: "글자를 찾지 못했어요.\n글자가 있는 곳을 조금 넓게 골라 주세요.",
    permission: "화면을 볼 수 없어요.\n① 설정 열기 → 목록에서 냐키 켜기\n② 냐키 다시 켜기\n맥은 냐키를 다시 켜야 허락을 알아채요.",
    permissionDev: "(개발 중에는 냐키를 실행한 터미널 앱을 허용)",
    error: (message) => `읽다가 문제가 생겼어요.\n${message}`,
    translating: "번역하는 중이에요…",
    needsDownload: (source) =>
      `번역하려면 언어 데이터를 받아야 해요.\n시스템 설정 → 일반 → 언어 및 지역 →\n번역 언어에서 ${source} · 한국어를 받아 주세요.`,
    unsupported: "이 언어는 번역할 수 없어요.",
    unknownLanguage: "어떤 언어인지 알 수 없어요.",
    timeout: "번역이 너무 오래 걸려서 멈췄어요.",
    translateError: "번역하다가 문제가 생겼어요.",
    copied: "복사했어요",
    loginWaiting: "브라우저에서 로그인을 마쳐 주세요.\n웹 냐키에 로그인돼 있으면\n'냐키 앱에서 계속하기'만 누르면 돼요.",
    loginDone: (email) => `${email}\n계정으로 로그인했어요.`,
    loginCancelled: "로그인을 취소했어요.",
    loginError: (message) => `로그인하지 못했어요.\n${message}`,
    loggedOut: "로그아웃했어요.",
    reviewDue: (total) => `복습할 단어가 ${total}개 있어요.\n지금 해 볼까요?`,
    reviewLoading: "카드를 불러오고 있어요…",
    reviewLogin: "웹 냐키 계정으로 로그인하면\n여기서 복습할 수 있어요.",
    reviewEmpty: "지금 복습할 단어가 없어요.\n다음에 알려 드릴게요.",
    reviewFailed: "카드를 불러오지 못했어요. 잠시 뒤 다시 해 주세요.",
    reviewNoBooks: "고른 단어장이 없어요.\n위에서 복습할 단어장을 골라 주세요.",
    booksLoading: "단어장을 불러오고 있어요…",
    booksEmpty: "단어장이 아직 없어요.",
    booksLogin: "웹 냐키 계정으로 로그인하면\n여기서 단어장을 볼 수 있어요.",
    booksFailed: "단어장을 불러오지 못했어요. 잠시 뒤 다시 해 주세요.",
    booksTitleEmpty: "이름을 적어 주세요.",
    booksEditFailed: "바꾸지 못했어요. 잠시 뒤 다시 해 주세요.",
    booksDeleteBook: (title, count) => `‘${title}’ 단어장을 지울까요? 안의 단어 ${count}개도 함께 지워져요.`,
    booksDeleteFolder: (title, count) =>
      count > 0 ? `‘${title}’ 폴더를 지울까요? 안의 단어장 ${count}개와 단어도 모두 지워져요.` : `‘${title}’ 폴더를 지울까요?`,
    booksMoveHelp: "옮길 곳을 골라 주세요.",
    wordsLoading: "단어를 불러오고 있어요…",
    wordsEmpty: "아직 단어가 없어요. 단어 추가로 넣어 주세요.",
    wordsNone: "찾는 단어가 없어요.",
    wordsFailed: "단어를 불러오지 못했어요. 잠시 뒤 다시 해 주세요.",
    pickerDone: "다 골랐어요",
    reviewDoneTitle: "다 봤어요!",
    reviewRemindHelp: "복습할 단어가 있으면 정한 때에 알려 드려요. 웹 테스트와 같은 단어예요.",
    reviewTimesHelp: "매일 그 시각에 복습할 단어가 있으면 알려 드려요. 4개까지 넣을 수 있어요.",
    reviewModeEveryHelp: "정한 간격마다 복습할 단어가 있으면 알려 드려요.",
    reviewEveryHelp: "분 단위로 적어요(5분~1440분).",
    reviewAlertHelp: "맥 알림은 냐키를 숨겨 둬도 보여요. 처음에 맥이 알림 허용을 물어요.",
    reviewQuietHelp: "밤 11시부터 아침 8시까지는 알리지 않아요.",
    reviewSizeHelp: "5 · 10 · 20장 중에 고르거나 직접 적어요(200장까지). 다 보면 더 하기로 이어서 볼 수 있어요.",
    reviewShuffleHelp: "오늘 복습할 단어 중에서 무작위로 골라요. 끄면 오래 밀린 순서대로 나와요.",
    reviewPhotoBgHelp: "사진이 있는 카드는 사진을 카드 전체에 깔아요. 끄면 뒤집었을 때 뜻 아래에 작게 보여요.",
    reviewExampleFrontHelp: "카드 앞면에 예문을 같이 보여 줘요. 예문 뜻은 뒤집으면 보여요.",
    reviewWeek: (days) => `이번 주 ${days}일째 공부했어요`,
    statsLoading: "기록을 불러오고 있어요…",
    statsLogin: "웹 냐키 계정으로 로그인하면\n여기서 기록을 볼 수 있어요.",
    statsFailed: "기록을 불러오지 못했어요. 잠시 뒤 다시 해 주세요.",
    ticketsIntro: (attendance, quests) =>
      `출석하면 ${attendance}장, 오늘 할 일을 다 하면 ${quests}장 더 받아요. 티켓 한 장으로 한 번 물어볼 수 있어요.`,
    checkInLine: (reward) => `하루 한 번, 누르면 ${reward}장`,
    checkInFull: "가득 찼어요 · 티켓을 쓰면 다시 받을 수 있어요",
    checkInAgain: (when) => `${when}에 다시 받을 수 있어요`,
    checkInFullDone: "출석했어요 · 티켓이 가득 차서 이번엔 못 받았어요",
    questPetHint: "저를 한 번 눌러 주세요",
    questAddHint: "단어나 빈칸 노트 하나",
    questReviewEmpty: "복습할 카드가 없어요 · 단어를 하나 추가해 주세요",
    questsReward: (reward) => `오늘 할 일을 다 해서 티켓 ${reward}장을 받았어요!`,
    statsAllDone: "오늘 복습은 다 했어요!",
    statsNothingDue: "지금 복습할 단어가 없어요.",
    statsStreak: (days) => `${days}일 연속`,
    statsNoStreak: "오늘 시작해 볼까요?",
    statsEmpty: "아직 기록이 없어요.",
    statsStale: (ago) => `새로 못 받아 왔어요 · ${ago} 기록`,
  },
  cat: {
    hint: (key) => `나를 누르면 채팅이 열린다냥.\n${key}를 누르면 바로 화면 글자를 읽어 주겠다냥.`,
    hello: "안녕, 냐키다냥.",
    greetingTitle: "뭘 읽어 줄까냥?",
    greeting: "읽고 싶은 곳을 골라 주면\n글자를 읽고 한국어로 옮겨 주겠다냥.",
    chatLocked: "지금은 냐키가 대답할 수 없다냥",
    chatLoggedOut: "웹 냐키 계정으로 로그인하면 물어볼 수 있다냥",
    askPlaceholder: "일본어 단어나 문장을 물어봐 달라냥",
    askAboutPlaceholder: "이 글에서 궁금한 걸 물어봐 달라냥",
    noTickets: "티켓을 다 썼다냥 · 출석하면 다시 받는다냥",
    answering: "답을 쓰는 중이다냥",
    askOffline: "물어보지 못했다냥. 티켓은 그대로다냥.",
    clearArmed: "한 번 더 누르면 기록을 다 지운다냥",
    accountLoading: "계정을 확인하는 중이다냥…",
    accountIn: "웹 냐키 계정으로 로그인돼 있다냥. 단어장에 넣은 단어는 이 계정에 들어간다냥.",
    accountWaiting: "브라우저에서 로그인을 마쳐 달라냥.",
    accountOut: "로그인하면 고른 글자를 nyaki.kr 단어장에 바로 넣을 수 있다냥.",
    historyHere: "채팅 기록은 이 맥에만 남는다냥. 최근 100줄까지다냥.",
    historyAccount: "채팅 기록은 냐키 계정에 남는다냥. 휴대폰(nyaki.kr/app)에서도 보인다냥. 최근 200줄까지다냥.",
    askNotSaved: "답은 기록에 못 남겼다냥.",
    prefPhotoHelp: "켜 두면 고른 화면이 카드 사진 칸에 먼저 들어가 있다냥.",
    prefExampleHelp: (on) =>
      on ? "읽은 글자는 예문, 번역은 예문 뜻에 넣어 주겠다냥. 단어 · 의미는 직접 써 달라냥." : "읽은 글자는 단어, 번역은 의미에 넣어 주겠다냥.",
    skinHelp: (skin) =>
      skin === "nyaki" ? "흰 말풍선에 회색 채팅이다냥." : "nyaki.kr 미니멀처럼 종이색 바탕에 먹색 글씨다냥.",
    themeHelp: "시스템은 맥의 라이트 · 다크 설정을 따라간다냥.",
    emphasisHelp: "AI로 채울 때 예문에서 그 단어를 칠해 두겠다냥. 활용된 꼴(食べた)도 찾는다냥.",
    burstHelp: "티켓을 쓸 때는 찢고, 받을 때는 가운데에서 날려 보내겠다냥. 끄면 남은 장수만 바뀐다냥.",
    explainHelp: "캡처해서 읽으면 바로 뜻과 중요한 단어 · 표현을 설명해 주겠다냥. 한 번에 티켓 1장이다냥.",
    loginHelp: "맥에 로그인하면 냐키도 저절로 켜지겠다냥.",
    historyError: (message) => `기록을 못 불러왔다냥.\n${message}`,
    deleteError: "못 지웠다냥. 조금 있다가 다시 해 달라냥.",
    clearError: "기록을 못 지웠다냥. 조금 있다가 다시 해 달라냥.",
    photoIncluded: "사진도 붙였다냥",
    formLoading: "단어장을 불러오는 중이다냥…",
    formLogin: "단어장에 넣으려면 웹 냐키 계정으로 로그인해 달라냥.",
    formError: (message) => `단어장을 못 불러왔다냥.\n${message}`,
    formNoBooks: "단어장이 아직 없다냥.\nnyaki.kr에서 먼저 만들어 달라냥.",
    photoHelp: "카드 앞면과 뒷면에 같이 보여 준다냥. JPG · PNG · WebP, 10MB까지다냥.",
    photoOff: "지금은 사진을 못 넣는다냥.",
    photoFull: (limit) => `무료로 넣을 수 있는 사진 ${limit}장을 다 썼다냥`,
    photoFullHelp: "Pro면 사진을 무제한으로 넣을 수 있다. 다른 카드에서 사진을 빼도 자리가 생긴다냥.",
    photoOpenError: "사진을 못 열었다냥.",
    captureError: "화면을 못 찍었다냥.",
    needBook: "단어장을 골라 달라냥",
    needTerm: "단어를 써 달라냥",
    needMeaning: "의미를 써 달라냥",
    tooLong: (limit) => `${limit}자까지만 넣을 수 있다냥`,
    tooManyTags: (limit) => `태그는 ${limit}개까지다냥`,
    tagTooLong: (limit) => `태그 하나는 ${limit}자까지다냥`,
    addError: "단어를 못 넣었다냥. 조금 있다가 다시 해 달라냥.",
    reading: "읽는 중이다냥",
    read: "읽어 왔다냥!",
    added: (book) => `${book || "단어장"}에 저장했다냥!`,
    empty: "글자를 못 찾았다냥.\n글자가 있는 곳을 조금 넓게 골라 달라냥.",
    permission: "화면을 볼 수 없다냥.\n① 설정 열기 → 목록에서 냐키 켜기\n② 냐키 다시 켜기\n맥은 다시 켜야 허락을 알아챈다냥.",
    permissionDev: "(개발 중에는 실행한 터미널 앱을 허용)",
    error: (message) => `읽다가 문제가 생겼다냥.\n${message}`,
    translating: "번역하는 중이다냥…",
    needsDownload: (source) =>
      `번역하려면 언어 데이터를 받아야 한다냥.\n시스템 설정 → 일반 → 언어 및 지역 →\n번역 언어에서 ${source} · 한국어를 받아 달라냥.`,
    unsupported: "이 언어는 번역할 수 없다냥.",
    unknownLanguage: "무슨 언어인지 모르겠다냥.",
    timeout: "번역이 너무 오래 걸려서 그만뒀다냥.",
    translateError: "번역하다 문제가 생겼다냥.",
    copied: "복사했다냥",
    loginWaiting: "브라우저에서 로그인을 마쳐 달라냥.\n웹 냐키에 로그인돼 있으면\n'냐키 앱에서 계속하기'만 누르면 된다냥.",
    loginDone: (email) => `${email}\n계정으로 로그인했다냥.`,
    loginCancelled: "로그인을 취소했다냥.",
    loginError: (message) => `로그인하지 못했다냥.\n${message}`,
    loggedOut: "로그아웃했다냥.",
    reviewDue: (total) => `복습할 단어가 ${total}개 있다냥!\n지금 해 볼까냥?`,
    reviewLoading: "카드를 가져오는 중이다냥…",
    reviewLogin: "웹 냐키 계정으로 로그인하면\n여기서 복습할 수 있다냥.",
    reviewEmpty: "지금 복습할 단어가 없다냥.\n다음에 알려 주겠다냥.",
    reviewFailed: "카드를 못 가져왔다냥. 조금 뒤 다시 해 달라냥.",
    reviewNoBooks: "고른 단어장이 없다냥.\n위에서 복습할 단어장을 골라 달라냥.",
    booksLoading: "단어장을 가져오는 중이다냥…",
    booksEmpty: "단어장이 아직 없다냥.",
    booksLogin: "웹 냐키 계정으로 로그인하면\n여기서 단어장을 볼 수 있다냥.",
    booksFailed: "단어장을 못 가져왔다냥. 조금 뒤 다시 해 달라냥.",
    booksTitleEmpty: "이름을 적어 달라냥.",
    booksEditFailed: "못 바꿨다냥. 조금 뒤 다시 해 달라냥.",
    booksDeleteBook: (title, count) => `‘${title}’ 단어장을 지울까냥? 안의 단어 ${count}개도 같이 지워진다냥.`,
    booksDeleteFolder: (title, count) =>
      count > 0 ? `‘${title}’ 폴더를 지울까냥? 안의 단어장 ${count}개와 단어도 모두 지워진다냥.` : `‘${title}’ 폴더를 지울까냥?`,
    booksMoveHelp: "옮길 곳을 골라 달라냥.",
    wordsLoading: "단어를 가져오는 중이다냥…",
    wordsEmpty: "아직 단어가 없다냥. 단어 추가로 넣어 달라냥.",
    wordsNone: "찾는 단어가 없다냥.",
    wordsFailed: "단어를 못 가져왔다냥. 조금 뒤 다시 해 달라냥.",
    pickerDone: "다 골랐다냥",
    reviewDoneTitle: "다 봤다냥!",
    reviewRemindHelp: "복습할 단어가 있으면 정한 때에 알려 주겠다냥. 웹 테스트와 같은 단어다냥.",
    reviewTimesHelp: "매일 그 시각에 복습할 단어가 있으면 알려 주겠다냥. 4개까지 넣을 수 있다냥.",
    reviewModeEveryHelp: "정한 간격마다 복습할 단어가 있으면 알려 주겠다냥.",
    reviewEveryHelp: "분 단위로 적어 달라냥(5분~1440분).",
    reviewAlertHelp: "맥 알림은 냐키를 숨겨 둬도 보인다냥. 처음에 맥이 알림 허용을 묻는다냥.",
    reviewQuietHelp: "밤 11시부터 아침 8시까지는 조용히 있겠다냥.",
    reviewSizeHelp: "5 · 10 · 20장 중에 고르거나 직접 적어 달라냥(200장까지). 다 보면 더 하기로 이어서 볼 수 있다냥.",
    reviewShuffleHelp: "오늘 복습할 단어 중에서 무작위로 고른다냥. 끄면 오래 밀린 순서대로 나온다냥.",
    reviewPhotoBgHelp: "사진이 있는 카드는 사진을 카드 전체에 깐다냥. 끄면 뒤집었을 때 뜻 아래에 작게 보인다냥.",
    reviewExampleFrontHelp: "카드 앞면에 예문을 같이 보여 주겠다냥. 예문 뜻은 뒤집으면 보인다냥.",
    reviewWeek: (days) => `이번 주 ${days}일째 공부했다냥`,
    statsLoading: "기록을 가져오는 중이다냥…",
    statsLogin: "웹 냐키 계정으로 로그인하면\n여기서 기록을 볼 수 있다냥.",
    statsFailed: "기록을 못 가져왔다냥. 조금 뒤 다시 해 달라냥.",
    ticketsIntro: (attendance, quests) =>
      `출석하면 ${attendance}장, 오늘 할 일을 다 하면 ${quests}장 더 준다냥. 티켓 한 장이면 한 번 물어볼 수 있다냥.`,
    checkInLine: (reward) => `하루 한 번, 누르면 ${reward}장이다냥`,
    checkInFull: "가득 찼다냥 · 티켓을 쓰면 다시 받을 수 있다냥",
    checkInAgain: (when) => `${when}에 다시 받을 수 있다냥`,
    checkInFullDone: "출석했다냥 · 티켓이 가득 차서 이번엔 못 받았다냥",
    questPetHint: "나를 한 번 쓰다듬어 달라냥",
    questAddHint: "단어나 빈칸 노트 하나면 된다냥",
    questReviewEmpty: "복습할 카드가 없다냥 · 단어를 하나 넣어 달라냥",
    questsReward: (reward) => `오늘 할 일을 다 해서 티켓 ${reward}장을 받았다냥!`,
    statsAllDone: "오늘 복습은 다 했다냥!",
    statsNothingDue: "지금 복습할 단어가 없다냥.",
    statsStreak: (days) => `${days}일 연속`,
    statsNoStreak: "오늘 시작해 보자냥",
    statsEmpty: "아직 기록이 없다냥.",
    statsStale: (ago) => `새로 못 가져왔다냥 · ${ago} 기록`,
  },
};

// 냥키(사람)는 잠시 뺐다(main.js CHARACTERS) — 처음부터 냐키로 그린다.
let character = "cat";

function lines() {
  return LINES[character];
}

let hintTimer = null;
/** 단축키 — main이 처음 안내(hint)와 함께 보낸다. */
let shortcut = "⌘⇧2";
/** 지금 기분 — 캐릭터를 바꿔도 같은 기분으로 보이게. */
let currentMood = "normal";

const languageNames = new Intl.DisplayNames(["ko"], { type: "language" });
const dayFormat = new Intl.DateTimeFormat("ko", { month: "long", day: "numeric", weekday: "short" });
/** 대화 맨 위 시각 — "오전 3:32" */
const timeFormat = new Intl.DateTimeFormat("ko", { hour: "numeric", minute: "2-digit" });
/** 티켓이 다시 차는 날 — "1월 26일"(한국 날짜) */
const resetFormat = new Intl.DateTimeFormat("ko", { month: "long", day: "numeric", timeZone: "Asia/Seoul" });

function setMood(mood) {
  currentMood = MOODS[mood] ? mood : "normal";
  const src = MOODS[currentMood];
  if (!figure.src.endsWith(src.slice(2))) figure.src = src;
  // 고양이는 그림을 바꾸지 않고 data-mood로 눈 · 귀 · 꼬리 움직임을 바꾼다(style.css).
  cat.dataset.mood = currentMood;
}

/** 캐릭터 바꾸기 — "nyaki" · "cat". 말풍선 높이 · 꼬리 자리는 body 클래스로(style.css). */
function applyCharacter(name) {
  character = name === "cat" ? "cat" : "nyaki";
  const isCat = character === "cat";
  figure.hidden = isCat;
  cat.hidden = !isCat;
  document.body.classList.toggle("character-cat", isCat);
  setMood(currentMood);
  // 말투 · 얼굴이 바뀐다.
  if (!chat.hidden) renderChat();
  placePanel();
}

// ── 말풍선 · 채팅 자리 ──────────────────────────────────────
// 창이 화면 끝에 닿으면 main이 캐릭터를 창 안에서 민다(shift). 말풍선 · 채팅도 캐릭터를
// 따라가서 위에 자리가 모자라면 캐릭터 아래로 내린다. 그래도 모자라면 줄인다.

/** 캐릭터 칸 오른쪽 끝에서 머리까지 · 말풍선 오른쪽 끝에서 꼬리까지(기본 자리) · 위아래 틈 */
const BUBBLE_FIT = {
  nyaki: { head: 76, tail: 62, above: 18, below: 12 },
  cat: { head: 91, tail: 77, above: 10, below: 12 },
};
/** 창 가장자리 여백 — 위 · 아래(그림자 자리 포함), 옆 */
const EDGE_Y = 10;
const EDGE_X = 16;
/** 채팅 창 높이(폭 340 — 휴대폰 화면 비율에 가깝게) — 자리가 모자라면 MIN까지 줄인다. */
const CHAT_HEIGHT = 640;
const CHAT_MIN_HEIGHT = 240;

function clampNumber(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function applyShift({ right, up }) {
  document.body.style.setProperty("--shift-right", `${right}px`);
  document.body.style.setProperty("--shift-up", `${up}px`);
  placePanel();
}

function characterBox() {
  return (character === "cat" ? cat : figure).getBoundingClientRect();
}

function placePanel() {
  if (!chat.hidden) placeChat();
  else if (!bubble.hidden) placeBubble();
}

function placeBubble() {
  const fit = BUBBLE_FIT[character];
  const box = characterBox();
  const width = window.innerWidth;
  const height = window.innerHeight;

  // 자연 크기부터 잰다 — 지난번 자리와 줄인 글 칸을 되돌리고. 지난번 right가 남아 있으면
  // 그만큼 좁은 폭으로 재서, 옮긴 뒤 말풍선이 창 끝에 붙는다.
  bubble.style.right = "";
  bubbleBody.style.maxHeight = "";
  const bubbleWidth = bubble.offsetWidth;
  const bubbleHeight = bubble.offsetHeight;

  // 가로 — 꼬리가 머리를 가리키게 오른쪽 끝을 정하고, 창 안으로 넣는다.
  const headX = box.right - fit.head;
  const rightEdge = clampNumber(headX + fit.tail + 6, EDGE_X + bubbleWidth, width - EDGE_X);
  bubble.style.right = `${width - rightEdge}px`;
  bubble.style.setProperty("--tail-right", `${clampNumber(rightEdge - headX - 6, 14, bubbleWidth - 26)}px`);

  // 세로 — 위가 기본, 모자라고 아래가 더 넓으면 아래.
  const roomAbove = box.top - fit.above - EDGE_Y;
  const roomBelow = height - (box.bottom + fit.below) - EDGE_Y;
  const below = bubbleHeight > roomAbove && roomBelow > roomAbove;
  bubble.classList.toggle("below", below);
  if (below) {
    bubble.style.top = `${box.bottom + fit.below}px`;
    bubble.style.bottom = "auto";
  } else {
    bubble.style.top = "auto";
    bubble.style.bottom = `${height - (box.top - fit.above)}px`;
  }
  const room = below ? roomBelow : roomAbove;
  if (bubbleHeight > room) {
    const body = bubbleBody.offsetHeight;
    bubbleBody.style.maxHeight = `${Math.max(48, body - (bubbleHeight - room))}px`;
  }
}

/** 채팅 — 캐릭터 위(모자라면 아래)에, 오른쪽 끝을 캐릭터 오른쪽 끝에 맞춘다. */
function placeChat() {
  const fit = BUBBLE_FIT[character];
  const box = characterBox();
  const width = window.innerWidth;
  const height = window.innerHeight;
  const chatWidth = chat.offsetWidth;

  const rightEdge = clampNumber(box.right, EDGE_X + chatWidth, width - EDGE_X);
  chat.style.right = `${width - rightEdge}px`;

  const roomAbove = box.top - fit.above - EDGE_Y;
  const roomBelow = height - (box.bottom + fit.below) - EDGE_Y;
  const below = roomAbove < Math.min(CHAT_HEIGHT, roomBelow) && roomBelow > roomAbove;
  const room = below ? roomBelow : roomAbove;
  chat.style.height = `${clampNumber(room, CHAT_MIN_HEIGHT, CHAT_HEIGHT)}px`;
  if (below) {
    chat.style.top = `${box.bottom + fit.below}px`;
    chat.style.bottom = "auto";
  } else {
    chat.style.top = "auto";
    chat.style.bottom = `${height - (box.top - fit.above)}px`;
  }
}

// 말풍선 · 채팅을 띄우는 곳이 여러 군데라, 뜨거나 내용이 바뀌는 것을 지켜보고 자리를 잡는다.
new MutationObserver(placePanel).observe(bubble, { attributes: true, attributeFilter: ["hidden"] });
new MutationObserver(placePanel).observe(chat, { attributes: true, attributeFilter: ["hidden"] });
for (const part of [bubbleBody, bubbleActions]) {
  new MutationObserver(placePanel).observe(part, { childList: true, subtree: true, characterData: true });
}

// ── 말풍선(짧은 말) ───────────────────────────────────────

/**
 * 말풍선을 띄운다. 채팅이 열려 있으면 채팅에 냐키 말로 남긴다.
 * @param {string} text
 * @param {{ style?: "muted", actions?: [string, () => void, boolean?][], autoHide?: boolean }} options
 *   actions — [이름, 누르면 할 일, 주요 버튼인지]
 */
function say(text, { style, actions = [], autoHide = false } = {}) {
  clearTimeout(hintTimer);
  if (chatShown()) {
    addEntry({ type: "say", text, createdAt: new Date().toISOString() });
    return;
  }
  bubbleBody.textContent = text;
  bubbleBody.className = `bubble-body${style ? ` ${style}` : ""}`;
  bubbleBody.scrollTop = 0;
  bubbleActions.replaceChildren(...actions.map(([label, onClick, primary]) => button(label, onClick, primary)));
  bubble.hidden = false;
  if (autoHide) hintTimer = setTimeout(hideBubble, HINT_MS);
}

function hideBubble() {
  clearTimeout(hintTimer);
  bubble.hidden = true;
}

/** 글자 버튼 — [이름, 누르면 할 일(버튼을 받는다), 주요 버튼인지] */
function button(label, onClick, primary = false) {
  const element = document.createElement("button");
  element.type = "button";
  element.textContent = label;
  if (primary) element.className = "primary";
  element.addEventListener("click", () => onClick(element));
  return element;
}

/** 누르면 복사하고 잠깐 "복사했어요"로 바뀌는 버튼의 할 일 */
function copyAction(text) {
  return (element) => {
    window.nyaki.copy(text);
    const label = element.textContent;
    element.textContent = lines().copied;
    setTimeout(() => {
      element.textContent = label;
    }, 1500);
  };
}

// ── 채팅 ─────────────────────────────────────────────────
// entries — 화면에 그릴 순서(오래된 것부터).
//   { type: "read", id, createdAt, photo, status: "reading" | "done" | "failed",
//     text, translation, source, fail?: { kind, message }, note?,
//     local(기록에 남김 — 로그인하면 서버, 아니면 이 맥), added(단어장에 넣은 것 — [{ bookTitle, term, photo, ... }]) }
//   { type: "say", text, permission?, review?, createdAt } — 저장하지 않는 냐키 말(로그인 소식 등 · permission이면
//     "설정 열기 · 냐키 다시 켜기", review면 복습 알림의 "지금 하기")
//   { type: "ask", id, createdAt, question, quote(붙인 읽은 글 — 짧게) | null, content(서버에 보낸 질문),
//     text(답), status: "waiting" | "streaming" | "done" | "failed", local?(서버 기록에 남김), note? } — 냐키 AI 문답
//     (로그인했을 때만 서버 기록에 남는다 — 휴대폰에서 물은 것도 같이 보인다)

/** @type {any[]} */
let entries = [];
const chatState = {
  loggedIn: false,
  loaded: false,
  loading: false,
  /** 기록을 못 읽음 */
  error: null,
  /** 마지막으로 불러온 때 — 다시 열 때 오래됐으면 조용히 다시 불러온다(휴대폰에서 물은 것). */
  loadedAt: 0,
};
/** 단어장에 추가 폼 — 열려 있으면 상태(openWordForm 참고), 아니면 null */
let wordForm = null;
/** 고르는 동안 잠깐 치운 채팅을 다시 열지 */
let reopenChat = false;
/** 오늘 할 일 보상 효과를 마지막으로 물어본 때 — 채팅을 열 때마다 묻지 않게(30초에 한 번, claimReward). */
let rewardAskedAt = 0;
let claimingReward = false;
/** 설정(main.js prefs) — 단어장에 추가 토글(캡처한 줄에서 폼을 열 때), 화면 스킨 · 밝기 · 자동 실행,
 *  AI 강조 · 티켓 효과 · 캡처하면 바로 설명, 복습 알림 · 랜덤 섞기 · 복습할 단어장(reviewBooks, null이면 전체), 크게 보기. packaged는 설치한 앱인지(설정이 아니라 main.js가 알려 준다). */
let prefs = {
  capturePhoto: true,
  captureAsExample: false,
  skin: "minimal",
  theme: "dark",
  aiEmphasis: true,
  emphasisBold: true,
  emphasisUnderline: true,
  emphasisHighlight: false,
  ticketBurst: true,
  captureExplain: true,
  openAtLogin: true,
  reviewRemind: true,
  reviewMode: "times",
  reviewTimes: ["18:00"],
  reviewEvery: 180,
  reviewAlert: "bubble",
  reviewQuiet: true,
  reviewSize: 10,
  reviewShuffle: true,
  reviewPhotoBg: false,
  reviewExampleFront: true,
  reviewBooks: null,
  chatWide: false,
  packaged: false,
};
const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");

/** 화면 스킨 — 미니멀이면 body.skin-minimal, 그중 어두우면 theme-dark(style.css). 냐키는 늘 밝다. */
function applyLook() {
  const minimal = prefs.skin !== "nyaki";
  const dark = minimal && (prefs.theme === "dark" || (prefs.theme !== "light" && darkQuery.matches));
  document.body.classList.toggle("skin-minimal", minimal);
  document.body.classList.toggle("theme-dark", dark);
}

applyLook();
darkQuery.addEventListener("change", applyLook);
void window.nyaki
  .getPrefs()
  .then((saved) => {
    prefs = { ...prefs, ...saved };
    applyLook();
    applyWide();
  })
  .catch(() => {});

/** 냐키 AI 채팅 — main.js ai-status. plan: free | pro | max | null(모름), tickets: { limit, left, monthly, resetsAt } */
let aiState = { aiChat: false, plan: null, tickets: null };
/** 입력칸에 붙여 둔 읽은 글(읽은 줄의 "물어보기") — { text, translation } | null */
let askContext = null;
/** 지금 묻는 중인 문답 id — 하나씩만 묻는다. */
let askingId = null;
/** 질문 한 번의 글자 수(붙인 읽은 글 포함) — 서버와 같다. */
const MAX_QUESTION = 1000;
/** 다음 질문에 같이 보내는 지난 문답 수 */
const HISTORY_EXCHANGES = 4;

/** 닫는 중(사라지는 애니메이션) — 끝나면 숨긴다. */
let closingTimer = null;
/** 닫는 애니메이션 길이(style.css .chat.closing과 같다) */
const CLOSE_MS = 160;

/** 기록을 불러온다. quiet면 "불러오는 중" 없이(다시 열 때 — 보던 채팅이 깜빡이지 않게). */
async function loadHistory({ quiet = false } = {}) {
  chatState.loading = !quiet;
  if (!quiet) renderChat();
  const data = await window.nyaki.loadHistory().catch((error) => ({ items: [], error: String(error) }));
  chatState.loading = false;
  chatState.loaded = true;
  chatState.loadedAt = Date.now();
  chatState.loggedIn = Boolean(data.loggedIn);
  chatState.error = data.error ?? null;
  // 조용히 다시 불러오다 못 읽었으면 보던 채팅은 그대로 둔다.
  if (quiet && data.error) {
    renderChat();
    return;
  }
  const typeOf = (kind) => (kind === "word" || kind === "ask" ? kind : "read");
  const loaded = (data.items ?? []).map((item) => ({ type: typeOf(item.kind), status: "done", ...item }));
  const ids = new Set(loaded.map((entry) => entry.id));
  // 방금 넣은 단어 알림(word)도 남긴다 — 기록에 다 적기 전에 다시 불러오면 빠질 수 있다.
  const keep = [...inFlight(), ...entries.filter((entry) => entry.type === "word")];
  entries = [...loaded, ...keep.filter((entry) => !ids.has(entry.id))].sort(byTime);
  renderChat({ toBottom: !quiet || stickToBottom });
  // 로그인 · 로그아웃하고 돌아왔으면 폼 자료(단어장)를 다시 받는다.
  if (wordForm && !wordForm.loading && wordForm.data?.loggedIn !== chatState.loggedIn) void loadWordForm(wordForm);
  else renderWordForm();
}

/** 아직 기록에 남기기 전인 것(읽는 중 · 방금 읽음 · 남기지 않은 문답) — 기록을 다시 불러와도 남긴다. */
function inFlight() {
  return entries.filter(
    (entry) =>
      (entry.type === "ask" && !entry.local) ||
      (entry.type === "read" && (entry.status === "reading" || (entry.status === "done" && !entry.local))),
  );
}

/** 시간 순서로 — 기록을 다시 불러오면 AI 문답이 제자리에 끼게. */
function byTime(a, b) {
  return (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0);
}

/** 채팅이 떠 있는지 — 닫는 중이면 아니다. */
function chatShown() {
  return !chat.hidden && closingTimer === null;
}

function stopClosing() {
  if (closingTimer === null) return;
  clearTimeout(closingTimer);
  closingTimer = null;
  chat.classList.remove("closing");
}

function openChat() {
  stopClosing();
  clearTimeout(hintTimer);
  hideBubble();
  chat.hidden = false;
  if (!chatState.loaded && !chatState.loading) void loadHistory();
  else {
    renderChat({ toBottom: true });
    // 로그인했으면 휴대폰에서 물은 것도 보이게 — 1분 넘게 지났으면 조용히 다시 불러온다.
    if (chatState.loggedIn && !chatState.loading && Date.now() - chatState.loadedAt > 60_000) {
      void loadHistory({ quiet: true });
    }
  }
  void refreshAi();
  // 다른 곳(웹 · 휴대폰 · 복습 채점)에서 오늘 할 일을 다 해 조용히 받은 티켓 — 아직 아무 데서도 안 보여 줬으면 여기서.
  if (Date.now() - rewardAskedAt > 30_000) void claimReward();
}

// 닫을 때도 열 때(pop)처럼 — 살짝 내려가며 흐려진 뒤 숨긴다. 그동안 폼 · 설정도 그대로 같이 사라진다.
// 단어장에 추가 폼 · 복습은 닫지 않는다 — 고양이를 눌러 다시 열면 적던 칸 · 보던 카드 그대로 나온다.
// 설정 · 기록 · 단어장은 닫는다.
function closeChat() {
  reopenChat = false;
  setMood("normal");
  if (!chatShown()) return;
  chat.classList.add("closing");
  closingTimer = setTimeout(() => {
    closingTimer = null;
    chat.classList.remove("closing");
    closeSettings();
    closeStats();
    closeBooks();
    chat.hidden = true;
  }, CLOSE_MS);
}

/** 애니메이션 없이 바로 숨긴다(읽을 곳을 고르는 동안 — 찍히지 않게). */
function hideChatNow() {
  stopClosing();
  chat.hidden = true;
}

function toggleChat() {
  if (chatShown()) closeChat();
  else openChat();
}

function addEntry(entry) {
  entries.push(entry);
  renderChat({ toBottom: true });
}

/** 화면 녹화 권한 안내 — 커서로 켠 개발 버전에서만 터미널 앱 줄을 붙인다. */
function permissionText(say) {
  return prefs.packaged ? say.permission : `${say.permission}\n${say.permissionDev}`;
}

/**
 * 권한 안내 아래 단추 — "설정 열기"는 맥 설정의 화면 녹화 목록을, "냐키 다시 켜기"는 냐키를 껐다 켠다
 * (맥은 다시 켜야 허락을 알아채는데, 냐키는 Dock 아이콘이 없어 끄는 곳을 찾기 어렵다).
 */
const PERMISSION_ACTIONS = [
  ["설정 열기", () => window.nyaki.openPermissionSettings(), true],
  ["냐키 다시 켜기", () => window.nyaki.relaunch()],
];
function permissionActions() {
  return actionsRow(PERMISSION_ACTIONS);
}

function findRead(id) {
  return entries.find((entry) => entry.type === "read" && entry.id === id) ?? null;
}

/** 번역 칸에 적을 말 — [글, 흐리게인지]. 번역 칸을 띄우지 않으면 null(이미 한국어 등). */
function translationLine(translation) {
  if (!translation) return null;
  const say = lines();
  switch (translation.status) {
    case "ok":
      return [translation.text ?? "", false];
    case "pending":
      return [say.translating, true];
    case "same-language":
      return null;
    case "needs-download":
      return [say.needsDownload(translation.source ? languageNames.of(translation.source) : "읽은 언어"), true];
    case "unsupported":
      return [say.unsupported, true];
    case "unknown-language":
      return [say.unknownLanguage, true];
    case "timeout":
      return [say.timeout, true];
    default:
      return [say.translateError, true];
  }
}

/** 다른 번역기 — [이름(main의 TRANSLATORS), 보여 줄 이름, 아이콘] */
const TRANSLATORS = [
  ["papago", "파파고", "../assets/translators/papago.png"],
  ["deepl", "DeepL", "../assets/translators/deepl.svg"],
  ["google", "구글 번역", "../assets/translators/google.png"],
];

/** 번역 아래 오른쪽 줄 — "다른 번역기"와 아이콘들. 누르면 원문을 넣은 채로 그 사이트가 열린다. */
function translatorRow(entry) {
  return translatorLinks(() => entry.text, entry.source ?? entry.translation?.source ?? null);
}

/** "다른 번역기" 줄 — 누르는 순간의 글(getText, 서식 기호는 뺀다)을 넣은 채로 그 사이트를 연다. 글이 없으면 그냥 둔다. */
function translatorLinks(getText, source) {
  const row = document.createElement("div");
  row.className = "translators";
  const label = document.createElement("span");
  label.className = "translators-label";
  label.textContent = "다른 번역기";
  row.append(label);
  for (const [service, name, icon] of TRANSLATORS) {
    const element = document.createElement("button");
    element.type = "button";
    element.title = `${name}에서 보기`;
    element.setAttribute("aria-label", `${name}에서 보기`);
    const image = document.createElement("img");
    image.src = icon;
    image.alt = "";
    image.draggable = false;
    element.append(image);
    element.addEventListener("click", () => {
      const text = stripInline(getText() ?? "").trim();
      if (text) window.nyaki.openTranslator(service, text, source);
    });
    row.append(element);
  }
  return row;
}

/** 내가 보낸 사진 — 오른쪽. 사진이 없으면 짧은 안내. */
/** 내 메시지 — 오른쪽 회색 말풍선에 고른 화면과 "이 부분 읽어 줘"(채팅 앱의 내 말처럼). */
function photoRow(entry) {
  const row = document.createElement("li");
  row.className = "row me";
  const bubble = document.createElement("div");
  bubble.className = "me-bubble";
  if (entry.photo) {
    const image = document.createElement("img");
    image.className = "photo";
    image.src = entry.photo;
    image.alt = "고른 화면";
    image.draggable = false;
    // 사진이 늦게 뜨면 높이가 바뀐다 — 맨 아래를 보고 있었으면 계속 맨 아래로.
    image.addEventListener("load", () => {
      if (stickToBottom) chatList.scrollTop = chatList.scrollHeight;
    });
    bubble.append(image);
  } else {
    bubble.append(textBlock("사진 없음", "photo-gone"));
  }
  bubble.append(textBlock("이 부분 읽어 줘", "me-text"));
  row.append(bubble);
  return row;
}

/**
 * 냐키가 보내는 말 — 왼쪽 흰 말풍선을 차례로(채팅 앱처럼). bubbles는 말풍선마다 [넣을 것들, 덧붙일 클래스],
 * under는 말풍선 아래 작은 알약 줄(복사 · 단어장에 추가 · 다른 번역기 등).
 */
function nyakiRow(bubbles, under = [], { face = true } = {}) {
  const row = document.createElement("li");
  row.className = face ? "row bot with-face" : "row bot";
  // 채팅 앱처럼 왼쪽에 냐키 얼굴, 말풍선 위에 이름(냐키 말이 이어지면 첫 묶음에만 — style.css).
  let stack = row;
  if (face) {
    const avatar = document.createElement("span");
    avatar.className = "bot-face";
    avatar.setAttribute("aria-hidden", "true");
    avatar.innerHTML = catFaceSvg();
    stack = document.createElement("div");
    stack.className = "bot-stack";
    stack.append(sheetText("냐키", "bot-name"));
    row.append(avatar, stack);
  }
  for (const [body, extra] of bubbles) {
    const message = document.createElement("div");
    message.className = `msg${extra ? ` ${extra}` : ""}`;
    message.append(...body);
    stack.append(message);
  }
  stack.append(...under);
  return row;
}

function textBlock(text, className) {
  const element = document.createElement("div");
  element.className = className;
  element.textContent = text;
  return element;
}

/** 알약 줄 — [이름, 누르면 할 일, true(굵게) | "accent"(검은 알약)] */
function actionsRow(actions) {
  const row = document.createElement("div");
  row.className = "msg-actions";
  row.append(
    ...actions.map(([label, onClick, style]) => {
      const element = button(label, onClick, style === true);
      if (style === "accent") element.className = "accent";
      return element;
    }),
  );
  return row;
}

async function deleteEntry(entry, element) {
  element.disabled = true;
  const ok = entry.local ? await window.nyaki.deleteRead(entry.id) : true;
  if (ok) {
    entries = entries.filter((item) => item !== entry);
    renderChat();
  } else {
    element.disabled = false;
    entry.note = lines().deleteError;
    renderChat();
  }
}

/** 읽은 것 한 줄 → 내 사진 + 냐키 답 */
function readRows(entry) {
  const say = lines();
  const rows = [photoRow(entry)];

  if (entry.status === "reading") {
    const label = document.createElement("span");
    label.textContent = say.reading;
    const dots = document.createElement("span");
    dots.className = "dots";
    dots.append(document.createElement("i"), document.createElement("i"), document.createElement("i"));
    rows.push(nyakiRow([[[label, dots], "typing"]]));
    return rows;
  }

  if (entry.status === "failed") {
    const { kind, message } = entry.fail ?? {};
    const text = kind === "empty" ? say.empty : kind === "permission" ? permissionText(say) : say.error(message ?? "");
    const under = kind === "permission" ? [permissionActions()] : [];
    rows.push(nyakiRow([[[textBlock(text, "msg-text")]]], under));
    return rows;
  }

  // 말풍선 — "읽어 왔다냥!" · 원문 · 번역(이미 한국어면 없음). 그 아래 알약 줄 — 복사 · 단어장 등, 다른 번역기.
  const original = pickable(textBlock(entry.text, "reading"), entry, "original");
  const bubbles = [[[textBlock(say.read, "msg-text")]], [[original], "original"]];
  const line = translationLine(entry.translation);
  if (line) {
    const [text, muted] = line;
    const translated = textBlock(text, "translation-text");
    if (!muted) pickable(translated, entry, "translation");
    bubbles.push([[translated], `translated${muted ? " muted" : ""}`]);
  }
  const status = entry.translation?.status;
  const under = [
    actionsRow([
      ...(entry.local ? [["단어장에 추가", () => openWordForm(entry), "accent"]] : []),
      ...(aiState.aiChat && !outOfTickets() && entry.text ? [["물어보기", () => askAbout(entry)]] : []),
      [line ? "원문 복사" : "복사", copyAction(entry.text), true],
      ...(status === "ok" ? [["번역 복사", copyAction(entry.translation.text ?? "")]] : []),
      ...(status === "needs-download" ? [["번역 언어 받기", () => window.nyaki.openTranslationSettings()]] : []),
      ["지우기", (element) => void deleteEntry(entry, element)],
    ]),
    translatorRow(entry),
  ];
  if (entry.note) under.push(textBlock(entry.note, "msg-note"));
  rows.push(nyakiRow(bubbles, under));
  for (const added of entry.added ?? []) rows.push(addedRow(entry, added));
  return rows;
}

/** 단어장에 넣은 단어 하나 → 냐키가 알려 주는 메시지(어느 단어장 · 단어 · 의미 · 사진). */
function addedRow(entry, added) {
  const say = lines();
  const card = document.createElement("div");
  card.className = "added-card";
  if (added.term) card.append(textBlock(shorten(added.term, 60), "added-term"));
  if (added.meaning) card.append(textBlock(shorten(added.meaning, 80), "added-meaning"));
  if (added.photo) card.append(textBlock(say.photoIncluded, "added-meta"));
  const row = nyakiRow([[[textBlock(say.added(added.bookTitle), "msg-text")]], [[card]]]);
  row.dataset.addedFor = entry.id;
  return row;
}

/** AI 문답 한 번 → 내 질문(검은 말풍선, 붙인 읽은 글은 위에 작게) + 냐키 답 */
function askRows(entry) {
  const say = lines();
  const me = document.createElement("li");
  me.className = "row me";
  const mine = document.createElement("div");
  mine.className = "me-bubble text-only";
  if (entry.quote) mine.append(textBlock(entry.quote, "me-quote"));
  mine.append(pickable(textBlock(entry.question, "me-text"), entry, "question"));
  me.append(mine);

  if (entry.status === "waiting") {
    const label = document.createElement("span");
    label.textContent = say.answering;
    const dots = document.createElement("span");
    dots.className = "dots";
    dots.append(document.createElement("i"), document.createElement("i"), document.createElement("i"));
    return [me, nyakiRow([[[label, dots], "typing"]])];
  }
  const answer = document.createElement("div");
  answer.className = "msg-text";
  answer.append(...answerNodes(entry.text));
  answer.dataset.ask = entry.id;
  if (entry.status === "done") pickable(answer, entry, "answer");
  const remove = ["지우기", (element) => void removeAsk(entry, element)];
  const under =
    entry.status === "done"
      ? [actionsRow([["복사", copyAction(plainAnswer(entry.text)), true], remove])]
      : entry.status === "failed"
        ? [actionsRow([remove])]
        : [];
  if (entry.note) under.push(textBlock(entry.note, "msg-note"));
  return [me, nyakiRow([[[answer], entry.status === "failed" ? "answer muted" : "answer"]], under)];
}

/**
 * AI 답 그리기 — 마크다운 기호를 글자로 두지 않는다. **굵게** → 굵은 글씨, 줄 맨 앞 "- " · "* " · "• " →
 * "·" 점, "#" 제목 → 굵은 줄. 줄바꿈은 그대로 글자로 둬서(pre-wrap) 끌어 고른 문장 찾기도 그대로 된다.
 */
function answerNodes(text) {
  const nodes = [];
  String(text ?? "")
    .split("\n")
    .forEach((line, index) => {
      if (index > 0) nodes.push(document.createTextNode("\n"));
      let rest = line;
      const heading = /^\s*#{1,6}\s+(.*)$/.exec(rest);
      const bullet = /^(\s*)[-*•]\s+(.*)$/.exec(rest);
      if (heading) {
        const strong = document.createElement("b");
        strong.textContent = heading[1].replace(/\*\*/g, "");
        nodes.push(strong);
        return;
      }
      if (bullet) {
        const dot = document.createElement("span");
        dot.className = "md-dot";
        dot.textContent = "·";
        nodes.push(document.createTextNode(bullet[1]), dot, document.createTextNode(" "));
        rest = bullet[2];
      }
      for (const [index, part] of rest.split(/\*\*(.+?)\*\*/g).entries()) {
        if (!part) continue;
        if (index % 2 === 1) {
          const strong = document.createElement("b");
          strong.textContent = part;
          nodes.push(strong);
        } else nodes.push(document.createTextNode(part));
      }
    });
  return nodes;
}

/** 복사할 때 — 기호를 뺀 글(굵게 기호 · 제목 # 없이, 목록은 · 점). */
function plainAnswer(text) {
  return String(text ?? "")
    .split("\n")
    .map((line) =>
      line
        .replace(/^\s*#{1,6}\s+/, "")
        .replace(/^(\s*)[-*•]\s+/, "$1· ")
        .replace(/\*\*(.+?)\*\*/g, "$1"),
    )
    .join("\n");
}

/** 기록이 없을 때 대화 맨 위 시각 — 처음 비어 보인 때(다시 그려도 그대로, 기록이 생기면 첫 대화 시각). */
let emptySince = null;

/** 대화 맨 위 시각 — 첫 대화(남아 있는 가장 오래된 줄) 시각, 기록이 없으면 처음 비어 보인 때. */
function introDate() {
  const first = entries.length ? new Date(entries[0].createdAt) : null;
  if (first && !Number.isNaN(first.getTime())) {
    emptySince = null;
    return first;
  }
  emptySince ??= new Date();
  return emptySince;
}

/**
 * 채팅 맨 위 — 동그란 큰 냐키 얼굴과 첫 대화 시각, 그 아래 얼굴 · 이름이 붙은 인사 말풍선(웹 채팅처럼).
 * 늘 맨 위에. 시각과 같은 날의 날짜 줄은 renderChat이 빼 준다.
 */
function introRows(date) {
  const say = lines();
  const intro = document.createElement("li");
  intro.className = "intro";
  const face = document.createElement("span");
  face.className = "intro-face";
  face.setAttribute("aria-hidden", "true");
  face.innerHTML = catFaceSvg();
  const today = date.toDateString() === new Date().toDateString();
  intro.append(face, sheetText(`${today ? "오늘" : dayFormat.format(date)} ${timeFormat.format(date)}`, "intro-time"));
  return [
    intro,
    nyakiRow([
      [[textBlock(say.hello, "msg-text")]],
      [[textBlock(say.greetingTitle, "msg-text")]],
      [[textBlock(say.greeting, "msg-text")]],
    ]),
  ];
}

function dayRow(date) {
  const row = document.createElement("li");
  row.className = "day";
  row.textContent = dayFormat.format(date);
  return row;
}

/** 맨 아래를 보고 있는지 — 새 말이 오면 따라 내려간다. */
let stickToBottom = true;
chatList.addEventListener("scroll", () => {
  stickToBottom = chatList.scrollHeight - chatList.scrollTop - chatList.clientHeight < 24;
});

function renderNotice() {
  let text = null;
  let actions = [];
  if (chatState.error) {
    text = lines().historyError(chatState.error);
    actions = [["다시 불러오기", () => void loadHistory(), true]];
  }
  chatNotice.hidden = text === null;
  if (text === null) return;
  const body = textBlock(text, "chat-notice-text");
  chatNotice.replaceChildren(body, ...(actions.length ? [actionsRow(actions)] : []));
}

/** 머리말 — 가운데 이름과 그 아래 남은 AI 티켓(못 쓰면 무료 플랜 · 업그레이드, 모르면 비운다). */
function renderHead() {
  const say = lines();
  chatName.textContent = character === "cat" ? "냐키" : "냥키";
  const tickets = aiState.aiChat ? aiState.tickets : null;
  chatPlan.classList.toggle("tickets", Boolean(tickets));
  chatPlan.classList.toggle("empty", Boolean(tickets && tickets.left <= 0));
  if (tickets) {
    // 아이콘은 한 번 만들고 그대로 둔다 — 다시 만들면 찢기는 움직임이 중간에 끊긴다.
    if (!chatPlan.querySelector(".ticket-icon")) {
      chatPlan.replaceChildren(ticketIcon(), textSpan("", "ticket-left"), textSpan("", "ticket-limit"));
    }
    // 묻는 동안은 한 장 쓴 것으로 — 못 받으면(거절 · 오류) 원래 수로 돌아간다.
    const left = Math.max(tickets.left - (askingId ? 1 : 0), 0);
    rollNumber(chatPlan.querySelector(".ticket-left"), left.toLocaleString("ko"));
    chatPlan.querySelector(".ticket-limit").textContent = `/ ${tickets.limit.toLocaleString("ko")}`;
    chatPlan.title = ticketHelp(tickets);
    chatPlan.setAttribute("aria-label", `AI 티켓 ${left}장 남음`);
  } else if (aiState.plan === "free") {
    chatPlan.replaceChildren(textSpan("무료 플랜", "plan-name"), textSpan("·", "plan-dot"), textSpan("업그레이드", "plan-up"));
    chatPlan.title = "nyaki.kr 요금제 보기";
    chatPlan.removeAttribute("aria-label");
  } else {
    chatPlan.replaceChildren();
    chatPlan.removeAttribute("title");
    chatPlan.removeAttribute("aria-label");
  }
  chatLocked.textContent = chatState.loggedIn ? say.chatLocked : say.chatLoggedOut;
}

/**
 * 머리말 티켓에 마우스를 올리면 — 받는 법(웹과 같은 말).
 * 유료: "1월 26일에 100장이 채워져요 · 출석 · 오늘 할 일로도 받아요(최대 300장)"
 * 무료: "출석 · 오늘 할 일로 받아요(최대 30장)"
 */
function ticketHelp(tickets) {
  const limit = tickets.limit.toLocaleString("ko");
  const reset = tickets.resetsAt ? new Date(tickets.resetsAt) : null;
  return reset && !Number.isNaN(reset.getTime()) && tickets.monthly > 0
    ? `${resetFormat.format(reset)}에 ${tickets.monthly.toLocaleString("ko")}장이 채워져요 · 출석 · 오늘 할 일로도 받아요(최대 ${limit}장)`
    : `출석 · 오늘 할 일로 받아요(최대 ${limit}장)`;
}

const TICKET_PATH =
  "M3.5 7.5A1.5 1.5 0 0 1 5 6h14a1.5 1.5 0 0 1 1.5 1.5v2a2.5 2.5 0 0 0 0 5v2A1.5 1.5 0 0 1 19 18H5a1.5 1.5 0 0 1-1.5-1.5v-2a2.5 2.5 0 0 0 0-5z";
let ticketIds = 0;

/**
 * 작은 티켓 아이콘(머리말 · 메뉴 · AI 줄). 쓸 때의 움직임은 ticketBurst가 따로 그린다.
 * 웹(web/src/components/ticket-icon.tsx)과 같은 모양.
 */
function ticketIcon(className = "ticket-icon") {
  const id = ++ticketIds;
  const span = document.createElement("span");
  span.className = className;
  span.innerHTML =
    `<svg class="tk" viewBox="0 0 24 24" aria-hidden="true"><defs>` +
    `<clipPath id="tk-l-${id}"><rect x="0" y="0" width="14.5" height="24" /></clipPath>` +
    `<clipPath id="tk-r-${id}"><rect x="14.5" y="0" width="9.5" height="24" /></clipPath></defs>` +
    `<path d="${TICKET_PATH}" clip-path="url(#tk-l-${id})" />` +
    `<g class="tk-stub"><path d="${TICKET_PATH}" clip-path="url(#tk-r-${id})" /></g>` +
    `<path class="cut" d="M14.5 6.5v11" /></svg>`;
  return span;
}

// ── 티켓 쓰기 움직임 ─────────────────────────────────────────
// 냐키 창(채팅 · 단어장에 추가 폼) 가운데에 큰 티켓이 톡 튀어나와 흔들리다가 절취선에서 찢어진다. 오른쪽 조각은 돌며 떨어지고,
// 왼쪽은 남은 장수 숫자로 빨려 들어가고, 닿을 때 숫자가 굴러 하나 준다(웹 ticket-burst.tsx와 같다).
// 받을 때(출석 · 오늘 할 일)는 거꾸로 두 조각이 붙어 숫자로 날아간다(ticketGain).
// 움직임 줄이기를 켰거나 설정의 티켓 효과를 껐으면 티켓은 띄우지 않고 숫자만 바뀐다.

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
/** 큰 티켓의 왼쪽 조각이 숫자에 닿는 때(performance.now) — 그때 숫자를 굴린다. */
let burstLandsAt = 0;
const BURST_LAND_MS = 900;
// 화면에 그리는 크기 — 그림(100 × 52)의 두 배.
const BURST_W = 200;
const BURST_H = 104;
// 100 × 52 티켓을 x 70 절취선에서 지그재그로 가른 두 조각.
const BURST_LEFT =
  "M10 2H65A5 5 0 0 0 70 7L68 10.5 72 14 68 17.5 72 21 68 24.5 72 28 68 31.5 72 35 68 38.5 72 42 70 45A5 5 0 0 0 65 50H10A8 8 0 0 1 2 42V10A8 8 0 0 1 10 2Z";
const BURST_RIGHT =
  "M75 2H90A8 8 0 0 1 98 10V42A8 8 0 0 1 90 50H75A5 5 0 0 0 70 45L72 42 68 38.5 72 35 68 31.5 72 28 68 24.5 72 21 68 17.5 72 14 68 10.5 70 7A5 5 0 0 0 75 2Z";

/** area(채팅 · 폼) 가운데에서 티켓 한 장을 찢어 target(남은 장수 숫자)으로 보낸다. */
function ticketBurst(area, target) {
  if (reduceMotion.matches || !prefs.ticketBurst || !area) return;
  const box = area.getBoundingClientRect();
  if (!box.width) return;
  const left = Math.min(Math.max(box.left + box.width / 2 - BURST_W / 2, 6), window.innerWidth - BURST_W - 6);
  const top = Math.min(Math.max(box.top + box.height / 2 - BURST_H / 2, 6), window.innerHeight - BURST_H - 6);
  const burst = document.createElement("div");
  burst.className = "tk-burst";
  burst.setAttribute("aria-hidden", "true");
  burst.style.left = `${left}px`;
  burst.style.top = `${top}px`;
  const to = target?.getBoundingClientRect();
  if (to?.width) {
    // 왼쪽 조각의 가운데(가로 36%)에서 숫자의 가운데로
    burst.style.setProperty("--fly-x", `${Math.round(to.left + to.width / 2 - (left + BURST_W * 0.36))}px`);
    burst.style.setProperty("--fly-y", `${Math.round(to.top + to.height / 2 - (top + BURST_H / 2))}px`);
  }
  burst.innerHTML =
    `<div class="tkb-body">` +
    `<svg class="tkb-left" viewBox="0 0 100 52"><path d="${BURST_LEFT}" />` +
    `<path class="tkb-cut" d="M70 10V42" /><text class="tkb-big" x="36" y="29">AI</text>` +
    `<text class="tkb-small" x="36" y="40">TICKET</text></svg>` +
    `<svg class="tkb-right" viewBox="0 0 100 52"><path d="${BURST_RIGHT}" />` +
    `<text class="tkb-num" x="84.5" y="32">1</text></svg></div>`;
  document.body.append(burst);
  burstLandsAt = performance.now() + BURST_LAND_MS;
  setTimeout(() => burst.remove(), 1400);
}

/** 받은 티켓이 숫자에 닿기까지 — 두 조각이 붙고(0.32초) "+N"이 찍힌 뒤 날아간다. */
const GAIN_LAND_MS = 1200;

/**
 * 티켓 받기 — 찢기를 거꾸로. area(기록 화면 · 채팅) 가운데로 두 조각이 양쪽에서 날아와 절취선에서 딸깍 붙고,
 * 오른쪽 조각에 "+N"이 찍힌 뒤 통째로 남은 장수 숫자로 날아간다(웹 ticket-burst.tsx gainTicket과 같다).
 * 숫자를 다시 그리기 전에 부른다 — 그 뒤의 rollNumber는 티켓이 닿을 때까지 기다렸다가 굴린다.
 * 숫자는 다 그린 뒤에 자리를 재므로 findTarget으로 받는다.
 */
function ticketGain(area, findTarget, amount) {
  if (reduceMotion.matches || !prefs.ticketBurst || !area || amount <= 0) return;
  const box = area.getBoundingClientRect();
  if (!box.width || !box.height) return;
  burstLandsAt = performance.now() + GAIN_LAND_MS;
  queueMicrotask(() => {
    const left = Math.min(Math.max(box.left + box.width / 2 - BURST_W / 2, 6), window.innerWidth - BURST_W - 6);
    const top = Math.min(Math.max(box.top + box.height / 2 - BURST_H / 2, 6), window.innerHeight - BURST_H - 6);
    const gain = document.createElement("div");
    gain.className = "tk-burst tk-gain";
    gain.setAttribute("aria-hidden", "true");
    gain.style.left = `${left}px`;
    gain.style.top = `${top}px`;
    const to = findTarget()?.getBoundingClientRect();
    if (to?.width) {
      // 티켓 가운데에서 숫자의 가운데로
      gain.style.setProperty("--fly-x", `${Math.round(to.left + to.width / 2 - (left + BURST_W / 2))}px`);
      gain.style.setProperty("--fly-y", `${Math.round(to.top + to.height / 2 - (top + BURST_H / 2))}px`);
    }
    const plus = `+${Math.round(amount)}`;
    gain.innerHTML =
      `<div class="tkb-body">` +
      `<svg class="tkb-left" viewBox="0 0 100 52"><path d="${BURST_LEFT}" />` +
      `<path class="tkb-cut" d="M70 10V42" /><text class="tkb-big" x="36" y="29">AI</text>` +
      `<text class="tkb-small" x="36" y="40">TICKET</text></svg>` +
      `<svg class="tkb-right" viewBox="0 0 100 52"><path d="${BURST_RIGHT}" />` +
      `<text class="tkb-num tkg-plus${plus.length > 2 ? " long" : ""}" x="84.5" y="31.5">${plus}</text></svg>` +
      `<span class="tkg-spark"></span></div>`;
    document.body.append(gain);
    setTimeout(() => gain.remove(), GAIN_LAND_MS + 300);
  });
}

/**
 * 숫자를 굴려 바꾼다 — 줄면 위로 빠지고 아래에서 새 숫자가, 늘면 거꾸로. 큰 티켓이 날아가는 중이면
 * 닿을 때까지 기다렸다가 굴린다. 처음 그릴 때(이전 값이 없으면)는 그냥 쓴다.
 */
function rollNumber(element, text) {
  const current = element.dataset.value;
  if (current === text) return;
  element.dataset.value = text;
  if (current === undefined || reduceMotion.matches) {
    element.classList.remove("roll");
    element.textContent = text;
    return;
  }
  const delay = Math.max(burstLandsAt - performance.now(), 0);
  const down = Number(text.replace(/\D/g, "")) < Number(current.replace(/\D/g, ""));
  element.classList.add("roll");
  element.classList.toggle("roll-down", down);
  element.style.setProperty("--roll-delay", `${Math.round(delay)}ms`);
  element.replaceChildren(textSpan(current, "roll-out"), textSpan(text, "roll-in"));
}

// ── 냐키 AI 채팅(티켓 한 장에 한 번) ───────────────────────────────────────
// 입력칸 — Enter로 보내고 Shift+Enter로 줄바꿈(한글 조합 중 Enter는 보내지 않는다). 답 글자는 main이
// "nyaki:ai-text"로 보내는 대로 그 말풍선에 붙인다. 끝까지 받은 문답만 다음 질문에 같이 보낸다.

async function refreshAi() {
  const status = await window.nyaki.aiStatus().catch(() => null);
  const plan = status?.plan ?? null;
  const next = status?.aiChat
    ? { aiChat: true, plan, tickets: status.tickets ?? null }
    : { aiChat: false, plan, tickets: null };
  // 묻는 중에 받은 값은 그 답이 끝나며 받는 값보다 오래됐다 — 그때는 쓸 수 있는지만 바꾼다.
  aiState = askingId && next.aiChat ? { ...next, tickets: aiState.tickets ?? next.tickets } : next;
  if (!aiState.aiChat) askContext = null;
  if (!chat.hidden) renderChat();
}

function outOfTickets() {
  return Boolean(aiState.tickets && aiState.tickets.left <= 0);
}

function renderComposer() {
  const say = lines();
  const on = aiState.aiChat;
  composer.classList.toggle("ai", on);
  composerLock.hidden = on;
  chatInput.hidden = !on;
  chatSend.hidden = !on;
  const empty = on && outOfTickets();
  chatInput.disabled = empty;
  chatInput.placeholder = empty ? say.noTickets : askContext ? say.askAboutPlaceholder : say.askPlaceholder;
  chatSend.disabled = empty || askingId !== null || chatInput.value.trim() === "";
  composerContext.hidden = !(on && askContext);
  if (on && askContext) {
    const close = document.createElement("button");
    close.type = "button";
    close.title = "빼기";
    close.setAttribute("aria-label", "붙인 글 빼기");
    close.textContent = "×";
    close.addEventListener("click", () => {
      askContext = null;
      renderComposer();
      chatInput.focus();
    });
    composerContext.replaceChildren(textSpan("읽은 글", "context-label"), textSpan(shorten(askContext.text, 40), "context-text"), close);
  } else {
    composerContext.replaceChildren();
  }
}

/** 입력칸은 쓴 만큼 늘어난다(네 줄쯤까지). 스크롤바는 그보다 길 때만 — 줄 높이가 소수(19.5px)라
 *  늘 1px쯤 모자라서, '스크롤 막대 항상 보기'인 맥에서는 한 줄에도 스크롤바가 생겼다. */
function growInput() {
  chatInput.style.height = "auto";
  chatInput.style.height = `${Math.min(chatInput.scrollHeight, 92)}px`;
  chatInput.style.overflowY = chatInput.scrollHeight > 92 ? "auto" : "hidden";
}

/** 물어보기로 읽은 글을 붙이면 입력칸에 먼저 넣어 두는 질문 — 그대로 보내거나 고쳐 쓴다. */
const ASK_DEFAULT = "이게 무슨 뜻이야?";

/** 읽은 줄의 "물어보기" — 원문 · 번역을 입력칸에 붙이고, 입력칸이 비어 있으면 기본 질문을 넣어 둔다. */
function askAbout(entry) {
  if (!aiState.aiChat) return;
  askContext = { text: entry.text ?? "", translation: translatedMeaning(entry) };
  renderComposer();
  if (!chatInput.value.trim()) {
    chatInput.value = ASK_DEFAULT;
    chatInput.dispatchEvent(new Event("input"));
  }
  chatInput.focus();
  // 커서는 끝에 — 이어 쓰거나 Enter로 바로 보낸다.
  chatInput.setSelectionRange(chatInput.value.length, chatInput.value.length);
}

/**
 * 서버에 보낼 질문 — 붙인 글이 있으면 위에 적는다. 모두 합쳐 MAX_QUESTION 안으로.
 * context = { text, translation, label } — label은 붙인 글의 이름(없으면 "화면에서 읽은 글").
 */
function withContext(question, context) {
  if (!context?.text) return question;
  const room = MAX_QUESTION - question.length - 30;
  if (room < 40) return question;
  const original = shorten(context.text, Math.min(600, room));
  let block = `${context.label ?? "화면에서 읽은 글"}:\n${original}`;
  const left = room - original.length;
  if (context.translation && left > 40) block += `\n번역:\n${shorten(context.translation, left - 10)}`;
  return `${block}\n\n${question}`;
}

function newAskId() {
  return `ask-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

async function sendQuestion() {
  if (!aiState.aiChat || askingId || outOfTickets()) return;
  const question = chatInput.value.trim();
  if (!question) return;
  const context = askContext;
  chatInput.value = "";
  growInput();
  askContext = null;
  await askQuestion(question, context);
}

/** 질문 하나를 냐키에게 보낸다(티켓 한 장) — 입력칸(sendQuestion)과 끌어 고른 글자의 '물어보기'가 같이 쓴다. */
async function askQuestion(question, context) {
  if (!aiState.aiChat || askingId || outOfTickets()) return;
  const content = withContext(question, context);
  const history = entries
    .filter((item) => item.type === "ask" && item.status === "done")
    .slice(-HISTORY_EXCHANGES)
    .flatMap((item) => [
      { role: "user", content: item.content },
      { role: "assistant", content: item.text },
    ]);
  const entry = {
    type: "ask",
    id: newAskId(),
    createdAt: new Date().toISOString(),
    question,
    quote: context?.text ? shorten(context.text, 60) : null,
    content,
    text: "",
    status: "waiting",
  };
  ticketBurst(chat, chatPlan.querySelector(".ticket-left"));
  askingId = entry.id;
  setMood("fighting");
  addEntry(entry);

  const end = await window.nyaki
    .askNyaki(entry.id, [...history, { role: "user", content }])
    .catch(() => ({ type: "error", message: lines().askOffline }));
  if (askingId === entry.id) askingId = null;
  if (end.type === "aborted") {
    // 지우기로 그만둔 것 — 이미 빠졌다.
  } else if (end.type === "done") {
    entry.status = "done";
    if (end.tickets) aiState = { ...aiState, tickets: end.tickets };
    setMood("happy");
    void saveAsk(entry);
  } else {
    entry.status = "failed";
    entry.text = end.message || lines().askOffline;
    setMood("normal");
    // 서버가 막은 이유(티켓 없음 · AI 꺼짐)를 머리말 · 입력칸에도 맞춘다.
    if (end.status === 403 || end.status === 429) void refreshAi();
  }
  if (!chat.hidden) renderChat({ toBottom: stickToBottom });
}

/** 캡처하면 바로 설명 듣기 — 냐키에게 보내는 질문(읽은 글 · 번역이 위에 붙는다). */
const EXPLAIN_QUESTION = "이 글을 설명해 줘. 중요한 단어나 표현도 알려 줘.";

/**
 * 캡처해서 읽은 글을 곧바로 설명해 달라고 묻는다(설정 '캡처하면 바로 설명 듣기', 티켓 한 장).
 * 로그인 전 · 티켓이 없을 때 · 다른 답을 받는 중이면 건너뛴다 — 읽은 글 · 번역만 보인다.
 * 번역이 늦게 오면 원문만 붙여 묻는다.
 */
function explainCapture(entry) {
  if (!prefs.captureExplain || !entry.text?.trim()) return;
  if (!aiState.aiChat || askingId || outOfTickets()) return;
  void askQuestion(EXPLAIN_QUESTION, { text: entry.text, translation: translatedMeaning(entry) });
}

/** 다 받은 문답을 기록에 남긴다 — 로그인했을 때만(서버). 못 남기면 답 아래에 작게 알린다. */
async function saveAsk(entry) {
  const result = await window.nyaki
    .saveAsk({
      id: entry.id,
      createdAt: entry.createdAt,
      question: entry.question,
      quote: entry.quote,
      prompt: entry.content,
      text: entry.text,
    })
    .catch(() => ({ ok: false }));
  // 그동안 지웠으면 그대로 둔다.
  if (!entries.includes(entry)) return;
  if (result.ok) entry.local = true;
  else if (!result.skipped) entry.note = lines().askNotSaved;
  else return;
  if (!chat.hidden) renderChat();
}

async function removeAsk(entry, element) {
  if (askingId === entry.id) {
    window.nyaki.cancelAsk(entry.id);
    askingId = null;
    setMood("normal");
  }
  // 기록에 남은 문답은 서버에서도 지운다.
  if (entry.local) return deleteEntry(entry, element);
  entries = entries.filter((item) => item !== entry);
  renderChat();
}

// ── 말풍선에서 단어 끌어 고르기 ────────────────────────────────
// 원문 · 번역 · AI 답 · 내 질문에서 짧은 글자를 끌어 고르면 위에 작은 메뉴가 뜬다.
// '단어 추가'는 그 단어 · 문장 · (있으면) 번역을 단어장에 추가 폼에 넣고, 'AI로 채우기'(티켓 한 장)는
// 폼이 열리자마자 AI가 나머지 칸을 채운다. '물어보기'(티켓 한 장)는 그 글자가 그 문장에서 무슨 뜻인지
// 곧바로 냐키에게 묻는다. 웹 냐키 채팅(web/src/lib/pick-word.ts)과 같은 규칙.

/** 단어로 받을 만큼 짧은 글자만(문단을 통째로 고른 건 단어가 아니다). */
const PICK_MAX = 40;
const SENTENCE_END = /[。．！？!?]/;
let pick = null;
let pickMenu = null;

/** 끌어 고를 수 있는 말풍선 — 어느 줄의 어느 글인지 적어 둔다. */
function pickable(element, entry, kind) {
  element.dataset.pick = kind;
  element.dataset.entry = entry.id;
  return element;
}

/**
 * text의 [start, end) 자리를 품은 한 문장. 문장부호(。！？)에서 자르고 끝 부호는 넣는다.
 * 줄바꿈은 원문(화면에서 읽은 글)이면 줄이 접힌 것일 뿐이라 넘고, 그 밖에는 문장 끝으로 본다.
 */
function sentenceAround(text, start, end, { lineBreaks = true } = {}) {
  const bound = (char) => SENTENCE_END.test(char) || (lineBreaks && char === "\n");
  let from = Math.max(0, Math.min(start, text.length));
  let to = Math.max(from, Math.min(end, text.length));
  while (from > 0 && !bound(text[from - 1])) from -= 1;
  while (to < text.length && !bound(text[to])) to += 1;
  if (to < text.length && text[to] !== "\n") to += 1;
  return joinLines(text.slice(from, to));
}

function hidePick() {
  pick = null;
  pickMenu?.remove();
  pickMenu = null;
}

function readPick() {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || !selection.rangeCount) {
    hidePick();
    return;
  }
  const range = selection.getRangeAt(0);
  const hostOf = (node) => (node instanceof Element ? node : node.parentElement)?.closest("[data-pick]") ?? null;
  const host = hostOf(range.startContainer);
  const picked = selection.toString();
  const term = picked.replace(/\s+/g, " ").trim();
  const entry = host ? entries.find((item) => item.id === host.dataset.entry) : null;
  if (!host || host !== hostOf(range.endContainer) || !entry || !term || term.length > PICK_MAX) {
    hidePick();
    return;
  }
  const before = document.createRange();
  before.selectNodeContents(host);
  before.setEnd(range.startContainer, range.startOffset);
  const start = before.toString().length;
  const text = host.textContent ?? "";
  const kind = host.dataset.pick;
  const sentence = sentenceAround(text, start, start + picked.length, { lineBreaks: kind !== "original" });
  pick = { entry, kind, term, sentence };
  showPickMenu(range.getBoundingClientRect());
}

function showPickMenu(rect) {
  pickMenu?.remove();
  const menu = document.createElement("div");
  menu.className = "pick-menu";
  menu.setAttribute("role", "menu");
  menu.setAttribute("aria-label", `고른 글자: ${pick.term}`);
  const item = (label, onClick) => {
    const element = document.createElement("button");
    element.type = "button";
    element.setAttribute("role", "menuitem");
    element.append(...(Array.isArray(label) ? label : [document.createTextNode(label)]));
    // 누르는 순간 고른 글자가 풀리지 않게.
    element.addEventListener("mousedown", (event) => event.preventDefault());
    element.addEventListener("click", onClick);
    return element;
  };
  const cost = () => {
    const element = document.createElement("span");
    element.className = "pick-cost";
    element.append(ticketIcon("pick-ticket"), document.createTextNode("1"));
    return element;
  };
  menu.append(item("단어 추가", () => addPicked(false)));
  if (aiState.aiChat) {
    const ai = item([document.createTextNode("AI로 채우기"), cost()], () => addPicked(true));
    ai.disabled = outOfTickets();
    // 하나씩만 묻는다 — 답을 받는 중이면 잠근다.
    const ask = item([document.createTextNode("물어보기"), cost()], askPicked);
    ask.disabled = outOfTickets() || Boolean(askingId);
    menu.append(ai, ask);
  }
  chat.append(menu);
  pickMenu = menu;
  const box = chat.getBoundingClientRect();
  const half = menu.offsetWidth / 2;
  const left = Math.min(Math.max(rect.left + rect.width / 2 - box.left, half + 8), box.width - half - 8);
  menu.style.left = `${left}px`;
  menu.style.top = `${Math.max(rect.top - box.top - 8, menu.offsetHeight + 8)}px`;
}

/** 고른 단어 → 단어장에 추가 폼. 원문에서 골랐으면 그 줄(사진 · 번역)과 이어 둔다. */
function addPicked(ai) {
  if (!pick) return;
  const { entry, kind, term, sentence } = pick;
  hidePick();
  window.getSelection()?.removeAllRanges();
  let example = sentence === term ? "" : sentence;
  // 냐키 답에서 골랐으면 일본어 예문 끝에 붙은 냐키 말끝(…なさい냥. · …だ다냥)은 뗀다.
  if (kind === "answer") example = example.replace(/([\u3040-\u30ff\u3400-\u9fff々ー。！？…」』）])\s*(?:다)?냥[.!?~]*$/u, "$1");
  let exampleMeaning = "";
  if (entry.type === "read") {
    const original = joinLines(entry.text);
    const translated = translatedMeaning(entry);
    if (kind === "translation") {
      // 번역에서 골랐으면 원문을 예문으로, 번역을 예문 뜻으로.
      example = original;
      exampleMeaning = translated;
    } else if (sentence === original) {
      exampleMeaning = translated;
    }
  }
  // 이 맥에 남은 줄이면 그 줄과 이어 둔다(사진 · 넣은 뒤 알림). 아니면 직접 넣은 단어처럼.
  openWordForm(entry.type === "read" && entry.local ? entry : null, { term, example, exampleMeaning, ai });
}

/**
 * 고른 글자 → 곧바로 냐키에게 묻는다(티켓 한 장). "「글자」 이 문장에서 무슨 뜻이야?"에 그 문장을 붙인다.
 * 읽은 글에서 문장이 원문 전체면 번역도 붙인다. 문장 전체를 골랐으면 문장 없이 "「글자」 무슨 뜻이야?".
 */
function askPicked() {
  if (!pick) return;
  const { entry, kind, term, sentence } = pick;
  hidePick();
  window.getSelection()?.removeAllRanges();
  const inSentence = Boolean(sentence) && sentence !== term;
  const question = inSentence ? `「${term}」 이 문장에서 무슨 뜻이야?` : `「${term}」 무슨 뜻이야?`;
  let context = null;
  if (inSentence) {
    const read = entry.type === "read" && kind !== "translation";
    context = {
      text: sentence,
      translation: read && sentence === joinLines(entry.text) ? translatedMeaning(entry) : "",
      label: read ? "화면에서 읽은 글" : "문장",
    };
  }
  void askQuestion(question, context);
}

chatList.addEventListener("pointerup", () => {
  // 끌기를 끝낸 뒤에 고른 범위가 정해진다.
  setTimeout(readPick, 0);
});
chatList.addEventListener("keyup", (event) => {
  if (event.shiftKey) readPick();
});
chatList.addEventListener("scroll", hidePick);
document.addEventListener("selectionchange", () => {
  const selection = window.getSelection();
  if (pick && (!selection || selection.isCollapsed)) hidePick();
});

window.nyaki.onAiText((requestId, text) => {
  const entry = entries.find((item) => item.type === "ask" && item.id === requestId);
  if (!entry || askingId !== requestId) return;
  const first = entry.status === "waiting";
  entry.text += text;
  entry.status = "streaming";
  if (chat.hidden) return;
  // 첫 글자 때만 다시 그린다(점 세 개 → 말풍선). 그 뒤로는 그 말풍선 글만 바꾼다.
  const element = first ? null : chatList.querySelector(`[data-ask="${requestId}"]`);
  if (element) {
    // 오는 중에도 **굵게** 를 기호 없이 굵게 — 다 온 뒤(renderChat)와 같은 모양.
    element.replaceChildren(...answerNodes(entry.text));
    if (stickToBottom) chatList.scrollTop = chatList.scrollHeight;
  } else {
    renderChat();
  }
});

chatInput.addEventListener("input", () => {
  growInput();
  chatSend.disabled = outOfTickets() || askingId !== null || chatInput.value.trim() === "";
});
chatInput.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || event.shiftKey || event.isComposing || event.keyCode === 229) return;
  event.preventDefault();
  void sendQuestion();
});
chatSend.addEventListener("click", () => void sendQuestion());

function textSpan(text, className) {
  const span = document.createElement("span");
  span.className = className;
  span.textContent = text;
  return span;
}

chatPlan.addEventListener("click", () => {
  if (!aiState.aiChat && aiState.plan === "free") window.nyaki.openPricing();
});

/** 채팅 전체를 다시 그린다(많아야 백몇십 줄). */
function renderChat({ toBottom = false } = {}) {
  renderHead();
  renderComposer();
  renderNotice();
  const rows = [];
  let lastDay = null;
  if (!chatState.loading) {
    // 맨 위 시각이 첫 줄의 날짜를 이미 말한다 — 같은 날이면 날짜 줄을 또 넣지 않는다.
    const date = introDate();
    rows.push(...introRows(date));
    lastDay = date.toDateString();
  }
  for (const entry of entries) {
    const date = new Date(entry.createdAt);
    const day = Number.isNaN(date.getTime()) ? null : date.toDateString();
    if (day && day !== lastDay) {
      rows.push(dayRow(date));
      lastDay = day;
    }
    if (entry.type === "read") rows.push(...readRows(entry));
    else if (entry.type === "ask") rows.push(...askRows(entry));
    else if (entry.type === "word") {
      rows.push(...(entry.added ?? []).map((added) => addedRow(entry, added)));
      // 사진만 못 붙였을 때(이번 실행에서만)
      if (entry.note) rows.push(nyakiRow([[[textBlock(entry.note, "msg-text")]]]));
    }
    else {
      const under = entry.permission
        ? [permissionActions()]
        : entry.review
          ? [actionsRow([["지금 하기", startReview, true]])]
          : [];
      rows.push(nyakiRow([[[textBlock(entry.text, "msg-text")]]], under));
    }
  }
  const keepBottom = toBottom || stickToBottom;
  const scrollTop = chatList.scrollTop;
  chatList.replaceChildren(...rows);
  if (keepBottom) {
    chatList.scrollTop = chatList.scrollHeight;
    stickToBottom = true;
  } else {
    chatList.scrollTop = scrollTop;
  }
}

document.getElementById("chat-close").addEventListener("click", closeChat);
document.getElementById("chat-read").addEventListener("click", () => window.nyaki.readScreen());
document.getElementById("chat-word").addEventListener("click", () => openWordForm(null));
document.getElementById("chat-review").addEventListener("click", startReview);
document.getElementById("chat-books").addEventListener("click", openBooks);
document.getElementById("chat-settings").addEventListener("click", openSettings);
document.getElementById("chat-stats").addEventListener("click", openStats);
document.getElementById("chat-wide").addEventListener("click", () => void toggleWide());

// ── 크게 보기 ─────────────────────────────────────────────
// 머리말 톱니 왼쪽 단추 — 채팅 창(복습 · 단어장에 추가 · 설정 포함)을 340 → 600으로. main이 창을 왼쪽으로
// 넓히고 캐릭터는 화면의 같은 자리에 둔다. 높이는 그대로. 고른 값은 설정(chatWide)에 남는다.
const wideButton = document.getElementById("chat-wide");
const WIDE_CHAT_WIDTH = 600;
const WIDE_ICONS = {
  off: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 5h5v5M10 19H5v-5M19 5l-5.5 5.5M5 19l5.5-5.5" /></svg>',
  on: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 10h-5V5M5 14h5v5M14 10l5.5-5.5M10 14l-5.5 5.5" /></svg>',
};

/** 크게 보기 단추 모양 — 채팅 머리말과 복습 머리말 단추가 같이 쓴다. */
function setWideLook(element, on) {
  element.innerHTML = on ? WIDE_ICONS.on : WIDE_ICONS.off;
  const label = on ? "작게 보기" : "크게 보기";
  element.title = label;
  element.setAttribute("aria-label", label);
  element.setAttribute("aria-pressed", String(on));
}

function applyWide() {
  const on = Boolean(prefs.chatWide);
  document.body.classList.toggle("chat-wide", on);
  for (const element of [wideButton, ...document.querySelectorAll(".review-wide")]) setWideLook(element, on);
  placePanel();
}

/** 창이 min만큼 넓어지길 기다린다(조금 기다려도 안 되면 그냥 간다). */
function waitForWidth(min) {
  if (window.innerWidth >= min) return Promise.resolve();
  return new Promise((resolve) => {
    const check = () => {
      if (window.innerWidth >= min) done();
    };
    const done = () => {
      window.removeEventListener("resize", check);
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(done, 400);
    window.addEventListener("resize", check);
  });
}

/** 채팅 너비가 바뀌는 움직임의 길이 — style.css .chat transition과 같다. */
const WIDE_MS = 280;

/** 채팅 너비 움직임이 끝나길 기다린다(동작 줄이기 · 닫힌 채팅이면 바로). */
function waitForChatWidth() {
  if (chat.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) return Promise.resolve();
  return new Promise((resolve) => {
    const done = (event) => {
      // 안쪽(복습 진행 막대 등)에서 올라온 transitionend는 넘긴다.
      if (event && (event.target !== chat || event.propertyName !== "width")) return;
      chat.removeEventListener("transitionend", done);
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(done, WIDE_MS + 80);
    chat.addEventListener("transitionend", done);
  });
}

async function toggleWide() {
  const next = !prefs.chatWide;
  // 좁힐 때는 채팅이 다 줄어든 뒤에 창을 줄인다. 넓힐 때는 창이 넓어진 뒤에 채팅을 넓힌다(왼쪽이 잘리지 않게).
  if (!next) {
    prefs = { ...prefs, chatWide: false };
    applyWide();
    await waitForChatWidth();
  }
  const saved = await window.nyaki.setPref("chatWide", next).catch(() => null);
  if (saved) prefs = { ...prefs, ...saved };
  if (prefs.chatWide) await waitForWidth(WIDE_CHAT_WIDTH + EDGE_X * 2);
  applyWide();
}

applyWide();
window.addEventListener("resize", placePanel);

// ── 설정 ─────────────────────────────────────────────────
// 머리말 오른쪽 톱니(또는 메뉴 막대 "설정…") → 채팅을 덮는 밝은 화면(단어장에 추가 폼보다 위).
// 계정 — 로그인한 이메일 · 로그아웃(로그인 전이면 로그인, 기다리는 중이면 취소). 단어장에 추가 —
// 캡처한 줄에서 폼을 열 때의 토글 둘(사진 · 예문). 바로가기 — nyaki.kr. 기록 — 모두 지우기
// (한 번 누르면 확인 말, 한 번 더 누르면 지운 뒤 채팅으로 돌아간다).

/** 열려 있으면 { account: { status: "in" | "waiting" | "out", email? } | null(확인 중), clearArmedUntil, clearing } */
let settings = null;

function openSettings() {
  if (settings) return;
  // sizeDirect: '한 번에 볼 카드'의 [직접]을 눌렀는지(설정을 다시 그려도 칸이 열려 있게).
  settings = { account: null, clearArmedUntil: 0, clearing: false, sizeDirect: false };
  renderSettings();
  void loadAccount();
}

function closeSettings() {
  settings = null;
  settingsSheet.hidden = true;
  settingsSheet.replaceChildren();
}

async function loadAccount() {
  const state = settings;
  if (!state) return;
  const account = await window.nyaki.getAccount().catch(() => ({ status: "out" }));
  if (settings !== state) return;
  state.account = account;
  renderSettings();
}

/** 설정 묶음 — 작은 이름과 흰 카드(설명 · 단추 줄) */
function settingsGroup(title, ...children) {
  const group = document.createElement("section");
  group.className = "settings-group";
  const card = document.createElement("div");
  card.className = "settings-card";
  card.append(...children);
  group.append(sheetText(title, "settings-label"), card);
  return group;
}

/** 켜고 끄는 줄 — 이름 · 스위치, 그 아래 설명. 바꾸면 main.js settings.json에 남는다. */
function settingsToggle(label, help, key) {
  const row = document.createElement("label");
  row.className = "settings-toggle";
  const name = document.createElement("span");
  name.className = "settings-toggle-name";
  name.textContent = label;
  const box = document.createElement("input");
  box.type = "checkbox";
  box.setAttribute("role", "switch");
  box.checked = Boolean(prefs[key]);
  box.addEventListener("change", async () => {
    prefs = { ...prefs, [key]: box.checked };
    renderSettings();
    const saved = await window.nyaki.setPref(key, box.checked).catch(() => null);
    if (saved) prefs = { ...prefs, ...saved };
  });
  row.append(name, box);
  const wrap = document.createElement("div");
  wrap.className = "settings-item";
  wrap.append(row, sheetText(help, "settings-text"));
  return wrap;
}

/** 고르는 줄 — 이름 · 칸 단추(고른 칸만 먹색), 그 아래 설명. 바꾸면 바로 화면에 쓰고 settings.json에 남긴다. */
function settingsChoice(label, help, key, options) {
  const row = document.createElement("div");
  row.className = "settings-toggle";
  const name = document.createElement("span");
  name.className = "settings-toggle-name";
  name.textContent = label;
  const choice = document.createElement("div");
  choice.className = "settings-choice";
  choice.setAttribute("role", "group");
  choice.setAttribute("aria-label", label);
  for (const [value, text] of options) {
    const option = document.createElement("button");
    option.type = "button";
    option.textContent = text;
    option.setAttribute("aria-pressed", String(prefs[key] === value));
    option.addEventListener("click", async () => {
      if (prefs[key] === value) return;
      prefs = { ...prefs, [key]: value };
      applyLook();
      renderSettings();
      const saved = await window.nyaki.setPref(key, value).catch(() => null);
      if (saved) prefs = { ...prefs, ...saved };
    });
    choice.append(option);
  }
  row.append(name, choice);
  const wrap = document.createElement("div");
  wrap.className = "settings-item";
  wrap.append(row, sheetText(help, "settings-text"));
  return wrap;
}

/**
 * 숫자를 적는 줄 — 이름 · 칸(단위), 그 아래 설명. 칸을 벗어나거나 Enter를 누르면 범위 안의 정수로 맞춰
 * settings.json에 남긴다(설정 화면은 다시 그리지 않는다 — 적던 칸을 잃지 않게).
 */
function settingsNumber(label, help, key, { min, max, unit }) {
  const row = document.createElement("label");
  row.className = "settings-toggle";
  const name = document.createElement("span");
  name.className = "settings-toggle-name";
  name.textContent = label;
  row.append(name, numberField(label, key, { min, max, unit }));
  const wrap = document.createElement("div");
  wrap.className = "settings-item";
  wrap.append(row, sheetText(help, "settings-text"));
  return wrap;
}

/** 숫자 칸(단위) — 칸을 벗어나거나 Enter를 누르면 범위 안의 정수로 맞춰 남긴다. 비우면 그대로. */
function numberField(label, key, { min, max, unit }) {
  const field = document.createElement("span");
  field.className = "settings-number";
  const input = document.createElement("input");
  input.type = "number";
  input.inputMode = "numeric";
  input.min = String(min);
  input.max = String(max);
  input.step = "1";
  input.value = String(prefs[key]);
  input.setAttribute("aria-label", `${label}(${unit})`);
  const commit = async () => {
    const typed = Math.round(Number(input.value));
    const next = input.value.trim() && Number.isFinite(typed) ? Math.min(max, Math.max(min, typed)) : prefs[key];
    input.value = String(next);
    if (next === prefs[key]) return;
    prefs = { ...prefs, [key]: next };
    const saved = await window.nyaki.setPref(key, next).catch(() => null);
    if (saved) prefs = { ...prefs, ...saved };
  };
  input.addEventListener("change", () => void commit());
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") input.blur();
  });
  const suffix = document.createElement("span");
  suffix.textContent = unit;
  field.append(input, suffix);
  return field;
}

/** 한 번에 볼 카드 — 고르는 수와 직접 적는 범위(main.js PREF_NUMBERS · 휴대폰 냐키와 같다). */
const REVIEW_SIZE_PICKS = [5, 10, 20];
const REVIEW_SIZE_RANGE = { min: 1, max: 200, unit: "장" };

/**
 * 한 번에 볼 카드 — [5장] [10장] [20장] [직접]. [직접]을 누르거나 5 · 10 · 20이 아닌 수면 그 아래에
 * '직접 적기' 칸(1~200장)이 열린다.
 */
function settingsReviewSize(help) {
  const label = "한 번에 볼 카드";
  const picked = REVIEW_SIZE_PICKS.includes(prefs.reviewSize);
  const direct = Boolean(settings?.sizeDirect) || !picked;
  const row = document.createElement("div");
  row.className = "settings-toggle";
  const name = document.createElement("span");
  name.className = "settings-toggle-name";
  name.textContent = label;
  const choice = document.createElement("div");
  choice.className = "settings-choice";
  choice.setAttribute("role", "group");
  choice.setAttribute("aria-label", label);
  const option = (text, pressed, onClick) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    button.setAttribute("aria-pressed", String(pressed));
    button.addEventListener("click", onClick);
    choice.append(button);
  };
  for (const size of REVIEW_SIZE_PICKS) {
    option(`${size}장`, !direct && prefs.reviewSize === size, async () => {
      if (settings) settings.sizeDirect = false;
      const changed = prefs.reviewSize !== size;
      prefs = { ...prefs, reviewSize: size };
      renderSettings();
      if (!changed) return;
      const saved = await window.nyaki.setPref("reviewSize", size).catch(() => null);
      if (saved) prefs = { ...prefs, ...saved };
    });
  }
  option("직접", direct, () => {
    if (settings) settings.sizeDirect = true;
    renderSettings();
    settingsSheet.querySelector(".settings-review-size input")?.focus();
  });
  row.append(name, choice);
  const wrap = document.createElement("div");
  wrap.className = "settings-item";
  wrap.append(row);
  if (direct) {
    const line = document.createElement("label");
    line.className = "settings-toggle settings-review-size";
    const lineName = document.createElement("span");
    lineName.className = "settings-toggle-name";
    lineName.textContent = "직접 적기";
    line.append(lineName, numberField(label, "reviewSize", REVIEW_SIZE_RANGE));
    wrap.append(line);
  }
  wrap.append(sheetText(help, "settings-text"));
  return wrap;
}

/** 정한 시각 — 4개까지, 처음엔 오후 6시 하나(main.js · 휴대폰 냐키와 같다). */
const MAX_REVIEW_TIMES = 4;
// [+ 시각 추가]로 더할 시각 — 아직 없는 것 중 아침 9시 · 낮 12시 · 밤 9시 · 아침 7시 순으로(휴대폰과 같다).
const NEW_TIME_PICKS = ["09:00", "12:00", "21:00", "07:00", "15:00", "22:00"];

/** "18:00" → "오후 6:00" */
function timeLabel(value) {
  const [hour, minute] = value.split(":");
  const h = Number(hour);
  return `${h < 12 ? "오전" : "오후"} ${h % 12 || 12}:${minute}`;
}

async function saveReviewTimes(times) {
  const next = [...new Set(times)].sort();
  prefs = { ...prefs, reviewTimes: next };
  renderSettings();
  const saved = await window.nyaki.setPref("reviewTimes", next).catch(() => null);
  if (saved) prefs = { ...prefs, ...saved };
}

/**
 * 정한 시각 칸 — 시각마다 칸(맥의 시각 고르기) · ×(하나뿐이면 없다), 끝에 [+ 시각 추가].
 * 칸은 벗어날 때 저장한다(적는 중에 다시 그리면 적던 칸을 잃는다). 비우면 원래대로.
 */
function settingsTimes() {
  const row = document.createElement("div");
  row.className = "settings-times";
  row.setAttribute("role", "group");
  row.setAttribute("aria-label", "알림 시각");
  const times = prefs.reviewTimes;
  const inputs = [];
  const commit = () => {
    const values = inputs.map((input) => input.value);
    if (values.some((value) => !/^([01]\d|2[0-3]):[0-5]\d$/.test(value))) {
      renderSettings();
      return;
    }
    const next = [...new Set(values)].sort();
    if (next.join() === times.join()) return;
    void saveReviewTimes(next);
  };
  times.forEach((value, index) => {
    const chip = document.createElement("span");
    chip.className = "settings-time";
    const input = document.createElement("input");
    input.type = "time";
    input.value = value;
    input.setAttribute("aria-label", `알림 시각 ${index + 1}`);
    input.addEventListener("blur", commit);
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") input.blur();
    });
    inputs.push(input);
    chip.append(input);
    if (times.length > 1) {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "×";
      remove.setAttribute("aria-label", `${timeLabel(value)} 빼기`);
      // 칸을 벗어나며 저장하는 것과 겹치지 않게 — 누르는 순간 칸에서 나가지 않는다.
      remove.addEventListener("mousedown", (event) => event.preventDefault());
      remove.addEventListener("click", () => void saveReviewTimes(times.filter((_, at) => at !== index)));
      chip.append(remove);
    }
    row.append(chip);
  });
  if (times.length < MAX_REVIEW_TIMES) {
    const add = document.createElement("button");
    add.type = "button";
    add.className = "settings-time-add";
    add.textContent = "+ 시각 추가";
    add.addEventListener("click", () => {
      const pick = NEW_TIME_PICKS.find((value) => !times.includes(value)) ?? "08:00";
      void saveReviewTimes([...times, pick]);
    });
    row.append(add);
  }
  const wrap = document.createElement("div");
  wrap.className = "settings-item";
  wrap.append(row);
  return wrap;
}

const EMPHASIS_STYLES = [
  ["emphasisBold", "bold", "굵게"],
  ["emphasisUnderline", "underline", "밑줄"],
  ["emphasisHighlight", "highlight", "형광"],
];

/** 강조 모양 — 굵게 · 밑줄 · 형광 중 여럿(마지막 하나는 끌 수 없다). 아래에 칠한 예문 보기. */
function settingsEmphasisStyle() {
  const row = document.createElement("div");
  row.className = "settings-toggle";
  const choice = document.createElement("div");
  choice.className = "settings-choice";
  choice.setAttribute("role", "group");
  choice.setAttribute("aria-label", "강조 모양");
  for (const [key, kind, label] of EMPHASIS_STYLES) {
    const option = document.createElement("button");
    option.type = "button";
    option.setAttribute("aria-pressed", String(Boolean(prefs[key])));
    const sample = document.createElement(kind === "bold" ? "b" : kind === "underline" ? "u" : "mark");
    sample.textContent = label;
    option.append(sample);
    option.addEventListener("click", async () => {
      const on = !prefs[key];
      if (!on && EMPHASIS_STYLES.filter(([name]) => prefs[name]).length <= 1) return;
      prefs = { ...prefs, [key]: on };
      renderSettings();
      const saved = await window.nyaki.setPref(key, on).catch(() => null);
      if (saved) prefs = { ...prefs, ...saved };
    });
    choice.append(option);
  }
  row.append(textSpan("모양", "settings-toggle-name"), choice);
  const preview = document.createElement("p");
  preview.className = "settings-sample";
  const flags = emphasisFlags() ?? PLAIN;
  setEditorMarkup(preview, `どうにかして${wrapInline("脱出", flags)}しないと。`);
  const wrap = document.createElement("div");
  wrap.className = "settings-item";
  wrap.append(row, preview);
  return wrap;
}

function renderSettings() {
  const state = settings;
  if (!state) return;
  const say = lines();

  const head = document.createElement("header");
  head.className = "sheet-head";
  const back = document.createElement("button");
  back.type = "button";
  back.className = "chat-icon";
  back.title = "돌아가기";
  back.setAttribute("aria-label", "돌아가기");
  back.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>';
  back.addEventListener("click", closeSettings);
  const title = sheetText("설정", "sheet-title");
  title.id = "settings-title";
  head.append(back, title);

  const body = document.createElement("div");
  body.className = "sheet-body";

  // 휴대폰 냐키 설정과 같은 순서 — 화면 → (단어장에 추가) → 복습 → 복습 알림 → (AI) → 기록 → 계정 → 더 보기.
  // 괄호는 맥에만 있는 묶음이다.

  // 화면 — 스킨, 미니멀이면 밝기도
  const look = [
    settingsChoice("스킨", say.skinHelp(prefs.skin), "skin", [
      ["minimal", "미니멀"],
      ["nyaki", "냐키"],
    ]),
  ];
  if (prefs.skin !== "nyaki") {
    look.push(
      settingsChoice("밝기", say.themeHelp, "theme", [
        ["system", "시스템"],
        ["light", "라이트"],
        ["dark", "다크"],
      ]),
    );
  }
  // 맥을 켜면 냐키도 — 설치한 앱에서만(커서로 켠 개발 버전은 로그인 항목에 넣지 않는다)
  if (prefs.packaged) look.push(settingsToggle("맥을 켜면 냐키도 켜기", say.loginHelp, "openAtLogin"));
  body.append(settingsGroup("화면", ...look));

  // 단어장에 추가 — 캡처한 줄에서 폼을 열 때
  body.append(
    settingsGroup(
      "단어장에 추가",
      settingsToggle("고른 화면을 카드 사진으로", say.prefPhotoHelp, "capturePhoto"),
      settingsToggle("읽은 글자를 예문으로", say.prefExampleHelp(prefs.captureAsExample), "captureAsExample"),
    ),
  );

  // 복습 — 한 번에 볼 카드(5 · 10 · 20장 또는 직접 1~200장) · 랜덤 섞기 · 예문 먼저 보기 · 사진을 카드 배경으로
  body.append(
    settingsGroup(
      "복습",
      settingsReviewSize(say.reviewSizeHelp),
      settingsToggle("랜덤 섞기", say.reviewShuffleHelp, "reviewShuffle"),
      settingsToggle("예문 먼저 보기", say.reviewExampleFrontHelp, "reviewExampleFront"),
      settingsToggle("사진을 카드 배경으로", say.reviewPhotoBgHelp, "reviewPhotoBg"),
    ),
  );

  // 복습 알림 — 켜고 끄기, 켜면 알리는 때(정한 시각 · 간격마다) · 알리는 곳. 정한 시각이면 시각 칸,
  // 간격마다면 간격(분) · 밤에는 쉬기(휴대폰 냐키와 같다).
  const remindParts = [settingsToggle("복습 알림", say.reviewRemindHelp, "reviewRemind")];
  if (prefs.reviewRemind) {
    const everyMode = prefs.reviewMode === "every";
    remindParts.push(
      settingsChoice("알리는 때", everyMode ? say.reviewModeEveryHelp : say.reviewTimesHelp, "reviewMode", [
        ["times", "정한 시각"],
        ["every", "간격마다"],
      ]),
    );
    if (everyMode) {
      remindParts.push(settingsNumber("알림 간격", say.reviewEveryHelp, "reviewEvery", { min: 5, max: 1440, unit: "분" }));
    } else {
      remindParts.push(settingsTimes());
    }
    remindParts.push(
      settingsChoice("알리는 곳", say.reviewAlertHelp, "reviewAlert", [
        ["bubble", "말풍선"],
        ["notify", "맥 알림"],
        ["both", "둘 다"],
      ]),
    );
    if (everyMode) remindParts.push(settingsToggle("밤에는 쉬기", say.reviewQuietHelp, "reviewQuiet"));
  }
  body.append(settingsGroup("복습 알림", ...remindParts));

  // AI — 티켓 효과(쓸 때 찢기 · 받을 때 날아오기), 캡처하면 바로 설명 듣기, AI로 채우기가 예문 속 단어를
  // 칠할지 · 어떤 모양으로
  const aiParts = [
    settingsToggle("티켓 효과", say.burstHelp, "ticketBurst"),
    settingsToggle("캡처하면 바로 설명 듣기", say.explainHelp, "captureExplain"),
    settingsToggle("예문 속 단어 강조", say.emphasisHelp, "aiEmphasis"),
  ];
  if (prefs.aiEmphasis) aiParts.push(settingsEmphasisStyle());
  body.append(settingsGroup("AI", ...aiParts));

  // 기록
  const armed = Date.now() < state.clearArmedUntil;
  const clear = button(armed ? "지우기" : "기록 모두 지우기", () => void clearAllHistory(state));
  clear.className = armed ? "danger armed" : "danger";
  clear.disabled = state.clearing;
  const clearRow = document.createElement("div");
  clearRow.className = "msg-actions";
  clearRow.append(clear);
  body.append(
    settingsGroup(
      "기록",
      sheetText(
        armed ? say.clearArmed : chatState.loggedIn ? say.historyAccount : say.historyHere,
        `settings-text${armed ? " warn" : ""}`,
      ),
      clearRow,
    ),
  );

  // 계정
  const account = state.account;
  const accountParts = [];
  if (!account) {
    accountParts.push(sheetText(say.accountLoading, "settings-text"));
  } else if (account.status === "in") {
    accountParts.push(
      sheetText(account.email || "웹 냐키 계정", "settings-email"),
      sheetText(say.accountIn, "settings-text"),
      actionsRow([["로그아웃", () => window.nyaki.logout()]]),
    );
  } else if (account.status === "waiting") {
    accountParts.push(
      sheetText(say.accountWaiting, "settings-text"),
      actionsRow([["로그인 취소", () => window.nyaki.cancelLogin()]]),
    );
  } else {
    accountParts.push(
      sheetText(say.accountOut, "settings-text"),
      actionsRow([["웹 냐키 계정으로 로그인", () => window.nyaki.login(), true]]),
    );
  }
  body.append(settingsGroup("계정", ...accountParts));

  // 더 보기 — 웹 화면(브라우저로 연다). 휴대폰 설정의 '더 보기'와 같은 세 줄.
  const links = document.createElement("nav");
  links.className = "settings-links";
  links.setAttribute("aria-label", "웹 화면");
  for (const [label, open] of [
    ["단어장", () => window.nyaki.openWeb("word-books")],
    ["마이페이지 · 모든 설정", () => window.nyaki.openWeb("my")],
    ["요금제", () => window.nyaki.openPricing()],
  ]) {
    const link = document.createElement("button");
    link.type = "button";
    link.textContent = label;
    link.addEventListener("click", open);
    links.append(link);
  }
  body.append(settingsGroup("더 보기", links));

  // 토글 · 고르기로 다시 그려도 보던 자리 그대로 — 새 본문으로 바꾸면 스크롤이 맨 위로 간다.
  const scrollTop = settingsSheet.querySelector(".sheet-body")?.scrollTop ?? 0;
  settingsSheet.replaceChildren(head, body);
  settingsSheet.hidden = false;
  body.scrollTop = scrollTop;
}

async function clearAllHistory(state) {
  if (settings !== state || state.clearing) return;
  if (Date.now() >= state.clearArmedUntil) {
    state.clearArmedUntil = Date.now() + 3000;
    renderSettings();
    setTimeout(() => {
      if (settings === state) renderSettings();
    }, 3100);
    return;
  }
  state.clearArmedUntil = 0;
  state.clearing = true;
  renderSettings();
  closeWordForm();
  const ok = await window.nyaki.clearHistory();
  if (ok) entries = entries.filter((entry) => entry.type === "read" && entry.status === "reading");
  else entries.push({ type: "say", text: lines().clearError, createdAt: new Date().toISOString() });
  if (settings === state) closeSettings();
  renderChat({ toBottom: true });
}

// ── 단어장에 추가 ─────────────────────────────────────────
// 냐키 답의 "단어장에 추가" → 채팅을 덮는 폼. 웹 단어 추가 폼(web/src/components/word-form.tsx)과
// 같은 칸 · 같은 검사이고, 원문은 단어, 번역은 의미에 미리 채운다(모두 고칠 수 있다). 사진은 고른
// 화면이 먼저 들어 있고, 웹처럼 바꾸기(맥에서 파일 고르기) · 빼기 · 넣기, 그리고 화면 캡처(글자 읽기와
// 같은 선택 화면으로 찍기)를 한다. 넣고 나면 냐키가 메시지로 알려 준다(addedRow) — 무료 사진을 다
// 쓴 계정은 웹처럼 요금제 안내만 본다(photosFull). 폼은 늘 어둡게 그린다(style.css .save-sheet).
// 서식(굵게 · 형광 · 밑줄)은 아직 없다 — 웹에서 고칠 수 있다.
// 로그인 전이면 로그인부터(로그인하면 기록을 다시 불러오면서 이 폼도 다시 그린다).
// 캡처 없이 "단어 추가"(아래 칸의 단어 단추 · 메뉴 막대)로 열면 빈 칸에 사진 없이 시작하고, 넣으면
// 냐키 알림 한 줄(entry.type "word")로 남는다.

/** 칸 — [키, 이름, 여러 줄인지, 자리 표시(웹과 같다)] */
// ── 서식 칸(굵게 · 밑줄 · 형광) ─────────────────────────────
// 저장 값은 웹과 같은 기호다 — **굵게** · ==형광== · ++밑줄++(겹치면 바깥부터 굵게 · 형광 · 밑줄,
// web/src/lib/cloze.ts parseInline · cloze-doc.ts). 칸은 contenteditable이고 <b> · <mark> · <u>로 그린다.
// 서식을 걸 때는 DOM을 직접 고치지 않는다 — 글자마다의 서식을 바꾸고 칸을 다시 그린 뒤 고른 곳을 되살린다.

const INLINE_RE = /\*\*([\s\S]+?)\*\*|==([\s\S]+?)==|\+\+([\s\S]+?)\+\+/g;
const PLAIN = { bold: false, highlight: false, underline: false };
const FORMAT_KINDS = ["bold", "highlight", "underline"];

/** 기호 → 조각 [{ text, bold, highlight, underline }]. 겹친 서식도 푼다(웹 parseInline과 같다). */
function parseInline(text, outer = PLAIN) {
  const out = [];
  let cursor = 0;
  for (const match of text.matchAll(INLINE_RE)) {
    if (match.index > cursor) out.push({ ...outer, text: text.slice(cursor, match.index) });
    out.push(
      ...parseInline(match[1] ?? match[2] ?? match[3], {
        bold: outer.bold || match[1] !== undefined,
        highlight: outer.highlight || match[2] !== undefined,
        underline: outer.underline || match[3] !== undefined,
      }),
    );
    cursor = match.index + match[0].length;
  }
  if (cursor < text.length) out.push({ ...outer, text: text.slice(cursor) });
  return out;
}

/** 서식 기호를 걷어 낸 글자 — 꼭 써야 하는 칸 검사 · AI에 보낼 글. */
function stripInline(text) {
  return parseInline(String(text ?? ""))
    .map((token) => token.text)
    .join("");
}

/** 글자 한 덩어리를 서식대로 감싼다 — 바깥부터 굵게 · 형광 · 밑줄. 빈칸뿐이면 감싸지 않는다. */
function wrapInline(text, flags) {
  if (!text.trim()) return text;
  let out = text;
  if (flags.underline) out = `++${out}++`;
  if (flags.highlight) out = `==${out}==`;
  if (flags.bold) out = `**${out}**`;
  return out;
}

/** 조각 → 기호. 서식이 같은 조각은 이어 붙이고, 기호가 줄을 넘지 않게 줄마다 감싼다. */
function toMarkup(tokens) {
  const merged = [];
  for (const token of tokens) {
    if (!token.text) continue;
    const last = merged.at(-1);
    if (last && FORMAT_KINDS.every((kind) => last[kind] === token[kind])) last.text += token.text;
    else merged.push({ ...token });
  }
  return merged
    .map((token) =>
      token.text
        .split("\n")
        .map((part) => wrapInline(part, token))
        .join("\n"),
    )
    .join("");
}

/** 태그 · 글자 모양으로 서식을 읽는다 — 지우고 쓰는 동안 크롬이 <span style>을 만들기도 한다. */
function inlineFlags(element, flags) {
  const tag = element.nodeName;
  const style = element.style;
  const weight = style?.fontWeight ?? "";
  const decoration = `${style?.textDecorationLine ?? ""} ${style?.textDecoration ?? ""}`;
  const background = style?.backgroundColor ?? "";
  return {
    bold: flags.bold || tag === "B" || tag === "STRONG" || weight === "bold" || Number(weight) >= 600,
    highlight:
      flags.highlight || tag === "MARK" || (background !== "" && background !== "transparent" && background !== "rgba(0, 0, 0, 0)"),
    underline: flags.underline || tag === "U" || decoration.includes("underline"),
  };
}

/** 칸의 글 → 조각. 줄바꿈은 <br>. trimEnd면 맨 끝 빈 줄을 붙잡아 두던 <br> 하나는 뺀다. */
function editorTokens(root, trimEnd = true) {
  const out = [];
  const walk = (node, flags) => {
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        out.push({ ...flags, text: child.data.replace(/\u00a0/g, " ") });
      } else if (child.nodeName === "BR") {
        out.push({ ...PLAIN, text: "\n" });
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        // 붙여 넣기 · 지우기에서 생긴 문단 — 줄로 친다
        if ((child.nodeName === "DIV" || child.nodeName === "P") && out.length && !out.at(-1).text.endsWith("\n")) {
          out.push({ ...PLAIN, text: "\n" });
        }
        walk(child, inlineFlags(child, flags));
      }
    }
  };
  walk(root, PLAIN);
  if (trimEnd && root.lastChild?.nodeName === "BR" && out.at(-1)?.text === "\n") out.pop();
  return out;
}

function editorMarkup(root) {
  return toMarkup(editorTokens(root));
}

/** 기호 → 칸. 끝이 줄바꿈이면 그 빈 줄을 붙잡을 <br>을 하나 더 둔다. */
function setEditorMarkup(root, markup) {
  root.replaceChildren();
  for (const token of parseInline(String(markup ?? ""))) {
    token.text.split("\n").forEach((part, index) => {
      if (index > 0) root.append(document.createElement("br"));
      if (!part) return;
      let node = document.createTextNode(part);
      for (const [kind, tag] of [
        ["underline", "u"],
        ["highlight", "mark"],
        ["bold", "b"],
      ]) {
        if (!token[kind]) continue;
        const wrap = document.createElement(tag);
        wrap.append(node);
        node = wrap;
      }
      root.append(node);
    });
  }
  if (root.lastChild?.nodeName === "BR") root.append(document.createElement("br"));
  root.toggleAttribute("data-empty", !root.textContent);
}

/** 칸 처음부터 (node, offset)까지 글자 수 — 줄바꿈은 한 글자. */
function textOffset(root, node, offset) {
  const range = document.createRange();
  range.selectNodeContents(root);
  range.setEnd(node, offset);
  const holder = document.createElement("div");
  holder.append(range.cloneContents());
  return editorTokens(holder, false).reduce((sum, token) => sum + token.text.length, 0);
}

/** 글자 수 → (node, offset). textOffset의 거꾸로. */
function textPoint(root, target) {
  let count = 0;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (count + node.data.length >= target) return [node, target - count];
      count += node.data.length;
    } else if (node.nodeName === "BR") {
      if (count >= target) return [node.parentNode, [...node.parentNode.childNodes].indexOf(node)];
      count += 1;
    }
  }
  return [root, root.childNodes.length];
}

/** 이 칸 안에서 고른 곳 — [시작, 끝] 글자 수. 없거나 칸 밖이면 null. */
function editorSelection(editor) {
  const selection = window.getSelection();
  if (!selection?.rangeCount) return null;
  const range = selection.getRangeAt(0);
  if (!editor.contains(range.commonAncestorContainer)) return null;
  return [textOffset(editor, range.startContainer, range.startOffset), textOffset(editor, range.endContainer, range.endOffset)];
}

/** 글자마다 하나씩 — 서식을 글자 단위로 바꾸려고. */
function editorChars(editor) {
  return editorTokens(editor).flatMap((token) => token.text.split("").map((text) => ({ ...token, text })));
}

/** 고른 글자에 모두 걸린 서식 — 서식 말풍선의 눌린 단추. */
function activeFormats(editor) {
  const picked = editorSelection(editor);
  const chars = picked ? editorChars(editor).slice(picked[0], picked[1]).filter((char) => char.text.trim()) : [];
  return Object.fromEntries(FORMAT_KINDS.map((kind) => [kind, chars.length > 0 && chars.every((char) => char[kind])]));
}

/** 고른 글자에 서식을 걸거나 푼다 — 고른 글자가 모두 그 서식이면 풀고, 아니면 건다. */
function toggleFormat(editor, kind) {
  const picked = editorSelection(editor);
  if (!picked || picked[0] >= picked[1]) return;
  const [start, end] = picked;
  const chars = editorChars(editor);
  const inside = chars.slice(start, end);
  const visible = inside.filter((char) => char.text.trim());
  if (!visible.length) return;
  const on = !visible.every((char) => char[kind]);
  for (const char of inside) if (char.text !== "\n") char[kind] = on;
  setEditorMarkup(editor, toMarkup(chars));
  const range = document.createRange();
  range.setStart(...textPoint(editor, start));
  range.setEnd(...textPoint(editor, end));
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  editor.dispatchEvent(new Event("input", { bubbles: true }));
}

/** 글자만 넣는다(붙여 넣기) — 한 줄 칸이면 줄바꿈을 띄어쓰기로. */
function insertPlain(text, multiline) {
  const lines = (multiline ? text.replace(/\r\n?/g, "\n") : text.replace(/\s*[\r\n]+\s*/g, " ")).split("\n");
  lines.forEach((line, index) => {
    if (index > 0) document.execCommand("insertLineBreak");
    if (line) document.execCommand("insertText", false, line);
  });
}

/**
 * 서식 칸 하나. 한 줄 칸은 Enter로 줄을 나누지 않는다. ⌘B 굵게 · ⌘U 밑줄 · ⌘⇧H 형광(웹과 같다).
 * 붙여 넣기 · 끌어 놓기는 글자만 — 다른 데서 가져온 글꼴 · 색은 버린다.
 */
function richControl(multiline, value, placeholder, onInput) {
  const editor = document.createElement("div");
  editor.className = `rich${multiline ? " multiline" : ""}`;
  editor.contentEditable = wordForm?.saving ? "false" : "true";
  editor.spellcheck = false;
  editor.setAttribute("role", "textbox");
  if (multiline) editor.setAttribute("aria-multiline", "true");
  editor.dataset.placeholder = placeholder;
  setEditorMarkup(editor, value);
  editor.addEventListener("input", () => {
    editor.toggleAttribute("data-empty", !editor.textContent);
    onInput(editorMarkup(editor));
    updateFormatBubble();
  });
  editor.addEventListener("keydown", (event) => {
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key === "Enter") {
      event.preventDefault();
      if (multiline) document.execCommand("insertLineBreak");
      return;
    }
    if (!event.metaKey || event.altKey || event.ctrlKey) return;
    const key = event.key.toLowerCase();
    let kind = null;
    if (key === "b" && !event.shiftKey) kind = "bold";
    else if (key === "u" && !event.shiftKey) kind = "underline";
    else if (key === "h" && event.shiftKey) kind = "highlight";
    else if (key === "i") kind = "none"; // 기울임은 없다 — 크롬이 멋대로 걸지 않게 막기만
    if (!kind) return;
    event.preventDefault();
    if (kind !== "none") toggleFormat(editor, kind);
  });
  editor.addEventListener("paste", (event) => {
    event.preventDefault();
    insertPlain(event.clipboardData?.getData("text/plain") ?? "", multiline);
  });
  editor.addEventListener("drop", (event) => event.preventDefault());
  return editor;
}

/** 칸 끝에 커서 */
function focusEnd(editor) {
  editor.focus();
  const range = document.createRange();
  range.selectNodeContents(editor);
  range.collapse(false);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}

// 서식 말풍선 — 폼의 서식 칸에서 글자를 고르면 그 위에 B · U · 형광. 폼을 다시 그릴 때마다 맨 뒤에 붙인다.
const formatBubble = document.createElement("div");
formatBubble.className = "format-bubble";
formatBubble.hidden = true;
formatBubble.setAttribute("role", "toolbar");
formatBubble.setAttribute("aria-label", "서식");
for (const [kind, label, html] of [
  ["bold", "굵게 (⌘B)", "<b>B</b>"],
  ["underline", "밑줄 (⌘U)", "<u>U</u>"],
  [
    "highlight",
    "형광 (⌘⇧H)",
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 11-6 6v3h9l3-3" /><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4" /></svg>',
  ],
]) {
  const tool = document.createElement("button");
  tool.type = "button";
  tool.dataset.kind = kind;
  tool.title = label;
  tool.setAttribute("aria-label", label);
  tool.innerHTML = html;
  tool.addEventListener("mousedown", (event) => event.preventDefault()); // 고른 곳을 놓지 않게
  tool.addEventListener("click", () => {
    const editor = bubbleEditor();
    if (editor) toggleFormat(editor, kind);
  });
  formatBubble.append(tool);
}

/** 글자를 고른 서식 칸(폼 안) — 없으면 null */
function bubbleEditor() {
  const selection = window.getSelection();
  if (!selection?.rangeCount || selection.isCollapsed) return null;
  const node = selection.getRangeAt(0).commonAncestorContainer;
  const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
  const editor = element?.closest(".rich");
  return editor && saveSheet.contains(editor) && editor.isContentEditable ? editor : null;
}

function updateFormatBubble() {
  const editor = saveSheet.hidden ? null : bubbleEditor();
  if (!editor) {
    formatBubble.hidden = true;
    return;
  }
  const range = window.getSelection().getRangeAt(0);
  const rect = [...range.getClientRects()].find((item) => item.width > 0) ?? range.getBoundingClientRect();
  const box = saveSheet.getBoundingClientRect();
  const active = activeFormats(editor);
  for (const tool of formatBubble.children) tool.setAttribute("aria-pressed", String(active[tool.dataset.kind]));
  formatBubble.hidden = false;
  const half = formatBubble.offsetWidth / 2;
  const center = rect.left + rect.width / 2 - box.left;
  formatBubble.style.left = `${Math.min(Math.max(center, half + 6), box.width - half - 6)}px`;
  formatBubble.style.top = `${Math.max(rect.top - box.top - 8, 52)}px`;
}

document.addEventListener("selectionchange", updateFormatBubble);

/** 단어 칸 — 이름 · 한 줄 여부 · 빈 칸 안내. 카드로 묶어 그린다(renderWordForm). */
const WORD_FIELDS = [
  ["term", "단어", false, "cat"],
  ["pronunciation", "발음", false, "/kæt/"],
  ["meaning", "의미", true, "고양이"],
  ["example", "예문", true, "I have a cat."],
  ["exampleMeaning", "예문 뜻", true, "나는 고양이가 있다."],
  ["description", "설명", true, "추가 메모"],
];

/** 일본어 · 중국어 글자(가나 · 한자 · 전각 기호) — 세로쓰기는 줄마다 끊겨 온다. */
const CJK = /[\u3000-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]/;

/** 여러 줄을 한 줄로 — 일본어 글자끼리는 붙이고, 나머지는 띄어 쓴다. */
function joinLines(text) {
  return String(text ?? "")
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .reduce((joined, line) => {
      if (!joined) return line;
      const glue = CJK.test(joined.at(-1)) && CJK.test(line[0]) ? "" : " ";
      return joined + glue + line;
    }, "");
}

function shorten(text, max) {
  const flat = joinLines(text);
  return flat.length > max ? `${flat.slice(0, max)}…` : flat;
}

function translatedMeaning(entry) {
  return entry.translation?.status === "ok" ? joinLines(entry.translation.text) : "";
}

/**
 * entry가 없으면(null) 캡처 없이 직접 — 빈 칸 · 사진 없음. 캡처한 줄이면 설정 토글대로 —
 * 원문 · 번역을 단어 · 의미(또는 예문 · 예문 뜻)에, 고른 화면을 사진에(끄면 사진 없이).
 * picked가 있으면(말풍선에서 끌어 고른 단어) 그 단어 · 예문 · 예문 뜻으로 채우고, ai면 바로 AI로 채운다.
 */
function openWordForm(entry, picked = null, bookId = null) {
  hidePick();
  const asExample = Boolean(entry) && prefs.captureAsExample;
  const original = entry ? joinLines(entry.text) : "";
  const translated = entry ? translatedMeaning(entry) : "";
  // 번역이 늦게 오면 넣을 칸 — 끌어 고른 단어는 원문 한 문장을 예문으로 받았고 번역이 아직일 때만.
  const lateField = picked
    ? entry && picked.example === original && !picked.exampleMeaning
      ? "exampleMeaning"
      : null
    : entry
      ? asExample
        ? "exampleMeaning"
        : "meaning"
      : null;
  const fields = picked
    ? {
        term: picked.term,
        meaning: "",
        pronunciation: "",
        description: "",
        example: picked.example,
        exampleMeaning: picked.exampleMeaning,
      }
    : {
        term: asExample ? "" : original,
        meaning: asExample ? "" : translated,
        pronunciation: "",
        description: "",
        example: asExample ? original : "",
        exampleMeaning: asExample ? translated : "",
      };
  wordForm = {
    /** 채팅 한 줄 id — 직접 넣으면 null */
    id: entry?.id ?? null,
    /** 늦게 온 번역을 넣을 칸(직접 넣으면 없음) */
    translationField: lateField,
    /** 처음 그릴 때 단어 칸에 커서를 둔다(단어 칸이 비어 있을 때) */
    focusTerm: !entry || (asExample && !picked),
    /** 폼 자료(단어장 · 사진 가능 여부 · 한도)를 받는 중 */
    loading: true,
    /** { loggedIn, books, cardPhotos, photoLimit, photosUsed, lastBookId, limits, error? } */
    data: null,
    /** 단어장 시트의 "단어 추가"면 그 단어장(불러온 목록에 있으면 그대로 쓴다) */
    bookId,
    fields,
    tags: "",
    isBookmarked: false,
    /** 카드 사진 — { kind: "capture" | "picked", token?, preview } 또는 null(사진 없음) */
    photo: entry?.photo && prefs.capturePhoto ? { kind: "capture", preview: entry.photo } : null,
    /** 파일 고르기 창을 연 동안 */
    picking: false,
    /** "화면 캡처"로 찍는 중(그동안 채팅을 치운다) */
    capturing: false,
    photoError: null,
    photoPermission: false,
    /** 번역 칸(translationField)을 손댔는지 — 손대지 않았으면 늦게 온 번역으로 채운다. */
    meaningTouched: false,
    saving: false,
    /** 칸마다 오류 */
    errors: {},
    /** 폼 전체 오류(버튼 위) */
    error: null,
    /** 그린 칸 — 늦게 온 번역을 다시 그리지 않고 넣으려고 */
    inputs: {},
    /** AI로 채우기 — 채우는 중 · 되돌릴 값(바꾸기 전, 바꾼 칸만) · 오류 · 보이던 남은 장수(숫자 굴리기) ·
     *  AI가 쓴 칸({ 칸: { value: AI가 쓴 값, base: 쓰기 전 내 값 } }, aiOwned) · 되돌리면 돌아갈 wrote */
    ai: { filling: false, before: null, error: null, shown: null, wrote: {}, wroteBefore: null },
  };
  if (picked && !picked.term) wordForm.focusTerm = true;
  const state = wordForm;
  renderWordForm();
  if (wordForm !== state) return;
  void loadWordForm(state).then(() => {
    // AI로 채우기는 폼이 다 그려진 뒤에 — 단추에서 티켓이 튀어나오게.
    if (picked?.ai && aiState.aiChat && wordForm === state && formReady(state)) void fillWithAi(state);
  });
}

/** 칸을 그릴 수 있는 폼인지 — 로그인했고, 불러오기에 성공했고, 단어장이 있다. */
function formReady(state) {
  return Boolean(state.data?.loggedIn && !state.data.error && (state.data.books ?? []).length > 0);
}

/** 설정 'AI'의 강조 모양 — 껐거나 모양을 하나도 안 골랐으면 null. */
function emphasisFlags() {
  if (!prefs.aiEmphasis) return null;
  const flags = {
    bold: Boolean(prefs.emphasisBold),
    highlight: Boolean(prefs.emphasisHighlight),
    underline: Boolean(prefs.emphasisUnderline),
  };
  return FORMAT_KINDS.some((kind) => flags[kind]) ? flags : null;
}

/** 예문(서식 없는 글)에서 단어가 쓰인 첫 자리를 칠한다. 못 찾으면 그대로. */
function emphasize(example, term, flags) {
  const at = term ? example.indexOf(term) : -1;
  if (at < 0) return example;
  return example.slice(0, at) + wrapInline(term, flags) + example.slice(at + term.length);
}

/**
 * AI 결과 중 실제로 바꿀 칸 — 발음 · 의미 · 설명은 비어 있을 때만, 예문은 다듬은 것으로(없으면 새로),
 * 예문 뜻은 예문 글이 바뀌었거나 비어 있을 때(예문이 있을 때만). 웹 word-form.tsx의 aiChanges와 같고,
 * 설정에서 켰으면 예문 속 단어(fill.exampleTerm — 활용된 꼴 그대로)를 칠한다. 글은 그대로인데 서식이
 * 아직 없는 예문도 단어만 칠한다.
 */
function aiChanges(fields, fill) {
  const plain = (value) => stripInline(String(value ?? "")).trim();
  const next = {};
  if (!plain(fields.pronunciation) && fill.reading) next.pronunciation = fill.reading;
  if (!plain(fields.meaning) && fill.meaning) next.meaning = fill.meaning;
  if (!plain(fields.description) && fill.explanation) next.description = fill.explanation;
  const current = String(fields.example ?? "").trim();
  const currentText = plain(fields.example);
  const flags = emphasisFlags();
  const textChanged = Boolean(fill.example) && fill.example !== currentText;
  if (textChanged) {
    next.example = flags ? emphasize(fill.example, fill.exampleTerm, flags) : fill.example;
  } else if (fill.example && flags && current === currentText) {
    const marked = emphasize(current, fill.exampleTerm, flags);
    if (marked !== current) next.example = marked;
  }
  const hasExample = textChanged || currentText !== "";
  if (fill.exampleMeaning && hasExample && (textChanged || !plain(fields.exampleMeaning))) {
    next.exampleMeaning = fill.exampleMeaning;
  }
  return next;
}

/**
 * 지난번 AI가 쓴 칸 중 아직 손대지 않은 것 — { 칸: AI가 쓰기 전 내 값 }. 단어를 바꾸고 다시 채우면
 * 이 칸들은 내 값으로 보고 새로 채운다(지난 단어의 발음 · 뜻 · 예문 강조가 남지 않게).
 */
function aiOwned(state) {
  const owned = {};
  for (const [key, wrote] of Object.entries(state.ai.wrote ?? {})) {
    if (state.fields[key] === wrote.value) owned[key] = wrote.base;
  }
  return owned;
}

/** 단어(와 예문)를 보내 빈 칸을 채우고 예문을 다듬는다 — 티켓 한 장(채웠을 때만). */
async function fillWithAi(state) {
  if (state.ai.filling || state.saving) return;
  const word = stripInline(state.fields.term).trim();
  if (!word) {
    state.ai.error = "단어를 먼저 적어 주세요.";
    renderWordForm();
    return;
  }
  ticketBurst(saveSheet, saveSheet.querySelector(".form-ai-tickets .ticket-left"));
  state.ai = { ...state.ai, filling: true, error: null };
  renderWordForm();
  // 지난 AI 값은 보내지 않는다 — 내 값(없으면 빈 칸)으로.
  const mine = { ...state.fields, ...aiOwned(state) };
  const result = await window.nyaki
    .fillWord({
      word,
      meaning: stripInline(mine.meaning).trim(),
      example: stripInline(mine.example).trim(),
      exampleMeaning: stripInline(mine.exampleMeaning).trim(),
    })
    .catch(() => ({ type: "error", message: "지금은 채우지 못했어요. 티켓은 그대로예요." }));
  if (result.tickets) aiState = { ...aiState, tickets: result.tickets };
  if (result.status === 403 || result.status === 429) void refreshAi();
  state.ai.filling = false;
  if (wordForm !== state) return;
  if (result.type === "done") {
    // 기다리는 사이 손댄 칸은 내 값이 된다 — 지금 값으로 다시 본다.
    const owned = aiOwned(state);
    const changes = aiChanges({ ...state.fields, ...owned }, result.fields ?? {});
    // 지난 AI 값이 남은 칸을 이번에 채우지 않았으면 내 값으로 되돌린다.
    for (const [key, base] of Object.entries(owned)) {
      if (!(key in changes) && state.fields[key] !== base) changes[key] = base;
    }
    const before = {};
    const wrote = { ...state.ai.wrote };
    for (const key of Object.keys(changes)) {
      before[key] = state.fields[key];
      const base = key in owned ? owned[key] : state.fields[key];
      if (changes[key] === base) delete wrote[key];
      else wrote[key] = { value: changes[key], base };
    }
    state.fields = { ...state.fields, ...changes };
    if (state.translationField && state.translationField in changes) state.meaningTouched = true;
    state.ai.before = Object.keys(changes).length ? before : null;
    state.ai.wroteBefore = state.ai.wrote;
    state.ai.wrote = wrote;
  } else {
    state.ai.error = result.message || "지금은 채우지 못했어요. 티켓은 그대로예요.";
  }
  renderWordForm();
}

function undoAiFill(state) {
  if (!state.ai.before) return;
  state.fields = { ...state.fields, ...state.ai.before };
  state.ai.before = null;
  state.ai.wrote = state.ai.wroteBefore ?? {};
  state.ai.wroteBefore = null;
  renderWordForm();
}

/** 단어 카드 아래 — AI로 채우기 단추 · 남은 티켓 · 되돌리기 · 안내(또는 오류). AI를 쓸 수 있을 때만. */
function aiFillRow(state) {
  const row = document.createElement("div");
  row.className = "form-ai";
  const line = document.createElement("div");
  line.className = "form-ai-line";
  const cost = document.createElement("span");
  cost.className = "pick-cost";
  cost.append(ticketIcon("pick-ticket"), document.createTextNode("1"));
  const run = document.createElement("button");
  run.type = "button";
  run.className = `form-ai-run${state.ai.filling ? " busy" : ""}`;
  run.append(textSpan("✦", "form-ai-spark"), document.createTextNode(state.ai.filling ? "채우는 중…" : "AI로 채우기"), cost);
  run.disabled = state.ai.filling || state.saving || outOfTickets();
  run.addEventListener("click", () => void fillWithAi(state));
  line.append(run);
  const tickets = aiState.tickets;
  if (tickets) {
    const left = Math.max(tickets.left - (state.ai.filling ? 1 : 0), 0);
    const text = left.toLocaleString("ko");
    const count = document.createElement("span");
    count.className = "form-ai-tickets";
    count.setAttribute("aria-label", `AI 티켓 ${left}장 남음`);
    count.title = ticketHelp(tickets);
    // 폼은 자주 다시 그린다 — 숫자가 굴러가던 중이면 이어서(처음부터) 굴린다.
    const number = textSpan("", "ticket-left");
    const shown = state.ai.shown;
    if (shown) {
      const rolling = shown.value === text && shown.from !== undefined && performance.now() < shown.until;
      number.dataset.value = rolling ? shown.from : shown.value;
      number.textContent = number.dataset.value;
    }
    rollNumber(number, text);
    if (shown?.value !== text) {
      state.ai.shown = { value: text, from: shown?.value, until: Math.max(burstLandsAt, performance.now()) + 450 };
    }
    count.append(ticketIcon("pick-ticket"), number, document.createTextNode(` / ${tickets.limit.toLocaleString("ko")}`));
    line.append(count);
  }
  if (state.ai.before) {
    const undo = document.createElement("button");
    undo.type = "button";
    undo.className = "form-ai-undo";
    undo.textContent = "되돌리기";
    undo.addEventListener("click", () => undoAiFill(state));
    line.append(undo);
  }
  row.append(line, sheetText(state.ai.error ?? "빈 칸은 채우고 예문은 다듬어요.", state.ai.error ? "form-error" : "form-help"));
  return row;
}

async function loadWordForm(state) {
  state.loading = true;
  state.error = null;
  renderWordForm();
  const data = await window.nyaki
    .loadWordForm()
    .catch((error) => ({ loggedIn: chatState.loggedIn, books: [], cardPhotos: false, error: String(error) }));
  if (wordForm !== state) return;
  state.loading = false;
  state.data = data;
  const books = data.books ?? [];
  if (!books.some((book) => book.id === state.bookId)) {
    state.bookId = books.find((book) => book.id === data.lastBookId)?.id ?? books[0]?.id ?? null;
  }
  renderWordForm();
}

function closeWordForm() {
  wordForm = null;
  saveSheet.hidden = true;
  saveSheet.replaceChildren();
}

function sheetText(text, className) {
  const element = document.createElement("p");
  element.className = className;
  element.textContent = text;
  return element;
}

/** 칸 하나 — 이름 · 입력 · 오류 */
function formField(label, control, error) {
  const field = document.createElement("label");
  field.className = "form-field";
  const name = document.createElement("span");
  name.className = "form-label";
  name.textContent = label;
  field.append(name, control);
  if (error) field.append(sheetText(error, "form-error"));
  return field;
}

/** 카드 안 칸 하나 — 작은 이름(AI가 채웠으면 ✦ AI) · 서식 칸 · 오류. 이름을 누르면 칸 끝에 커서. */
function formSub(key, label, editor, error, aiFilled) {
  const sub = document.createElement("div");
  sub.className = `form-sub form-sub-${key}`;
  const head = document.createElement("div");
  head.className = "form-sub-head";
  head.append(textSpan(label, "form-label"));
  if (aiFilled) head.append(textSpan("✦ AI", "form-ai-tag"));
  head.addEventListener("click", () => {
    if (editor.isContentEditable) focusEnd(editor);
  });
  sub.append(head, editor);
  if (error) sub.append(sheetText(error, "form-error"));
  return sub;
}

/** 칸 몇 개를 한 카드로 — 칸 사이는 가는 선 */
function formCard(...subs) {
  const card = document.createElement("div");
  card.className = "form-card";
  card.append(...subs);
  return card;
}

function textControl(multiline, value, placeholder, onInput) {
  const control = document.createElement(multiline ? "textarea" : "input");
  control.className = "form-input";
  if (multiline) control.rows = 2;
  else control.type = "text";
  control.value = value;
  control.placeholder = placeholder;
  control.disabled = Boolean(wordForm?.saving);
  control.addEventListener("input", () => onInput(control.value));
  return control;
}

/**
 * 무료 사진을 다 썼는지 — 서버가 센 장수(photosUsed)가 무료 장수(photoLimit)에 닿았다.
 * 유료는 photoLimit이 null이라 늘 false. 새 단어라 '이미 있는 사진 바꾸기'는 없다.
 */
function photosFull(data) {
  return typeof data?.photoLimit === "number" && (data.photosUsed ?? 0) >= data.photoLimit;
}

/** 사진 칸 — 웹처럼 미리보기 · 바꾸기 · 빼기. 무료 사진을 다 쓰면 웹처럼 요금제 안내. */
function photoField(state) {
  const field = document.createElement("div");
  field.className = "form-field";
  const name = document.createElement("span");
  name.className = "form-label";
  name.textContent = "사진";
  field.append(name);

  // 사진 저장소가 꺼졌거나 사진을 쓸 수 있는지 못 알아냈다 — 단어만 넣는다.
  if (!state.data?.cardPhotos) {
    field.append(sheetText(lines().photoOff, "form-help"));
    return field;
  }

  if (photosFull(state.data)) {
    const locked = document.createElement("div");
    locked.className = "form-locked";
    locked.append(
      sheetText(lines().photoFull(state.data.photoLimit), "form-locked-title"),
      sheetText(lines().photoFullHelp, "form-help"),
      actionsRow([["요금제 보기", () => window.nyaki.openPricing()]]),
    );
    field.append(locked);
    return field;
  }

  if (state.photo) {
    const image = document.createElement("img");
    image.className = "sheet-photo";
    image.src = state.photo.preview;
    image.alt = state.photo.kind === "capture" ? "고른 화면" : "고른 사진";
    image.draggable = false;
    field.append(image);
  }
  const buttons = document.createElement("div");
  buttons.className = "form-photo-actions";
  const busy = state.picking || state.capturing || state.saving;
  const pick = button(state.picking ? "여는 중…" : state.photo ? "사진 바꾸기" : "사진 넣기", () => void pickPhoto(state));
  pick.disabled = busy;
  const capture = button("화면 캡처", () => void capturePhoto(state));
  capture.disabled = busy;
  buttons.append(pick, capture);
  if (state.photo) {
    const remove = button("사진 빼기", () => {
      state.photo = null;
      state.photoError = null;
      renderWordForm();
    });
    remove.disabled = busy;
    buttons.append(remove);
  }
  field.append(
    buttons,
    state.photoError
      ? sheetText(state.photoError, "form-error")
      : sheetText(lines().photoHelp, "form-help"),
  );
  // 화면 녹화 권한이 없어 캡처하지 못했으면 채팅 안내와 같은 두 단추를 오류 아래에 둔다.
  if (state.photoError && state.photoPermission) {
    const fix = document.createElement("div");
    fix.className = "form-photo-actions";
    fix.append(...PERMISSION_ACTIONS.map(([label, onClick, primary]) => button(label, onClick, primary)));
    field.append(fix);
  }
  // 무료 계정은 몇 장 썼는지 — 유료는 무제한이라 보이지 않는다.
  if (typeof state.data.photoLimit === "number") {
    field.append(sheetText(`무료 사진 ${state.data.photosUsed ?? 0} / ${state.data.photoLimit}장`, "form-help"));
  }
  return field;
}

async function pickPhoto(state) {
  if (state.picking || state.capturing || state.saving) return;
  state.picking = true;
  state.photoError = null;
  state.photoPermission = false;
  renderWordForm();
  const result = await window.nyaki.pickPhoto().catch(() => ({ error: lines().photoOpenError }));
  if (wordForm !== state) return;
  state.picking = false;
  if (result.token) state.photo = { kind: "picked", token: result.token, preview: result.preview };
  else if (result.error) state.photoError = result.error;
  renderWordForm();
}

// 화면 캡처 — 고르는 동안 채팅(폼)을 치워 찍을 곳을 가리지 않게 하고, 끝나면 입력하던 그대로
// 다시 띄운다. 찍은 사진은 고른 사진과 같이 다룬다(kind "picked").
async function capturePhoto(state) {
  if (state.picking || state.capturing || state.saving) return;
  state.capturing = true;
  state.photoError = null;
  chat.hidden = true;
  const result = await window.nyaki.capturePhoto().catch(() => ({ error: lines().captureError }));
  state.capturing = false;
  chat.hidden = false;
  if (wordForm !== state) return;
  state.photoPermission = Boolean(result.permission);
  if (result.token) state.photo = { kind: "picked", token: result.token, preview: result.preview };
  else if (result.permission) state.photoError = permissionText(lines());
  else if (result.error) state.photoError = result.error;
  renderWordForm();
}

function renderWordForm() {
  const state = wordForm;
  if (!state) return;
  if (state.id !== null) {
    const entry = findRead(state.id);
    if (!entry || !entry.local) {
      closeWordForm();
      return;
    }
  }
  // 다시 그려도 보던 자리 그대로
  const scrollTop = saveSheet.querySelector(".sheet-body")?.scrollTop ?? 0;

  const head = document.createElement("header");
  head.className = "sheet-head";
  const back = document.createElement("button");
  back.type = "button";
  back.className = "chat-icon";
  back.title = "돌아가기";
  back.setAttribute("aria-label", "돌아가기");
  back.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>';
  back.addEventListener("click", closeWordForm);
  const title = sheetText("단어장에 추가", "sheet-title");
  title.id = "save-title";
  head.append(back, title);

  const body = document.createElement("div");
  body.className = "sheet-body";
  const foot = document.createElement("footer");
  foot.className = "sheet-foot";
  const cancel = button("취소", closeWordForm);
  state.inputs = {};
  const books = state.data?.books ?? [];
  const say = lines();

  if (state.loading || !state.data) {
    body.append(sheetText(say.formLoading, "sheet-text"));
    foot.append(cancel);
  } else if (!state.data.loggedIn) {
    body.append(sheetText(say.formLogin, "sheet-text"));
    foot.append(cancel, button("로그인", () => window.nyaki.login(), true));
  } else if (state.data.error) {
    body.append(sheetText(say.formError(state.data.error), "sheet-text"));
    foot.append(cancel, button("다시 불러오기", () => void loadWordForm(state), true));
  } else if (books.length === 0) {
    body.append(sheetText(say.formNoBooks, "sheet-text"));
    foot.append(cancel, button("nyaki.kr 열기", () => window.nyaki.openWordBooks(), true));
  } else {
    const select = document.createElement("select");
    select.className = "form-input";
    select.disabled = state.saving;
    for (const book of books) {
      const option = document.createElement("option");
      option.value = book.id;
      option.textContent = book.title;
      option.selected = book.id === state.bookId;
      select.append(option);
    }
    select.addEventListener("change", () => {
      state.bookId = select.value;
    });
    body.append(formField("단어장", select, state.errors.book));

    // 단어 · 발음 · 의미 카드 → AI로 채우기 → 예문 · 예문 뜻 카드 → 설명 카드 → 사진 → 태그 · 북마크
    const sub = (key) => {
      const [, label, multiline, placeholder] = WORD_FIELDS.find(([name]) => name === key);
      const editor = richControl(multiline, state.fields[key], placeholder, (value) => {
        state.fields[key] = value;
        if (key === state.translationField) state.meaningTouched = true;
        // 단어 · 예문이 비면 그 아래 다른 번역기 줄을 흐리게.
        saveSheet
          .querySelector(`.form-translators[data-field="${key}"]`)
          ?.classList.toggle("empty", !stripInline(value).trim());
        // AI가 바꾼 칸을 손으로 고치면 되돌리기는 거둔다(다시 그리지 않고 — 커서가 그대로 있게).
        if (state.ai.before && key in state.ai.before) {
          state.ai.before = null;
          saveSheet.querySelector(".form-ai-undo")?.remove();
          for (const tag of saveSheet.querySelectorAll(".form-ai-tag")) tag.remove();
        }
      });
      state.inputs[key] = editor;
      const aiTag = Boolean(state.ai.before && key in state.ai.before && key in (state.ai.wrote ?? {}));
      return formSub(key, label, editor, state.errors[key], aiTag);
    };
    // 단어 카드 · 예문 카드 아래 — 그 칸의 글을 넣은 채로 파파고 · DeepL · 구글 번역을 연다(채팅과 같은 줄).
    const source = (state.id && findRead(state.id)?.source) || null;
    const links = (key) => {
      const row = translatorLinks(() => state.fields[key], source);
      row.classList.add("form-translators");
      row.dataset.field = key;
      row.classList.toggle("empty", !stripInline(state.fields[key] ?? "").trim());
      return row;
    };
    body.append(formCard(sub("term"), sub("pronunciation"), sub("meaning")), links("term"));
    if (aiState.aiChat) body.append(aiFillRow(state));
    body.append(formCard(sub("example"), sub("exampleMeaning")), links("example"), formCard(sub("description")));

    body.append(photoField(state));

    const tags = textControl(false, state.tags, "N3, 조사 (쉼표로 구분)", (value) => {
      state.tags = value;
    });
    const star = document.createElement("button");
    star.type = "button";
    star.className = "form-bookmark";
    star.disabled = state.saving;
    const showStar = () => {
      star.setAttribute("aria-pressed", String(state.isBookmarked));
      star.textContent = `${state.isBookmarked ? "★" : "☆"} 북마크`;
    };
    showStar();
    star.addEventListener("click", () => {
      state.isBookmarked = !state.isBookmarked;
      showStar();
    });
    const tagRow = document.createElement("div");
    tagRow.className = "form-tag-row";
    tagRow.append(tags, star);
    const tagField = document.createElement("div");
    tagField.className = "form-field";
    tagField.append(textSpan("태그", "form-label"), tagRow);
    if (state.errors.tags) tagField.append(sheetText(state.errors.tags, "form-error"));
    body.append(tagField);

    const uploading = state.photo && state.data?.cardPhotos && !photosFull(state.data);
    const label = state.saving ? (uploading ? "올리는 중…" : "추가하는 중…") : "추가";
    const add = button(label, () => void submitWordForm(), true);
    add.disabled = state.saving;
    foot.append(cancel, add);
  }

  // 오류는 버튼 바로 위 — 칸이 길어 스크롤돼도 보이게.
  const error = state.error ? [sheetText(state.error, "sheet-error")] : [];
  formatBubble.hidden = true;
  saveSheet.replaceChildren(head, body, ...error, foot, formatBubble);
  saveSheet.hidden = false;
  body.scrollTop = scrollTop;
  body.addEventListener("scroll", updateFormatBubble);
  if (state.focusTerm && state.inputs.term) {
    state.focusTerm = false;
    focusEnd(state.inputs.term);
  }
}

function splitTags(text) {
  return text
    .split(",")
    .map((tag) => tag.trim())
    .filter((tag) => tag.length > 0);
}

/** 웹 폼과 같은 검사 — 단어 · 의미는 꼭, 칸마다 길이 한도, 태그 수 · 길이. */
function validateWordForm(state) {
  const limits = state.data?.limits ?? {};
  const say = lines();
  const errors = {};
  if (!state.bookId) errors.book = say.needBook;
  if (!stripInline(state.fields.term).trim()) errors.term = say.needTerm;
  if (!stripInline(state.fields.meaning).trim()) errors.meaning = say.needMeaning;
  for (const [key] of WORD_FIELDS) {
    const limit = limits[key];
    if (!errors[key] && limit && state.fields[key].trim().length > limit) {
      errors[key] = say.tooLong(limit);
    }
  }
  const tags = splitTags(state.tags);
  if (limits.tags && tags.length > limits.tags) errors.tags = say.tooManyTags(limits.tags);
  else if (limits.tag && tags.some((tag) => tag.length > limits.tag)) errors.tags = say.tagTooLong(limits.tag);
  state.errors = errors;
  return Object.keys(errors).length === 0;
}

async function submitWordForm() {
  const state = wordForm;
  if (!state || state.saving || state.loading || state.picking || state.capturing) return;
  state.error = null;
  if (!validateWordForm(state)) {
    renderWordForm();
    saveSheet.querySelector(".form-error")?.closest(".form-field, .form-sub")?.scrollIntoView({ block: "center" });
    return;
  }
  state.saving = true;
  renderWordForm();
  const book = (state.data?.books ?? []).find((item) => item.id === state.bookId);
  const result = await window.nyaki
    .addWord(state.id, {
      bookId: state.bookId,
      bookTitle: book?.title ?? "",
      fields: { ...state.fields, tags: splitTags(state.tags), isBookmarked: state.isBookmarked },
      photo:
        state.photo && state.data?.cardPhotos && !photosFull(state.data)
          ? state.photo.kind === "picked"
            ? { kind: "picked", token: state.photo.token }
            : { kind: "capture" }
          : null,
    })
    .catch((error) => ({ ok: false, error: String(error) }));
  // 단어를 넣으면 오늘 할 일(단어 추가하기)이 끝난다 — 그걸로 받은 티켓을 머리말에도.
  if (result.ok) void refreshAi();
  if (result.ok && result.word) {
    // 직접 넣은 단어 — 냐키 알림 한 줄로 맨 아래에.
    entries.push({ type: "word", status: "done", local: true, ...result.word, note: result.note ?? null });
  }
  // 그동안 닫았거나 다른 줄을 열었으면 폼은 건드리지 않는다.
  const entry = state.id === null ? null : findRead(state.id);
  if (result.ok && entry) {
    entry.added = result.added ?? [
      ...(entry.added ?? []),
      { bookTitle: book?.title ?? "", term: state.fields.term.trim(), meaning: state.fields.meaning.trim() },
    ];
    entry.note = result.note ?? null;
  }
  // 단어 추가하기로 오늘 할 일을 다 했으면 서버가 티켓을 넣었다 — 효과는 계정에 한 번만.
  if (result.ok) void claimReward();
  if (wordForm !== state) {
    if (result.ok) renderChat({ toBottom: state.id === null });
    return;
  }
  if (result.ok) {
    closeWordForm();
    setMood("happy");
    if (state.id === null) {
      renderChat({ toBottom: true });
      return;
    }
    renderChat();
    // 냐키가 알려 주는 메시지(addedRow)가 보이게 — 예전 줄에서 넣었으면 목록 가운데라서.
    // scrollIntoView는 창 전체(overflow: hidden)까지 밀 수 있어서 목록만 직접 움직인다.
    const row = [...chatList.querySelectorAll("[data-added-for]")]
      .filter((item) => item.dataset.addedFor === state.id)
      .at(-1);
    if (row) {
      const list = chatList.getBoundingClientRect();
      const box = row.getBoundingClientRect();
      if (box.bottom > list.bottom) chatList.scrollTop += box.bottom - list.bottom + 8;
      else if (box.top < list.top) chatList.scrollTop -= list.top - box.top + 8;
    }
    return;
  }
  state.saving = false;
  state.error = result.error || lines().addError;
  renderWordForm();
}

/** 폼을 연 뒤에 번역이 오면 — 번역 칸(의미 또는 예문 뜻)을 손대지 않았고 비어 있으면 채운다. */
function fillMeaningFromTranslation(entry) {
  const state = wordForm;
  const key = state?.translationField;
  if (!state || !key || state.id !== entry.id || state.meaningTouched || stripInline(state.fields[key]).trim()) return;
  const meaning = translatedMeaning(entry);
  if (!meaning) return;
  state.fields[key] = meaning;
  if (state.inputs[key]) setEditorMarkup(state.inputs[key], meaning);
}

// ── 복습 ─────────────────────────────────────────────────
// 복습 알림의 "지금 하기"(말풍선 · 채팅 · 맥 알림)로 채팅을 덮는 시트를 연다. 웹 테스트와 같은 카드:
// 누르면(Space · Enter) 뒤집히고, 모름(1) · 외움(2)으로 채점한다. 채점은 main(review.js)이 파일에 적고
// 서버로 보낸다. 단어장에 추가 폼 위, 설정 아래에 뜬다.

/**
 * 열려 있으면 { status: "loading" | "ready" | "done" | "empty" | "login" | "error", cards, index, flipped,
 * turned(방금 뒤집었으면 "to-back" | "to-front" — 새 면이 한 번만 돌아 나온다), flipping(뒤집는 중 —
 * 또 눌러도 무시), flipSeq, good, again, results(이번에 채점한 [카드, 점수] — 결과 목록과, 더 하기에서
 * 같은 카드를 빼는 데 쓴다), message }
 */
// ── 엎드린 냐키 — 복습 카드 왼쪽 위에 걸터앉아 채점에 반응한다 ─────────────
// 웹 테스트의 엎드린 냐키(web/src/components/lying-nyaki.tsx)와 같은 그림 · 움직임(style.css의 ln-*).
// 외움이면 기쁜 반응 다섯 가지, 모름이면 머쓱한 반응 두 가지 중 하나(방금 나온 반응은 빼고 고른다).
// 맥에서 더한 반응: 뒤집을 때 기웃(peek), 외움 3번 연속이면 축하(streak), 다 봤을 때 기지개(stretch,
// 80% 넘게 맞히면 반짝까지 stretch-star). 머쓱할 때(sweat)는 귀만 처지고 땀방울은 없다.

const CAT_HAPPY = ["smile", "hop", "heart", "purr", "sparkle"];
const CAT_SHEEPISH = ["sweat", "puzzled"];
/** 반응 한 번의 길이 — style.css의 애니메이션과 같다. 적혀 있지 않으면 1.4초. */
const CAT_MS = { peek: 1100, streak: 1800, stretch: 1800, "stretch-star": 1800 };
const CAT_REACT_MS = 1400;
const CAT_STREAK = 3;

let catSeq = 0;
let catReaction = null;
let catLast = null;
let catStreak = 0;
let catTimer = null;

/** 엎드린 냐키 그림. 필터 · 그라데이션 id는 그림마다 다르게(같은 문서에 두 장이 잠깐 겹쳐도 안 섞이게). */
function lyingCatSvg(reaction) {
  catSeq += 1;
  const edge = `ln-edge-${catSeq}`;
  const shadeId = `ln-shade-${catSeq}`;
  const shade = `url(#${shadeId})`;
  const paint = `fill="${shade}" stroke="${shade}"`;
  const react = reaction ? ` data-react="${reaction}"` : "";
  return `<svg class="ln" viewBox="0 14 164 104"${react} aria-hidden="true" focusable="false">
<defs>
<filter id="${edge}" x="-10%" y="-10%" width="120%" height="125%">
<feMorphology in="SourceAlpha" operator="dilate" radius="0.9" result="grown" />
<feFlood flood-color="#aeb4c2" />
<feComposite in2="grown" operator="in" result="edge" />
<feDropShadow in="edge" dx="0" dy="1.5" stdDeviation="1.6" flood-color="#262a3a" flood-opacity="0.12" result="shadowed" />
<feMerge><feMergeNode in="shadowed" /><feMergeNode in="SourceGraphic" /></feMerge>
</filter>
<linearGradient id="${shadeId}" gradientUnits="userSpaceOnUse" x1="0" y1="36" x2="0" y2="116">
<stop offset="0" stop-color="#fdfeff" /><stop offset="0.78" stop-color="#f9fafd" /><stop offset="1" stop-color="#e9edf4" />
</linearGradient>
</defs>
<g class="ln-all">
<g filter="url(#${edge})">
<g class="ln-breath">
<path class="ln-tail" stroke="${shade}" d="M126 104 C140 108 142 114 154 113" />
<path class="ln-fill" ${paint} d="M40 53 C58 49 66 58 80 62 C96 66 112 63 124 66.5 C135 69.5 140 79 139 92 C139 100 138 106 136 110 L134 113 C132.5 115 131 116 126 116 L46 116 C39 116 35 113 35 106 L35 104 C35 100 32 96 27 92.5 Z" />
<g transform="translate(1 22)">
<g class="ln-head">
<path class="ln-fill ln-ear-l" ${paint} d="M19 35 L22.9 20.1 Q24 16 27.3 18.6 L40 29 Z" />
<path class="ln-fill ln-ear-r" ${paint} d="M44 29.5 L54.4 16.8 Q57 13.5 58 17.6 L63 38.5 Z" />
<path class="ln-fill" ${paint} d="M10 51 C10 36 22 26.5 38 26.5 C55 26.5 68 36 68 50 C68 64 56 72.5 38 72.5 C20 72.5 10 65 10 51 Z" />
<g class="ln-blush"><ellipse cx="12.8" cy="57.6" rx="3.1" ry="1.8" /><ellipse cx="35.6" cy="58.6" rx="3.1" ry="1.8" /></g>
<g class="ln-eyes ln-eyes-open"><ellipse cx="17.5" cy="52" rx="2.3" ry="2.6" /><ellipse cx="30" cy="53" rx="2.3" ry="2.6" /><circle class="ln-shine" cx="18.3" cy="51" r="0.85" /><circle class="ln-shine" cx="30.8" cy="52" r="0.85" /></g>
<g class="ln-eyes ln-eyes-happy"><path d="M14.8 53 Q17.5 49.2 20.2 53" /><path d="M27.3 54 Q30 50.2 32.7 54" /></g>
<g class="ln-eyes ln-eyes-flat"><path d="M15 52.5 H20" /><path d="M27.5 53.5 H32.5" /></g>
<g class="ln-eyes ln-eyes-closed"><path d="M15 52 Q17.5 54.6 20 52" /><path d="M27.5 53 Q30 55.6 32.5 53" /></g>
<path class="ln-mouth" d="M20.3 57 Q22 59.4 23.7 57 Q25.4 59.4 27.1 57" />
<ellipse class="ln-yawn" cx="23.7" cy="59.2" rx="2" ry="2.5" />
</g>
</g>
</g>
</g>
<g class="ln-fx">
<path class="ln-heart" d="M66 36 C 66 33.6, 63 32.6, 61.6 34.6 C 60.2 32.6, 57.2 33.6, 57.2 36 C 57.2 38.6, 61.6 41.4, 61.6 41.4 C 61.6 41.4, 66 38.6, 66 36 Z" />
<path class="ln-star ln-star-1" d="M8 44 L9.3 47.7 L13 49 L9.3 50.3 L8 54 L6.7 50.3 L3 49 L6.7 47.7 Z" />
<path class="ln-star ln-star-2" d="M70 30 L71.5 34.5 L76 36 L71.5 37.5 L70 42 L68.5 37.5 L64 36 L68.5 34.5 Z" />
<path class="ln-star ln-star-3" d="M38 22 L39.1 25.4 L42.5 26.5 L39.1 27.6 L38 31 L36.9 27.6 L33.5 26.5 L36.9 25.4 Z" />
<path class="ln-star ln-star-4" d="M14 30 L15.1 33.4 L18.5 34.5 L15.1 35.6 L14 39 L12.9 35.6 L9.5 34.5 L12.9 33.4 Z" />
<text class="ln-note ln-note-1" x="66" y="44">♪</text>
<text class="ln-note ln-note-2" x="74" y="38">♫</text>
</g>
</g>
</svg>`;
}

/** 채팅 얼굴 — 엎드린 냐키의 머리(귀 · 눈 · 볼 · 입)를 동그라미에 맞게. */
function catFaceSvg() {
  catSeq += 1;
  const edge = `cf-edge-${catSeq}`;
  const shadeId = `cf-shade-${catSeq}`;
  const paint = `fill="url(#${shadeId})" stroke="url(#${shadeId})" stroke-width="2" stroke-linejoin="round"`;
  const ink = 'fill="none" stroke="#2b2d3a" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"';
  return `<svg class="cat-face" viewBox="4 9 70 70" aria-hidden="true" focusable="false">
<defs>
<filter id="${edge}" x="-10%" y="-10%" width="120%" height="125%">
<feMorphology in="SourceAlpha" operator="dilate" radius="0.9" result="grown" />
<feFlood flood-color="#aeb4c2" />
<feComposite in2="grown" operator="in" />
<feMerge><feMergeNode /><feMergeNode in="SourceGraphic" /></feMerge>
</filter>
<linearGradient id="${shadeId}" gradientUnits="userSpaceOnUse" x1="0" y1="14" x2="0" y2="74">
<stop offset="0" stop-color="#fdfeff" /><stop offset="0.8" stop-color="#f9fafd" /><stop offset="1" stop-color="#e9edf4" />
</linearGradient>
</defs>
<g filter="url(#${edge})">
<path ${paint} d="M19 35 L22.9 20.1 Q24 16 27.3 18.6 L40 29 Z" />
<path ${paint} d="M44 29.5 L54.4 16.8 Q57 13.5 58 17.6 L63 38.5 Z" />
<path ${paint} d="M10 51 C10 36 22 26.5 38 26.5 C55 26.5 68 36 68 50 C68 64 56 72.5 38 72.5 C20 72.5 10 65 10 51 Z" />
</g>
<ellipse cx="13.6" cy="57.6" rx="3.1" ry="1.8" fill="#f4a3b8" opacity="0.8" />
<ellipse cx="36.4" cy="58.6" rx="3.1" ry="1.8" fill="#f4a3b8" opacity="0.8" />
<ellipse cx="18.3" cy="52" rx="2.3" ry="2.6" fill="#2b2d3a" />
<ellipse cx="30.8" cy="53" rx="2.3" ry="2.6" fill="#2b2d3a" />
<circle cx="19.1" cy="51" r="0.85" fill="#fff" />
<circle cx="31.6" cy="52" r="0.85" fill="#fff" />
<path ${ink} d="M21.1 57 Q22.8 59.4 24.5 57 Q26.2 59.4 27.9 57" />
</svg>`;
}

/** 카드(또는 결과 요약) 위에 걸터앉은 냐키 자리 — 지금 반응으로 그린다. */
function catHolder() {
  const holder = document.createElement("span");
  holder.className = "review-cat";
  holder.setAttribute("aria-hidden", "true");
  holder.innerHTML = lyingCatSvg(catReaction);
  return holder;
}

/** 반응을 정한다(그림은 다음 renderReview가 그린다). 끝나면 다시 엎드린다. */
function setCat(reaction) {
  clearTimeout(catTimer);
  catReaction = reaction;
  if (!reaction) return;
  catTimer = setTimeout(() => {
    catReaction = null;
    reviewSheet.querySelector(".review-cat svg")?.removeAttribute("data-react");
  }, CAT_MS[reaction] ?? CAT_REACT_MS);
}

/** 채점 반응 — 외움 3번 연속이면 축하, 아니면 웹과 같이 고른다(방금 나온 반응은 빼고). */
function catForGrade(value) {
  catStreak = value === "good" ? catStreak + 1 : 0;
  if (catStreak > 0 && catStreak % CAT_STREAK === 0) return "streak";
  const pool = (value === "good" ? CAT_HAPPY : CAT_SHEEPISH).filter((reaction) => reaction !== catLast);
  catLast = pool[Math.floor(Math.random() * pool.length)] ?? pool[0];
  return catLast;
}

function resetCat() {
  clearTimeout(catTimer);
  catReaction = null;
  catLast = null;
  catStreak = 0;
}

let review = null;

/** 복습을 시작한다 — 채팅을 열고 시트를 띄운다. 이미 열려 있으면 그대로. */
function startReview() {
  hideBubble();
  if (!chatShown()) openChat();
  closeSettings();
  closeStats();
  closeBooks();
  if (review) return;
  resetCat();
  // picking: 머리말의 단어장 고르기를 펼쳤는지. books: 고르기에 보일 단어장(받기 전 null). seq: 카드를 받을
  // 때마다 하나씩 — 단어장을 빨리 바꿔도 마지막에 고른 것으로 받은 카드만 쓴다.
  review = {
    status: "loading",
    cards: [],
    index: 0,
    flipped: false,
    turned: false,
    flipping: false,
    flipSeq: 0,
    good: 0,
    again: 0,
    results: [],
    message: "",
    picking: false,
    books: null,
    seq: 0,
    // 복습 중 즐겨찾기한 것 — 카드가 실어 온 값 위에 덮어 쓴다(같은 단어가 다시 나와도 맞게).
    saved: {},
  };
  renderReview();
  void loadReviewCards(review);
  void loadReviewBooks(review);
}

async function loadReviewCards(state) {
  const seen = state.results.map(([card]) => card.id);
  const seq = ++state.seq;
  const result = await window.nyaki.reviewCards(prefs.reviewSize, seen).catch(() => ({ error: lines().reviewFailed }));
  if (review !== state || state.seq !== seq) return;
  // 지워진 단어장을 main이 걸렀으면 바뀐 값이 온다 — 머리말 글을 맞춘다.
  if (Object.hasOwn(result, "books")) prefs = { ...prefs, reviewBooks: result.books };
  state.index = 0;
  state.flipped = false;
  state.turned = false;
  // 받기 전에 뒤집던 카드가 있었으면 그 뒤집기는 버린다 — 새 카드는 앞면으로.
  state.flipping = false;
  state.flipSeq += 1;
  if (result.error === "login") state.status = "login";
  else if (result.error) {
    state.status = "error";
    state.message = result.error;
  } else {
    state.cards = result.cards ?? [];
    if (state.cards.length > 0) state.status = "ready";
    else if (state.good + state.again > 0) finishReview(state);
    else state.status = "empty";
  }
  renderReview();
}

function closeReview() {
  if (!review) return;
  const graded = review.good + review.again;
  review = null;
  resetCat();
  reviewSheet.hidden = true;
  reviewSheet.replaceChildren();
  // 복습을 했으면 알림 간격을 지금부터 다시 센다. 채점은 main이 모아 보내서, 오늘 할 일 '복습하기'로
  // 받은 티켓은 조금 뒤에 물어 — 아직 아무 데서도 안 보여 줬으면 효과를 띄우고 — 머리말에 맞춘다.
  if (graded > 0) {
    window.nyaki.reviewFinished();
    setTimeout(() => void claimReward().finally(() => void refreshAi()), 2000);
  }
}

// 카드 뒤집기 — 세로축으로 반 바퀴. 지금 면이 돌아 얇아지는 데(나가기) · 새 면이 돌아 나오는 데(들어오기).
// style.css의 review-flip-* 길이와 같다(휴대폰 냐키와 같은 움직임).
const FLIP_OUT_MS = 160;
const FLIP_IN_MS = 200;

/**
 * 카드 뒤집기 — 지금 면이 세로축으로 돌아 얇아지면(flip-out) 다른 면이 반대쪽에서 돌아 나온다(flip-in).
 * 앞면으로 돌아갈 때는 반대로 돈다. 도는 동안 또 누르면 무시하고, 동작 줄이기면 움직임 없이 바로 바꾼다.
 */
function flipReview() {
  const state = review;
  if (state?.status !== "ready" || state.flipping) return;
  const toBack = !state.flipped;
  const side = toBack ? "to-back" : "to-front";
  if (toBack) setCat("peek");
  const card = reviewSheet.querySelector(".review-card");
  if (!card || reduceMotion.matches) {
    state.flipped = toBack;
    state.turned = false;
    renderReview();
    return;
  }
  const seq = ++state.flipSeq;
  const index = state.index;
  // 그사이 채점 · 그만하기 · 닫기로 카드가 바뀌었으면 그 뒤집기는 버린다.
  const same = () => review === state && state.flipSeq === seq && state.status === "ready" && state.index === index;
  state.flipping = true;
  card.classList.add("flip-out", side);
  setTimeout(() => {
    if (!same()) {
      if (review === state && state.flipSeq === seq) state.flipping = false;
      return;
    }
    state.flipped = toBack;
    state.turned = side;
    renderReview();
    setTimeout(() => {
      if (review === state && state.flipSeq === seq) state.flipping = false;
    }, FLIP_IN_MS);
  }, FLIP_OUT_MS);
}

/** 머리말 단어장 고르기에 보일 단어장 · 단어장마다 지금 복습할 수. 못 받으면 고르기에서 다시 받는다. */
async function loadReviewBooks(state) {
  const result = await window.nyaki.books().catch(() => null);
  if (review !== state || !result?.books) return;
  state.books = result.books;
  // 카드를 보는 중에 다시 그리면 뒤집기 움직임이 다시 돈다 — 머리말 글만 바꾼다(고르기를 펼쳤으면 다 그린다).
  if (state.picking) renderReview();
  else {
    const label = reviewSheet.querySelector(".review-books span");
    if (label) label.textContent = reviewBooksLabel(state);
  }
}

/** 머리말 단추 글 — 전체 · 'N2 단어' · 'N2 단어 외 2' · '고른 단어장 없음'(휴대폰 냐키와 같다). */
function reviewBooksLabel(state) {
  const chosen = prefs.reviewBooks ?? null;
  if (chosen === null) return "전체";
  if (chosen.length === 0) return "고른 단어장 없음";
  const books = state.books ?? [];
  if (books.length > 0 && chosen.length >= books.length) return "전체";
  const first = books.find((book) => book.id === chosen[0])?.title;
  if (!first) return `단어장 ${chosen.length}개`;
  return chosen.length === 1 ? first : `${first} 외 ${chosen.length - 1}`;
}

/** 복습할 단어장을 바꾼다 — 남기고 이미 본 카드는 빼고 다시 받는다(고르기는 펼친 채로). */
async function chooseReviewBooks(next) {
  const state = review;
  if (!state) return;
  prefs = { ...prefs, reviewBooks: next };
  state.status = "loading";
  renderReview();
  const saved = await window.nyaki.setPref("reviewBooks", next).catch(() => null);
  if (saved) prefs = { ...prefs, ...saved };
  if (review !== state) return;
  void loadReviewCards(state);
}

/** 머리말 아래에 펼치는 단어장 고르기 — 전체 · 해제, 단어장마다 체크와 지금 복습할 수. */
function reviewPicker(state) {
  const say = lines();
  const panel = document.createElement("div");
  panel.className = "review-picker";
  const head = document.createElement("div");
  head.className = "review-picker-head";
  const all = document.createElement("button");
  all.type = "button";
  all.textContent = "전체";
  all.addEventListener("click", () => void chooseReviewBooks(null));
  const none = document.createElement("button");
  none.type = "button";
  none.textContent = "해제";
  none.addEventListener("click", () => void chooseReviewBooks([]));
  const dot = textSpan("·", "review-picker-dot");
  dot.setAttribute("aria-hidden", "true");
  head.append(textSpan("단어장 고르기", "review-picker-name"), all, dot, none);
  panel.append(head);

  const books = state.books;
  if (books === null) {
    panel.append(sheetText(say.booksLoading, "review-note"));
  } else if (books.length === 0) {
    panel.append(sheetText(say.booksEmpty, "review-note"));
  } else {
    const ids = books.map((book) => book.id);
    const chosen = prefs.reviewBooks ?? null;
    const list = document.createElement("ul");
    for (const book of books) {
      const item = document.createElement("li");
      const label = document.createElement("label");
      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = chosen === null || chosen.includes(book.id);
      box.addEventListener("change", () => {
        const current = (prefs.reviewBooks ?? ids).filter((id) => ids.includes(id));
        const next = current.includes(book.id) ? current.filter((id) => id !== book.id) : [...current, book.id];
        void chooseReviewBooks(next.length >= ids.length ? null : next);
      });
      label.append(box, textSpan(book.title, "review-picker-title"), textSpan(String(book.due), "review-picker-count"));
      item.append(label);
      list.append(item);
    }
    panel.append(list);
  }
  const done = document.createElement("button");
  done.type = "button";
  done.className = "review-picker-done";
  done.textContent = say.pickerDone;
  done.addEventListener("click", () => {
    state.picking = false;
    renderReview();
  });
  panel.append(done);
  return panel;
}

/** 다 봤을 때(또는 그만하기) — 결과 화면으로. 고양이는 기지개, 80% 넘게 맞혔으면 반짝까지. */
function finishReview(state) {
  state.status = "done";
  const total = state.good + state.again;
  setCat(total > 0 && state.good / total >= 0.8 ? "stretch-star" : "stretch");
  void loadReviewWeek(state);
}

/** 결과 화면 아래 한 줄 — 이번 주 며칠째 공부했는지. 오늘은 방금 채점했으니 서버에 아직 없어도 넣어 센다. */
async function loadReviewWeek(state) {
  const result = await window.nyaki.stats().catch(() => null);
  if (!result || result.error) return;
  statsCache = { data: result, at: Date.now() };
  if (review !== state) return;
  const reviewed = countsByDay(result.reviewed);
  state.week = weekDays((key) => (reviewed.get(key) ?? 0) > 0).filter((day) => day.on || day.today).length;
  const text = reviewSheet.querySelector(".review-week-text");
  if (text) text.textContent = lines().reviewWeek(state.week);
}

/** 그만하기 — 채점한 것까지로 결과를 본다. 아직 하나도 안 했으면 그냥 닫는다. */
function stopReview() {
  const state = review;
  if (state?.status !== "ready") return;
  if (state.good + state.again === 0) {
    closeReview();
    return;
  }
  finishReview(state);
  renderReview();
}

function gradeReview(value) {
  const state = review;
  const card = state?.status === "ready" ? state.cards[state.index] : null;
  if (!card) return;
  void window.nyaki.reviewGrade({ wordId: card.wordId, cardId: card.id, grade: value }).catch(() => {});
  state[value] += 1;
  state.results.push([card, value]);
  // 반응은 카드 위 엎드린 냐키만 — 오른쪽 아래 큰 캐릭터는 복습하는 동안 표정을 바꾸지 않는다.
  setCat(catForGrade(value));
  state.index += 1;
  state.flipped = false;
  state.turned = false;
  // 뒤집는 중에 채점했으면 그 뒤집기는 버린다(flipReview가 카드가 바뀐 것을 보고 멈춘다).
  state.flipping = false;
  state.flipSeq += 1;
  if (state.index >= state.cards.length) finishReview(state);
  renderReview();
}

/** 서식 기호(**굵게** · ==형광== · ++밑줄++)를 살려 글자를 그린다 — 단어장에 추가 폼과 같은 모양. */
function inlineNodes(text) {
  const holder = document.createElement("span");
  setEditorMarkup(holder, text);
  return [...holder.childNodes];
}

function reviewLine(text, className) {
  const element = document.createElement("p");
  element.className = className;
  element.append(...inlineNodes(text));
  return element;
}

/** 빈칸 카드의 문장 — 빈칸은 가렸다가(힌트가 있으면 힌트) 뒤집으면 그 자리에서 답을 보여 준다. */
function clozeLine(card, flipped) {
  const element = document.createElement("p");
  element.className = "review-cloze";
  const segments = card.cloze.segments;
  if (segments.length === 0) {
    element.append(...inlineNodes(flipped ? card.cloze.back : card.cloze.front));
    return element;
  }
  for (const segment of segments) {
    if (!segment.blank) {
      element.append(...inlineNodes(segment.text));
      continue;
    }
    const blank = document.createElement("span");
    blank.className = flipped ? "review-blank shown" : "review-blank";
    if (flipped) blank.append(...inlineNodes(segment.text));
    else blank.textContent = segment.hint ? `(${segment.hint})` : "\u00a0";
    element.append(blank);
  }
  return element;
}

/** 즐겨찾기가 가리키는 것 — 단어 카드는 단어, 빈칸 카드는 노트(웹 테스트와 같다). */
function reviewSaveKey(card) {
  return card.cloze ? `note:${card.wordId}` : `word:${card.wordId}`;
}

function reviewSaved(state, card) {
  return state.saved[reviewSaveKey(card)] ?? card.isBookmarked === true;
}

// 복습 머리말 아이콘 — 나가기(그만하기) · 별(즐겨찾기, 켜면 채운다). 휴대폰 냐키와 같은 그림.
const EXIT_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4.5H6.5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2H10" /><path d="m15 8 4 4-4 4" /><path d="M19 12H9.5" /></svg>';
const STAR_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 4.2 2.35 4.76 5.25.77-3.8 3.7.9 5.23L12 16.2l-4.7 2.47.9-5.23-3.8-3.7 5.25-.77z" /></svg>';

function paintReviewStar(star, on) {
  star.classList.toggle("on", on);
  star.title = on ? "즐겨찾기 빼기" : "즐겨찾기";
  star.setAttribute("aria-pressed", String(on));
}

/**
 * 즐겨찾기 — 머리말 그만하기 오른쪽 별(웹 테스트의 '저장'과 같다). 누르면 별만 그 자리에서 바꾸고(뒤집는
 * 중인 카드는 다시 그리지 않는다) 못 보내면 되돌린다.
 */
function reviewStarButton(state, card) {
  const star = document.createElement("button");
  star.type = "button";
  star.className = "chat-icon review-star";
  star.setAttribute("aria-label", "즐겨찾기");
  star.innerHTML = STAR_ICON;
  paintReviewStar(star, reviewSaved(state, card));
  star.addEventListener("click", () => {
    const key = reviewSaveKey(card);
    const next = !reviewSaved(state, card);
    state.saved[key] = next;
    paintReviewStar(star, next);
    window.nyaki
      .reviewBookmark({
        bookId: card.bookId,
        wordId: card.wordId,
        cloze: Boolean(card.cloze),
        term: card.term,
        meaning: card.meaning,
        createdAt: card.createdAt,
        on: next,
      })
      .catch(() => ({ error: "failed" }))
      .then((result) => {
        if (result?.ok) return;
        // 그사이 또 눌렀으면 그 값을 둔다.
        if (state.saved[key] !== next) return;
        state.saved[key] = !next;
        // 뒤집기 등으로 머리말을 다시 그렸으면 지금 보이는 별을 바꾼다(같은 카드일 때만).
        const live = state.cards[state.index] === card ? reviewSheet.querySelector(".review-star") : null;
        paintReviewStar(live ?? star, !next);
      });
  });
  return star;
}

function reviewCardButton(state, card) {
  const recall = card.kind === "recall";
  const face = document.createElement("button");
  face.type = "button";
  face.className = state.turned ? `review-card flip-in ${state.turned}` : "review-card";
  face.setAttribute("aria-label", state.flipped ? "카드 앞면 보기" : "카드 뒤집기");
  face.addEventListener("click", flipReview);
  state.turned = false;

  // 설정 '사진을 카드 배경으로' — 사진을 카드 전체에 깔고 위에 어두운 막을 씌운다(앞 · 뒤 모두).
  // 사진을 못 받으면 보통 카드로 돌아간다.
  const photoBg = Boolean(prefs.reviewPhotoBg && card.photoUrl && !card.cloze);
  if (photoBg) {
    face.classList.add("photo-bg");
    const backdrop = document.createElement("img");
    backdrop.className = "review-bg";
    backdrop.src = card.photoUrl;
    backdrop.alt = "";
    const scrim = document.createElement("span");
    scrim.className = "review-scrim";
    backdrop.addEventListener("error", () => {
      face.classList.remove("photo-bg");
      backdrop.remove();
      scrim.remove();
    });
    face.append(backdrop, scrim);
  }

  const kind = card.cloze ? "빈칸" : recall ? "뜻 → 단어" : null;
  if (kind) face.append(sheetText(kind, "review-kind"));

  if (card.cloze) {
    face.append(clozeLine(card, state.flipped));
  } else {
    const front = recall ? card.meaning : card.term;
    const big = reviewLine(front, recall ? "review-front ko" : "review-front");
    if (stripInline(front).length > 14) big.classList.add("long");
    face.append(big);
    // 설정 '예문 먼저 보기' — 앞면에 일본어 예문(뜻 → 단어 카드도). 예문 뜻은 뒤집으면 아래 예문 칸에 같이 나온다.
    if (!state.flipped && prefs.reviewExampleFront && card.example) {
      face.append(reviewLine(card.example, "review-front-example"));
    }
  }

  if (!state.flipped) {
    face.append(sheetText(card.cloze ? "눌러서 답 보기 · Space" : recall ? "눌러서 단어 보기 · Space" : "눌러서 뜻 보기 · Space", "review-hint"));
    return face;
  }
  if (card.cloze) return face;

  const answer = document.createElement("div");
  answer.className = "review-answer";
  if (card.pronunciation) answer.append(reviewLine(card.pronunciation, "review-reading"));
  answer.append(reviewLine(recall ? card.term : card.meaning, recall ? "review-back ja" : "review-back"));
  if (card.example || card.exampleMeaning) {
    const example = document.createElement("div");
    example.className = "review-example";
    if (card.example) example.append(reviewLine(card.example, "review-example-ja"));
    if (card.exampleMeaning) example.append(reviewLine(card.exampleMeaning, "review-example-ko"));
    answer.append(example);
  }
  if (card.photoUrl && !photoBg) {
    const photo = document.createElement("img");
    photo.className = "review-photo";
    photo.src = card.photoUrl;
    photo.alt = "";
    // 서명 주소가 끝났거나 못 받으면 칸을 치운다.
    photo.addEventListener("error", () => photo.remove());
    answer.append(photo);
  }
  face.append(answer);
  return face;
}

/** 결과 맨 위 — 다 봤다는 말, 외움 · 모름 수, 맞힌 비율 막대 */
function reviewSummary(state, say) {
  const done = document.createElement("div");
  done.className = "review-done";
  const score = document.createElement("p");
  score.className = "review-score";
  for (const [label, value] of [
    ["외움", state.good],
    ["모름", state.again],
  ]) {
    const item = document.createElement("span");
    const number = document.createElement("b");
    number.textContent = String(value);
    item.append(number, label);
    score.append(item);
  }
  const total = state.good + state.again;
  const percent = total > 0 ? Math.round((state.good / total) * 100) : 0;
  const rate = document.createElement("div");
  rate.className = "review-rate";
  rate.setAttribute("aria-label", `맞힌 비율 ${percent}%`);
  const bar = document.createElement("span");
  bar.className = "review-rate-bar";
  const fill = document.createElement("span");
  fill.style.width = `${percent}%`;
  bar.append(fill);
  rate.append(bar, sheetText(`${percent}%`, "review-rate-number"));
  done.append(sheetText(say.reviewDoneTitle, "review-done-title"), score, rate);
  return done;
}

/** 결과 목록의 한 줄 — 왼쪽 단어(빈칸 카드는 빈칸의 답), 오른쪽 뜻(빈칸 카드는 문장) */
function reviewResultRow(card) {
  const row = document.createElement("li");
  let term = stripInline(card.term);
  let meaning = stripInline(card.meaning);
  if (card.cloze) {
    const segments = card.cloze.segments;
    term = segments.filter((segment) => segment.blank).map((segment) => stripInline(segment.text)).join(" · ");
    meaning = stripInline(segments.length > 0 ? segments.map((segment) => segment.text).join("") : card.cloze.back);
  }
  const left = document.createElement("span");
  left.className = "review-row-term";
  left.textContent = term;
  const right = document.createElement("span");
  right.className = "review-row-meaning";
  right.textContent = meaning;
  row.append(left, right);
  return row;
}

/** 이번에 본 단어 — 모름 먼저, 그다음 외움. 한 묶음이 비면 그 묶음은 빼고. */
function reviewResultGroups(state) {
  const groups = [];
  for (const [value, label] of [
    ["again", "모름"],
    ["good", "외움"],
  ]) {
    const cards = state.results.filter(([, grade]) => grade === value).map(([card]) => card);
    if (cards.length === 0) continue;
    const group = document.createElement("section");
    group.className = `review-group ${value}`;
    const head = document.createElement("p");
    head.className = "review-group-head";
    const count = document.createElement("b");
    count.textContent = String(cards.length);
    head.append(`${label} `, count);
    const list = document.createElement("ul");
    list.className = "review-rows";
    list.append(...cards.map(reviewResultRow));
    group.append(head, list);
    groups.push(group);
  }
  return groups;
}

function renderReview() {
  const state = review;
  if (!state) return;
  const say = lines();

  const head = document.createElement("header");
  head.className = "sheet-head";
  const back = document.createElement("button");
  back.type = "button";
  back.className = "chat-icon";
  back.title = "닫기";
  back.setAttribute("aria-label", "닫기");
  back.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>';
  back.addEventListener("click", closeReview);
  const title = sheetText("복습", "sheet-title");
  title.id = "review-title";
  // 제목 옆 — 복습할 단어장 고르기(누르면 머리말 아래에 펼친다)
  const pick = document.createElement("button");
  pick.type = "button";
  pick.className = "review-books";
  pick.title = "복습할 단어장 고르기";
  pick.setAttribute("aria-haspopup", "true");
  pick.setAttribute("aria-expanded", String(state.picking));
  pick.innerHTML = '<span></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5" /></svg>';
  pick.querySelector("span").textContent = reviewBooksLabel(state);
  pick.addEventListener("click", () => {
    state.picking = !state.picking;
    renderReview();
    // 고르기를 펼쳤는데 단어장을 못 받았으면 다시 받는다.
    if (state.picking && state.books === null) void loadReviewBooks(state);
  });
  // 오른쪽 — (카드를 보는 중이면) 몇 번째 · 그만하기, 그리고 크게 보기(채팅 머리말 단추와 같은 설정)
  const tools = document.createElement("div");
  tools.className = "review-head-tools";
  const wide = document.createElement("button");
  wide.type = "button";
  wide.className = "chat-round review-wide";
  setWideLook(wide, Boolean(prefs.chatWide));
  wide.addEventListener("click", () => void toggleWide());
  head.append(back, title, pick, tools);
  const parts = [head];

  if (state.status === "ready") {
    const count = sheetText(`${state.index + 1} / ${state.cards.length}`, "review-count");
    // 그만하기 — 나가는 아이콘. 바로 오른쪽에 즐겨찾기 별.
    const stop = document.createElement("button");
    stop.type = "button";
    stop.className = "chat-icon review-stop";
    stop.title = "그만하기 — 여기까지 채점한 것으로 결과 보기";
    stop.setAttribute("aria-label", "그만하기");
    stop.innerHTML = EXIT_ICON;
    stop.addEventListener("click", stopReview);
    tools.append(count, stop, reviewStarButton(state, state.cards[state.index]));
    const progress = document.createElement("div");
    progress.className = "review-progress";
    const bar = document.createElement("span");
    // 위 숫자(3 / 10)와 같게 — 마지막 카드에서 가득 찬다.
    bar.style.width = `${((state.index + 1) / state.cards.length) * 100}%`;
    progress.append(bar);
    parts.push(progress);
  }
  tools.append(wide);
  if (state.picking) parts.push(reviewPicker(state));

  const body = document.createElement("div");
  body.className = "sheet-body";
  parts.push(body);

  /** 아래 단추 줄 — 카드의 모름 · 외움과 같은 자리 · 모양 */
  const foot = (actions) => {
    const element = document.createElement("footer");
    element.className = "review-foot";
    element.append(...actions.map(([label, onClick, primary]) => button(label, onClick, primary)));
    parts.push(element);
  };
  const reload = () => {
    state.status = "loading";
    renderReview();
    void loadReviewCards(state);
  };

  if (state.status === "loading") {
    body.append(sheetText(say.reviewLoading, "review-note"));
  } else if (state.status === "login") {
    body.append(sheetText(say.reviewLogin, "review-note"));
    foot([
      ["닫기", closeReview],
      ["로그인", () => window.nyaki.login(), true],
    ]);
  } else if (state.status === "error") {
    body.append(sheetText(state.message, "review-note"));
    foot([
      ["닫기", closeReview],
      ["다시 하기", reload, true],
    ]);
  } else if (state.status === "empty") {
    const none = Array.isArray(prefs.reviewBooks) && prefs.reviewBooks.length === 0;
    body.append(sheetText(none ? say.reviewNoBooks : say.reviewEmpty, "review-note"));
    foot([["닫기", closeReview, true]]);
  } else if (state.status === "done") {
    const stage = document.createElement("div");
    stage.className = "review-stage done";
    stage.append(catHolder(), reviewSummary(state, say));
    // 요약 아래 한 줄 — 이번 주 며칠째(불러오면 채운다) · 기록 보기
    const week = document.createElement("div");
    week.className = "review-week";
    const link = document.createElement("button");
    link.type = "button";
    link.className = "review-week-link";
    link.textContent = "기록 보기 →";
    link.addEventListener("click", openStats);
    week.append(textSpan(state.week ? say.reviewWeek(state.week) : "", "review-week-text"), link);
    body.append(stage, week, ...reviewResultGroups(state));
    foot([
      ["닫기", closeReview],
      ["더 하기", reload, true],
    ]);
  } else {
    const stage = document.createElement("div");
    stage.className = "review-stage";
    stage.append(catHolder(), reviewCardButton(state, state.cards[state.index]));
    body.append(stage);
    foot([
      ["모름", () => gradeReview("again")],
      ["외움", () => gradeReview("good"), true],
    ]);
  }

  reviewSheet.replaceChildren(...parts);
  reviewSheet.hidden = false;
}

// 복습 시트가 열려 있을 때 — Space · Enter 뒤집기, 1 모름, 2 외움(글을 적는 칸에서는 그대로).
document.addEventListener("keydown", (event) => {
  if (!review || review.picking || reviewSheet.hidden || !settingsSheet.hidden) return;
  if (event.target instanceof Element && event.target.closest("input, textarea, [contenteditable]")) return;
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.key === " " || event.key === "Enter") {
    event.preventDefault();
    flipReview();
  } else if (event.key === "1") {
    gradeReview("again");
  } else if (event.key === "2") {
    gradeReview("good");
  }
});

// ── 단어장 ─────────────────────────────────────────────
// 머리말 단어장 단추 → 채팅을 덮는 시트. 단어장 목록(단어 수 · 오늘 복습 수 · 외운 비율)을 누르면 그 단어장의
// 단어(단어 · 읽기 · 뜻, 찾기)와 이 단어장 복습하기 · 단어 추가. 고치기 · 지우기는 웹에서(휴대폰 냐키와 같다).
// books = { status: "loading" | "ready" | "login" | "error", list, message, openId(보는 단어장),
//           words: { status, list, message } | null, query(찾기) }

let books = null;

function openBooks() {
  hideBubble();
  if (!chatShown()) openChat();
  closeSettings();
  closeStats();
  if (books) return;
  books = { status: "loading", list: [], folders: [], message: "", openId: null, words: null, query: "", menu: null, panel: null };
  renderBooks();
  void loadBooks(books);
}

function closeBooks() {
  if (!books) return;
  books = null;
  booksSheet.hidden = true;
  booksSheet.replaceChildren();
}

/** ‹ · Esc — 단어장 하나를 보던 중이면 목록으로, 목록이면 닫는다. */
function booksBack() {
  if (!books) return;
  if (books.menu || books.panel) {
    if (books.panel?.busy) return;
    books.menu = null;
    books.panel = null;
    renderBooks();
    return;
  }
  if (books.openId === null) {
    closeBooks();
    return;
  }
  books.openId = null;
  books.words = null;
  books.query = "";
  renderBooks();
}

async function loadBooks(state) {
  const result = await window.nyaki.books().catch(() => ({ error: lines().booksFailed }));
  if (books !== state) return;
  if (result.error === "login") state.status = "login";
  else if (result.error) {
    state.status = "error";
    state.message = result.error;
  } else {
    state.status = "ready";
    state.list = result.books ?? [];
    state.folders = result.folders ?? [];
  }
  renderBooks();
}

// ── 단어장 고치기 — 폴더 펼치기, ⋯ 메뉴, 만들기 · 이름 바꾸기 · 폴더 옮기기 · 지우기 ─────────────
// 웹 단어장 화면과 같은 API(main.js nyaki:edit-library). 바꾸면 목록을 서버에서 다시 받는다.

/** 펼친 폴더 — 앱을 켜 둔 동안 기억한다(시트를 닫았다 열어도 그대로). 처음엔 모두 접혀 있다. */
const openFolders = new Set();

function toggleFolder(state, id) {
  if (openFolders.has(id)) openFolders.delete(id);
  else {
    openFolders.add(id);
    state.justOpened = id;
  }
  state.menu = null;
  renderBooks();
  state.justOpened = null;
}

/** ⋯ 메뉴를 열고 닫는다(한 번에 하나). 만들기 · 고치기 칸이 열려 있으면 닫는다. */
function toggleBooksMenu(state, kind, id) {
  if (state.panel?.busy) return;
  const same = state.menu?.kind === kind && state.menu?.id === id;
  state.menu = same ? null : { kind, id };
  state.panel = null;
  renderBooks();
}

/** 만들기 · 이름 바꾸기 · 옮기기 · 지우기 칸을 연다(이름 칸이 있으면 바로 적을 수 있게). */
function openBooksPanel(state, panel) {
  state.menu = null;
  state.panel = { title: "", folderId: null, error: "", busy: false, ...panel };
  renderBooks();
  const input = booksSheet.querySelector(".book-panel input");
  if (input) {
    input.focus();
    input.select();
  }
}

async function submitBooksPanel(state) {
  const panel = state.panel;
  if (!panel || panel.busy) return;
  const say = lines();
  let change;
  if (panel.type === "new" || panel.type === "rename") {
    const title = panel.title.trim();
    if (!title) {
      panel.error = say.booksTitleEmpty;
      renderBooks();
      booksSheet.querySelector(".book-panel input")?.focus();
      return;
    }
    if (panel.kind === "folder") change = { action: "save-folder", id: panel.id, title, createdAt: panel.createdAt };
    else {
      change = { action: "save-book", id: panel.id, title, createdAt: panel.createdAt };
      // 새 단어장만 폴더를 정한다 — 이름 바꾸기는 폴더를 건드리지 않는다.
      if (panel.type === "new") change.folderId = panel.folderId;
    }
  } else if (panel.type === "move") {
    change = { action: "move-book", id: panel.id, title: panel.title, folderId: panel.folderId, createdAt: panel.createdAt };
  } else if (panel.type === "delete") {
    change = { action: panel.kind === "folder" ? "delete-folder" : "delete-book", id: panel.id };
  } else return;

  panel.busy = true;
  panel.error = "";
  renderBooks();
  const result = await window.nyaki.editLibrary(change).catch(() => ({ error: "failed" }));
  if (books !== state || state.panel !== panel) return;
  if (result.error === "login") {
    state.panel = null;
    state.status = "login";
    renderBooks();
    return;
  }
  if (result.error) {
    panel.busy = false;
    panel.error = result.error === "failed" ? say.booksEditFailed : result.error;
    renderBooks();
    return;
  }
  // 방금 넣은 · 옮긴 단어장이 보이게 그 폴더를 펼친다.
  if ((panel.type === "new" && panel.kind === "book") || panel.type === "move") {
    if (panel.folderId) openFolders.add(panel.folderId);
  }
  if (panel.type === "delete" && panel.kind === "folder") openFolders.delete(panel.id);
  state.panel = null;
  await loadBooks(state);
}

function openBook(state, id) {
  state.openId = id;
  state.query = "";
  state.words = { status: "loading", list: [], message: "" };
  renderBooks();
  void loadBookWords(state, id);
}

async function loadBookWords(state, id) {
  const result = await window.nyaki.bookWords(id).catch(() => ({ error: lines().wordsFailed }));
  if (books !== state || state.openId !== id) return;
  if (result.error === "login") state.status = "login";
  else if (result.error) state.words = { status: "error", list: [], message: result.error === "failed" ? lines().wordsFailed : result.error };
  else state.words = { status: "ready", list: result.words ?? [], message: "" };
  renderBooks();
}

/** 이 단어장 복습하기 — 복습할 단어장을 이 단어장 하나로 정하고 복습을 연다. */
async function reviewBook(id) {
  closeBooks();
  prefs = { ...prefs, reviewBooks: [id] };
  const saved = await window.nyaki.setPref("reviewBooks", [id]).catch(() => null);
  if (saved) prefs = { ...prefs, ...saved };
  if (review && review.status !== "ready") closeReview();
  startReview();
}

/** 이 단어장에 단어 추가 — 단어장에 추가 폼을 이 단어장으로 연다(적던 폼이 있으면 단어장만 바꾼다). */
function addWordTo(id) {
  closeBooks();
  if (wordForm) {
    wordForm.bookId = id;
    renderWordForm();
  } else {
    openWordForm(null, null, id);
  }
}

/** 서식 기호를 뺀 글 — 찾기에서 비교한다. */
function plainText(text) {
  return String(text ?? "").replace(/\*\*|==|\+\+/g, "");
}

function bookWordRow(word) {
  const item = document.createElement("li");
  const term = document.createElement("span");
  term.className = "book-term";
  term.append(...inlineNodes(word.term));
  if (word.pronunciation) {
    const reading = document.createElement("small");
    reading.append(...inlineNodes(word.pronunciation));
    term.append(reading);
  }
  const meaning = document.createElement("span");
  meaning.className = "book-meaning";
  meaning.append(...inlineNodes(word.meaning));
  item.append(term, meaning);
  return item;
}

/** 단어 목록만 다시 그린다 — 찾기 칸에 적는 동안 칸이 다시 그려져 커서를 잃지 않게. */
function fillBookWords(state, holder) {
  const say = lines();
  const words = state.words;
  if (!words || words.status === "loading") {
    holder.replaceChildren(sheetText(say.wordsLoading, "review-note"));
    return;
  }
  if (words.status === "error") {
    holder.replaceChildren(sheetText(words.message, "review-note"));
    return;
  }
  const needle = state.query.trim().toLowerCase();
  const shown = needle
    ? words.list.filter((word) =>
        [word.term, word.pronunciation, word.meaning].some((text) => plainText(text).toLowerCase().includes(needle)),
      )
    : words.list;
  if (shown.length === 0) {
    holder.replaceChildren(sheetText(words.list.length === 0 ? say.wordsEmpty : say.wordsNone, "review-note"));
    return;
  }
  const list = document.createElement("ul");
  list.className = "book-words";
  list.append(...shown.map(bookWordRow));
  holder.replaceChildren(list);
}

/** 머리 오른쪽 + — 새 단어장 · 폴더 칸을 연다(다시 누르면 닫는다). */
function booksAddButton(state) {
  const add = document.createElement("button");
  add.type = "button";
  add.className = "chat-round book-add";
  add.title = "새로 만들기";
  add.setAttribute("aria-label", "새로 만들기");
  add.setAttribute("aria-expanded", String(state.panel?.type === "new"));
  add.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>';
  add.addEventListener("click", () => {
    if (state.panel?.busy) return;
    if (state.panel?.type === "new") {
      state.panel = null;
      renderBooks();
    } else openBooksPanel(state, { type: "new", kind: "book" });
  });
  return add;
}

function moreButton(state, kind, id, title) {
  const more = document.createElement("button");
  more.type = "button";
  more.className = "book-more";
  more.title = `${title} 고치기`;
  more.setAttribute("aria-label", `${title} 고치기`);
  more.setAttribute("aria-expanded", String(state.menu?.kind === kind && state.menu?.id === id));
  more.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="18" cy="12" r="1.6" /></svg>';
  more.addEventListener("click", () => toggleBooksMenu(state, kind, id));
  return more;
}

/** 줄 바로 아래 — ⋯ 메뉴(이름 바꾸기 · 폴더 옮기기 · 지우기)나 그 줄의 고치기 칸. */
function rowExtras(state, kind, item) {
  const extras = [];
  const panel = state.panel;
  if (panel && panel.type !== "new" && panel.kind === kind && panel.id === item.id) {
    extras.push(booksPanel(state, "li"));
  } else if (state.menu?.kind === kind && state.menu?.id === item.id) {
    const menu = document.createElement("li");
    menu.className = "book-extra book-menu";
    const actions = [
      ["이름 바꾸기", () => openBooksPanel(state, { type: "rename", kind, id: item.id, title: item.title, createdAt: item.createdAt })],
    ];
    if (kind === "book" && state.folders.length > 0) {
      actions.push([
        "폴더 옮기기",
        () =>
          openBooksPanel(state, {
            type: "move",
            kind,
            id: item.id,
            title: item.title,
            folderId: item.folderId,
            from: item.folderId,
            createdAt: item.createdAt,
          }),
      ]);
    }
    actions.push(["지우기", () => openBooksPanel(state, { type: "delete", kind, id: item.id, title: item.title })]);
    for (const [label, onClick] of actions) {
      const action = button(label, onClick);
      if (label === "지우기") action.className = "danger";
      menu.append(action);
    }
    extras.push(menu);
  }
  return extras;
}

/** 단어장 한 줄 — 이름 · 단어 수, 아래 줄에 오늘 복습 수(남았으면 칠한다) · 외운 비율, 오른쪽 ⋯. */
function bookRows(state, item) {
  const row = document.createElement("li");
  row.className = "book-row";
  const open = document.createElement("button");
  open.type = "button";
  open.className = "book-open";
  open.addEventListener("click", () => openBook(state, item.id));
  const line = document.createElement("span");
  line.className = "book-line";
  line.append(textSpan(`복습 ${item.due}`, item.due > 0 ? "due on" : "due"), textSpan(`외움 ${item.masteryRate}%`, ""));
  open.append(textSpan(item.title, "book-title"), textSpan(`${item.itemCount}단어`, "book-count"), line);
  row.append(open, moreButton(state, "book", item.id, item.title));
  return [row, ...rowExtras(state, "book", item)];
}

/** 폴더 한 줄 — 누르면 안의 단어장이 아래로 미끄러져 펼쳐진다. 오른쪽 ⋯(이름 바꾸기 · 지우기). */
function folderRows(state, folder, inside) {
  const opened = openFolders.has(folder.id);
  const row = document.createElement("li");
  row.className = `book-row book-folder${opened ? " open" : ""}`;
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "book-open book-folder-open";
  toggle.setAttribute("aria-expanded", String(opened));
  const chevron = document.createElement("span");
  chevron.className = "book-chevron";
  chevron.setAttribute("aria-hidden", "true");
  chevron.innerHTML = '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6" /></svg>';
  toggle.append(chevron, textSpan(folder.title, "book-title"), textSpan(`${inside.length}개`, "book-count"));
  toggle.addEventListener("click", () => toggleFolder(state, folder.id));
  row.append(toggle, moreButton(state, "folder", folder.id, folder.title));
  const rows = [row, ...rowExtras(state, "folder", folder)];
  if (opened) {
    const holder = document.createElement("li");
    holder.className = `book-extra book-nest${state.justOpened === folder.id ? " slide" : ""}`;
    const nested = document.createElement("ul");
    nested.className = "book-sublist";
    if (inside.length === 0) {
      const empty = document.createElement("li");
      empty.className = "book-nest-empty";
      empty.textContent = "비어 있는 폴더";
      nested.append(empty);
    }
    for (const item of inside) nested.append(...bookRows(state, item));
    holder.append(nested);
    rows.push(holder);
  }
  return rows;
}

/** 폴더(안의 단어장) 다음 폴더 밖 단어장 — 서버 순서대로. */
function bookTree(state) {
  const list = document.createElement("ul");
  list.className = "book-list";
  const known = new Set(state.folders.map((folder) => folder.id));
  for (const folder of state.folders) {
    list.append(...folderRows(state, folder, state.list.filter((item) => item.folderId === folder.id)));
  }
  for (const item of state.list.filter((book) => !book.folderId || !known.has(book.folderId))) {
    list.append(...bookRows(state, item));
  }
  return list;
}

/** 폴더 고르기 — 폴더 밖 · 폴더들(칸 단추, 고른 칸만 먹색). 새 단어장 · 폴더 옮기기에서 쓴다. */
function folderChoice(state, panel) {
  const choice = document.createElement("div");
  choice.className = "settings-choice book-folders";
  choice.setAttribute("role", "group");
  choice.setAttribute("aria-label", "폴더");
  for (const [value, label] of [[null, "폴더 밖"], ...state.folders.map((folder) => [folder.id, folder.title])]) {
    const option = document.createElement("button");
    option.type = "button";
    option.textContent = label;
    option.setAttribute("aria-pressed", String(panel.folderId === value));
    option.disabled = panel.busy;
    option.addEventListener("click", () => {
      panel.folderId = value;
      renderBooks();
    });
    choice.append(option);
  }
  return choice;
}

/**
 * 만들기 · 이름 바꾸기 · 옮기기 · 지우기 칸. 새로 만들기는 목록 맨 위(div), 나머지는 그 줄 바로 아래(li).
 * 이름은 적는 동안 다시 그리지 않는다(커서를 잃지 않게) — Enter로 저장, Esc로 닫는다.
 */
function booksPanel(state, tag = "div") {
  const say = lines();
  const panel = state.panel;
  const card = document.createElement(tag);
  card.className = tag === "li" ? "book-extra book-panel" : "book-panel";
  const isNew = panel.type === "new";
  const named = isNew || panel.type === "rename";

  if (isNew) {
    // 단어장 | 폴더
    const kinds = document.createElement("div");
    kinds.className = "settings-choice book-kinds";
    kinds.setAttribute("role", "group");
    kinds.setAttribute("aria-label", "만들 것");
    for (const [value, label] of [
      ["book", "단어장"],
      ["folder", "폴더"],
    ]) {
      const option = document.createElement("button");
      option.type = "button";
      option.textContent = label;
      option.setAttribute("aria-pressed", String(panel.kind === value));
      option.disabled = panel.busy;
      option.addEventListener("click", () => {
        panel.kind = value;
        panel.error = "";
        renderBooks();
        booksSheet.querySelector(".book-panel input")?.focus();
      });
      kinds.append(option);
    }
    card.append(kinds);
  }

  if (named) {
    const input = document.createElement("input");
    input.type = "text";
    input.className = "book-name";
    input.maxLength = 200;
    input.value = panel.title;
    input.placeholder = panel.kind === "folder" ? "폴더 이름" : "단어장 이름";
    input.setAttribute("aria-label", input.placeholder);
    input.disabled = panel.busy;
    input.addEventListener("input", () => {
      panel.title = input.value;
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.isComposing) {
        event.preventDefault();
        void submitBooksPanel(state);
      }
    });
    card.append(input);
  }

  if ((isNew && panel.kind === "book" && state.folders.length > 0) || panel.type === "move") {
    if (panel.type === "move") card.append(sheetText(say.booksMoveHelp, "book-panel-note"));
    card.append(folderChoice(state, panel));
  }

  if (panel.type === "delete") {
    const text =
      panel.kind === "folder"
        ? say.booksDeleteFolder(panel.title, state.list.filter((item) => item.folderId === panel.id).length)
        : say.booksDeleteBook(panel.title, state.list.find((item) => item.id === panel.id)?.itemCount ?? 0);
    card.append(sheetText(text, "book-panel-note"));
  }
  if (panel.error) card.append(sheetText(panel.error, "book-panel-note warn"));

  const actions = document.createElement("div");
  actions.className = "book-panel-actions";
  const cancel = button("취소", () => {
    if (panel.busy) return;
    state.panel = null;
    renderBooks();
  });
  const label = panel.busy
    ? "하는 중…"
    : { new: "만들기", rename: "저장", move: "옮기기", delete: "지우기" }[panel.type];
  const go = button(label, () => void submitBooksPanel(state), panel.type !== "delete");
  if (panel.type === "delete") go.className = "danger armed";
  go.disabled = panel.busy || (panel.type === "move" && panel.folderId === panel.from);
  actions.append(cancel, go);
  card.append(actions);
  return card;
}

function renderBooks() {
  const state = books;
  if (!state) return;
  const say = lines();
  const book = state.openId ? state.list.find((item) => item.id === state.openId) : null;

  const head = document.createElement("header");
  head.className = "sheet-head";
  const back = document.createElement("button");
  back.type = "button";
  back.className = "chat-icon";
  back.title = book ? "단어장 목록" : "닫기";
  back.setAttribute("aria-label", back.title);
  back.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>';
  back.addEventListener("click", booksBack);
  const title = sheetText(book ? book.title : "단어장", "sheet-title books-title");
  title.id = "books-title";
  head.append(back, title);

  const body = document.createElement("div");
  body.className = "sheet-body";
  const parts = [head, body];
  const webLink = (label, onClick) => {
    const link = document.createElement("button");
    link.type = "button";
    link.className = "book-web";
    link.textContent = label;
    link.addEventListener("click", onClick);
    return link;
  };

  if (state.status === "loading") {
    body.append(sheetText(say.booksLoading, "review-note"));
  } else if (state.status === "login") {
    body.append(sheetText(say.booksLogin, "review-note"));
    const foot = document.createElement("footer");
    foot.className = "review-foot";
    foot.append(button("닫기", closeBooks), button("로그인", () => window.nyaki.login(), true));
    parts.push(foot);
  } else if (state.status === "error") {
    body.append(sheetText(state.message, "review-note"));
    const foot = document.createElement("footer");
    foot.className = "review-foot";
    foot.append(
      button("닫기", closeBooks),
      button(
        "다시 하기",
        () => {
          state.status = "loading";
          renderBooks();
          void loadBooks(state);
        },
        true,
      ),
    );
    parts.push(foot);
  } else if (book) {
    // 단어장 하나 — 복습하기 · 단어 추가, 몇 개 · 외운 비율, 찾기, 단어 목록, 웹에서 고치기
    const actions = document.createElement("div");
    actions.className = "book-actions";
    const reviewIt = button(`이 단어장 복습하기 · ${book.due}`, () => void reviewBook(book.id), true);
    reviewIt.disabled = book.due === 0;
    actions.append(reviewIt, button("단어 추가", () => addWordTo(book.id)));
    const meta = sheetText(`${book.itemCount}개 · 외운 비율 ${book.masteryRate}%`, "book-meta");
    const search = document.createElement("input");
    search.type = "search";
    search.className = "book-search";
    search.placeholder = "단어 · 읽기 · 뜻으로 찾기";
    search.setAttribute("aria-label", "단어 찾기");
    search.value = state.query;
    const holder = document.createElement("div");
    holder.className = "book-words-holder";
    search.addEventListener("input", () => {
      state.query = search.value;
      fillBookWords(state, holder);
    });
    fillBookWords(state, holder);
    body.append(
      actions,
      meta,
      search,
      holder,
      webLink("웹 단어장에서 고치기 →", () => window.nyaki.openWeb("word-book", book.id)),
    );
  } else {
    // 목록 — 폴더(누르면 안의 단어장이 아래로 펼쳐진다) 다음 폴더 밖 단어장. 줄마다 ⋯ 메뉴.
    // 맨 위 +로 단어장 · 폴더를 만든다.
    head.append(booksAddButton(state));
    if (state.panel?.type === "new") body.append(booksPanel(state));
    if (state.list.length === 0 && state.folders.length === 0) {
      if (state.panel?.type !== "new") body.append(sheetText(say.booksEmpty, "review-note"));
    } else {
      body.append(bookTree(state));
    }
  }

  booksSheet.replaceChildren(...parts);
  booksSheet.hidden = false;
}

// ── 기록 ───────────────────────────────────────────────
// 머리말 기록 단추(또는 메뉴 막대 "오늘 기록" · 복습 결과의 "기록 보기") → 채팅을 덮는 시트(휴대폰 냐키 기록과
// 같다). 위에서부터 오늘의 티켓(남은 장수) · 출석(이번 주 출석한 날 점 일곱 개 · 연속 출석 · 출석 단추) ·
// Todo(오늘 할 일 n/3) · 오늘 숫자(복습 · 새 단어 · 남은 복습)와 지금 복습하기 · 14일 그래프(복습 | 추가 | 기억) ·
// 웹에서 자세히 보기. 지난번 받은 기록이 있으면 먼저 그리고 새로 받아 바꾼다.
// stats = { status: "loading" | "ready" | "login" | "error", data: { reviewed, added, memory, due } | null,
//           at(받은 때), stale(새로 못 받음), tab: "reviewed" | "added" | "memory", message,
//           animate(막대가 자라고 곡선이 그려진다) }

const STATS_CHART_DAYS = 14;
let stats = null;
/** 마지막으로 받은 기록 — { data, at }. 다시 열면 이것부터 그린다. */
let statsCache = null;

/** 이 맥 날짜 'YYYY-MM-DD' — 서버가 tz_offset으로 맞춰 준 날짜와 같은 모양. */
function dayKey(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** 냐키의 하루는 오전 5시에 바뀐다 — 새벽 1시 복습은 어제로 친다(서버 app/core/days.py · 웹 study-day.ts와 같다). */
const DAY_START_HOUR = 5;

/** 냐키의 오늘에서 offset일 떨어진 날(정오 — 서머타임에도 날짜가 안 밀리게). */
function dayAt(offset) {
  const date = new Date(Date.now() - DAY_START_HOUR * 60 * 60 * 1000);
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offset);
  return date;
}

function countsByDay(rows) {
  return new Map((rows ?? []).map((row) => [row.date, row.count]));
}

/**
 * 점들을 부드럽게 잇는 SVG 경로 — 단조 3차 보간(Fritsch–Carlson, 웹 charts/smooth-path.ts와 같다).
 * 그냥 베지어로 이으면 0인 날 근처에서 선이 0 아래로 내려간다. 단조 보간은 이웃 점 사이를 넘지 않는다.
 */
function smoothPath(points) {
  if (points.length < 2) return "";
  const n = points.length;
  const dx = points.slice(1).map((p, i) => p.x - points[i].x);
  const slope = points.slice(1).map((p, i) => (p.y - points[i].y) / dx[i]);
  const tangent = points.map((_, i) => {
    if (i === 0) return slope[0];
    if (i === n - 1) return slope[n - 2];
    const a = slope[i - 1];
    const b = slope[i];
    return a * b <= 0 ? 0 : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / a + (dx[i] + 2 * dx[i - 1]) / b);
  });
  let d = `M${points[0].x},${points[0].y}`;
  for (let i = 0; i < n - 1; i++) {
    const p = points[i];
    const q = points[i + 1];
    const h = dx[i] / 3;
    d += ` C${p.x + h},${p.y + h * tangent[i]} ${q.x - h},${q.y - h * tangent[i + 1]} ${q.x},${q.y}`;
  }
  return d;
}

/** 이번 주(월~일) 일곱 칸 — { label, on, today, future }. on(key)가 그날("YYYY-MM-DD")을 채울지 정한다. */
function weekDays(on) {
  const back = (dayAt(0).getDay() + 6) % 7;
  return ["월", "화", "수", "목", "금", "토", "일"].map((label, index) => {
    const offset = index - back;
    return { label, on: on(dayKey(dayAt(offset))), today: offset === 0, future: offset > 0 };
  });
}

function agoText(at) {
  const minutes = Math.max(1, Math.round((Date.now() - at) / 60_000));
  return minutes < 60 ? `${minutes}분 전` : `${Math.round(minutes / 60)}시간 전`;
}

function openStats() {
  hideBubble();
  if (!chatShown()) openChat();
  closeSettings();
  closeBooks();
  if (stats) return;
  stats = {
    status: statsCache ? "ready" : "loading",
    data: statsCache?.data ?? null,
    at: statsCache?.at ?? 0,
    stale: false,
    tab: "reviewed",
    message: "",
    animate: true,
  };
  renderStats();
  void loadStats(stats);
}

function closeStats() {
  if (!stats) return;
  stats = null;
  statsSheet.hidden = true;
  statsSheet.replaceChildren();
}

async function loadStats(state) {
  const result = await window.nyaki.stats().catch(() => ({ error: lines().statsFailed }));
  if (stats !== state) return;
  if (result.error === "login") {
    state.status = "login";
  } else if (result.error) {
    // 지난 기록이 있으면 그대로 두고 언제 것인지 알린다.
    if (state.data) state.stale = true;
    else {
      state.status = "error";
      state.message = result.error;
    }
  } else {
    // 지난 기록을 먼저 그렸으면 막대는 다시 자라지 않는다.
    state.animate = !state.data;
    statsCache = { data: result, at: Date.now() };
    Object.assign(state, { status: "ready", data: result, at: statsCache.at, stale: false });
  }
  // 다른 화면(웹 · 휴대폰 · 복습 · 단어 추가)에서 오늘 할 일을 다 해 조용히 받은 티켓 — 아직 아무 데서도
  // 안 보여 줬으면 여기서 한 번(계정에 한 번 — 서버가 센다). 물어보는 동안 숫자는 받기 전 값으로 붙잡아
  // 둬서, 보여 주게 되면 큰 티켓이 닿을 때 굴러 오른다.
  const quests = result.today?.quests;
  const tickets = result.today?.tickets;
  const claim = Boolean(quests?.rewardUnseen) && canClaimReward();
  if (claim && quests.rewardAmount > 0 && tickets) {
    state.holdLeft = String(Math.max(tickets.left - quests.rewardAmount, 0));
  }
  renderStats();
  if (claim) void claimReward();
}

/** 지금 복습하기 — 다 본 복습이 밑에 있으면 새로 시작하고, 보던 중이면 이어서. */
function reviewFromStats() {
  closeStats();
  if (review && review.status !== "ready") closeReview();
  startReview();
}

// ── 오늘의 티켓 ─────────────────────────────────────────
// 기록 화면 맨 위. 출석하면 무료 1 · Pro 5 · Max 10장, 오늘 할 일 세 가지(냐키 쓰다듬기 · 단어 추가하기 ·
// 복습하기 — 한 장이라도 채점)를 다 하면 그만큼 더 — 서버가 바로 넣는다. 하루는 오전 5시에 바뀐다. 웹 대시보드 맨 위
// 카드(web/src/components/today-tickets.tsx)와 같은 내용이다.

/** 이번 실행에서 쓰다듬기를 보낸 냐키의 하루 — 같은 날 고양이를 또 눌러도 다시 보내지 않는다. */
let pettedDay = null;

/**
 * 오늘 할 일 보상 효과 — 복습 채점 · 단어 추가로 서버가 조용히 넣은 보상은 계정에 한 번만 보여 준다.
 * 서버에 "보여 줄게"를 물어 가장 먼저 물은 기기(웹 · 휴대폰 · 맥) 하나만 show를 받는다. 받은 장수만큼
 * 큰 티켓이 가운데에서 붙어 숫자로 날아간다(가득 차서 0장이면 없다). 보일 곳(기록 화면 · 채팅)이 없으면
 * 묻지 않는다 — 안 보이는 데서 써 버리지 않게.
 */
function canClaimReward() {
  return !claimingReward && chatState.loggedIn && !chat.hidden;
}

async function claimReward() {
  if (!canClaimReward()) return;
  claimingReward = true;
  rewardAskedAt = Date.now();
  const result = await window.nyaki.rewardSeen().catch(() => null);
  claimingReward = false;
  const ok = Boolean(result && !result.error);
  if (ok && result.show && result.amount > 0) {
    // 기록 화면이 열려 있으면 그 숫자로, 아니면 채팅 머리말 숫자로 — 숫자를 다시 그리기 전에.
    if (stats) {
      // 기록을 열 때 받기 전 숫자로 붙잡아 뒀으면 거기서, 아니면 받기 전 숫자로 돌려 놓고 굴린다.
      const left = stats.data?.today?.tickets?.left;
      if (stats.holdLeft === undefined && typeof left === "number") {
        stats.shownLeft = String(Math.max(left - result.amount, 0));
      }
      ticketGain(statsSheet, statsBalanceNumber, result.amount);
    } else if (!chat.hidden) {
      ticketGain(chat, () => chatPlan.querySelector(".ticket-left"), result.amount);
    }
    setMood("happy");
    say(lines().questsReward(result.amount), { autoHide: true });
  } else if (stats && stats.holdLeft !== undefined) {
    // 다른 기기가 이미 보여 줬다(또는 못 물었다) — 붙잡아 둔 숫자는 굴리지 않고 바로 맞춘다.
    stats.shownLeft = undefined;
  }
  if (stats) {
    stats.holdLeft = undefined;
    if (stats.data?.today?.quests) stats.data.today.quests = { ...stats.data.today.quests, rewardUnseen: false };
  }
  if (ok) applyWallet(result.tickets);
  if (stats) renderStats();
}

/** 서버가 준 다음 리셋 시각을 "오늘 오전 5시" · "내일 오전 5시"로. */
function resetWhen(nextResetAt) {
  const at = new Date(nextResetAt);
  if (Number.isNaN(at.getTime())) return "내일 오전 5시";
  const now = new Date();
  const sameDay = at.toDateString() === now.toDateString();
  const hour = at.getHours();
  const clock = hour < 12 ? `오전 ${hour === 0 ? 12 : hour}시` : `오후 ${hour === 12 ? 12 : hour - 12}시`;
  return `${sameDay ? "오늘" : "내일"} ${clock}`;
}

/** 받은 지갑을 기록 화면 · 채팅 머리말에 같이 맞춘다. */
function applyWallet(tickets) {
  if (!tickets) return;
  if (stats?.data?.today) stats.data.today.tickets = tickets;
  if (aiState.aiChat && aiState.tickets) {
    aiState = {
      ...aiState,
      tickets: { limit: tickets.limit, left: tickets.left, monthly: tickets.monthly, resetsAt: tickets.resetsAt },
    };
    if (!chat.hidden) renderHead();
  }
}

/** 기록 화면의 남은 티켓 숫자 — 받은 티켓이 날아갈 곳(ticketGain). */
function statsBalanceNumber() {
  return statsSheet.querySelector(".stats-balance .ticket-left");
}

async function checkInFromStats(state) {
  const today = state.data?.today;
  if (!today || today.attendance.checkedInToday || state.checkingIn) return;
  state.checkingIn = true;
  renderStats();
  const result = await window.nyaki.checkIn().catch(() => ({ error: lines().statsFailed }));
  if (stats !== state) return;
  state.checkingIn = false;
  if (result.error === "login") {
    state.status = "login";
  } else if (result.error) {
    state.ticketsError = result.error;
  } else {
    state.ticketsError = "";
    // 큰 티켓이 가운데에서 붙어 숫자로 날아간다 — 숫자를 다시 그리기 전에.
    ticketGain(statsSheet, statsBalanceNumber, result.granted);
    today.attendance = { ...today.attendance, ...result.attendance };
    state.fullOnCheckIn = result.first && result.granted === 0;
    applyWallet(result.tickets);
  }
  renderStats();
}

/**
 * 냐키 쓰다듬기 — 오늘 할 일 하나. 고양이를 누르거나(하루 한 번만 보낸다) 기록 화면의 단추로.
 * 이걸로 할 일을 다 했으면 받은 장수를 말해 준다.
 */
async function petNyaki({ fromStats = false } = {}) {
  const day = dayKey(dayAt(0));
  if (!chatState.loggedIn || (!fromStats && pettedDay === day)) return;
  pettedDay = day;
  const result = await window.nyaki.pet().catch(() => ({ error: "failed" }));
  if (result.error) {
    pettedDay = null;
    return;
  }
  if (result.granted > 0) {
    // 누른 이 맥에서 보여 준다(서버도 쓰다듬어 받은 보상은 다른 기기에서 다시 보여 주지 않는다).
    // 기록 화면이 열려 있으면 그 숫자로, 아니면 채팅 머리말 숫자로 날아간다 — 숫자를 다시 그리기 전에.
    if (stats) ticketGain(statsSheet, statsBalanceNumber, result.granted);
    else if (!chat.hidden) ticketGain(chat, () => chatPlan.querySelector(".ticket-left"), result.granted);
  }
  if (stats?.data?.today) stats.data.today.quests = result.quests;
  applyWallet(result.tickets);
  if (result.granted > 0) say(lines().questsReward(result.granted), { autoHide: true });
  if (stats) renderStats();
}

/** 할 일 한 줄 — 동그라미(다 하면 체크) · 이름 · 도움말 · 단추(다 하면 단추 없음). */
function questRow(quest, title, hint, action) {
  const row = document.createElement("li");
  row.className = `stats-quest ${quest.status}`;
  const check = document.createElement("span");
  check.className = "stats-quest-check";
  check.setAttribute("aria-hidden", "true");
  if (quest.status === "done") {
    check.innerHTML = '<svg viewBox="0 0 16 16"><path d="m3.5 8.5 3 3 6-6.5" /></svg>';
  }
  const text = document.createElement("div");
  text.className = "stats-quest-text";
  text.append(sheetText(title, "stats-quest-title"));
  if (hint) text.append(sheetText(hint, "stats-quest-hint"));
  row.append(check, text);
  if (quest.status !== "done" && action) {
    const go = button(action[0], action[1]);
    go.classList.add("stats-quest-go");
    row.append(go);
  }
  return row;
}

function statsTickets(state, say) {
  const { attendance, quests, tickets } = state.data.today;
  const section = document.createElement("section");
  section.className = "stats-section stats-tickets";
  section.setAttribute("aria-label", "오늘의 티켓");

  // 머리 — 이름과 남은 티켓(받으면 큰 티켓이 날아와 닿을 때 숫자가 굴러 오른다).
  const head = document.createElement("div");
  head.className = "stats-head";
  head.append(sheetText("오늘의 티켓", "stats-label"));
  if (tickets) {
    const balance = document.createElement("p");
    balance.className = "stats-balance";
    balance.setAttribute("aria-label", `AI 티켓 ${tickets.left}장 남음`);
    const number = textSpan("", "ticket-left");
    const shown = state.shownLeft;
    if (shown !== undefined) {
      number.dataset.value = shown;
      number.textContent = shown;
    }
    // holdLeft — 오늘 할 일 보상 효과를 물어보는 동안 받기 전 숫자로 붙잡아 둔다(claimReward가 푼다).
    const target = state.holdLeft ?? String(tickets.left);
    rollNumber(number, target);
    state.shownLeft = target;
    balance.append(ticketIcon("pick-ticket"), number, textSpan(`/ ${tickets.limit}`, "stats-balance-limit"));
    head.append(balance);
  }
  section.append(head);
  section.append(sheetText(say.ticketsIntro(attendance.reward, quests.reward), "stats-note"));

  if (tickets?.plan === "free") {
    const pro = document.createElement("button");
    pro.type = "button";
    pro.className = "stats-pro";
    pro.textContent = "Pro는 출석 · 오늘 할 일마다 5장";
    pro.addEventListener("click", () => window.nyaki.openPricing());
    section.append(pro);
  }
  return section;
}

/** 월~일 점 일곱 개 — 채운 점(on), 오늘은 고리, 아직 안 온 날은 옅게. */
function weekDots(on) {
  const days = document.createElement("div");
  days.className = "stats-week";
  for (const day of weekDays(on)) {
    const cell = document.createElement("span");
    cell.className = ["stats-day", day.on && "on", day.today && "today", day.future && "future"].filter(Boolean).join(" ");
    const dot = document.createElement("i");
    cell.append(dot, document.createTextNode(day.label));
    days.append(cell);
  }
  return days;
}

/**
 * 출석 — 이번 주 출석한 날(점 일곱 개, 서버가 냐키의 하루로 센다)과 연속 출석 일수, 그 아래 출석 단추.
 * 연속은 오늘 출석 전이면 어제까지로 센다(서버와 같다).
 */
function statsAttendance(state, say) {
  const { attendance, tickets } = state.data.today;
  const section = document.createElement("section");
  section.className = "stats-section stats-attendance";
  section.setAttribute("aria-label", "출석");

  const head = document.createElement("div");
  head.className = "stats-head";
  const streak = attendance.streak;
  head.append(
    sheetText("출석", "stats-label"),
    textSpan(streak > 0 ? say.statsStreak(streak) : say.statsNoStreak, `stats-streak${streak > 0 ? " on" : ""}`),
  );
  const checked = new Set(attendance.week ?? []);

  const full = Boolean(tickets && tickets.left >= tickets.limit);
  const check = document.createElement("div");
  check.className = "stats-checkin";
  const hint = sheetText(
    state.ticketsError ||
      (attendance.checkedInToday
        ? state.fullOnCheckIn
          ? say.checkInFullDone
          : say.checkInAgain(resetWhen(attendance.nextResetAt))
        : full
          ? say.checkInFull
          : say.checkInLine(attendance.reward)),
    "stats-quest-hint",
  );
  const checkButton = button(
    attendance.checkedInToday
      ? "출석 완료"
      : state.checkingIn
        ? "출석하는 중…"
        : full
          ? "출석하기"
          : `출석하고 ${attendance.reward}장 받기`,
    () => void checkInFromStats(state),
    !attendance.checkedInToday,
  );
  checkButton.classList.add("stats-checkin-go");
  checkButton.disabled = attendance.checkedInToday || Boolean(state.checkingIn);
  check.append(hint, checkButton);

  section.append(head, weekDots((key) => checked.has(key)), check);
  return section;
}

/** Todo — 오늘 할 일 세 가지(냐키 쓰다듬기 · 단어 추가하기 · 복습하기). 오른쪽엔 한 개수만. */
function statsTodo(state, say) {
  const { quests } = state.data.today;
  const section = document.createElement("section");
  section.className = "stats-section stats-todo";
  section.setAttribute("aria-label", "Todo");

  const doneCount = [quests.pet, quests.addWord, quests.review].filter((quest) => quest.status === "done").length;
  const head = document.createElement("div");
  head.className = "stats-head";
  head.append(sheetText("Todo", "stats-label"), textSpan(`${doneCount}/3`, `stats-streak${doneCount === 3 ? " on" : ""}`));

  const list = document.createElement("ul");
  list.className = "stats-quests";
  list.append(
    questRow(quests.pet, "냐키 쓰다듬기", quests.pet.status === "done" ? "" : say.questPetHint, [
      "쓰다듬기",
      () => void petNyaki({ fromStats: true }),
    ]),
    questRow(quests.addWord, "단어 추가하기", quests.addWord.status === "done" ? "" : say.questAddHint, [
      "추가하기",
      () => {
        closeStats();
        openWordForm(null);
      },
    ]),
    questRow(
      quests.review,
      "복습하기",
      quests.review.status === "empty" ? say.questReviewEmpty : "",
      quests.review.status === "open" ? ["복습하기", reviewFromStats] : null,
    ),
  );
  section.append(head, list);
  return section;
}

/** 오늘 — 엎드린 냐키가 걸터앉은 카드. 복습 · 새 단어 · 남은 복습, 그리고 지금 복습하기. */
function statsToday(state, say) {
  const reviewed = countsByDay(state.data.reviewed);
  const added = countsByDay(state.data.added);
  const today = dayKey(dayAt(0));
  const done = reviewed.get(today) ?? 0;
  const due = typeof state.data.due === "number" ? state.data.due : null;

  const card = document.createElement("div");
  card.className = "stats-today";
  card.append(sheetText("오늘", "stats-label"));
  const numbers = document.createElement("div");
  numbers.className = "stats-numbers";
  for (const [label, value] of [
    ["복습", done],
    ["새 단어", added.get(today) ?? 0],
    ["남은 복습", due ?? "–"],
  ]) {
    const item = document.createElement("p");
    item.className = "stats-number";
    const number = document.createElement("b");
    number.textContent = String(value);
    item.append(number, textSpan(label, "stats-number-label"));
    numbers.append(item);
  }
  card.append(numbers);
  if (due > 0) {
    const go = button(`지금 복습하기 · ${due}`, reviewFromStats, true);
    go.classList.add("stats-go");
    card.append(go);
  } else if (due === 0) {
    card.append(sheetText(done > 0 ? say.statsAllDone : say.statsNothingDue, "stats-note"));
  }

  const stage = document.createElement("div");
  stage.className = "review-stage done stats-stage";
  const cat = document.createElement("span");
  cat.className = "review-cat";
  cat.setAttribute("aria-hidden", "true");
  cat.innerHTML = lyingCatSvg(null);
  stage.append(cat, card);
  return stage;
}

/** 14일 그래프 — 복습 | 추가를 칸 단추로 바꾼다. 가장 많았던 날은 진하게 + MAX. */
function statsChart(state, say) {
  const dates = Array.from({ length: STATS_CHART_DAYS }, (_, index) => dayAt(index - STATS_CHART_DAYS + 1));
  let total;
  let chart;
  if (state.tab === "memory") {
    // 카드가 없던 날은 서버가 보내지 않는다 — 그날은 0장이다. 예전 앱이 남긴 기록에는 memory가 없다.
    const byDay = new Map((state.data.memory ?? []).map((row) => [row.date, row]));
    const days = dates.map((date) => {
      const row = byDay.get(dayKey(date));
      return { date, ok: row?.ok ?? 0, cards: row?.cards ?? 0 };
    });
    const last = days[days.length - 1];
    total = `외운 카드 ${last.ok} / 전체 ${last.cards}`;
    chart = memoryChart(days, say);
  } else {
    const counts = countsByDay(state.tab === "added" ? state.data.added : state.data.reviewed);
    const days = dates.map((date) => ({ date, count: counts.get(dayKey(date)) ?? 0 }));
    total = `${STATS_CHART_DAYS}일 · ${days.reduce((sum, day) => sum + day.count, 0)}`;
    chart = dayBars(days, say);
  }

  const section = document.createElement("section");
  section.className = "stats-section";
  const head = document.createElement("div");
  head.className = "stats-head";
  const tabs = document.createElement("div");
  tabs.className = "stats-tabs";
  tabs.setAttribute("role", "group");
  for (const [key, label] of [
    ["reviewed", "복습"],
    ["added", "추가"],
    ["memory", "기억"],
  ]) {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.textContent = label;
    tab.setAttribute("aria-pressed", String(state.tab === key));
    tab.addEventListener("click", () => {
      if (state.tab === key) return;
      state.tab = key;
      state.animate = true;
      renderStats();
    });
    tabs.append(tab);
  }
  head.append(tabs, textSpan(total, "stats-total"));

  const axis = document.createElement("div");
  axis.className = "stats-axis";
  const first = dates[0];
  axis.append(textSpan(`${first.getMonth() + 1}/${first.getDate()}`, ""), textSpan("오늘", ""));
  section.append(head, chart, axis);
  return section;
}

/** 날마다 막대 — 가장 많았던 날만 먹색 + MAX. */
function dayBars(days, say) {
  const max = Math.max(0, ...days.map((day) => day.count));
  const maxAt = max > 0 ? days.map((day) => day.count).lastIndexOf(max) : -1;
  const chart = document.createElement("div");
  chart.className = "stats-chart";
  if (max === 0) {
    chart.classList.add("empty");
    chart.append(sheetText(say.statsEmpty, "stats-note"));
    return chart;
  }
  days.forEach((day, index) => {
    const column = document.createElement("span");
    column.className = `stats-col${index === maxAt ? " max" : ""}`;
    column.title = `${day.date.getMonth() + 1}/${day.date.getDate()} · ${day.count}`;
    const bar = document.createElement("i");
    bar.className = "stats-bar";
    bar.style.height = `${day.count > 0 ? Math.max((day.count / max) * 100, 4) : 0}%`;
    bar.style.setProperty("--i", String(index));
    if (index === maxAt) bar.append(textSpan(`MAX ${max}`, "stats-max"));
    column.append(bar);
    chart.append(column);
  });
  return chart;
}

/**
 * 기억 — 그날 끝의 외운 카드(진한 곡선)와 전체 카드(옅은 점선)를 겹쳐 그린다. 둘 사이 틈이 아직 못 외운
 * 카드다. 처음 날이 왼쪽 끝, 오늘이 오른쪽 끝이고 오늘에 점을 찍는다(휴대폰 기록 시트와 같다).
 * SVG는 0~100 좌표로 그리고 늘려 쓴다(선 굵기는 그대로).
 */
function memoryChart(days, say) {
  const chart = document.createElement("div");
  chart.className = "stats-chart";
  const top = Math.max(0, ...days.map((day) => day.cards));
  if (top === 0) {
    chart.classList.add("empty");
    chart.append(sheetText(say.statsEmpty, "stats-note"));
    return chart;
  }
  const n = days.length;
  const x = (index) => (index / (n - 1)) * 100;
  const y = (value) => 100 - (value / top) * 100;
  const okLine = smoothPath(days.map((day, i) => ({ x: x(i), y: y(day.ok) })));
  const cardLine = smoothPath(days.map((day, i) => ({ x: x(i), y: y(day.cards) })));
  const last = days[n - 1];

  chart.classList.add("memory");
  chart.setAttribute("role", "img");
  chart.setAttribute("aria-label", `최근 ${n}일 외운 카드 — 오늘 ${last.ok}장, 전체 ${last.cards}장`);
  const plot = document.createElement("div");
  plot.className = "memory-plot";
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");
  for (const [d, className, line] of [
    [`${cardLine} L100,100 L0,100 Z`, "memory-cards-fill", false],
    [cardLine, "memory-cards", true],
    [`${okLine} L100,100 L0,100 Z`, "memory-ok-fill", false],
    [okLine, "memory-ok", true],
  ]) {
    const path = document.createElementNS(NS, "path");
    path.setAttribute("d", d);
    path.setAttribute("class", className);
    if (line) path.setAttribute("vector-effect", "non-scaling-stroke");
    svg.append(path);
  }
  const dot = document.createElement("i");
  dot.className = "memory-dot";
  dot.setAttribute("aria-hidden", "true");
  dot.style.top = `${y(last.ok)}%`;
  // 날마다 올리면 그날 숫자 — 막대의 title과 같다.
  const hits = document.createElement("div");
  hits.className = "memory-hits";
  hits.setAttribute("aria-hidden", "true");
  for (const day of days) {
    const hit = document.createElement("span");
    hit.title = `${day.date.getMonth() + 1}/${day.date.getDate()} · 외운 카드 ${day.ok} / ${day.cards}`;
    hits.append(hit);
  }
  plot.append(svg, dot, hits);
  chart.append(plot);
  return chart;
}

function renderStats() {
  const state = stats;
  if (!state) return;
  const say = lines();

  const head = document.createElement("header");
  head.className = "sheet-head";
  const back = document.createElement("button");
  back.type = "button";
  back.className = "chat-icon";
  back.title = "닫기";
  back.setAttribute("aria-label", "닫기");
  back.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>';
  back.addEventListener("click", closeStats);
  const title = sheetText("기록", "sheet-title");
  title.id = "stats-title";
  const tools = document.createElement("div");
  tools.className = "review-head-tools";
  const wide = document.createElement("button");
  wide.type = "button";
  wide.className = "chat-round review-wide";
  setWideLook(wide, Boolean(prefs.chatWide));
  wide.addEventListener("click", () => void toggleWide());
  tools.append(wide);
  head.append(back, title, tools);
  const parts = [head];

  const body = document.createElement("div");
  body.className = "sheet-body";
  parts.push(body);
  const foot = (actions) => {
    const element = document.createElement("footer");
    element.className = "review-foot";
    element.append(...actions.map(([label, onClick, primary]) => button(label, onClick, primary)));
    parts.push(element);
  };

  if (state.status === "loading") {
    body.append(sheetText(say.statsLoading, "review-note"));
  } else if (state.status === "login") {
    body.append(sheetText(say.statsLogin, "review-note"));
    foot([
      ["닫기", closeStats],
      ["로그인", () => window.nyaki.login(), true],
    ]);
  } else if (state.status === "error") {
    body.append(sheetText(state.message, "review-note"));
    foot([
      ["닫기", closeStats],
      [
        "다시 하기",
        () => {
          state.status = "loading";
          renderStats();
          void loadStats(state);
        },
        true,
      ],
    ]);
  } else {
    if (state.data.today) {
      body.append(statsTickets(state, say), statsAttendance(state, say), statsTodo(state, say));
    }
    body.append(statsToday(state, say), statsChart(state, say));
    const end = document.createElement("div");
    end.className = "stats-end";
    if (state.stale) end.append(sheetText(say.statsStale(agoText(state.at)), "stats-note"));
    const web = document.createElement("button");
    web.type = "button";
    web.className = "review-week-link";
    web.textContent = "웹에서 자세히 보기 →";
    web.addEventListener("click", () => window.nyaki.openWeb("dashboard"));
    end.append(web);
    body.append(end);
  }

  // 다시 그려도(칸 단추 · 새로 받은 기록) 보던 자리 그대로.
  const scrollTop = statsSheet.querySelector(".sheet-body")?.scrollTop ?? 0;
  statsSheet.classList.toggle("animate", Boolean(state.animate && state.status === "ready"));
  statsSheet.replaceChildren(...parts);
  statsSheet.hidden = false;
  body.scrollTop = scrollTop;
  if (state.status === "ready") state.animate = false;
}

// ── main이 보내는 상태 ─────────────────────────────────────

function render(state) {
  // 캐릭터 · 자리만 바뀔 때는 말풍선 · 채팅 · 안내 타이머를 건드리지 않는다.
  if (state.kind === "character") {
    applyCharacter(state.character);
    return;
  }
  if (state.kind === "shift") {
    applyShift(state);
    return;
  }
  const say_ = lines();
  switch (state.kind) {
    case "hint":
      shortcut = state.shortcut ?? shortcut;
      document.getElementById("chat-read").title = `화면을 캡처해서 읽기 (${shortcut})`;
      setMood("normal");
      say(say_.hint(shortcut), { actions: [["닫기", hideBubble]], autoHide: true });
      break;
    case "capturing":
      // 고르는 동안 치운다(골라 놓은 영역에 찍히지 않게). 끝나면 다시 연다.
      setMood("fighting");
      hideBubble();
      closeWordForm();
      closeSettings();
      closeBooks();
      reopenChat = reopenChat || chatShown();
      hideChatNow();
      break;
    case "idle":
      // 고르다 그만둠
      setMood("normal");
      if (reopenChat) openChat();
      reopenChat = false;
      break;
    case "capture":
      reopenChat = false;
      setMood("fighting");
      entries.push({
        type: "read",
        id: state.id,
        createdAt: state.createdAt,
        photo: state.photo,
        status: "reading",
        local: false,
        added: [],
      });
      if (!chatShown()) openChat();
      else renderChat({ toBottom: true });
      break;
    case "result": {
      const entry = findRead(state.id);
      if (!entry) break;
      Object.assign(entry, { status: "done", text: state.text, translation: state.translation ?? null });
      setMood("happy");
      renderChat({ toBottom: true });
      explainCapture(entry);
      break;
    }
    case "translation": {
      const entry = findRead(state.id);
      if (!entry) break;
      entry.translation = state.translation;
      entry.source = state.translation?.source ?? entry.source ?? null;
      fillMeaningFromTranslation(entry);
      if (!chat.hidden) renderChat();
      break;
    }
    case "saved": {
      const entry = findRead(state.id);
      if (!entry) break;
      // 이 맥에 남겼다(note가 있으면 못 남김).
      entry.local = !state.note;
      // 방금 찍은 사진(data:)은 그대로 둔다 — 주소가 바뀌면 다시 그리느라 깜빡인다.
      if (!entry.photo && state.photo) entry.photo = state.photo;
      entry.note = state.note ?? null;
      if (!chat.hidden) renderChat();
      break;
    }
    case "empty":
    case "permission":
    case "error": {
      setMood("angry");
      const entry = state.id ? findRead(state.id) : null;
      if (entry) {
        // 남기지 않는다 — 이번 실행에서만 보인다(기록을 다시 불러오면 사라진다).
        entry.status = "failed";
        entry.fail = { kind: state.kind, message: state.message };
        if (!chatShown()) openChat();
        else renderChat({ toBottom: true });
      } else {
        if (!chatShown()) openChat();
        const text =
          state.kind === "empty"
            ? say_.empty
            : state.kind === "permission"
              ? permissionText(say_)
              : say_.error(state.message ?? "");
        // 권한 안내에는 "설정 열기"를 단다(고르기 전에 막혔을 때 — 줄이 없어 이 말로 남는다).
        addEntry({ type: "say", text, permission: state.kind === "permission", createdAt: new Date().toISOString() });
      }
      break;
    }
    case "add-word":
      // 메뉴 막대의 "단어 추가" — 채팅을 열고 빈 폼을 띄운다(이미 폼이 열려 있으면 그대로 둔다).
      hideBubble();
      if (!chatShown()) openChat();
      closeSettings();
      closeStats();
      closeBooks();
      if (!wordForm) openWordForm(null);
      break;
    case "review-due": {
      // 복습 알림 — 이미 복습 중이거나 다른 말풍선이 떠 있으면 다음 알림을 기다린다.
      if (review || !bubble.hidden) break;
      const text = say_.reviewDue(state.total);
      if (chatShown()) addEntry({ type: "say", text, review: true, createdAt: new Date().toISOString() });
      else say(text, { actions: [["지금 하기", startReview, true], ["나중에", hideBubble]] });
      break;
    }
    case "open-review":
      // 맥 알림을 눌렀을 때
      startReview();
      break;
    case "open-stats":
      // 메뉴 막대의 "오늘 기록"
      openStats();
      break;
    case "open-settings":
      // 메뉴 막대의 "설정…"
      hideBubble();
      if (!chatShown()) openChat();
      openSettings();
      break;
    case "history-changed":
      // 로그인 · 로그아웃 — 단어장에 추가 폼이 열려 있으면 다시 불러온 뒤 다시 그린다.
      chatState.loaded = false;
      chatState.loggedIn = false;
      chatState.error = null;
      entries = inFlight();
      if (wordForm) wordForm.data = null;
      if (settings) void loadAccount();
      // 복습 시트에서 로그인했으면 바로 카드를 불러온다.
      if (review?.status === "login") {
        review.status = "loading";
        renderReview();
        void loadReviewCards(review);
      }
      // 채팅이 닫혀 있으면 폼은 그대로 두고, 다음에 열 때 기록과 함께 폼 자료(단어장)도 다시 받는다.
      if (chatShown()) void loadHistory();
      void refreshAi();
      break;
    // ── 웹 냐키 계정 로그인(main.js startLogin) ──
    case "login-waiting":
      if (settings) void loadAccount();
      setMood("normal");
      say(say_.loginWaiting, { style: "muted", actions: [["닫기", hideBubble]] });
      break;
    case "login-done":
      setMood("happy");
      say(say_.loginDone(state.email), { actions: [["닫기", hideBubble]], autoHide: true });
      break;
    case "login-cancelled":
      if (settings) void loadAccount();
      setMood("normal");
      say(say_.loginCancelled, { style: "muted", actions: [["닫기", hideBubble]], autoHide: true });
      break;
    case "login-error":
      if (settings) void loadAccount();
      setMood("angry");
      say(say_.loginError(state.message), { style: "muted", actions: [["닫기", hideBubble]] });
      break;
    case "logged-out":
      setMood("normal");
      say(say_.loggedOut, { style: "muted", actions: [["닫기", hideBubble]], autoHide: true });
      break;
    default:
      hideBubble();
  }
}

window.nyaki.onState(render);

// ── 클릭 통과 ────────────────────────────────────────────
// 창 전체가 처음에는 통과 상태다. 커서가 캐릭터 · 말풍선 · 채팅(.hit) 위에 오면 클릭을 받고,
// 벗어나면 다시 통과시킨다. 통과 중에도 mousemove는 들어온다(forward: true).

let clickThrough = true;
/** 끄는 중 — 커서가 캐릭터 밖으로 나가도 클릭 통과를 바꾸지 않는다(놓는 순간까지 우리가 받게). */
let dragging = false;

function updateClickThrough(target) {
  if (dragging) return;
  const next = !(target instanceof Element && target.closest(".hit"));
  if (next === clickThrough) return;
  clickThrough = next;
  window.nyaki.setClickThrough(next);
}

window.addEventListener("mousemove", (event) => updateClickThrough(event.target));
document.documentElement.addEventListener("mouseleave", () => updateClickThrough(null));

// ── 고양이 자세 ───────────────────────────────────────────
// 말풍선 · 채팅 없이 가만히 두면 웅크렸다가(loaf) 잠든다(sleep). 마우스를 올리거나 누르거나,
// 말풍선 · 채팅이 뜨고 닫히거나, 기분 · 캐릭터가 바뀌면 일어서서(stand) 다시 센다.

/** 일어선 때부터 웅크리기 · 잠들기까지 */
const LOAF_AFTER_MS = 15_000;
const SLEEP_AFTER_MS = 45_000;

let poseTimers = [];

function standUp() {
  for (const timer of poseTimers) clearTimeout(timer);
  poseTimers = [];
  cat.dataset.pose = "stand";
  if (cat.hidden || !bubble.hidden || !chat.hidden || currentMood !== "normal") return;
  poseTimers = [
    setTimeout(() => {
      cat.dataset.pose = "loaf";
    }, LOAF_AFTER_MS),
    setTimeout(() => {
      cat.dataset.pose = "sleep";
    }, SLEEP_AFTER_MS),
  ];
}

// 말풍선 · 채팅 · 기분 · 캐릭터를 바꾸는 곳이 여러 군데라, 바뀐 것을 지켜보고 일으킨다.
new MutationObserver(standUp).observe(bubble, { attributes: true, attributeFilter: ["hidden"] });
new MutationObserver(standUp).observe(chat, { attributes: true, attributeFilter: ["hidden"] });
new MutationObserver(standUp).observe(cat, { attributes: true, attributeFilter: ["data-mood", "hidden"] });
cat.addEventListener("pointerenter", standUp);

// ── 누르기 · 끌기 ─────────────────────────────────────────
// 누르는 순간 main이 커서를 따라 창을 옮기기 시작한다. 4px 넘게 움직였으면 끌기,
// 아니면 클릭으로 보고 채팅을 열거나 닫는다.

// 냐키와 고양이 모두 똑같이 — 보이는 쪽 하나만 눌린다.
for (const character_ of [figure, cat]) {
  character_.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    character_.setPointerCapture(event.pointerId);
    dragging = true;
    window.nyaki.dragStart();
  });

  character_.addEventListener("pointerup", async (event) => {
    if (event.button !== 0) return;
    dragging = false;
    const moved = await window.nyaki.dragEnd();
    if (!moved) {
      toggleChat();
      // 누르기 = 쓰다듬기(오늘 할 일). 하루 한 번만 서버에 알린다.
      void petNyaki();
    }
  });

  // 포인터를 놓치면(창이 가려지는 등) 끌기만 멈춘다.
  character_.addEventListener("lostpointercapture", () => {
    dragging = false;
    void window.nyaki.dragEnd();
  });
}

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (settings) closeSettings();
  else if (stats) closeStats();
  else if (books) booksBack();
  else if (review?.picking) {
    review.picking = false;
    renderReview();
  } else if (review) closeReview();
  else if (wordForm) closeWordForm();
  else if (chatShown()) closeChat();
  else hideBubble();
});
