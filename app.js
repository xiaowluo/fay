/* 菲菲認字
   每天 5 個字，先複習昨天，再認新字、玩小遊戲、讀故事。
   進度只存在這部 iPad。改字庫請改 data.js，或按住「家長」。 */
(function () {
  "use strict";

  var KEY_EDITS = "feifei.edits.v2";
  var KEY_PROGRESS = "feifei.progress.v2";
  var KEY_SETTINGS = "feifei.settings.v2";
  var GATE_ANSWER = "31";
  var PUNCT = " \n\t。！？，、：「」…～—·『』\"“”''（）()!?.,";
  var FALLBACK_PICS = ["🐶", "🐱", "🐰", "🌸", "🍎", "⭐", "🚗", "🐟", "🌙", "🌳", "📖", "💧", "🎈", "🏠"];
  var PRAISE = ["好棒！", "對了！", "就是這個！", "認得了！"];
  var NUDGE = ["再看一看", "再試一次", "差一點點"];

  var praiseI = 0;
  var nudgeI = 0;
  var uidN = 1;
  var bundled = null;
  var bank = null;
  var edits = null;
  var settings = null;
  var progress = null;
  var audioCtx = null;
  var audioUnlocked = false;
  var drag = null;
  var swallowClick = null;
  var holdSwallow = null;
  var holdPoint = null;
  var holdTimer = null;

  var state = {
    screen: "home",
    readingId: "",
    freeStoryDay: 0,
    sentenceRound: null,
    lastSentenceId: "",
    gateDigits: "",
    gateMsg: "",
    parentMsg: "",
    dayDraft: 1,
    editChar: "",
    legacyNote: ""
  };

  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        var value = attrs[key];
        if (value == null || value === false) return;
        if (key === "class") el.className = String(value);
        else el.setAttribute(key, String(value));
      });
    }
    appendKids(el, kids);
    return el;
  }

  function appendKids(el, kids) {
    if (kids == null || kids === false) return;
    var list = Array.isArray(kids) ? kids : [kids];
    list.forEach(function (kid) {
      if (kid == null || kid === false) return;
      el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    });
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function readStore(key) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function saveStore(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      return false;
    }
  }

  function uid(prefix) {
    uidN += 1;
    return prefix + uidN;
  }

  function praise() {
    var text = PRAISE[praiseI % PRAISE.length];
    praiseI += 1;
    return text;
  }

  function nudgePhrase() {
    var text = NUDGE[nudgeI % NUDGE.length];
    nudgeI += 1;
    return text;
  }

  function shuffle(list) {
    var arr = list.slice();
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function weightedPick(list, weightFn) {
    if (!list.length) return null;
    var total = 0;
    var weights = list.map(function (item) {
      var weight = Number(weightFn(item));
      if (!Number.isFinite(weight) || weight <= 0) weight = 0.05;
      total += weight;
      return weight;
    });
    var r = Math.random() * total;
    for (var i = 0; i < list.length; i++) {
      r -= weights[i];
      if (r <= 0) return list[i];
    }
    return list[list.length - 1];
  }

  function isPunct(ch) {
    return PUNCT.indexOf(ch) >= 0;
  }

  function charsOf(text) {
    return Array.from(String(text || "")).filter(function (ch) { return ch && !isPunct(ch); });
  }

  function cfg() {
    var c = (bank && bank.config) || {};
    return {
      readingUnlock: Number(c.readingUnlock) || 20,
      sentenceUnlock: Number(c.sentenceUnlock) || 25,
      learnDaysPerWeek: Number(c.learnDaysPerWeek) || 6,
      reviewExtraMax: Number(c.reviewExtraMax) || 3,
      reviewClearAfter: Number(c.reviewClearAfter) || 1
    };
  }

  function dayByNumber(day) {
    var found = null;
    (bank.days || []).forEach(function (item) {
      if (item.day === day) found = item;
    });
    return found;
  }

  function charInfo(ch) {
    var found = null;
    bank.characters.forEach(function (item) {
      if (item.char === ch) found = item;
    });
    return found;
  }

  function pictureOf(ch) {
    var info = charInfo(ch);
    return info && info.picture ? info.picture : "";
  }

  function weekOf(day) {
    return Math.floor((day - 1) / cfg().learnDaysPerWeek) + 1;
  }

  function totalWeeks() {
    return weekOf(bank.days.length);
  }

  function weekEnd(week) {
    return Math.min(week * cfg().learnDaysPerWeek, bank.days.length);
  }

  function weekStart(week) {
    return (week - 1) * cfg().learnDaysPerWeek + 1;
  }

  function weekChars(week) {
    var out = [];
    for (var day = weekStart(week); day <= weekEnd(week); day++) {
      var info = dayByNumber(day);
      if (info) info.chars.forEach(function (ch) { out.push(ch); });
    }
    return out;
  }

  function learnedCount() {
    return Object.keys(progress.learned || {}).length;
  }

  function isLearned(ch) {
    if (progress.learned && progress.learned[ch]) return true;
    var info = charInfo(ch);
    return !!(info && info.extra);
  }

  function rebuildLearned() {
    var map = {};
    bank.days.forEach(function (day) {
      if (day.day <= progress.completedThrough) {
        day.chars.forEach(function (ch) { map[ch] = { day: day.day }; });
      }
    });
    progress.learned = map;
  }

  function recomputePending() {
    var pending = [];
    for (var week = 1; week <= totalWeeks(); week++) {
      if (weekEnd(week) <= progress.completedThrough && !progress.tests[String(week)]) pending.push(week);
    }
    progress.pendingTests = pending;
  }

  function todayTask() {
    if (progress.session && progress.session.kind === "test" && progress.session.phase === "result") {
      return { kind: "test-result", week: progress.session.week };
    }
    if (progress.pendingTests.length) return { kind: "test", week: progress.pendingTests[0] };
    if (progress.completedThrough >= bank.days.length) return { kind: "done" };
    return { kind: "learn", day: progress.completedThrough + 1 };
  }

  function sessionMatchesToday() {
    var task = todayTask();
    var session = progress.session;
    if (!session) return false;
    if (task.kind === "learn") return session.kind === "learn" && session.day === task.day;
    if (task.kind === "test") return session.kind === "test" && session.week === task.week && session.phase !== "result";
    if (task.kind === "test-result") return session.kind === "test" && session.phase === "result";
    return false;
  }

  function saveProgress() {
    saveStore(KEY_PROGRESS, progress);
  }

  function markStat(ch, ok) {
    var stat = progress.stats[ch] || { correct: 0, wrong: 0, lastAt: 0 };
    if (ok) {
      stat.correct += 1;
      progress.stars += 1;
    } else stat.wrong += 1;
    stat.lastAt = Date.now();
    progress.stats[ch] = stat;
  }

  function weakChars() {
    return Object.keys(progress.learned || {}).filter(function (ch) {
      var stat = progress.stats[ch];
      return stat && stat.wrong > stat.correct;
    }).sort(function (a, b) {
      return (progress.stats[b].wrong || 0) - (progress.stats[a].wrong || 0);
    });
  }

  function choicePool(day) {
    var pool = [];
    var from = Math.max(1, (day || 1) - 4);
    var to = Math.max(day || 1, progress.completedThrough || 1);
    for (var d = from; d <= to; d++) {
      var info = dayByNumber(d);
      if (!info) continue;
      info.chars.forEach(function (ch) {
        if (pool.indexOf(ch) < 0) pool.push(ch);
      });
    }
    if (pool.length < 4) {
      bank.characters.forEach(function (item) {
        if (pool.length >= 8) return;
        if (!item.extra && pool.indexOf(item.char) < 0) pool.push(item.char);
      });
    }
    return pool;
  }

  function distractors(target, count, pool) {
    var rest = [];
    (pool || []).forEach(function (ch) {
      if (ch !== target && rest.indexOf(ch) < 0) rest.push(ch);
    });
    if (rest.length < count) {
      bank.characters.forEach(function (item) {
        if (rest.length >= count) return;
        if (item.char !== target && rest.indexOf(item.char) < 0) rest.push(item.char);
      });
    }
    return shuffle(rest).slice(0, count);
  }

  function pictureDistractors(correct, count) {
    var pics = [];
    bank.characters.forEach(function (item) {
      if (item.picture && item.picture !== correct && pics.indexOf(item.picture) < 0) pics.push(item.picture);
    });
    FALLBACK_PICS.forEach(function (pic) {
      if (pic !== correct && pics.indexOf(pic) < 0) pics.push(pic);
    });
    return shuffle(pics).slice(0, count);
  }

  function storyLineFor(day, ch) {
    var info = dayByNumber(day);
    var lines = info ? info.lines : [];
    for (var i = 0; i < lines.length; i++) {
      if (lines[i].indexOf(ch) >= 0) return lines[i];
    }
    return lines.join("") || ch;
  }

  function makeRound(ch, type, day, pool) {
    var usePool = pool || choicePool(day);
    if (type === "picture") {
      var answer = pictureOf(ch);
      return {
        type: "picture",
        target: ch,
        answer: answer,
        choices: shuffle([answer].concat(pictureDistractors(answer, 3))),
        solved: false,
        nudge: "",
        wrongOnce: false,
        msg: "",
        msgKind: ""
      };
    }
    if (type === "story") {
      return {
        type: "story",
        target: ch,
        line: storyLineFor(day, ch),
        solved: false,
        nudge: "",
        wrongOnce: false,
        msg: "",
        msgKind: ""
      };
    }
    return {
      type: type === "same" ? "same" : "hear",
      target: ch,
      choices: shuffle([ch].concat(distractors(ch, 3, usePool))),
      solved: false,
      nudge: "",
      wrongOnce: false,
      msg: "",
      msgKind: ""
    };
  }

  function learnGames(ch) {
    return pictureOf(ch) ? ["hear", "same", "picture"] : ["hear", "same", "story"];
  }

  function buildReview(day) {
    var items = [];
    if (day > 1) {
      dayByNumber(day - 1).chars.forEach(function (ch, index) {
        items.push({ char: ch, why: "昨天", game: index % 2 === 0 ? "hear" : "same" });
      });
    }
    var extra = 0;
    (progress.reviewQueue || []).forEach(function (ch) {
      if (extra >= cfg().reviewExtraMax) return;
      if (items.some(function (item) { return item.char === ch; })) return;
      items.push({ char: ch, why: "再練", game: extra % 2 === 0 ? "same" : "hear" });
      extra += 1;
    });
    if (settings.emphasizeWeak) {
      var added = 0;
      weakChars().forEach(function (ch) {
        if (added >= 2) return;
        if (items.some(function (item) { return item.char === ch; })) return;
        items.push({ char: ch, why: "再練", game: added % 2 ? "hear" : "same" });
        added += 1;
      });
    }
    return items;
  }

  function startLearn(day) {
    var review = buildReview(day);
    var session = {
      kind: "learn",
      day: day,
      phase: review.length ? "review" : "card",
      review: review,
      reviewPos: 0,
      learnPos: 0,
      gamePos: 0,
      round: null
    };
    if (session.phase === "review") session.round = makeRound(review[0].char, review[0].game, day);
    progress.session = session;
    saveProgress();
  }

  function startTest(week) {
    var order = shuffle(weekChars(week));
    var pool = weekChars(week);
    progress.session = {
      kind: "test",
      week: week,
      phase: "ask",
      order: order,
      pos: 0,
      results: {},
      round: makeRound(order[0], "hear", weekEnd(week), pool)
    };
    saveProgress();
  }

  function currentLearnChar() {
    var session = progress.session;
    if (!session || session.kind !== "learn") return "";
    var info = dayByNumber(session.day);
    return info ? info.chars[session.learnPos] : "";
  }

  function noteReviewSuccess(ch) {
    if ((progress.reviewQueue || []).indexOf(ch) < 0) return;
    progress.reviewStreak[ch] = (progress.reviewStreak[ch] || 0) + 1;
    if (progress.reviewStreak[ch] >= cfg().reviewClearAfter) {
      progress.reviewQueue = progress.reviewQueue.filter(function (item) { return item !== ch; });
    }
  }

  function onPickLearn(value) {
    var session = progress.session;
    var round = session && session.round;
    if (!round || round.solved) return;
    var ok = round.type === "picture" ? value === round.answer : value === round.target;
    if (ok) {
      round.solved = true;
      round.msg = praise();
      round.msgKind = "ok";
      markStat(round.target, true);
      if (session.phase === "review") noteReviewSuccess(round.target);
      chimeOk();
      speak(round.msg);
    } else {
      round.nudge = value;
      round.msg = nudgePhrase();
      round.msgKind = "try";
      if (!round.wrongOnce) {
        round.wrongOnce = true;
        markStat(round.target, false);
      }
      chimeTry();
      speak("再看一看");
    }
    saveProgress();
    render();
  }

  function onPickTest(value) {
    var session = progress.session;
    var round = session && session.round;
    if (!round || round.locked) return;
    var ok = value === round.target;
    round.locked = true;
    round.solved = ok;
    round.nudge = value;
    round.reveal = true;
    session.results[round.target] = ok;
    markStat(round.target, ok);
    if (ok) {
      round.msg = praise();
      round.msgKind = "ok";
      chimeOk();
      speak(round.msg);
    } else {
      round.msg = "再看一看";
      round.msgKind = "try";
      chimeTry();
      speak("再看一看");
    }
    saveProgress();
    render();
  }

  function advanceLearn() {
    var session = progress.session;
    if (!session || session.kind !== "learn") return;
    if (session.phase === "review") {
      if (!session.round || !session.round.solved) return;
      session.reviewPos += 1;
      session.round = null;
      if (session.reviewPos >= session.review.length) {
        session.phase = "card";
        session.learnPos = 0;
      } else {
        var item = session.review[session.reviewPos];
        session.round = makeRound(item.char, item.game, session.day);
      }
    } else if (session.phase === "card") {
      var first = currentLearnChar();
      session.phase = "game";
      session.gamePos = 0;
      session.round = makeRound(first, learnGames(first)[0], session.day);
    } else if (session.phase === "game") {
      if (!session.round || !session.round.solved) return;
      var ch = currentLearnChar();
      var games = learnGames(ch);
      session.gamePos += 1;
      if (session.gamePos >= games.length) {
        session.learnPos += 1;
        session.round = null;
        if (session.learnPos >= dayByNumber(session.day).chars.length) session.phase = "story";
        else session.phase = "card";
      } else {
        session.round = makeRound(ch, games[session.gamePos], session.day);
      }
    } else if (session.phase === "story") {
      session.phase = "recap";
      session.round = null;
    } else if (session.phase === "recap") {
      completeDay(session.day);
      return;
    }
    saveProgress();
    render();
    speakEntry();
  }

  function completeDay(day) {
    if (progress.completedThrough < day) progress.completedThrough = day;
    rebuildLearned();
    recomputePending();
    progress.stars += 5;
    progress.session = null;
    saveProgress();
    state.screen = "home";
    render();
    speak("今天完成了");
  }

  function nextTestQuestion() {
    var session = progress.session;
    if (!session || session.kind !== "test") return;
    session.pos += 1;
    if (session.pos >= session.order.length) {
      finishTest();
      return;
    }
    session.round = makeRound(session.order[session.pos], "hear", weekEnd(session.week), weekChars(session.week));
    saveProgress();
    render();
    speakEntry();
  }

  function finishTest() {
    var session = progress.session;
    var correct = [];
    var missed = [];
    session.order.forEach(function (ch) {
      if (session.results[ch]) correct.push(ch);
      else missed.push(ch);
    });
    progress.tests[String(session.week)] = { correct: correct, missed: missed, at: Date.now(), skipped: false };
    missed.forEach(function (ch) {
      progress.reviewQueue = (progress.reviewQueue || []).filter(function (item) { return item !== ch; });
      progress.reviewQueue.push(ch);
      progress.reviewStreak[ch] = 0;
    });
    progress.pendingTests = progress.pendingTests.filter(function (week) { return week !== session.week; });
    progress.session = { kind: "test", week: session.week, phase: "result", correct: correct, missed: missed };
    saveProgress();
    state.screen = "test";
    render();
  }

  function dismissResult() {
    if (progress.session && progress.session.phase === "result") progress.session = null;
    saveProgress();
    state.screen = "home";
    render();
  }

  function setNextDay(day) {
    day = Math.max(1, Math.min(bank.days.length, Number(day) || 1));
    progress.completedThrough = day - 1;
    rebuildLearned();
    recomputePending();
    progress.session = null;
    saveProgress();
  }

  function skipPendingTests() {
    progress.pendingTests.slice().forEach(function (week) {
      progress.tests[String(week)] = { correct: [], missed: [], at: Date.now(), skipped: true };
    });
    progress.pendingTests = [];
    progress.session = null;
    saveProgress();
  }

  function replayWeek(week) {
    delete progress.tests[String(week)];
    recomputePending();
    if (progress.pendingTests.indexOf(week) < 0 && weekEnd(week) <= progress.completedThrough) {
      progress.pendingTests.unshift(week);
    }
    progress.session = null;
    saveProgress();
  }

  function speakEntry() {
    var session = progress.session;
    if (!session) return;
    if (session.kind === "test" && session.phase === "ask" && session.round) {
      speak("點一點。" + session.round.target);
      return;
    }
    if (session.phase === "card") {
      var ch = currentLearnChar();
      if (ch) speak(ch);
      return;
    }
    if ((session.phase === "game" || session.phase === "review") && session.round) speakRound(session.round);
  }

  function speakRound(round) {
    if (!round) return;
    if (round.type === "same") speak("點一樣的。" + round.target);
    else if (round.type === "story") speak("點出。" + round.target);
    else if (round.type === "picture") speak(round.target);
    else speak("點一點。" + round.target);
  }

  function nextLabel() {
    var session = progress.session;
    if (!session) return "繼續";
    if (session.phase === "review") return session.reviewPos + 1 >= session.review.length ? "學新字" : "下一個";
    if (session.phase === "card") return "來玩遊戲";
    if (session.phase === "game") {
      var games = learnGames(currentLearnChar());
      if (session.gamePos + 1 < games.length) return "下一題";
      if (session.learnPos + 1 >= dayByNumber(session.day).chars.length) return "看故事";
      return "下一個字";
    }
    if (session.phase === "story") return "今天的五個字";
    if (session.phase === "recap") return "完成今天";
    return "繼續";
  }

  function canAdvance() {
    var session = progress.session;
    if (!session || session.kind !== "learn") return false;
    if (session.phase === "card" || session.phase === "story" || session.phase === "recap") return true;
    return !!(session.round && session.round.solved);
  }

  function resumeLabel(session) {
    if (!session || session.kind !== "learn") return "";
    if (session.phase === "review") return "正在複習昨天";
    if (session.phase === "card" || session.phase === "game") return "正在學第 " + (session.learnPos + 1) + " 個字";
    if (session.phase === "story") return "正在讀今天的故事";
    if (session.phase === "recap") return "正在收一收";
    return "";
  }

  function homeStoryDay() {
    var task = todayTask();
    if (task.kind === "learn") return task.day;
    if (progress.completedThrough > 0) return progress.completedThrough;
    return 1;
  }

  function readingOpen() {
    return learnedCount() >= cfg().readingUnlock;
  }

  function storyChars(story) {
    return charsOf(story.title + (story.lines || []).join(""));
  }

  function unlockedStories() {
    if (!readingOpen()) return [];
    return bank.readingStories.filter(function (story) {
      return storyChars(story).every(isLearned);
    });
  }

  function availableSentences() {
    if (learnedCount() < cfg().sentenceUnlock) return [];
    return bank.sentences.filter(function (sentence) {
      return sentence.cards.every(function (card) { return isLearned(card.char); });
    });
  }

  function sentenceOpen() {
    return availableSentences().length > 0;
  }

  function normLang(lang) {
    return String(lang || "").toLowerCase().replace(/_/g, "-");
  }

  function pickVoice(pref) {
    if (!window.speechSynthesis) return null;
    var voices = window.speechSynthesis.getVoices() || [];
    var best = null;
    var bestScore = 0;
    voices.forEach(function (voice) {
      var lang = normLang(voice.lang);
      var name = String(voice.name || "").toLowerCase();
      var score = 0;
      if (pref === "zh-HK") {
        if (lang.indexOf("zh-hk") === 0) score += 10;
        if (lang.indexOf("yue") >= 0) score += 8;
        if (/cantonese|hong kong|廣東|粤语|粵語/.test(name)) score += 6;
      } else {
        if (lang.indexOf("zh-cn") === 0 || lang.indexOf("zh-hans") === 0) score += 10;
        if (lang === "zh") score += 4;
        if (lang.indexOf("zh-tw") === 0) score += 2;
        if (lang.indexOf("zh-hk") === 0 || lang.indexOf("yue") >= 0 || /cantonese|hong kong/.test(name)) score -= 5;
      }
      if (voice.localService) score += 1;
      if (score > bestScore) {
        bestScore = score;
        best = voice;
      }
    });
    return bestScore > 0 ? best : null;
  }

  function voiceNoteText() {
    if (!window.speechSynthesis) return "這部裝置沒有語音";
    if (settings.voice !== "zh-HK") return "";
    var voices = window.speechSynthesis.getVoices();
    if (!voices || !voices.length || !pickVoice("zh-HK")) return "這部裝置未有粵語語音，會用普通話讀";
    return "";
  }

  function speak(text) {
    try {
      if (!window.speechSynthesis || !text) return;
      var want = settings.voice || "zh-CN";
      var utter = new SpeechSynthesisUtterance(text);
      var voice = pickVoice(want);
      if (!voice && want === "zh-HK") voice = pickVoice("zh-CN");
      if (voice) {
        utter.voice = voice;
        utter.lang = voice.lang || want;
      } else utter.lang = want === "zh-HK" ? "zh-HK" : "zh-CN";
      utter.rate = 0.82;
      window.speechSynthesis.resume();
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utter);
    } catch (e) {}
  }

  function unlockFromGesture() {
    if (audioUnlocked) return;
    audioUnlocked = true;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        if (!audioCtx) audioCtx = new AC();
        if (audioCtx.state === "suspended") audioCtx.resume();
      }
    } catch (e) {}
    try { if (window.speechSynthesis) window.speechSynthesis.resume(); } catch (e2) {}
  }

  function tone(freq, t, dur, gain) {
    if (!audioCtx) return;
    var osc = audioCtx.createOscillator();
    var amp = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + 0.02);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(amp);
    amp.connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function chimeOk() {
    if (!audioCtx) return;
    var t = audioCtx.currentTime;
    tone(523, t, 0.12, 0.05);
    tone(659, t + 0.1, 0.12, 0.05);
    tone(784, t + 0.2, 0.18, 0.04);
  }

  function chimeTry() {
    if (!audioCtx) return;
    tone(392, audioCtx.currentTime, 0.14, 0.03);
  }

  function messageLine(round) {
    if (!round || !round.msg) return h("div", { class: "msg" });
    return h("div", { class: "msg " + (round.msgKind || "") }, (round.msgKind === "ok" ? "★ " : "") + round.msg);
  }

  function voiceSwitch() {
    var seg = h("div", { class: "seg", role: "group", "aria-label": "語音" });
    seg.append(voiceBtn("zh-CN", "普通話"), voiceBtn("zh-HK", "粵語"));
    return seg;
  }

  function voiceBtn(lang, label) {
    var button = h("button", {
      type: "button",
      class: "segbtn" + (settings.voice === lang ? " on" : ""),
      "data-act": "voice",
      "data-voice": lang
    }, label);
    button.setAttribute("aria-pressed", settings.voice === lang ? "true" : "false");
    return button;
  }

  function setVoice(lang) {
    settings.voice = lang === "zh-HK" ? "zh-HK" : "zh-CN";
    saveStore(KEY_SETTINGS, settings);
    render();
    speak("山");
  }

  function gamebar(title) {
    return h("header", { class: "topbar" }, [
      h("button", { type: "button", class: "back", "data-act": "goto-home" }, "返回"),
      h("h1", { class: "game-title" }, title)
    ]);
  }

  function parentButton() {
    return h("button", { type: "button", class: "parent-btn", "data-hold": "parent" }, ["家長", h("span", { class: "holdbar" })]);
  }

  function brand() {
    return h("div", { class: "brand" }, [
      h("span", { class: "seal", "aria-hidden": "true" }, "菲"),
      h("div", null, [
        h("div", { class: "brand-name" }, "菲菲認字"),
        h("div", { class: "brand-sub" }, "每天五個字")
      ])
    ]);
  }

  function miniChar(ch, act) {
    return h("button", {
      type: "button",
      class: "mini-char",
      "data-act": act || "speak",
      "data-text": ch,
      "data-char": ch,
      "aria-label": ch
    }, ch);
  }

  function charRow(chars, act, compact) {
    var row = h("div", { class: "char-row" + (compact ? " compact" : "") });
    chars.forEach(function (ch) { row.append(miniChar(ch, act)); });
    return row;
  }

  function actionButton(act, title, sub, extra) {
    var button = h("button", { type: "button", class: "action-btn" + (extra || ""), "data-act": act }, [
      h("span", { class: "gt" }, title),
      sub ? h("span", { class: "gs" }, sub) : null
    ]);
    return button;
  }

  function viewHome() {
    var task = todayTask();
    var screen = h("div", { class: "screen home", "data-view": "home" });
    screen.append(h("header", { class: "topbar" }, [brand(), parentButton()]));
    var main = h("div", { class: "home-main" });
    main.append(todayCard(task));
    main.append(homeActions(task));
    screen.append(main);
    screen.append(h("footer", { class: "foot" }, [
      voiceSwitch(),
      h("div", { class: "stars" }, "已學 " + learnedCount() + "　★ " + (progress.stars || 0))
    ]));
    screen.append(h("div", { class: "voice-note", "data-voice-note": "1" }, voiceNoteText()));
    return screen;
  }

  function todayCard(task) {
    var card = h("section", { class: "today-card" });
    if (task.kind === "test" || task.kind === "test-result") {
      var week = task.week;
      var count = weekChars(week).length;
      card.append(h("div", { class: "day-kicker" }, "今天"));
      card.append(h("h2", { class: "day-title" }, "第 " + week + " 週測驗"));
      card.append(h("p", { class: "level-line" }, "這週學的 " + count + " 個字"));
      var label = task.kind === "test-result" ? "看測驗結果" : (progress.session && progress.session.kind === "test" ? "繼續測驗" : "開始測驗");
      card.append(h("button", { type: "button", class: "primary-btn", "data-act": "start-today" }, label));
      card.append(charRow(weekChars(week), "speak", true));
      return card;
    }
    if (task.kind === "done") {
      card.append(h("div", { class: "day-kicker" }, "學完了"));
      card.append(h("h2", { class: "day-title" }, "五百個字"));
      card.append(h("p", { class: "level-line" }, "可以讀故事、排句子，也可以再做週測驗。"));
      card.append(h("button", { type: "button", class: "primary-btn", "data-act": "goto-reading" }, "讀故事"));
      return card;
    }
    var day = dayByNumber(task.day);
    var resumed = sessionMatchesToday() && progress.session && progress.session.kind === "learn";
    card.append(h("div", { class: "day-kicker" }, "今天"));
    card.append(h("h2", { class: "day-title" }, "第 " + day.day + " 天"));
    card.append(h("p", { class: "level-line" }, day.levelName + " · 第 " + day.book + " 冊 · " + day.themeEmoji + " " + day.themeLabel));
    if (day.day > 1) card.append(h("p", { class: "step-note" }, "先複習昨天的 5 個字"));
    else card.append(h("p", { class: "step-note" }, "第一天，直接學新字"));
    card.append(h("p", { class: "step-note" }, "今天的五個字"));
    card.append(charRow(day.chars, "speak"));
    if (resumed) card.append(h("p", { class: "step-note" }, resumeLabel(progress.session)));
    card.append(h("button", { type: "button", class: "primary-btn", "data-act": "start-today" }, resumed ? "繼續今天" : "開始今天"));
    return card;
  }

  function homeActions(task) {
    var box = h("div", { class: "home-actions" });
    var storyDay = homeStoryDay();
    var story = dayByNumber(storyDay);
    if (story && task.kind !== "done") {
      var storyName = task.kind === "learn" ? "今天的故事" : "上一課的故事";
      box.append(actionButton("open-story", storyName, story.themeEmoji + " " + story.title));
    }
    if (readingOpen()) box.append(actionButton("goto-reading", "讀故事", "自己讀一讀"));
    else box.append(lockedButton("讀故事", "再學 " + (cfg().readingUnlock - learnedCount()) + " 個字就開啟"));
    if (sentenceOpen()) box.append(actionButton("goto-sentence", "排句子", "把字卡排好"));
    else {
      var need = cfg().sentenceUnlock - learnedCount();
      box.append(lockedButton("排句子", need > 0 ? "再學 " + need + " 個字就開啟" : "句子還在長出來"));
    }
    if (task.kind === "done") box.append(actionButton("replay-last", "再做週測驗", "把最近一週再測一次"));
    return box;
  }

  function lockedButton(title, sub) {
    var button = h("button", { type: "button", class: "action-btn locked", "data-act": "locked", "data-text": sub }, [
      h("span", { class: "gt" }, title),
      h("span", { class: "gs" }, sub)
    ]);
    return button;
  }

  function flowPips(session) {
    var row = h("div", { class: "flow-steps" });
    var steps = [];
    if (session.review && session.review.length) steps.push(["review", "複習"]);
    steps.push(["card", "認字"], ["story", "故事"], ["recap", "收一收"]);
    var order = steps.map(function (item) { return item[0]; });
    var current = session.phase === "game" ? "card" : session.phase;
    var currentIndex = order.indexOf(current);
    steps.forEach(function (item, index) {
      var cls = "pip" + (index === currentIndex ? " on" : "") + (index < currentIndex ? " done" : "");
      row.append(h("span", { class: cls }, item[1]));
    });
    return row;
  }

  function viewFlow() {
    var session = progress.session;
    var day = session && dayByNumber(session.day);
    var screen = h("div", { class: "screen", "data-view": "flow" });
    if (!session || session.kind !== "learn" || !day) {
      screen.append(gamebar("今天"));
      screen.append(h("p", { class: "hint" }, "今天的課還沒開始。"));
      return screen;
    }
    var bar = gamebar("第 " + day.day + " 天");
    bar.append(h("div", { class: "stars" }, "★ " + (progress.stars || 0)));
    screen.append(bar, flowPips(session));
    if (session.phase === "review") screen.append(reviewView(session));
    else if (session.phase === "card") screen.append(cardView(day, session));
    else if (session.phase === "game") screen.append(gameView(session));
    else if (session.phase === "story") screen.append(storyView(day, true));
    else if (session.phase === "recap") screen.append(recapView(day));
    return screen;
  }

  function reviewView(session) {
    var item = session.review[session.reviewPos];
    if (!item) {
      session.phase = "card";
      session.round = null;
      return cardView(dayByNumber(session.day), session);
    }
    var body = h("div", { class: "flow-body" });
    body.append(h("p", { class: "step-note" }, (item.why === "昨天" ? "昨天的字" : "再練一練") + " · " + (session.reviewPos + 1) + " / " + session.review.length));
    body.append(roundView(session.round));
    if (session.round && session.round.solved) body.append(advanceButton());
    return body;
  }

  function cardView(day, session) {
    var ch = day.chars[session.learnPos];
    var info = charInfo(ch);
    var body = h("div", { class: "flow-body card-phase" });
    body.append(h("p", { class: "step-note" }, "新字 · 第 " + (session.learnPos + 1) + " / " + day.chars.length + " 個"));
    body.append(h("button", {
      type: "button",
      class: "bigchar",
      "data-act": "speak",
      "data-text": ch,
      "data-char": ch,
      "aria-label": ch
    }, ch));
    if (info && info.picture) body.append(h("div", { class: "emoji-cue" }, info.picture));
    if (settings.showPinyin && info && info.pinyin) body.append(h("div", { class: "py" }, info.pinyin));
    body.append(h("div", { class: "tap-hint" }, "點一點，聽一聽"));
    body.append(advanceButton());
    return body;
  }

  function gameView(session) {
    var day = dayByNumber(session.day);
    var body = h("div", { class: "flow-body" });
    body.append(h("p", { class: "step-note" }, "第 " + (session.learnPos + 1) + " / " + day.chars.length + " 個字"));
    body.append(roundView(session.round));
    if (session.round && session.round.solved) body.append(advanceButton());
    return body;
  }

  function roundView(round) {
    var box = h("div", { class: "round" });
    if (!round) return box;
    if (round.type === "hear") {
      box.append(h("p", { class: "hint" }, "聽一聽，點出這個字"));
      box.append(h("button", { type: "button", class: "listen", "data-act": "replay-round" }, "🔊 再聽一次"));
      box.append(choiceGrid(round, false));
    } else if (round.type === "same") {
      box.append(h("p", { class: "hint" }, "找一樣的字"));
      box.append(h("button", { type: "button", class: "bigchar small", "data-act": "speak", "data-text": round.target }, round.target));
      box.append(choiceGrid(round, false));
    } else if (round.type === "picture") {
      box.append(h("p", { class: "hint" }, "看圖，點一點"));
      box.append(h("button", { type: "button", class: "bigchar small", "data-act": "speak", "data-text": round.target }, round.target));
      box.append(choiceGrid(round, true));
    } else if (round.type === "story") {
      box.append(h("p", { class: "hint" }, "在句子裡點出這個字"));
      box.append(h("button", { type: "button", class: "bigchar small", "data-act": "speak", "data-text": round.target }, round.target));
      box.append(pickLine(round));
    }
    box.append(messageLine(round));
    return box;
  }

  function choiceGrid(round, picture) {
    var grid = h("div", { class: "match-grid" });
    round.choices.forEach(function (choice) {
      var cls = "choice" + (picture ? " pic" : "");
      var correct = picture ? choice === round.answer : choice === round.target;
      if (round.solved && correct) cls += " got";
      if (round.reveal && correct) cls += " got";
      if (round.locked && !round.solved && choice === round.nudge) cls += " bad";
      if (!round.solved && !round.locked && round.nudge === choice) cls += " nudge";
      var button = h("button", {
        type: "button",
        class: cls,
        "data-act": "pick",
        "data-value": choice,
        "aria-label": choice
      }, picture ? choice : h("span", { class: "choice-char" }, choice));
      grid.append(button);
    });
    return grid;
  }

  function pickLine(round) {
    var line = h("div", { class: "story-line pick-line" });
    Array.from(round.line).forEach(function (ch) {
      if (isPunct(ch)) {
        line.append(h("span", { class: "punct" }, ch));
        return;
      }
      var cls = "ch pick";
      if (round.solved && ch === round.target) cls += " hot";
      if (!round.solved && round.nudge === ch) cls += " nudge";
      line.append(h("button", { type: "button", class: cls, "data-act": "pick", "data-value": ch }, ch));
    });
    return line;
  }

  function advanceButton() {
    return h("button", { type: "button", class: "primary-btn", "data-act": "advance" }, nextLabel());
  }

  function storyView(day, inFlow) {
    var body = h("div", { class: "flow-body story-body" });
    body.append(h("p", { class: "day-kicker" }, day.themeEmoji + " " + day.themeLabel));
    body.append(h("h2", { class: "day-title story-title" }, day.title));
    body.append(h("p", { class: "step-note" }, "黃色的字，是今天的五個字。點任何字都能聽。"));
    day.lines.forEach(function (line) {
      var block = h("div", { class: "story-block" });
      block.append(lineButtons(line, day.chars));
      block.append(h("button", { type: "button", class: "ghost-btn", "data-act": "speak", "data-text": line }, "讀這句"));
      body.append(block);
    });
    body.append(h("div", { class: "actions" }, [
      h("button", { type: "button", class: "listen", "data-act": "speak", "data-text": day.lines.join("") }, "🔊 讀一遍"),
      inFlow ? advanceButton() : h("button", { type: "button", class: "ghost-btn", "data-act": "goto-home" }, "回首頁")
    ]));
    return body;
  }

  function lineButtons(line, hot) {
    var row = h("div", { class: "story-line" });
    Array.from(line).forEach(function (ch) {
      if (isPunct(ch)) {
        row.append(h("span", { class: "punct" }, ch));
        return;
      }
      var cls = "ch" + (hot && hot.indexOf(ch) >= 0 ? " hot" : "");
      row.append(h("button", { type: "button", class: cls, "data-act": "speak", "data-text": ch }, ch));
    });
    return row;
  }

  function recapView(day) {
    var body = h("div", { class: "flow-body" });
    body.append(h("h2", { class: "day-title" }, "今天學會了"));
    body.append(charRow(day.chars, "speak"));
    body.append(h("p", { class: "tap-hint" }, "點一點，再聽一次"));
    body.append(advanceButton());
    return body;
  }

  function viewFreeStory() {
    var day = dayByNumber(state.freeStoryDay) || dayByNumber(homeStoryDay());
    var screen = h("div", { class: "screen", "data-view": "story" });
    screen.append(gamebar(day ? "第 " + day.day + " 天的故事" : "故事"));
    if (!day) {
      screen.append(h("p", { class: "hint" }, "還沒有故事。"));
      return screen;
    }
    screen.append(storyView(day, false));
    return screen;
  }

  function viewReadingList() {
    var screen = h("div", { class: "screen", "data-view": "reading-list" });
    screen.append(gamebar("讀故事"));
    if (!readingOpen()) {
      screen.append(h("p", { class: "hint" }, "學會 " + cfg().readingUnlock + " 個字就可以自己讀。現在學會 " + learnedCount() + " 個。"));
      return screen;
    }
    var stories = unlockedStories();
    var list = h("div", { class: "story-list" });
    if (!stories.length) list.append(h("p", { class: "hint" }, "故事還在長出來。"));
    stories.forEach(function (story) {
      list.append(h("button", { type: "button", class: "action-btn", "data-act": "open-reading", "data-id": story.id }, [
        h("span", { class: "gt" }, (story.picture ? story.picture + " " : "") + story.title),
        h("span", { class: "gs" }, "第 " + story.minDay + " 天之後")
      ]));
    });
    var locked = bank.readingStories.length - stories.length;
    if (locked > 0) list.append(h("p", { class: "step-note" }, "再學一些字，還有 " + locked + " 個故事。"));
    screen.append(list);
    return screen;
  }

  function viewReading() {
    var story = null;
    bank.readingStories.forEach(function (item) { if (item.id === state.readingId) story = item; });
    var screen = h("div", { class: "screen", "data-view": "reading" });
    screen.append(gamebar(story ? story.title : "讀故事"));
    if (!story) {
      screen.append(h("p", { class: "hint" }, "找不到這個故事。"));
      return screen;
    }
    var body = h("div", { class: "flow-body story-body" });
    body.append(h("div", { class: "banner" }, "大聲讀出來"));
    if (story.picture) body.append(h("div", { class: "emoji-cue" }, story.picture));
    body.append(h("p", { class: "step-note" }, "點任何字，都可以聽。"));
    story.lines.forEach(function (line) {
      var block = h("div", { class: "story-block" });
      block.append(lineButtons(line, []));
      block.append(h("button", { type: "button", class: "ghost-btn", "data-act": "speak", "data-text": line }, "讀這句"));
      body.append(block);
    });
    body.append(h("div", { class: "actions" }, [
      h("button", { type: "button", class: "listen", "data-act": "speak", "data-text": story.lines.join("") }, "🔊 聽一聽"),
      h("button", { type: "button", class: "ghost-btn", "data-act": "goto-reading" }, "我讀完了")
    ]));
    screen.append(body);
    return screen;
  }

  function viewTest() {
    var session = progress.session;
    var screen = h("div", { class: "screen", "data-view": "test" });
    if (!session || session.kind !== "test") {
      screen.append(gamebar("週測驗"));
      screen.append(h("p", { class: "hint" }, "現在沒有測驗。"));
      return screen;
    }
    if (session.phase === "result") {
      screen.append(gamebar("第 " + session.week + " 週"));
      screen.append(resultView(session));
      return screen;
    }
    var bar = gamebar("第 " + session.week + " 週測驗");
    screen.append(bar);
    screen.append(h("p", { class: "step-note" }, (session.pos + 1) + " / " + session.order.length));
    var body = h("div", { class: "flow-body" });
    body.append(roundView(session.round));
    var actions = h("div", { class: "actions" });
    if (session.round && session.round.locked) {
      actions.append(h("button", { type: "button", class: "primary-btn", "data-act": "next-test" }, session.pos + 1 >= session.order.length ? "看結果" : "下一個"));
    }
    actions.append(h("button", { type: "button", class: "ghost-btn", "data-act": "goto-home" }, "休息一下"));
    body.append(actions);
    screen.append(body);
    return screen;
  }

  function resultView(session) {
    var body = h("div", { class: "flow-body" });
    body.append(h("h2", { class: "day-title" }, "這週測完了"));
    body.append(h("p", { class: "step-note" }, "給家長看"));
    var grid = h("div", { class: "result-grid" });
    grid.append(resultCol("認得了", session.correct || [], "ok"));
    grid.append(resultCol("再練一練", session.missed || [], "miss"));
    body.append(grid);
    if ((session.missed || []).length) body.append(h("p", { class: "step-note" }, "沒認到的字，接下來幾天會再出現。"));
    body.append(h("button", { type: "button", class: "primary-btn", "data-act": "dismiss-result" }, "好，繼續"));
    return body;
  }

  function resultCol(title, chars, kind) {
    var col = h("section", { class: "result-col " + kind });
    col.append(h("h3", null, title + " · " + chars.length));
    if (!chars.length) col.append(h("p", { class: "step-note" }, kind === "miss" ? "沒有" : "這次沒有"));
    else col.append(charRow(chars, "speak"));
    return col;
  }

  function acceptedSet(sentence) {
    var primary = sentence.cards.map(function (card) { return card.char; }).join("");
    var set = {};
    set[primary] = true;
    (sentence.accepts || []).forEach(function (line) { set[line] = true; });
    return set;
  }

  function sentenceWeight(sentence) {
    var weight = 1 + (sentence.minDay || 1) / 30;
    if (settings.emphasizeWeak) {
      var pattern = sentence.cards.map(function (card) { return card.pos; }).join("·");
      Object.keys(progress.reversals || {}).forEach(function (key) {
        if (key.indexOf(pattern + " →") === 0) weight += Number(progress.reversals[key]) || 0;
      });
    }
    return weight;
  }

  function prepareSentence() {
    var list = availableSentences();
    if (!list.length) {
      state.sentenceRound = null;
      return;
    }
    var pool = list;
    if (state.lastSentenceId && list.length > 1) {
      var filtered = list.filter(function (sentence) { return sentence.id !== state.lastSentenceId; });
      if (filtered.length) pool = filtered;
    }
    var sentence = weightedPick(pool, sentenceWeight);
    state.lastSentenceId = sentence.id;
    var cards = sentence.cards.map(function (card) {
      return { uid: uid("c"), char: card.char, pos: card.pos };
    });
    state.sentenceRound = {
      sentence: sentence,
      cards: cards,
      tray: shuffle(cards.map(function (card) { return card.uid; })),
      slots: cards.map(function () { return null; }),
      solved: false,
      msg: "",
      msgKind: ""
    };
  }

  function viewSentence() {
    if (!state.sentenceRound) prepareSentence();
    var round = state.sentenceRound;
    var interview = settings.sentenceMode === "interview";
    var screen = h("div", { class: "screen", "data-view": "sentence", "data-mode": settings.sentenceMode });
    var bar = gamebar("排句子");
    var seg = h("div", { class: "seg", role: "group", "aria-label": "模式" });
    seg.append(modeBtn("practice", "練習"), modeBtn("interview", "面試"));
    bar.append(seg);
    screen.append(bar);
    if (!sentenceOpen() || !round) {
      screen.append(h("p", { class: "hint" }, "學會 " + cfg().sentenceUnlock + " 個字後，可以用學過的字排句子。"));
      return screen;
    }
    screen.dataset.sentenceId = round.sentence.id;
    screen.dataset.solved = round.solved ? "1" : "0";
    if (!interview) {
      screen.append(posLegend());
      if (!round.solved && round.sentence.picture) screen.append(h("p", { class: "cue", "data-cue": "1" }, round.sentence.picture));
    }
    var slots = h("div", { class: "slots" });
    round.slots.forEach(function (id, index) {
      var slot = h("div", { class: "slot" + (interview ? " plain" : "") + (id ? " filled" : ""), "data-drop": "slot", "data-index": String(index) });
      if (!id && !interview) slot.append(h("span", { class: "slot-num" }, String(index + 1)));
      if (id) {
        var card = round.cards.find(function (item) { return item.uid === id; });
        slot.append(sentenceTile(card, "slot", index, interview));
      }
      slots.append(slot);
    });
    var tray = h("div", { class: "tray", "data-drop": "tray" });
    if (!round.solved) {
      round.tray.forEach(function (id) {
        var card = round.cards.find(function (item) { return item.uid === id; });
        if (card) tray.append(sentenceTile(card, "tray", -1, interview));
      });
    }
    screen.append(slots, tray);
    if (round.solved) {
      screen.append(h("div", { class: "readout" }, "大聲讀出來！"));
      screen.append(h("div", { class: "center" }, h("button", { type: "button", class: "listen", "data-act": "hear-sentence" }, "🔊 聽一聽")));
    } else screen.append(messageLine(round));
    var actions = h("div", { class: "actions" });
    if (!interview && !round.solved) actions.append(h("button", { type: "button", class: "listen secondary", "data-act": "hear-sentence" }, "🔊 聽句子"));
    if (!round.solved) actions.append(h("button", { type: "button", class: "ghost-btn", "data-act": "reset-sentence" }, "重來"));
    actions.append(h("button", { type: "button", class: "ghost-btn", "data-act": "next-sentence" }, round.solved ? "下一句" : "換一句"));
    screen.append(actions);
    return screen;
  }

  function modeBtn(mode, label) {
    var button = h("button", {
      type: "button",
      class: "segbtn" + (settings.sentenceMode === mode ? " on" : ""),
      "data-act": "mode",
      "data-mode": mode
    }, label);
    button.setAttribute("aria-pressed", settings.sentenceMode === mode ? "true" : "false");
    return button;
  }

  function posLegend() {
    var legend = h("div", { class: "legend" });
    Object.keys(bank.posMeta || {}).forEach(function (name) {
      var item = h("span", null, [h("i"), name]);
      item.querySelector("i").style.background = posColor(name);
      legend.append(item);
    });
    return legend;
  }

  function posColor(pos) {
    var meta = bank.posMeta && bank.posMeta[pos];
    return meta && meta.color ? meta.color : "#888888";
  }

  function sentenceTile(card, from, index, interview) {
    var el = h("div", {
      class: "tile " + (interview ? "plain" : "practice"),
      "data-drag": "sentence",
      "data-from": from,
      "data-uid": card.uid,
      "data-text": card.char,
      "data-char": card.char,
      "data-pos": card.pos
    });
    if (from === "slot") el.setAttribute("data-index", String(index));
    if (!interview) el.style.setProperty("--pos", posColor(card.pos));
    el.append(h("span", { class: "tile-char" }, card.char));
    return el;
  }

  function currentSentenceText() {
    var round = state.sentenceRound;
    if (!round) return "";
    if (round.solved) {
      return round.slots.map(function (id) {
        var card = round.cards.find(function (item) { return item.uid === id; });
        return card ? card.char : "";
      }).join("");
    }
    return round.sentence.cards.map(function (card) { return card.char; }).join("");
  }

  function dropSentence(info, drop) {
    var round = state.sentenceRound;
    if (!round || round.solved) return false;
    var id = info.uid;
    var kind = drop.dataset.drop;
    if (kind === "tray") {
      if (info.from !== "slot") return false;
      round.slots[Number(info.fromIndex)] = null;
      round.tray.push(id);
      round.msg = "";
      return true;
    }
    if (kind !== "slot") return false;
    var index = Number(drop.dataset.index);
    if (info.from === "slot" && Number(info.fromIndex) === index) return false;
    var occupant = round.slots[index];
    if (info.from === "slot") round.slots[Number(info.fromIndex)] = occupant || null;
    else {
      round.tray = round.tray.filter(function (item) { return item !== id; });
      if (occupant) round.tray.push(occupant);
    }
    round.slots[index] = id;
    var placed = round.slots.map(function (slotId) {
      return round.cards.find(function (card) { return card.uid === slotId; });
    });
    if (placed.every(Boolean)) {
      var text = placed.map(function (card) { return card.char; }).join("");
      if (acceptedSet(round.sentence)[text]) {
        round.solved = true;
        round.msg = "大聲讀出來！";
        round.msgKind = "ok";
        var seen = {};
        placed.forEach(function (card) {
          if (seen[card.char]) return;
          seen[card.char] = true;
          markStat(card.char, true);
        });
        chimeOk();
        speak("好棒！大聲讀出來！");
        saveProgress();
      } else {
        round.msg = "再排排看";
        round.msgKind = "try";
        recordReversal(round.sentence, placed);
        chimeTry();
        speak("再排排看");
      }
    } else round.msg = "";
    return true;
  }

  function recordReversal(sentence, placed) {
    var correct = sentence.cards.map(function (card) { return card.pos; }).join("·");
    var hers = placed.map(function (card) { return card.pos; }).join("·");
    var key = correct === hers ? (correct + " → 詞性沒變，但字的位置不對") : (correct + " → " + hers);
    progress.reversals[key] = (progress.reversals[key] || 0) + 1;
    saveProgress();
  }

  function viewGate() {
    var screen = h("div", { class: "screen", "data-view": "gate" });
    screen.append(gamebar("家長"));
    var gate = h("div", { class: "gate" }, [
      h("h2", null, "請家長回答"),
      h("p", null, "十五加十六是多少？"),
      h("div", { class: "digits" }, state.gateDigits || "·"),
      h("p", null, state.gateMsg || "按住右上角「家長」才會來到這裡。")
    ]);
    var pad = h("div", { class: "pad" });
    "123456789".split("").forEach(function (digit) {
      pad.append(h("button", { type: "button", "data-act": "gate-digit", "data-digit": digit }, digit));
    });
    pad.append(h("button", { type: "button", "data-act": "gate-back" }, "刪除"));
    pad.append(h("button", { type: "button", "data-act": "gate-digit", "data-digit": "0" }, "0"));
    pad.append(h("button", { type: "button", "data-act": "goto-home" }, "返回"));
    gate.append(pad);
    screen.append(h("div", { class: "gate-wrap" }, gate));
    return screen;
  }

  function viewParent() {
    var task = todayTask();
    var screen = h("div", { class: "screen parent-screen", "data-view": "parent" });
    screen.append(h("header", { class: "topbar" }, [
      h("button", { type: "button", class: "back", "data-act": "goto-home" }, "返回"),
      h("h1", { class: "game-title" }, "家長")
    ]));
    if (state.parentMsg) screen.append(h("div", { class: "warn" }, state.parentMsg));
    if (state.legacyNote) screen.append(h("div", { class: "warn" }, state.legacyNote));
    screen.append(h("p", { class: "src-note" }, "進度按完成的課計算，不是看日曆。錯過一天也不會跳課。一週是 " + cfg().learnDaysPerWeek + " 天學字，下一次打開就是週測驗。"));
    var block = h("section", { class: "parent-block" });
    block.append(h("h2", null, "進度"));
    block.append(statRow("已學", learnedCount() + " / " + bank.days.length * 5));
    block.append(statRow("學完的天", progress.completedThrough + " / " + bank.days.length));
    block.append(statRow("現在", taskText(task)));
    block.append(statRow("讀故事", readingOpen() ? "已開啟（" + unlockedStories().length + " 篇）" : "學會 " + cfg().readingUnlock + " 個字"));
    block.append(statRow("排句子", sentenceOpen() ? "已開啟（" + availableSentences().length + " 句）" : "學會 " + cfg().sentenceUnlock + " 個字"));
    var stepper = h("div", { class: "day-stepper" }, [
      h("button", { type: "button", class: "mini", "data-act": "day-delta", "data-delta": "-1" }, "－"),
      h("div", { class: "day-draft" }, "第 " + state.dayDraft + " 天"),
      h("button", { type: "button", class: "mini", "data-act": "day-delta", "data-delta": "1" }, "＋"),
      h("button", { type: "button", class: "primary-btn slim", "data-act": "apply-day" }, "調到這一天")
    ]);
    block.append(h("p", { class: "src-note" }, "調到第 N 天：前面的字算已學完。如果中間有週測驗還沒做，會先做測驗。"));
    block.append(stepper);
    if (progress.pendingTests.length) {
      block.append(h("p", { class: "src-note" }, "未做的週測驗：" + progress.pendingTests.map(function (week) { return "第 " + week + " 週"; }).join("、")));
      block.append(h("button", { type: "button", class: "ghost-btn", "data-act": "skip-tests" }, "略過這些週測驗"));
    }
    screen.append(block);
    screen.append(reviewBlock());
    screen.append(weekBlock());
    screen.append(settingsBlock());
    screen.append(editBlock());
    screen.append(sentenceEditBlock());
    screen.append(bankTools());
    return screen;
  }

  function taskText(task) {
    if (task.kind === "test") return "第 " + task.week + " 週測驗";
    if (task.kind === "test-result") return "剛測完第 " + task.week + " 週";
    if (task.kind === "done") return "五百個字都學完了";
    var day = dayByNumber(task.day);
    return "第 " + task.day + " 天 · " + (day ? day.levelName : "");
  }

  function statRow(label, value) {
    return h("div", { class: "stat" }, [h("span", null, label), h("span", { class: "stat-num" }, value)]);
  }

  function reviewBlock() {
    var block = h("section", { class: "parent-block" });
    block.append(h("h2", null, "還要再練"));
    var queue = progress.reviewQueue || [];
    if (!queue.length) block.append(h("p", { class: "src-note" }, "週測驗沒認到的字，會出現在這裡，並在後面幾天再練。"));
    else {
      block.append(charRow(queue, "speak"));
      var row = h("div", { class: "row-actions" });
      queue.forEach(function (ch) {
        row.append(h("button", { type: "button", class: "mini", "data-act": "drop-review", "data-char": ch }, "移出 " + ch));
      });
      block.append(row);
    }
    var weak = weakChars().slice(0, 12);
    block.append(h("h2", null, "容易錯"));
    if (!weak.length) block.append(h("p", { class: "src-note" }, "還沒有。"));
    else block.append(charRow(weak, "speak"));
    return block;
  }

  function weekBlock() {
    var block = h("section", { class: "parent-block" });
    block.append(h("h2", null, "週測驗"));
    var keys = Object.keys(progress.tests || {}).sort(function (a, b) { return Number(a) - Number(b); });
    if (!keys.length) block.append(h("p", { class: "src-note" }, "還沒有測驗紀錄。"));
    keys.forEach(function (key) {
      var result = progress.tests[key];
      var line = h("div", { class: "rev" });
      var when = "";
      try { when = result.at ? new Date(result.at).toLocaleDateString("zh-Hant") : ""; } catch (e) {}
      var summary = result.skipped ? "已略過" : ("認得 " + (result.correct || []).length + "，再練 " + (result.missed || []).length);
      line.append(h("div", null, "第 " + key + " 週 · " + summary + (when ? " · " + when : "")));
      if (!result.skipped && result.missed && result.missed.length) {
        line.append(h("div", { class: "src-note" }, "再練：" + result.missed.join("、")));
      }
      line.append(h("button", { type: "button", class: "mini", "data-act": "replay-week", "data-week": key }, "再測一次"));
      block.append(line);
    });
    return block;
  }

  function settingsBlock() {
    var block = h("section", { class: "parent-block" });
    block.append(h("h2", null, "設定"));
    var weak = h("label", { class: "check" }, [
      h("input", { type: "checkbox", id: "set-weak" }),
      "複習時多練容易錯的字"
    ]);
    weak.querySelector("input").checked = settings.emphasizeWeak !== false;
    var py = h("label", { class: "check" }, [
      h("input", { type: "checkbox", id: "set-pinyin" }),
      "認字時顯示拼音（有填才會出現）"
    ]);
    py.querySelector("input").checked = !!settings.showPinyin;
    block.append(weak, py);
    block.append(h("p", { class: "src-note" }, "自己讀故事在學會 " + cfg().readingUnlock + " 個字後出現。排句子在學會 " + cfg().sentenceUnlock + " 個字後出現。要改這兩個數字，請改 data.js 的 config。"));
    return block;
  }

  function editBlock() {
    var block = h("section", { class: "parent-block" });
    block.append(h("h2", null, "改一個字"));
    block.append(h("p", { class: "src-note" }, "五百個字的順序不會變。可以改意思、圖示和拼音，也可以加課文以外的字，給自己加的句子用。"));
    var row = h("div", { class: "row-actions" }, [
      textInput("find-char", state.editChar, "一個字"),
      h("button", { type: "button", class: "mini", "data-act": "find-char" }, "找出")
    ]);
    block.append(row);
    if (state.editChar) {
      var info = charInfo(state.editChar);
      block.append(h("p", { class: "src-note" }, info ? (info.extra ? "這是加進來的字。" : "第 " + info.day + " 天 · " + (info.level ? bank.levels[info.level - 1].name : "")) : "字庫裡還沒有這個字。可以加進來。"));
      block.append(fieldInput("edit-picture", "圖示", info ? info.picture : ""));
      block.append(fieldInput("edit-meaning", "意思", info ? info.meaning : ""));
      block.append(fieldInput("edit-pinyin", "拼音", info ? info.pinyin : ""));
      block.append(fieldInput("edit-note", "備註", info ? info.note : ""));
      block.append(h("button", { type: "button", class: "primary-btn slim", "data-act": "save-char" }, info ? "儲存這個字" : "加進字庫"));
    }
    return block;
  }

  function fieldInput(id, label, value) {
    var input = h("input", { type: "text", id: id, value: value || "" });
    tune(input);
    return h("label", { class: "field" }, [h("span", null, label), input]);
  }

  function textInput(id, value, placeholder) {
    var input = h("input", { type: "text", id: id, value: value || "", placeholder: placeholder || "" });
    tune(input);
    return input;
  }

  function tune(el) {
    el.autocomplete = "off";
    el.autocapitalize = "off";
    el.spellcheck = false;
    el.setAttribute("autocorrect", "off");
  }

  function sentenceEditBlock() {
    var block = h("section", { class: "parent-block" });
    block.append(h("h2", null, "加一句"));
    block.append(h("p", { class: "src-note" }, "內建 " + bundled.sentences.length + " 句，會隨着學會的字出現。練習模式只給圖，不把句子印出來。"));
    block.append(fieldInput("sent-picture", "圖示", ""));
    block.append(fieldInput("sent-text", "句子（3 到 5 個字）", ""));
    block.append(h("button", { type: "button", class: "primary-btn slim", "data-act": "add-sentence" }, "加這一句"));
    var custom = edits.extraSentences || [];
    custom.forEach(function (sentence) {
      var text = (sentence.cards || []).map(function (card) { return card.char; }).join("");
      var row = h("div", { class: "rev" }, [
        h("span", null, (sentence.picture || "") + " " + text),
        h("button", { type: "button", class: "mini", "data-act": "delete-sentence", "data-id": sentence.id }, "刪除")
      ]);
      block.append(row);
    });
    return block;
  }

  function bankTools() {
    var block = h("section", { class: "parent-block" });
    block.append(h("h2", null, "備份"));
    var bar = h("div", { class: "row-actions" }, [
      h("button", { type: "button", class: "ghost-btn", "data-act": "export-edits" }, "匯出修改"),
      h("button", { type: "button", class: "ghost-btn", "data-act": "import-pick" }, "匯入"),
      h("button", { type: "button", class: "ghost-btn", "data-act": "revert-edits" }, "還原內建字庫"),
      h("button", { type: "button", class: "ghost-btn", "data-act": "clear-progress" }, "清除學習紀錄")
    ]);
    block.append(bar);
    var file = h("input", { type: "file", id: "import-file", accept: "application/json,.json" });
    file.style.display = "none";
    block.append(file);
    block.append(h("p", { class: "src-note" }, "還原只清掉這部 iPad 上改過的意思、圖示和加的句子，不會清學習紀錄。"));
    return block;
  }

  function blankEdits() {
    return { version: 2, characters: [], extraCharacters: [], extraSentences: [] };
  }

  function applyEdits(base, saved) {
    var next = clone(base);
    if (!saved || typeof saved !== "object") return next;
    (saved.characters || []).forEach(function (edit) {
      if (!edit || !edit.char) return;
      var found = null;
      next.characters.forEach(function (item) { if (item.char === edit.char) found = item; });
      if (!found) return;
      ["picture", "meaning", "pinyin", "note"].forEach(function (key) {
        if (typeof edit[key] === "string") found[key] = edit[key];
      });
    });
    (saved.extraCharacters || []).forEach(function (extra) {
      if (!extra || !extra.char) return;
      var exists = next.characters.some(function (item) { return item.char === extra.char; });
      if (exists) return;
      next.characters.push({
        char: String(extra.char),
        level: 0,
        book: 0,
        day: 0,
        picture: extra.picture || "",
        meaning: extra.meaning || "",
        pinyin: extra.pinyin || "",
        note: extra.note || "",
        extra: true
      });
    });
    (saved.extraSentences || []).forEach(function (sentence) {
      var norm = normalizeSentence(sentence);
      if (norm) next.sentences.push(norm);
    });
    return next;
  }

  function normalizeSentence(sentence) {
    if (!sentence || !Array.isArray(sentence.cards)) return null;
    var cards = sentence.cards.map(function (card) {
      return { char: card && card.char ? String(card.char) : "", pos: card && card.pos ? String(card.pos) : "物品" };
    }).filter(function (card) { return card.char; });
    if (cards.length < 3 || cards.length > 5) return null;
    var seen = {};
    for (var i = 0; i < cards.length; i++) {
      if (seen[cards[i].char]) return null;
      seen[cards[i].char] = true;
    }
    var primary = cards.map(function (card) { return card.char; }).join("");
    var accepts = (sentence.accepts || []).filter(function (line) {
      return line && line !== primary && line.split("").sort().join("") === primary.split("").sort().join("");
    });
    return {
      id: sentence.id ? String(sentence.id) : ("custom-" + Date.now()),
      picture: sentence.picture || "",
      hint: sentence.hint || primary,
      minDay: 0,
      cards: cards,
      accepts: accepts
    };
  }

  function persistEdits() {
    saveStore(KEY_EDITS, edits);
    bank = applyEdits(bundled, edits);
  }

  function guessPos(ch) {
    var found = "";
    bank.sentences.forEach(function (sentence) {
      sentence.cards.forEach(function (card) {
        if (!found && card.char === ch) found = card.pos;
      });
    });
    return found || "物品";
  }

  function saveCharFromForm() {
    var ch = state.editChar;
    if (!ch) return;
    var fields = {
      char: ch,
      picture: valueOf("edit-picture"),
      meaning: valueOf("edit-meaning"),
      pinyin: valueOf("edit-pinyin"),
      note: valueOf("edit-note")
    };
    var core = bundled.characters.some(function (item) { return item.char === ch; });
    if (core) {
      edits.characters = (edits.characters || []).filter(function (item) { return item.char !== ch; });
      edits.characters.push(fields);
    } else {
      if (Array.from(ch).length !== 1) {
        state.parentMsg = "一次加一個字。";
        render();
        return;
      }
      edits.extraCharacters = (edits.extraCharacters || []).filter(function (item) { return item.char !== ch; });
      edits.extraCharacters.push(fields);
    }
    persistEdits();
    state.parentMsg = "已儲存「" + ch + "」。";
    render();
  }

  function addSentenceFromForm() {
    var picture = valueOf("sent-picture");
    var text = valueOf("sent-text");
    var chars = charsOf(text);
    if (chars.length < 3 || chars.length > 5) {
      state.parentMsg = "一句要 3 到 5 個字。";
      render();
      return;
    }
    var seen = {};
    for (var i = 0; i < chars.length; i++) {
      if (seen[chars[i]]) {
        state.parentMsg = "同一句裡不要重複同一個字，菲菲拖卡片時會分不清。";
        render();
        return;
      }
      seen[chars[i]] = true;
      if (!charInfo(chars[i]) && !bundled.characters.some(function (item) { return item.char === chars[i]; })) {
        state.parentMsg = "「" + chars[i] + "」不在字庫裡。可以先在上面加進來。";
        render();
        return;
      }
    }
    edits.extraSentences = edits.extraSentences || [];
    edits.extraSentences.push({
      id: "custom-" + Date.now(),
      picture: picture,
      hint: chars.join(""),
      cards: chars.map(function (ch) { return { char: ch, pos: guessPos(ch) }; }),
      accepts: []
    });
    persistEdits();
    state.sentenceRound = null;
    state.parentMsg = "已加上這一句。學會這些字、並達到排句子的數目後會出現。";
    render();
  }

  function valueOf(id) {
    var el = document.getElementById(id);
    return el ? String(el.value || "").trim() : "";
  }

  function download(name, text, type) {
    var blob = new Blob([text], { type: type || "application/json" });
    var url = URL.createObjectURL(blob);
    var link = h("a", { href: url, download: name });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function readImport(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(String(reader.result || ""));
        if (data.characters && !data.extraSentences && !data.version) data.version = 2;
        if (Array.isArray(data.characters) && data.days) {
          var imported = blankEdits();
          data.characters.forEach(function (item) {
            var core = bundled.characters.find(function (base) { return base.char === item.char; });
            if (!core) {
              imported.extraCharacters.push(item);
              return;
            }
            if (core.picture !== (item.picture || "") || core.meaning !== (item.meaning || "") || core.pinyin !== (item.pinyin || "") || core.note !== (item.note || "")) {
              imported.characters.push({ char: item.char, picture: item.picture || "", meaning: item.meaning || "", pinyin: item.pinyin || "", note: item.note || "" });
            }
          });
          (data.sentences || []).forEach(function (sentence) {
            if (String(sentence.id || "").indexOf("custom-") === 0) imported.extraSentences.push(sentence);
          });
          edits = imported;
        } else {
          edits = {
            version: 2,
            characters: data.characters || [],
            extraCharacters: data.extraCharacters || [],
            extraSentences: data.extraSentences || []
          };
        }
        persistEdits();
        state.parentMsg = "已匯入。";
      } catch (e) {
        state.parentMsg = "這個檔案讀不到。";
      }
      render();
    };
    reader.readAsText(file);
  }

  function render() {
    var root = document.getElementById("app");
    if (!root) return;
    document.body.dataset.screen = state.screen;
    var view = state.screen === "flow" ? viewFlow
      : state.screen === "story" ? viewFreeStory
      : state.screen === "reading-list" ? viewReadingList
      : state.screen === "reading" ? viewReading
      : state.screen === "sentence" ? viewSentence
      : state.screen === "test" ? viewTest
      : state.screen === "gate" ? viewGate
      : state.screen === "parent" ? viewParent
      : viewHome;
    root.replaceChildren(view());
  }

  function startToday() {
    var task = todayTask();
    if (task.kind === "test-result") {
      state.screen = "test";
      render();
      return;
    }
    if (task.kind === "done") {
      state.screen = "reading-list";
      render();
      return;
    }
    if (!sessionMatchesToday()) {
      if (task.kind === "test") startTest(task.week);
      else startLearn(task.day);
    }
    state.screen = task.kind === "test" ? "test" : "flow";
    render();
    speakEntry();
  }

  function onAct(act, button) {
    if (act === "speak") return speak(button.dataset.text || "");
    if (act === "voice") return setVoice(button.dataset.voice);
    if (act === "locked") return speak(button.dataset.text || "");
    if (act === "goto-home") {
      state.screen = "home";
      render();
      return;
    }
    if (act === "start-today") return startToday();
    if (act === "open-story") {
      state.freeStoryDay = homeStoryDay();
      state.screen = "story";
      render();
      return;
    }
    if (act === "goto-reading") {
      state.screen = "reading-list";
      render();
      return;
    }
    if (act === "open-reading") {
      state.readingId = button.dataset.id || "";
      state.screen = "reading";
      render();
      return;
    }
    if (act === "goto-sentence") {
      if (!state.sentenceRound) prepareSentence();
      state.screen = "sentence";
      render();
      return;
    }
    if (act === "advance") return advanceLearn();
    if (act === "pick") {
      if (progress.session && progress.session.kind === "test") return onPickTest(button.dataset.value || "");
      return onPickLearn(button.dataset.value || "");
    }
    if (act === "replay-round") {
      if (progress.session && progress.session.round) speakRound(progress.session.round);
      return;
    }
    if (act === "next-test") return nextTestQuestion();
    if (act === "dismiss-result") return dismissResult();
    if (act === "mode") {
      settings.sentenceMode = button.dataset.mode === "interview" ? "interview" : "practice";
      saveStore(KEY_SETTINGS, settings);
      render();
      return;
    }
    if (act === "hear-sentence") return speak(currentSentenceText());
    if (act === "reset-sentence") {
      var round = state.sentenceRound;
      if (!round || round.solved) return;
      round.tray = shuffle(round.cards.map(function (card) { return card.uid; }));
      round.slots = round.cards.map(function () { return null; });
      round.msg = "";
      render();
      return;
    }
    if (act === "next-sentence") {
      prepareSentence();
      render();
      return;
    }
    if (act === "replay-last") {
      var last = totalWeeks();
      if (progress.completedThrough >= weekEnd(last)) replayWeek(last);
      state.screen = "home";
      render();
      return;
    }
    if (act === "gate-digit") {
      if (state.gateDigits.length >= 2) state.gateDigits = "";
      state.gateDigits += button.dataset.digit || "";
      if (state.gateDigits.length >= 2) {
        if (state.gateDigits === GATE_ANSWER) {
          state.screen = "parent";
          state.dayDraft = Math.min(bank.days.length, progress.completedThrough + 1);
          state.parentMsg = "";
          render();
          return;
        }
        state.gateDigits = "";
        state.gateMsg = "再算算。";
      }
      render();
      return;
    }
    if (act === "gate-back") {
      state.gateDigits = state.gateDigits.slice(0, -1);
      render();
      return;
    }
    if (act === "day-delta") {
      var next = state.dayDraft + Number(button.dataset.delta || 0);
      state.dayDraft = Math.max(1, Math.min(bank.days.length, next));
      render();
      return;
    }
    if (act === "apply-day") {
      if (!window.confirm("調到第 " + state.dayDraft + " 天？前面的字會算已學完，今天沒做完的進度會清掉。")) return;
      setNextDay(state.dayDraft);
      state.parentMsg = "已調到第 " + state.dayDraft + " 天。";
      render();
      return;
    }
    if (act === "skip-tests") {
      if (!window.confirm("略過還沒做的週測驗？這些字不會自動加進再練。")) return;
      skipPendingTests();
      state.parentMsg = "已略過週測驗。";
      render();
      return;
    }
    if (act === "drop-review") {
      var ch = button.dataset.char;
      progress.reviewQueue = (progress.reviewQueue || []).filter(function (item) { return item !== ch; });
      saveProgress();
      render();
      return;
    }
    if (act === "replay-week") {
      replayWeek(Number(button.dataset.week));
      state.parentMsg = "第 " + button.dataset.week + " 週可以再測。回到首頁就會看到。";
      render();
      return;
    }
    if (act === "find-char") {
      var typed = valueOf("find-char");
      var one = charsOf(typed)[0] || "";
      if (!one) return;
      state.editChar = one;
      render();
      return;
    }
    if (act === "save-char") return saveCharFromForm();
    if (act === "add-sentence") return addSentenceFromForm();
    if (act === "delete-sentence") {
      var id = button.dataset.id;
      edits.extraSentences = (edits.extraSentences || []).filter(function (sentence) { return sentence.id !== id; });
      persistEdits();
      state.sentenceRound = null;
      state.parentMsg = "已刪除這一句。";
      render();
      return;
    }
    if (act === "export-edits") {
      download("feifei-edits.json", JSON.stringify(edits, null, 2), "application/json");
      state.parentMsg = "開始下載修改。";
      render();
      return;
    }
    if (act === "import-pick") {
      var input = document.getElementById("import-file");
      if (input) input.click();
      return;
    }
    if (act === "revert-edits") {
      if (!window.confirm("還原後，這部 iPad 上改過的意思、圖示和加的句子會清掉。確定還原？")) return;
      edits = blankEdits();
      localStorage.removeItem(KEY_EDITS);
      bank = clone(bundled);
      state.parentMsg = "已還原內建字庫。";
      render();
      return;
    }
    if (act === "clear-progress") {
      if (!window.confirm("確定清除學習紀錄？字庫不會被刪掉。")) return;
      progress = blankProgress();
      rebuildLearned();
      saveProgress();
      state.sentenceRound = null;
      state.parentMsg = "已清除學習紀錄。";
      render();
    }
  }

  function blankProgress() {
    return {
      version: 2,
      completedThrough: 0,
      pendingTests: [],
      tests: {},
      reviewQueue: [],
      reviewStreak: {},
      learned: {},
      stats: {},
      stars: 0,
      reversals: {},
      session: null
    };
  }

  function cleanupDrag() {
    if (!drag) return;
    if (drag.ghost) drag.ghost.remove();
    if (drag.tile) drag.tile.classList.remove("lifted");
    document.body.dataset.dragging = "";
    document.querySelectorAll("[data-drop].over").forEach(function (el) { el.classList.remove("over"); });
    try { drag.tile.releasePointerCapture(drag.pointerId); } catch (e) {}
    drag = null;
  }

  function onPointerDown(event) {
    unlockFromGesture();
    if (event.target.closest("input, textarea, select, label")) return;
    var tile = event.target.closest("[data-drag]");
    if (!tile) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    try { tile.setPointerCapture(event.pointerId); } catch (err) {}
    drag = {
      pointerId: event.pointerId,
      tile: tile,
      kind: tile.dataset.drag,
      uid: tile.dataset.uid,
      from: tile.dataset.from,
      fromIndex: tile.dataset.index || "",
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      moved: false,
      ghost: null
    };
  }

  function onPointerMove(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    var dx = event.clientX - drag.startX;
    var dy = event.clientY - drag.startY;
    if (!drag.moved) {
      if (dx * dx + dy * dy < 144) return;
      drag.moved = true;
      document.body.dataset.dragging = "1";
      drag.tile.classList.add("lifted");
      var ghost = drag.tile.cloneNode(true);
      ghost.classList.remove("lifted");
      ghost.classList.add("drag-ghost");
      ghost.style.width = drag.tile.offsetWidth + "px";
      ghost.style.height = drag.tile.offsetHeight + "px";
      document.body.appendChild(ghost);
      drag.ghost = ghost;
    }
    event.preventDefault();
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (drag.ghost) {
      drag.ghost.style.left = event.clientX + "px";
      drag.ghost.style.top = event.clientY + "px";
    }
    var hit = document.elementFromPoint(event.clientX, event.clientY);
    document.querySelectorAll("[data-drop].over").forEach(function (el) { el.classList.remove("over"); });
    var zone = hit && hit.closest("[data-drop]");
    if (zone) zone.classList.add("over");
  }

  function onPointerUp(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    var info = drag;
    var moved = info.moved;
    var hit = document.elementFromPoint(info.x, info.y);
    cleanupDrag();
    if (!moved) {
      if (info.tile.dataset.text) speak(info.tile.dataset.text);
      return;
    }
    swallowClick = { until: Date.now() + 80, x: info.x, y: info.y };
    var zone = hit && hit.closest("[data-drop]");
    if (!zone) return;
    if (info.kind === "sentence" && dropSentence(info, zone)) render();
  }

  function cancelHold() {
    if (holdTimer) {
      clearTimeout(holdTimer);
      holdTimer = null;
    }
    document.querySelectorAll(".holding").forEach(function (el) { el.classList.remove("holding"); });
  }

  function nearMark(event, mark, radius) {
    if (!mark || Date.now() >= mark.until) return false;
    var dx = event.clientX - mark.x;
    var dy = event.clientY - mark.y;
    return dx * dx + dy * dy < radius * radius;
  }

  function bind() {
    var app = document.getElementById("app");
    app.addEventListener("click", function (event) {
      if (nearMark(event, swallowClick, 30) || nearMark(event, holdSwallow, 96)) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      var button = event.target.closest("[data-act]");
      if (!button) return;
      unlockFromGesture();
      onAct(button.dataset.act, button);
    });
    app.addEventListener("pointerdown", function (event) {
      var parent = event.target.closest("[data-hold=parent]");
      if (!parent) return;
      unlockFromGesture();
      try { parent.setPointerCapture(event.pointerId); } catch (err) {}
      parent.classList.add("holding");
      holdPoint = { x: event.clientX, y: event.clientY };
      holdTimer = setTimeout(function () {
        holdTimer = null;
        parent.classList.remove("holding");
        if (holdPoint) holdSwallow = { until: Date.now() + 900, x: holdPoint.x, y: holdPoint.y };
        state.screen = "gate";
        state.gateDigits = "";
        state.gateMsg = "";
        render();
      }, 1100);
    });
    app.addEventListener("pointerup", cancelHold);
    app.addEventListener("pointercancel", cancelHold);
    app.addEventListener("change", function (event) {
      if (event.target.id === "set-weak") {
        settings.emphasizeWeak = !!event.target.checked;
        saveStore(KEY_SETTINGS, settings);
        return;
      }
      if (event.target.id === "set-pinyin") {
        settings.showPinyin = !!event.target.checked;
        saveStore(KEY_SETTINGS, settings);
        return;
      }
      if (event.target.id === "import-file" && event.target.files && event.target.files[0]) {
        var file = event.target.files[0];
        event.target.value = "";
        readImport(file);
      }
    });
    document.addEventListener("pointerdown", onPointerDown, { capture: true, passive: false });
    document.addEventListener("pointermove", onPointerMove, { capture: true, passive: false });
    document.addEventListener("pointerup", onPointerUp, { capture: true });
    document.addEventListener("pointercancel", function (event) {
      if (drag && event.pointerId === drag.pointerId) cleanupDrag();
    }, { capture: true });
    document.addEventListener("touchmove", function (event) {
      if (document.body.dataset.dragging === "1") event.preventDefault();
    }, { passive: false });
    document.addEventListener("contextmenu", function (event) {
      if (!event.target.closest("input, textarea")) event.preventDefault();
    });
    document.addEventListener("gesturestart", function (event) { event.preventDefault(); }, { passive: false });
    if (window.speechSynthesis) {
      window.speechSynthesis.addEventListener("voiceschanged", function () {
        document.querySelectorAll("[data-voice-note]").forEach(function (node) { node.textContent = voiceNoteText(); });
      });
    }
  }

  function loadSettings() {
    var saved = readStore(KEY_SETTINGS) || {};
    return {
      voice: saved.voice === "zh-HK" ? "zh-HK" : "zh-CN",
      emphasizeWeak: saved.emphasizeWeak !== false,
      showPinyin: !!saved.showPinyin,
      sentenceMode: saved.sentenceMode === "interview" ? "interview" : "practice"
    };
  }

  function loadProgress() {
    var saved = readStore(KEY_PROGRESS) || {};
    var next = blankProgress();
    next.completedThrough = Math.max(0, Number(saved.completedThrough) || 0);
    next.pendingTests = Array.isArray(saved.pendingTests) ? saved.pendingTests.map(Number) : [];
    next.tests = saved.tests && typeof saved.tests === "object" ? saved.tests : {};
    next.reviewQueue = Array.isArray(saved.reviewQueue) ? saved.reviewQueue.map(String) : [];
    next.reviewStreak = saved.reviewStreak && typeof saved.reviewStreak === "object" ? saved.reviewStreak : {};
    next.stats = saved.stats && typeof saved.stats === "object" ? saved.stats : {};
    next.stars = Number(saved.stars) || 0;
    next.reversals = saved.reversals && typeof saved.reversals === "object" ? saved.reversals : {};
    next.session = saved.session && typeof saved.session === "object" ? saved.session : null;
    return next;
  }

  function sanitizeSession() {
    if (!progress.session) return;
    if (progress.session.phase === "result") return;
    if (!sessionMatchesToday()) progress.session = null;
  }

  function initialScreen() {
    if (progress.session && progress.session.phase === "result") return "test";
    if (sessionMatchesToday()) return progress.session.kind === "test" ? "test" : "flow";
    return "home";
  }

  function registerSW() {
    if (!("serviceWorker" in navigator) || location.protocol !== "https:") return;
    navigator.serviceWorker.register("./sw.js").catch(function () {});
  }

  function init() {
    var app = document.getElementById("app");
    if (!window.FEIFEI_BANK) {
      app.textContent = "找不到字庫 data.js。請把 data.js 和 index.html 放在同一個資料夾，然後重新整理。";
      return;
    }
    try {
      bundled = clone(window.FEIFEI_BANK);
    } catch (e) {
      app.textContent = "內建字庫讀不到。";
      return;
    }
    if (!bundled.characters || bundled.characters.length !== 500 || !bundled.days || bundled.days.length !== 100) {
      app.textContent = "字庫應該是 500 個字、100 天。請檢查 data.js。";
      return;
    }
    edits = readStore(KEY_EDITS) || blankEdits();
    try {
      bank = applyEdits(bundled, edits);
    } catch (err) {
      edits = blankEdits();
      bank = clone(bundled);
    }
    settings = loadSettings();
    progress = loadProgress();
    if (progress.completedThrough > bank.days.length) progress.completedThrough = bank.days.length;
    rebuildLearned();
    recomputePending();
    sanitizeSession();
    try {
      if (localStorage.getItem("feifei.bank.v1") || localStorage.getItem("feifei.progress.v1")) {
        state.legacyNote = "這部 iPad 以前的字庫已換成《基礎漢字500》。舊的學習紀錄沒有帶過來。";
      }
    } catch (e2) {}
    state.dayDraft = Math.min(bank.days.length, progress.completedThrough + 1);
    state.screen = initialScreen();
    bind();
    render();
    registerSW();
  }

  window.FEIFEI = {
    get bank() { return bank; },
    get progress() { return progress; },
    get settings() { return settings; },
    get state() { return state; }
  };

  init();
})();
