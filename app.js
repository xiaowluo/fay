/* 菲菲認字
   遊戲程式。改字請改 data.js，或用畫面右上角按住「家長」。
   學習紀錄只存在這部 iPad，不會上傳。 */
(function () {
  "use strict";

  var KEY_BANK = "feifei.bank.v1";
  var KEY_PROGRESS = "feifei.progress.v1";
  var KEY_SETTINGS = "feifei.settings.v1";
  var GATE_ANSWER = "31";

  var PRAISE = ["好棒！", "對了！", "就是這個！", "認得了！"];
  var NUDGE = ["再看一看", "再試一次", "差一點點"];
  var praiseI = 0;
  var nudgeI = 0;
  var uidN = 1;
  var bundled = null;
  var bank = null;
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
    bankSource: "file",
    loadError: "",
    matchRound: null,
    similarRound: null,
    buildRound: null,
    sentenceRound: null,
    lastSentenceId: "",
    gateDigits: "",
    gateMsg: "",
    parentWarn: []
  };

  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v == null || v === false) return;
        if (k === "class") el.className = String(v);
        else el.setAttribute(k, String(v));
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
      if (!raw) return null;
      return JSON.parse(raw);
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

  function safeColor(value, fallback) {
    return /^#[0-9a-fA-F]{6}$/.test(value || "") ? value : (fallback || "");
  }

  function clamp100(n) {
    var v = Number(n);
    if (!Number.isFinite(v)) return null;
    return Math.min(100, Math.max(0, Math.round(v)));
  }

  function shuffle(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }

  function weightedPick(list, weightFn) {
    if (!list.length) return null;
    var weights = list.map(function (item) {
      var w = Number(weightFn(item));
      return Number.isFinite(w) && w > 0 ? w : 0.05;
    });
    var total = 0;
    weights.forEach(function (w) { total += w; });
    var r = Math.random() * total;
    for (var i = 0; i < list.length; i++) {
      r -= weights[i];
      if (r <= 0) return list[i];
    }
    return list[list.length - 1];
  }

  function uid(prefix) {
    uidN += 1;
    return prefix + uidN;
  }

  function praise() {
    var s = PRAISE[praiseI % PRAISE.length];
    praiseI += 1;
    return s;
  }

  function nudgePhrase() {
    var s = NUDGE[nudgeI % NUDGE.length];
    nudgeI += 1;
    return s;
  }

  function splitTokens(str) {
    return String(str || "").split(/[,，、\n]+/).map(function (s) { return s.trim(); }).filter(Boolean);
  }

  function splitSimilar(str) {
    var s = String(str || "").trim();
    if (!s) return [];
    if (/[,，、\s]/.test(s)) return s.split(/[,，、\s]+/).filter(Boolean);
    return Array.from(s);
  }

  function sameBag(a, b) {
    return Array.from(a).slice().sort().join("") === Array.from(b).slice().sort().join("");
  }

  function defaultPos() {
    return {
      "誰": { color: "#E56B93" },
      "地點": { color: "#1F9A6A" },
      "動作": { color: "#F07A1A" },
      "物品": { color: "#3A78D4" },
      "數量": { color: "#7A5CC4" },
      "形容": { color: "#D4920A" }
    };
  }

  function normalizeRegion(r) {
    if (!r || typeof r !== "object") return null;
    var x = clamp100(r.x);
    var y = clamp100(r.y);
    var w = clamp100(r.w);
    var h = clamp100(r.h);
    if ([x, y, w, h].some(function (n) { return n == null; })) return null;
    if (w <= 0 || h <= 0) return null;
    return { x: x, y: y, w: w, h: h };
  }

  function normalizeBuild(b) {
    if (!b || !Array.isArray(b.parts)) return null;
    var parts = b.parts.filter(function (p) { return p && String(p.char || "").trim(); }).map(function (p) {
      return { char: String(p.char).trim(), radical: !!p.radical };
    });
    if (parts.length < 2) return null;
    var distractors = Array.isArray(b.distractors) ? b.distractors.map(String) : splitSimilar(b.distractors);
    return {
      layout: b.layout === "vertical" ? "vertical" : "horizontal",
      parts: parts,
      distractors: distractors
    };
  }

  function normalizeChar(c) {
    var kind = c && (c.kind === "extra" || c.kind === "distractor" || c.kind === "digit" || c.kind === "core") ? c.kind : "core";
    return {
      char: c && c.char ? String(c.char).trim() : "",
      lesson: Number(c && c.lesson) || 0,
      kind: kind,
      pinyin: c && c.pinyin ? String(c.pinyin) : "",
      zhuyin: c && c.zhuyin ? String(c.zhuyin) : "",
      radical: c && c.radical ? String(c.radical).trim() : "",
      radicalRegion: normalizeRegion(c && c.radicalRegion),
      meaning: c && c.meaning ? String(c.meaning) : "",
      picture: c && c.picture ? String(c.picture) : "",
      words: Array.isArray(c && c.words) ? c.words.map(String) : splitTokens(c && c.words),
      similar: Array.isArray(c && c.similar) ? c.similar.map(String) : splitSimilar(c && c.similar),
      build: normalizeBuild(c && c.build),
      parentNote: c && c.parentNote ? String(c.parentNote) : ""
    };
  }

  function normalizeSentence(s, index) {
    var cards = Array.isArray(s && s.cards) ? s.cards.map(function (card) {
      return {
        char: card && card.char ? String(card.char).trim() : "",
        pos: card && card.pos ? String(card.pos).trim() : "物品"
      };
    }).filter(function (card) { return card.char; }) : [];
    var primary = cards.map(function (card) { return card.char; }).join("");
    var accepts = Array.isArray(s && s.accepts) ? s.accepts.map(String) : splitTokens(s && s.accepts);
    accepts = accepts.filter(function (line) { return line && sameBag(line, primary); });
    if (primary && accepts.indexOf(primary) < 0) accepts.unshift(primary);
    return {
      id: s && s.id ? String(s.id) : ("s" + (index + 1)),
      hint: s && s.hint ? String(s.hint) : "",
      picture: s && s.picture ? String(s.picture) : "",
      note: s && s.note ? String(s.note) : "",
      cards: cards,
      accepts: accepts
    };
  }

  function normalizePos(meta) {
    var out = {};
    var src = meta && typeof meta === "object" ? meta : {};
    Object.keys(src).forEach(function (k) {
      if (!k) return;
      out[k] = { color: safeColor(src[k] && src[k].color, "#888888") };
    });
    if (!Object.keys(out).length) return defaultPos();
    return out;
  }

  function ensureRadicalColors(next) {
    var palette = ["#E25D4A", "#D4920A", "#7A5CC4", "#F07A1A", "#3A78D4", "#1F9A6A", "#C23B86", "#B07A2A", "#1AA0A0", "#5C6B7A"];
    var i = 0;
    next.characters.forEach(function (c) {
      if (!c.radical) return;
      if (!safeColor(next.radicalColors[c.radical], "")) {
        next.radicalColors[c.radical] = palette[i % palette.length];
        i += 1;
      }
    });
  }

  function normalizeBank(raw) {
    if (!raw || typeof raw !== "object") throw new Error("字庫是空的");
    if (!Array.isArray(raw.characters)) throw new Error("缺少 characters");
    var seen = {};
    var characters = raw.characters.map(normalizeChar).filter(function (c) {
      if (!c.char || seen[c.char]) return false;
      seen[c.char] = true;
      return true;
    });
    var sentences = (Array.isArray(raw.sentences) ? raw.sentences : []).map(normalizeSentence).filter(function (s) {
      return s.cards.length > 0;
    });
    var next = {
      version: 1,
      radicalColors: Object.assign({}, raw.radicalColors || {}),
      posMeta: normalizePos(raw.posMeta),
      characters: characters,
      sentences: sentences
    };
    ensureRadicalColors(next);
    return next;
  }

  function byLesson(a, b) {
    return (a.lesson || 0) - (b.lesson || 0) || a.char.localeCompare(b.char, "zh-Hant");
  }

  function learnable() {
    return bank.characters.filter(function (c) {
      return (c.kind === "core" || c.kind === "extra") && c.char;
    }).slice().sort(byLesson);
  }

  function digitEntries() {
    return bank.characters.filter(function (c) {
      return c.kind === "digit" && c.char;
    }).slice().sort(byLesson);
  }

  function showable() {
    return learnable().concat(digitEntries());
  }

  function findChar(ch) {
    return bank.characters.find(function (c) { return c.char === ch; }) || null;
  }

  function focusEntry() {
    var list = showable();
    if (!list.length) return null;
    var found = list.find(function (c) { return c.char === settings.focus; });
    if (!found) {
      found = list[0];
      settings.focus = found.char;
      saveStore(KEY_SETTINGS, settings);
    }
    return found;
  }

  function colorOf(radical) {
    if (!radical) return "#241c14";
    return safeColor(bank.radicalColors[radical], "#241c14");
  }

  function posColor(pos) {
    var meta = bank.posMeta[pos];
    return meta ? safeColor(meta.color, "#888888") : "#888888";
  }

  function hexAlpha(hex, alpha) {
    var n = parseInt(hex.slice(1), 16);
    var r = (n >> 16) & 255;
    var g = (n >> 8) & 255;
    var b = n & 255;
    return "rgba(" + r + "," + g + "," + b + "," + alpha + ")";
  }

  function pinyinLine(entry) {
    if (entry.pinyin && entry.zhuyin) return entry.pinyin + " · " + entry.zhuyin;
    return entry.pinyin || entry.zhuyin || "";
  }

  function charWeight(entry) {
    var s = progress.chars[entry.char] || { correct: 0, wrong: 0, lastAt: 0 };
    var w = 1;
    if (settings.emphasizeWeak) {
      w += (s.wrong || 0) * 2;
      if ((s.wrong || 0) > (s.correct || 0)) w += 2;
    }
    var focus = learnable().find(function (c) { return c.char === settings.focus; });
    if (focus && entry.lesson && focus.lesson && entry.lesson <= focus.lesson) w += 0.35;
    if (s.lastAt && Date.now() - s.lastAt < 20000) w *= 0.4;
    return w;
  }

  function sentenceWeight(sentence) {
    var pattern = (sentence.cards || []).map(function (c) { return c.pos; }).join("·");
    var w = 1;
    if (settings.emphasizeWeak) {
      Object.keys(progress.reversals).forEach(function (key) {
        if (key.indexOf(pattern + " →") === 0) w += Number(progress.reversals[key]) || 0;
      });
    }
    return w;
  }

  function markChar(ch, ok) {
    var s = progress.chars[ch] || { correct: 0, wrong: 0, lastAt: 0 };
    if (ok) s.correct += 1;
    else s.wrong += 1;
    s.lastAt = Date.now();
    progress.chars[ch] = s;
    if (ok) progress.stars += 1;
    saveStore(KEY_PROGRESS, progress);
  }

  function noteSentenceSuccess(chars) {
    var seen = {};
    chars.forEach(function (ch) {
      if (seen[ch]) return;
      seen[ch] = true;
      var s = progress.chars[ch] || { correct: 0, wrong: 0, lastAt: 0 };
      s.correct += 1;
      s.lastAt = Date.now();
      progress.chars[ch] = s;
    });
    progress.stars += 1;
    saveStore(KEY_PROGRESS, progress);
  }

  function recordReversal(sentence, placed) {
    var correct = sentence.cards.map(function (c) { return c.pos; }).join("·");
    var hers = placed.map(function (c) { return c.pos; }).join("·");
    var key = correct === hers ? (correct + " → 詞性沒變，但字的位置不對") : (correct + " → " + hers);
    progress.reversals[key] = (progress.reversals[key] || 0) + 1;
    saveStore(KEY_PROGRESS, progress);
  }

  function normLang(lang) {
    return String(lang || "").toLowerCase().replace(/_/g, "-");
  }

  function pickVoice(pref) {
    if (!window.speechSynthesis) return null;
    var voices = window.speechSynthesis.getVoices() || [];
    var best = null;
    var bestScore = 0;
    voices.forEach(function (v) {
      var lang = normLang(v.lang);
      var name = String(v.name || "").toLowerCase();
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
      if (v.localService) score += 1;
      if (score > bestScore) {
        bestScore = score;
        best = v;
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
      var u = new SpeechSynthesisUtterance(text);
      var voice = pickVoice(want);
      if (!voice && want === "zh-HK") voice = pickVoice("zh-CN");
      if (voice) {
        u.voice = voice;
        u.lang = voice.lang || want;
      } else {
        u.lang = want === "zh-HK" ? "zh-HK" : "zh-CN";
      }
      u.rate = 0.82;
      window.speechSynthesis.resume();
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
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
    try {
      if (window.speechSynthesis) window.speechSynthesis.resume();
    } catch (e2) {}
  }

  function tone(freq, t, dur, gain) {
    if (!audioCtx) return;
    var o = audioCtx.createOscillator();
    var g = audioCtx.createGain();
    o.type = "sine";
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(audioCtx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  function chimeOk() {
    if (!audioCtx) return;
    var t = audioCtx.currentTime;
    tone(523, t, 0.12, 0.05);
    tone(659, t + 0.1, 0.12, 0.05);
    tone(784, t + 0.2, 0.18, 0.04);
  }

  function chimeStep() {
    if (!audioCtx) return;
    tone(660, audioCtx.currentTime, 0.1, 0.035);
  }

  function chimeTry() {
    if (!audioCtx) return;
    tone(392, audioCtx.currentTime, 0.14, 0.03);
  }

  function glyphNode(entry, fontSize, colorOverride) {
    var color = colorOverride || colorOf(entry.radical);
    var box = h("div", { class: "glyph", "data-char": entry.char });
    box.style.fontSize = fontSize;
    box.setAttribute("role", "img");
    box.setAttribute("aria-label", entry.char);
    var inner = h("div", { class: "glyph-box" });
    var region = entry.radicalRegion;
    var stroke = h("span", { class: "layer stroke", "aria-hidden": "true" }, entry.char);
    var fill = h("span", { class: "layer fill", "aria-hidden": "true" }, entry.char);
    if (region) {
      var zone = h("span", { class: "zone", "aria-hidden": "true" });
      zone.style.left = region.x + "%";
      zone.style.top = region.y + "%";
      zone.style.width = region.w + "%";
      zone.style.height = region.h + "%";
      zone.style.background = hexAlpha(color, 0.18);
      var rad = h("span", { class: "layer radical", "aria-hidden": "true" }, entry.char);
      rad.style.color = color;
      var top = region.y;
      var right = Math.max(0, 100 - region.x - region.w);
      var bottom = Math.max(0, 100 - region.y - region.h);
      var left = region.x;
      rad.style.clipPath = "inset(" + top + "% " + right + "% " + bottom + "% " + left + "%)";
      inner.append(zone, stroke, fill, rad);
    } else {
      var glow = h("span", { class: "layer glow", "aria-hidden": "true" }, entry.char);
      glow.style.color = color;
      glow.style.webkitTextStroke = "0.07em " + color;
      inner.append(glow, stroke, fill);
    }
    box.append(inner);
    return box;
  }

  function plainGlyph(ch, fontSize) {
    var box = h("div", { class: "glyph plain", "data-char": ch });
    box.style.fontSize = fontSize;
    var inner = h("div", { class: "glyph-box" });
    inner.append(
      h("span", { class: "layer stroke", "aria-hidden": "true" }, ch),
      h("span", { class: "layer fill", "aria-hidden": "true" }, ch)
    );
    box.append(inner);
    return box;
  }

  function pieceColor(ch) {
    var direct = safeColor(bank.radicalColors[ch], "");
    if (direct) return direct;
    var entry = findChar(ch);
    if (entry && entry.radical) return colorOf(entry.radical);
    return "";
  }

  function messageLine(round) {
    if (!round || !round.msg) return h("div", { class: "msg" });
    var star = round.msgKind === "ok" ? "★ " : "";
    return h("div", { class: "msg " + (round.msgKind || "") }, star + round.msg);
  }

  function lessonCaption(entry) {
    if (entry.kind === "digit") return "阿拉伯數字";
    return "第 " + entry.lesson + " 課";
  }

  function filmButton(c, current) {
    var cls = "film-btn" + (c.char === current ? " on" : "");
    if (c.kind === "extra") cls += " extra";
    if (c.kind === "digit") cls += " digit";
    return h("button", { type: "button", class: cls, "data-act": "goto-char", "data-char": c.char }, c.char);
  }

  function gamebar(title) {
    return h("header", { class: "topbar" }, [
      h("button", { type: "button", class: "back", "data-act": "goto-home" }, "返回"),
      h("h1", { class: "game-title" }, title)
    ]);
  }

  function viewHome() {
    var entry = focusEntry();
    var screen = h("div", { class: "screen home", "data-view": "home" });
    var parentBtn = h("button", { type: "button", class: "parent-btn", "data-hold": "parent" }, ["家長", h("span", { class: "holdbar" })]);
    screen.append(h("header", { class: "topbar" }, [
      h("div", { class: "brand" }, [
        h("span", { class: "seal", "aria-hidden": "true" }, "菲"),
        h("div", null, [
          h("div", { class: "brand-name" }, "菲菲認字"),
          h("div", { class: "brand-sub" }, "認字 · 排句 · 朗讀")
        ])
      ]),
      parentBtn
    ]));
    if (state.loadError) screen.append(h("div", { class: "load-error" }, state.loadError));
    var main = h("div", { class: "home-main" });
    if (!entry) {
      main.append(h("p", { class: "hint" }, "字庫裡還沒有課文。請家長加字。"));
    } else {
      var hero = h("section", { class: "hero" });
      hero.style.setProperty("--hero", colorOf(entry.radical));
      var hit = h("button", { type: "button", class: "hero-hit", "data-act": "speak", "data-text": entry.char, "aria-label": entry.char });
      hit.append(glyphNode(entry, "clamp(132px, 26vw, 230px)"));
      hero.append(hit);
      hero.append(h("div", { class: "hero-cap" }, [
        h("div", { class: "kicker" }, "今日的字"),
        h("div", { class: "meaning" }, (entry.picture ? entry.picture + " " : "") + (entry.meaning || "")),
        settings.showPinyin ? h("div", { class: "py" }, pinyinLine(entry)) : null,
        h("div", { class: "tap-hint" }, "點一點，聽一聽")
      ]));
      hero.append(h("div", { class: "hero-nav" }, [
        h("button", { type: "button", class: "arrow", "data-act": "focus-prev", "aria-label": "上一個字" }, "‹"),
        h("div", { class: "lesson-label" }, lessonCaption(entry)),
        h("button", { type: "button", class: "arrow", "data-act": "focus-next", "aria-label": "下一個字" }, "›")
      ]));
      main.append(hero);
    }
    var grid = h("div", { class: "ggrid" });
    grid.append(
      gameButton("goto-card", "字", "#fff1e4", "#c23b3b", "看字卡", "大大的字"),
      gameButton("goto-match", "同", "#e7f0ff", "#3a78d4", "找一樣", "點相同的"),
      gameButton("goto-similar", "辨", "#f3e9ff", "#7a5cc4", "形近字", "看小地方"),
      gameButton("goto-build", "拼", "#e5f7ef", "#1f9a6a", "拼一拼", "拼部首"),
      gameButton("goto-sentence", "句", "#ffe8f1", "#c23b86", "排句子", "排好讀出來", true)
    );
    main.append(grid);
    screen.append(main);
    var note = h("div", { class: "voice-note", "data-voice-note": "1" }, voiceNoteText());
    screen.append(h("footer", { class: "foot" }, [
      voiceSwitch(),
      h("div", { class: "stars" }, "★ " + (progress.stars || 0))
    ]));
    screen.append(note);
    return screen;
  }

  function gameButton(act, ico, bg, ink, title, sub, wide) {
    var btn = h("button", { type: "button", class: "gbtn" + (wide ? " wide" : ""), "data-act": act });
    var icon = h("span", { class: "gico" }, ico);
    icon.style.background = bg;
    icon.style.color = ink;
    btn.append(icon, h("span", null, [h("span", { class: "gt" }, title), h("span", { class: "gs" }, sub)]));
    return btn;
  }

  function voiceSwitch() {
    var seg = h("div", { class: "seg", role: "group", "aria-label": "語音" });
    seg.append(voiceBtn("zh-CN", "普通話"), voiceBtn("zh-HK", "粵語"));
    return seg;
  }

  function voiceBtn(lang, label) {
    var b = h("button", { type: "button", class: "segbtn" + (settings.voice === lang ? " on" : ""), "data-act": "voice", "data-voice": lang }, label);
    b.setAttribute("aria-pressed", settings.voice === lang ? "true" : "false");
    return b;
  }

  function shiftFocus(dir) {
    var list = showable();
    if (!list.length) return;
    var i = list.findIndex(function (c) { return c.char === settings.focus; });
    if (i < 0) i = 0;
    i = (i + dir + list.length) % list.length;
    settings.focus = list[i].char;
    saveStore(KEY_SETTINGS, settings);
    render();
  }

  function viewCard() {
    var entry = focusEntry();
    var screen = h("div", { class: "screen", "data-view": "card" });
    screen.append(gamebar("看字卡"));
    if (!entry) {
      screen.append(h("p", { class: "hint" }, "字庫裡還沒有課文。"));
      return screen;
    }
    screen.dataset.char = entry.char;
    var body = h("div", { class: "card-body" });
    var stage = h("div", { class: "card-stage" });
    var hit = h("button", { type: "button", class: "hero-hit", "data-act": "speak", "data-text": entry.char, "aria-label": entry.char });
    hit.append(glyphNode(entry, "clamp(150px, 30vw, 280px)"));
    stage.append(hit);
    if (entry.kind === "extra") stage.append(h("div", { class: "badge" }, "加字"));
    if (entry.kind === "digit") stage.append(h("div", { class: "badge digit" }, "數字"));
    stage.append(h("div", { class: "tap-hint" }, "點一點，聽一聽"));
    var side = h("div", { class: "card-side" });
    side.append(h("div", { class: "meaning" }, (entry.picture ? entry.picture + " " : "") + (entry.meaning || "")));
    if (settings.showPinyin && pinyinLine(entry)) side.append(h("div", { class: "py" }, pinyinLine(entry)));
    side.append(radicalChip(entry));
    if (entry.build) side.append(partsRow(entry));
    if (entry.words && entry.words.length) {
      var words = h("div", { class: "words" });
      entry.words.forEach(function (w) {
        words.append(h("button", { type: "button", class: "word", "data-act": "speak", "data-text": w }, w));
      });
      side.append(words);
    }
    side.append(h("div", { class: "hero-nav" }, [
      h("button", { type: "button", class: "arrow", "data-act": "focus-prev", "aria-label": "上一個字" }, "‹"),
      h("div", { class: "lesson-label" }, lessonCaption(entry)),
      h("button", { type: "button", class: "arrow", "data-act": "focus-next", "aria-label": "下一個字" }, "›")
    ]));
    body.append(stage, side);
    screen.append(body);
    var film = h("div", { class: "film" });
    learnable().forEach(function (c) {
      film.append(filmButton(c, entry.char));
    });
    if (digitEntries().length) {
      film.append(h("span", { class: "film-gap" }, "數字"));
      digitEntries().forEach(function (c) {
        film.append(filmButton(c, entry.char));
      });
    }
    screen.append(film);
    return screen;
  }

  function radicalChip(entry) {
    var chip = h("div", { class: "chip" }, [h("i", { class: "swatch" }), "部首 " + (entry.radical || "—")]);
    chip.querySelector(".swatch").style.background = colorOf(entry.radical);
    return chip;
  }

  function partsRow(entry) {
    var row = h("div", { class: "parts" });
    entry.build.parts.forEach(function (p, i) {
      if (i) row.append(h("span", { class: "plus" }, "+"));
      var t = h("span", { class: "part" }, p.char);
      if (p.radical) t.style.color = colorOf(entry.radical);
      row.append(t);
    });
    row.append(h("span", { class: "plus" }, "="));
    row.append(h("span", { class: "part" }, entry.char));
    return row;
  }

  function prepareMatch(shouldSpeak) {
    var pool = learnable();
    if (!pool.length) {
      state.matchRound = null;
      return;
    }
    var target = weightedPick(pool, charWeight);
    var sims = {};
    (target.similar || []).forEach(function (ch) { sims[ch] = true; });
    var easy = pool.filter(function (c) { return c.char !== target.char && !sims[c.char]; });
    var rest = pool.filter(function (c) { return c.char !== target.char; });
    var use = easy.length >= 3 ? easy : rest;
    var choices = shuffle([target].concat(shuffle(use).slice(0, 3)));
    state.matchRound = { target: target, choices: choices, solved: false, msg: "", msgKind: "", nudgeChar: "", wrongCounted: false };
    if (shouldSpeak) speak("點一樣的。" + target.char);
  }

  function viewMatch() {
    if (!state.matchRound) prepareMatch(false);
    var round = state.matchRound;
    var screen = h("div", { class: "screen", "data-view": "match" });
    screen.append(gamebar("找一樣的字"));
    if (!round) {
      screen.append(h("p", { class: "hint" }, "字庫裡還沒有可以玩的字。"));
      return screen;
    }
    screen.dataset.target = round.target.char;
    screen.dataset.solved = round.solved ? "1" : "0";
    var body = h("div", { class: "play-body" });
    var model = h("div", { class: "model" });
    var hit = h("button", { type: "button", class: "hero-hit", "data-act": "speak", "data-text": round.target.char });
    hit.append(plainGlyph(round.target.char, "clamp(112px, 20vw, 200px)"));
    model.append(hit, h("div", { class: "tap-hint" }, "點一樣的"));
    var grid = h("div", { class: "match-grid" });
    round.choices.forEach(function (c) {
      var b = h("button", { type: "button", class: "choice", "data-act": "pick-match", "data-char": c.char });
      b.append(plainGlyph(c.char, "clamp(84px, 16vw, 140px)"));
      if (round.solved && c.char === round.target.char) b.classList.add("got");
      if (!round.solved && round.nudgeChar === c.char) b.classList.add("nudge");
      grid.append(b);
    });
    body.append(model, grid);
    screen.append(body, messageLine(round));
    screen.append(h("div", { class: "actions" }, [
      h("button", { type: "button", class: "ghost-btn", "data-act": "next-match" }, round.solved ? "下一題" : "換一題")
    ]));
    return screen;
  }

  function prepareSimilar(shouldSpeak) {
    var pool = learnable().filter(function (c) {
      return (c.similar || []).some(function (s) { return !!findChar(s); });
    });
    if (!pool.length) {
      state.similarRound = null;
      return;
    }
    var target = weightedPick(pool, charWeight);
    var sims = [];
    (target.similar || []).forEach(function (s) {
      var item = findChar(s);
      if (item && item.char !== target.char && sims.indexOf(item) < 0) sims.push(item);
    });
    var choices = shuffle([target].concat(sims.slice(0, 2)));
    state.similarRound = { target: target, choices: choices, solved: false, msg: "", msgKind: "", nudgeChar: "", wrongCounted: false };
    if (shouldSpeak) speak("哪一個是" + target.char);
  }

  function viewSimilar() {
    if (!state.similarRound) prepareSimilar(false);
    var round = state.similarRound;
    var screen = h("div", { class: "screen", "data-view": "similar" });
    screen.append(gamebar("形近字"));
    if (!round) {
      screen.append(h("p", { class: "hint" }, "請在字庫的「形近字」填上容易看錯的字，例如日和目。"));
      return screen;
    }
    screen.dataset.target = round.target.char;
    screen.dataset.solved = round.solved ? "1" : "0";
    var body = h("div", { class: "play-body" });
    var model = h("div", { class: "model" });
    var hit = h("button", { type: "button", class: "hero-hit", "data-act": "speak", "data-text": round.target.char });
    hit.append(plainGlyph(round.target.char, "clamp(96px, 16vw, 160px)"));
    model.append(hit);
    model.append(h("div", { class: "meaning" }, (round.target.picture ? round.target.picture + " " : "") + (round.target.meaning || "")));
    model.append(h("div", { class: "tap-hint" }, "看小地方"));
    var grid = h("div", { class: "choice-grid " + (round.choices.length >= 3 ? "cols-3" : "cols-2") });
    round.choices.forEach(function (c) {
      var b = h("button", { type: "button", class: "choice", "data-act": "pick-similar", "data-char": c.char });
      b.append(plainGlyph(c.char, "clamp(88px, 18vw, 150px)"));
      if (round.solved && c.char === round.target.char) b.classList.add("got");
      if (!round.solved && round.nudgeChar === c.char) b.classList.add("nudge");
      grid.append(b);
    });
    body.append(model, grid);
    screen.append(body, messageLine(round));
    screen.append(h("div", { class: "actions" }, [
      h("button", { type: "button", class: "ghost-btn", "data-act": "next-similar" }, round.solved ? "下一題" : "換一題")
    ]));
    return screen;
  }

  function buildables() {
    return learnable().filter(function (c) { return c.build && c.build.parts.length >= 2; });
  }

  function prepareBuild(shouldSpeak) {
    var pool = buildables();
    if (!pool.length) {
      state.buildRound = null;
      return;
    }
    var target = weightedPick(pool, charWeight);
    var parts = target.build.parts;
    var distractors = (target.build.distractors || []).slice(0, 2);
    if (distractors.length < 2) {
      buildables().forEach(function (c) {
        c.build.parts.forEach(function (p) {
          if (distractors.length >= 2) return;
          var used = parts.some(function (x) { return x.char === p.char; }) || distractors.indexOf(p.char) >= 0;
          if (!used) distractors.push(p.char);
        });
      });
    }
    var tiles = parts.map(function (p) {
      return { char: p.char, radical: !!p.radical };
    }).concat(distractors.map(function (ch) {
      return { char: ch, radical: false };
    }));
    tiles = shuffle(tiles).map(function (t) {
      t.uid = uid("p");
      return t;
    });
    state.buildRound = {
      target: target,
      tiles: tiles,
      slots: parts.map(function () { return null; }),
      solved: false,
      msg: "",
      msgKind: "",
      wrongCounted: false
    };
    if (shouldSpeak) speak("拼一拼。" + target.char);
  }

  function viewBuild() {
    if (!state.buildRound) prepareBuild(false);
    var round = state.buildRound;
    var screen = h("div", { class: "screen", "data-view": "build" });
    screen.append(gamebar("拼一拼"));
    if (!round) {
      screen.append(h("p", { class: "hint" }, "字庫裡還沒有可以拼的字。"));
      return screen;
    }
    var target = round.target;
    screen.dataset.target = target.char;
    screen.dataset.solved = round.solved ? "1" : "0";
    var stage = h("div", { class: "build-stage" });
    if (round.solved) {
      var done = h("button", { type: "button", class: "hero-hit", "data-act": "speak", "data-text": target.char });
      done.append(glyphNode(target, "clamp(120px, 24vw, 210px)"));
      stage.append(done);
    } else {
      stage.append(h("div", { class: "faint", "aria-hidden": "true" }, target.char));
      stage.append(h("div", { class: "tap-hint" }, "拖進框裡"));
      var slots = h("div", { class: "slots " + (target.build.layout === "vertical" ? "vertical" : "horizontal") });
      target.build.parts.forEach(function (part, i) {
        if (i > 0) slots.append(h("div", { class: "join" }, "+"));
        var slot = h("div", { class: "slot build-slot" + (round.slots[i] ? " filled" : ""), "data-drop": "build", "data-index": String(i) });
        if (round.slots[i]) {
          var piece = round.tiles.find(function (t) { return t.uid === round.slots[i]; });
          slot.append(pieceEl(piece, "slot", i));
        }
        slots.append(slot);
      });
      stage.append(slots);
    }
    var tray = h("div", { class: "tray", "data-drop": "tray" });
    if (!round.solved) {
      round.tiles.forEach(function (piece) {
        if (round.slots.indexOf(piece.uid) >= 0) return;
        tray.append(pieceEl(piece, "tray", -1));
      });
    }
    var wrap = h("div", { class: "build-wrap" });
    wrap.append(stage, tray);
    screen.append(wrap, messageLine(round));
    var actions = h("div", { class: "actions" });
    if (!round.solved) actions.append(h("button", { type: "button", class: "ghost-btn", "data-act": "reset-build" }, "重來"));
    actions.append(h("button", { type: "button", class: "ghost-btn", "data-act": "next-build" }, round.solved ? "下一題" : "換一題"));
    screen.append(actions);
    return screen;
  }

  function pieceEl(piece, from, index) {
    var el = h("div", {
      class: "piece",
      "data-drag": "build",
      "data-from": from,
      "data-uid": piece.uid,
      "data-text": piece.char,
      "data-char": piece.char
    });
    if (from === "slot") el.setAttribute("data-index", String(index));
    var color = pieceColor(piece.char);
    var span = h("span", { class: "tile-char" }, piece.char);
    if (color) span.style.color = color;
    el.style.border = color ? ("6px solid " + color) : "3px solid #f0e6da";
    el.append(span);
    return el;
  }

  function prepareSentence(shouldSpeak) {
    var list = bank.sentences.filter(function (s) { return s.cards && s.cards.length >= 2; });
    if (!list.length) {
      state.sentenceRound = null;
      return;
    }
    var pool = list;
    if (state.lastSentenceId && list.length > 1) {
      var filtered = list.filter(function (s) { return s.id !== state.lastSentenceId; });
      if (filtered.length) pool = filtered;
    }
    var sentence = weightedPick(pool, sentenceWeight);
    state.lastSentenceId = sentence.id;
    var cards = sentence.cards.map(function (c) {
      return { uid: uid("c"), char: c.char, pos: c.pos };
    });
    state.sentenceRound = {
      sentence: sentence,
      cards: cards,
      tray: shuffle(cards.map(function (c) { return c.uid; })),
      slots: cards.map(function () { return null; }),
      solved: false,
      msg: "",
      msgKind: ""
    };
    if (shouldSpeak && settings.sentenceMode !== "practice") speak("請排好");
  }

  function acceptedSet(sentence) {
    var primary = sentence.cards.map(function (c) { return c.char; }).join("");
    return new Set([primary].concat(sentence.accepts || []));
  }

  function viewSentence() {
    if (!state.sentenceRound) prepareSentence(false);
    var round = state.sentenceRound;
    var interview = settings.sentenceMode === "interview";
    var screen = h("div", { class: "screen", "data-view": "sentence", "data-mode": settings.sentenceMode });
    var bar = gamebar("排句子");
    var seg = h("div", { class: "seg", role: "group", "aria-label": "模式" });
    seg.append(modeBtn("practice", "練習"), modeBtn("interview", "面試"));
    bar.append(seg);
    screen.append(bar);
    if (!round) {
      screen.append(h("p", { class: "hint" }, "字庫裡還沒有句子。"));
      return screen;
    }
    screen.dataset.sentenceId = round.sentence.id;
    screen.dataset.solved = round.solved ? "1" : "0";
    if (!interview) {
      var legend = h("div", { class: "legend" });
      Object.keys(bank.posMeta).forEach(function (name) {
        var item = h("span", null, [h("i"), name]);
        item.querySelector("i").style.background = posColor(name);
        legend.append(item);
      });
      screen.append(legend);
      if (!round.solved && round.sentence.picture) {
        screen.append(h("p", { class: "cue", "data-cue": "1" }, round.sentence.picture));
      }
    }
    var slots = h("div", { class: "slots" });
    round.slots.forEach(function (id, i) {
      var slot = h("div", { class: "slot" + (interview ? " plain" : "") + (id ? " filled" : ""), "data-drop": "slot", "data-index": String(i) });
      if (!id && !interview) slot.append(h("span", { class: "slot-num" }, String(i + 1)));
      if (id) {
        var card = round.cards.find(function (c) { return c.uid === id; });
        slot.append(sentenceTile(card, "slot", i, interview));
      }
      slots.append(slot);
    });
    var tray = h("div", { class: "tray", "data-drop": "tray" });
    if (!round.solved) {
      round.tray.forEach(function (id) {
        var card = round.cards.find(function (c) { return c.uid === id; });
        if (card) tray.append(sentenceTile(card, "tray", -1, interview));
      });
    }
    screen.append(slots, tray);
    if (round.solved) {
      screen.append(h("div", { class: "readout" }, "大聲讀出來！"));
      screen.append(h("div", { class: "center" }, h("button", { type: "button", class: "listen", "data-act": "hear-sentence" }, "🔊 聽一聽")));
    } else if (round.msg) {
      screen.append(messageLine(round));
    } else {
      screen.append(h("div", { class: "msg" }));
    }
    var actions = h("div", { class: "actions" });
    if (!interview && !round.solved) {
      actions.append(h("button", { type: "button", class: "listen secondary", "data-act": "hear-sentence" }, "🔊 聽句子"));
    }
    if (!round.solved) actions.append(h("button", { type: "button", class: "ghost-btn", "data-act": "reset-sentence" }, "重來"));
    actions.append(h("button", { type: "button", class: "ghost-btn", "data-act": "next-sentence" }, round.solved ? "下一句" : "換一句"));
    screen.append(actions);
    return screen;
  }

  function modeBtn(mode, label) {
    var b = h("button", { type: "button", class: "segbtn" + (settings.sentenceMode === mode ? " on" : ""), "data-act": "mode", "data-mode": mode }, label);
    b.setAttribute("aria-pressed", settings.sentenceMode === mode ? "true" : "false");
    return b;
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
        var card = round.cards.find(function (c) { return c.uid === id; });
        return card ? card.char : "";
      }).join("");
    }
    return round.sentence.cards.map(function (c) { return c.char; }).join("");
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
    "123456789".split("").forEach(function (d) {
      pad.append(h("button", { type: "button", "data-act": "gate-digit", "data-digit": d }, d));
    });
    pad.append(h("button", { type: "button", "data-act": "gate-back" }, "刪除"));
    pad.append(h("button", { type: "button", "data-act": "gate-digit", "data-digit": "0" }, "0"));
    pad.append(h("button", { type: "button", "data-act": "goto-home" }, "返回"));
    gate.append(pad);
    screen.append(h("div", { class: "gate-wrap" }, gate));
    return screen;
  }

  function tune(el) {
    el.autocomplete = "off";
    el.autocapitalize = "off";
    el.spellcheck = false;
    el.setAttribute("autocorrect", "off");
  }

  function field(label, control) {
    return h("label", { class: "field" }, [h("span", null, label), control]);
  }

  function textInput(name, value) {
    var input = h("input", { type: "text", name: name, value: value || "" });
    tune(input);
    return input;
  }

  function viewParent() {
    var warns = state.parentWarn || [];
    state.parentWarn = [];
    var screen = h("div", { class: "screen", "data-view": "parent" });
    screen.append(h("header", { class: "topbar" }, [
      h("button", { type: "button", class: "back", "data-act": "goto-home" }, "返回"),
      h("h1", { class: "game-title" }, "家長")
    ]));
    if (warns.length) screen.append(warnBox(warns));
    screen.append(h("p", { class: "src-note" }, state.bankSource === "device"
      ? "現在用的是這部 iPad 裡儲存的字庫。"
      : "現在用的是 data.js 內建字庫。在這裡儲存之後，會改用這部 iPad 裡的字庫。"));
    screen.append(h("p", { class: "parent-help" }, "改完按下面的「儲存到這部 iPad」。也可以匯出檔案，換一部 iPad 再匯入。學習紀錄只留在這部機器。"));
    screen.append(progressBlock());
    screen.append(settingsBlock());
    screen.append(h("div", { class: "save-note", "data-save-note": "1" }));
    screen.append(radicalBlock());
    screen.append(posBlock());
    screen.append(h("div", { class: "parent-block" }, [
      h("h2", null, "課文和加字"),
      h("div", { id: "lesson-list" })
    ]));
    var lessonList = screen.querySelector("#lesson-list");
    learnable().forEach(function (c) { lessonList.append(charDetails(findChar(c.char))); });
    screen.append(h("button", { type: "button", class: "add-btn", "data-act": "add-char" }, "新增一個字"));
    screen.append(h("div", { class: "parent-block" }, [
      h("h2", null, "阿拉伯數字（可選）"),
      h("p", { class: "parent-help" }, "第一批寫的是「1、2、3、4、5」。課文用的是「一、二、三、四、五」。如果家裡或面試也要認阿拉伯數字，就留著這一組；不需要可以刪。字卡上會標「數字」。"),
      h("div", { id: "digit-list" })
    ]));
    var digitList = screen.querySelector("#digit-list");
    digitEntries().forEach(function (c) { digitList.append(charDetails(findChar(c.char))); });
    screen.append(h("button", { type: "button", class: "add-btn secondary", "data-act": "add-digit" }, "新增一個數字"));
    screen.append(h("div", { class: "parent-block" }, [
      h("h2", null, "形近干擾字"),
      h("p", { class: "parent-help" }, "這些字只用來比一比，例如日和目。不會出現在字卡。"),
      h("div", { id: "distractor-list" })
    ]));
    var distList = screen.querySelector("#distractor-list");
    bank.characters.filter(function (c) { return c.kind === "distractor"; }).forEach(function (c) {
      distList.append(charDetails(c));
    });
    screen.append(h("button", { type: "button", class: "add-btn secondary", "data-act": "add-distractor" }, "新增干擾字"));
    screen.append(h("div", { class: "parent-block" }, [
      h("h2", null, "句子"),
      h("p", { class: "parent-help" }, "一句 3 到 5 個字。字卡由左到右是一種正確排法。其他正確排法一行寫一個。練習模式只給她看圖示，句子說明留在這裡，她看不到。她可以按「聽句子」聽整句。"),
      h("div", { id: "sentence-list" })
    ]));
    var sentenceList = screen.querySelector("#sentence-list");
    bank.sentences.forEach(function (s) { sentenceList.append(sentenceDetails(s)); });
    screen.append(h("button", { type: "button", class: "add-btn", "data-act": "add-sentence" }, "新增一句"));
    var bar = h("div", { class: "savebar" });
    bar.append(
      h("button", { type: "button", class: "primary", "data-act": "save-parent" }, "儲存到這部 iPad"),
      h("button", { type: "button", class: "secondary", "data-act": "export-json" }, "匯出 JSON"),
      h("button", { type: "button", class: "secondary", "data-act": "export-js" }, "匯出 data.js"),
      h("button", { type: "button", class: "secondary", "data-act": "copy-bank" }, "複製字庫"),
      h("button", { type: "button", class: "secondary", "data-act": "import-pick" }, "匯入字庫"),
      h("button", { type: "button", class: "secondary", "data-act": "revert-bank" }, "還原內建字庫"),
      h("button", { type: "button", class: "secondary", "data-act": "clear-progress" }, "清除學習紀錄")
    );
    var file = h("input", { type: "file", id: "import-file", accept: ".json,.js,application/json,text/javascript,text/plain" });
    file.hidden = true;
    bar.append(file);
    screen.append(bar);
    return screen;
  }

  function warnBox(list) {
    return h("div", { class: "warn", "data-warn": "1" }, list.join(" "));
  }

  function progressBlock() {
    var block = h("div", { class: "parent-block" }, [h("h2", null, "學習紀錄"), h("p", { class: "parent-help" }, "星星 " + (progress.stars || 0) + "。答錯的字，遊戲會更常出現。")]);
    var weak = learnable().filter(function (c) {
      var s = progress.chars[c.char];
      return s && s.wrong > 0 && s.wrong >= s.correct;
    });
    block.append(h("div", { class: "weak" }, weak.length ? ("建議多練習：" + weak.map(function (c) { return c.char; }).join("、")) : "目前沒有特別易錯的字。"));
    learnable().forEach(function (c) {
      var s = progress.chars[c.char] || { correct: 0, wrong: 0 };
      var total = s.correct + s.wrong;
      block.append(h("div", { class: "stat" }, [
        h("span", { class: "stat-char" }, c.char),
        h("span", { class: "stat-num" }, total ? ("認得 " + s.correct + " · 再試 " + s.wrong) : "還沒練過")
      ]));
    });
    var keys = Object.keys(progress.reversals).sort(function (a, b) {
      return (progress.reversals[b] || 0) - (progress.reversals[a] || 0);
    }).slice(0, 6);
    block.append(h("h2", null, "句子順序"));
    if (!keys.length) block.append(h("p", { class: "parent-help" }, "她還沒有排錯過句子。"));
    keys.forEach(function (key) {
      block.append(h("div", { class: "rev" }, "正確和她排的：" + key + "（" + progress.reversals[key] + " 次）"));
    });
    return block;
  }

  function settingsBlock() {
    var block = h("div", { class: "parent-block" }, [h("h2", null, "設定")]);
    var weak = h("input", { type: "checkbox", id: "set-weak" });
    weak.checked = !!settings.emphasizeWeak;
    var py = h("input", { type: "checkbox", id: "set-pinyin" });
    py.checked = !!settings.showPinyin;
    block.append(
      h("label", { class: "check" }, [weak, "多練習易錯字"]),
      h("label", { class: "check" }, [py, "顯示拼音和注音"]),
      h("p", { class: "parent-help" }, "語音"),
      voiceSwitch(),
      h("div", { class: "voice-note", "data-voice-note": "1" }, voiceNoteText())
    );
    return block;
  }

  function radicalBlock() {
    var block = h("div", { class: "parent-block" }, [
      h("h2", null, "部首顏色"),
      h("p", { class: "parent-help" }, "同一個部首請永遠用同一個顏色。改了某個字的顏色，也會改到這個部首的其他字。")
    ]);
    var keys = {};
    Object.keys(bank.radicalColors).forEach(function (k) { keys[k] = true; });
    bank.characters.forEach(function (c) { if (c.radical) keys[c.radical] = true; });
    Object.keys(keys).forEach(function (k) {
      var row = h("div", { class: "radical-row" });
      row.append(h("span", { class: "part" }, k));
      var input = h("input", { type: "color", value: safeColor(bank.radicalColors[k], "#888888"), "data-radical-color": k });
      row.append(input);
      block.append(row);
    });
    return block;
  }

  function posBlock() {
    var block = h("div", { class: "parent-block" }, [
      h("h2", null, "詞性顏色"),
      h("p", { class: "parent-help" }, "練習排句子時，字卡的框用這些顏色。新增詞性後請先儲存，句子裡才選得到。"),
      h("div", { id: "pos-list" })
    ]);
    var list = block.querySelector("#pos-list");
    Object.keys(bank.posMeta).forEach(function (name) {
      list.append(posRow(name, bank.posMeta[name].color));
    });
    block.append(h("button", { type: "button", class: "mini", "data-act": "add-pos" }, "新增詞性"));
    return block;
  }

  function posRow(name, color) {
    var row = h("div", { class: "pos-row", "data-pos-row": "1" });
    var nameInput = textInput("posname", name);
    var colorInput = h("input", { type: "color", name: "poscolor", value: safeColor(color, "#888888") });
    row.append(nameInput, colorInput, h("button", { type: "button", class: "mini", "data-act": "delete-pos" }, "刪除"));
    return row;
  }

  function charDetails(c) {
    var kindLabel = c.kind === "distractor" ? "干擾" : c.kind === "extra" ? "加字" : c.kind === "digit" ? "數字" : "課文";
    var summary = (c.char || "新的字") + " · " + kindLabel;
    if (c.kind !== "distractor") summary += " · 第 " + (c.lesson || "?") + " 課";
    var details = h("details", { class: "editor-card", "data-char-wrap": "1" });
    if (!c.char) details.open = true;
    details.append(h("summary", null, summary));
    details.append(charForm(c));
    return details;
  }

  function charForm(c) {
    var form = h("form", { "data-char-form": "1" });
    form.addEventListener("submit", function (e) { e.preventDefault(); });
    var region = c.radicalRegion;
    form.append(h("div", { class: "mini-preview" }));
    form.append(h("div", { class: "grid-2" }, [
      field("字", textInput("char", c.char)),
      field("種類", kindSelect(c.kind))
    ]));
    form.append(h("div", { class: "grid-2" }, [
      field("課次", numInput("lesson", c.lesson)),
      field("部首", textInput("radical", c.radical))
    ]));
    form.append(h("div", { class: "grid-2" }, [
      field("拼音（可留空）", textInput("pinyin", c.pinyin)),
      field("注音（可留空）", textInput("zhuyin", c.zhuyin))
    ]));
    form.append(field("部首顏色", colorInput("radicalColor", colorOf(c.radical || "日"))));
    var whole = checkInput("whole", !region);
    form.append(h("label", { class: "check" }, [whole, "這個字本身就是部首"]));
    form.append(h("p", { class: "parent-help" }, "勾選時，筆畫保持黑色，部首顏色貼在筆畫旁邊。取消勾選時，只有下面那一塊的筆畫用部首顏色。"));
    form.append(h("div", { class: "grid-4" }, [
      field("左 %", numInput("rx", region ? region.x : 0)),
      field("上 %", numInput("ry", region ? region.y : 0)),
      field("寬 %", numInput("rw", region ? region.w : 40)),
      field("高 %", numInput("rh", region ? region.h : 90))
    ]));
    form.append(h("div", { class: "grid-2" }, [
      field("意思", textInput("meaning", c.meaning)),
      field("圖示", textInput("picture", c.picture))
    ]));
    form.append(field("例詞（用頓號或逗號分開）", textInput("words", (c.words || []).join("、"))));
    form.append(field("形近字（例如 目、曰）", textInput("similar", (c.similar || []).join("、"))));
    form.append(field("家長備註（小朋友看不到）", textInput("parentNote", c.parentNote)));
    var build = c.build;
    form.append(h("label", { class: "check" }, [checkInput("canBuild", !!build), "可以玩拼一拼"]));
    form.append(field("拼法", layoutSelect(build && build.layout === "vertical" ? "vertical" : "horizontal")));
    for (var i = 0; i < 3; i++) {
      var part = build && build.parts[i] ? build.parts[i] : { char: "", radical: false };
      var row = h("div", { class: "card-row" });
      row.append(field("部件 " + (i + 1), textInput("part" + i, part.char)));
      row.append(h("label", { class: "check" }, [checkInput("rad" + i, !!part.radical), "是部首"]));
      form.append(row);
    }
    form.append(field("干擾部件（拼字時多出來的字）", textInput("distractors", build ? (build.distractors || []).join("、") : "")));
    form.append(h("div", { class: "row-actions" }, [
      h("button", { type: "button", class: "mini", "data-act": "move-char", "data-dir": "up" }, "上移"),
      h("button", { type: "button", class: "mini", "data-act": "move-char", "data-dir": "down" }, "下移"),
      h("button", { type: "button", class: "mini", "data-act": "delete-char" }, "刪除")
    ]));
    updatePreview(form);
    return form;
  }

  function kindSelect(value) {
    var sel = h("select", { name: "kind" });
    [["core", "課文"], ["extra", "造句加字"], ["digit", "阿拉伯數字"], ["distractor", "形近干擾"]].forEach(function (op) {
      var o = h("option", { value: op[0] }, op[1]);
      if (op[0] === value) o.selected = true;
      sel.append(o);
    });
    return sel;
  }

  function layoutSelect(value) {
    var sel = h("select", { name: "layout" });
    [["horizontal", "左右"], ["vertical", "上下"]].forEach(function (op) {
      var o = h("option", { value: op[0] }, op[1]);
      if (op[0] === value) o.selected = true;
      sel.append(o);
    });
    return sel;
  }

  function numInput(name, value) {
    var input = h("input", { type: "number", name: name, min: "0", max: "100", step: "1", value: value == null ? "0" : String(value) });
    return input;
  }

  function colorInput(name, value) {
    return h("input", { type: "color", name: name, value: safeColor(value, "#888888") });
  }

  function checkInput(name, checked) {
    var input = h("input", { type: "checkbox", name: name });
    input.checked = !!checked;
    return input;
  }

  function sentenceDetails(s) {
    var text = (s.cards || []).map(function (c) { return c.char; }).join("");
    var details = h("details", { class: "editor-card", "data-sentence-wrap": "1" });
    if (!text) details.open = true;
    details.append(h("summary", null, text || "新的句子"));
    details.append(sentenceForm(s));
    return details;
  }

  function sentenceForm(s) {
    var form = h("form", { "data-sentence-form": "1", "data-sid": s.id || "" });
    form.addEventListener("submit", function (e) { e.preventDefault(); });
    form.append(field("句子說明（只給家長看，小朋友看不到這行字）", textInput("hint", s.hint)));
    form.append(h("div", { class: "grid-2" }, [
      field("圖示（練習模式只顯示這個圖）", textInput("picture", s.picture)),
      field("家長備註", textInput("note", s.note))
    ]));
    var rows = h("div", { class: "card-rows" });
    (s.cards && s.cards.length ? s.cards : [{ char: "", pos: "物品" }]).forEach(function (card) {
      rows.append(cardRow(card.char, card.pos));
    });
    form.append(rows);
    form.append(h("button", { type: "button", class: "mini", "data-act": "add-card-row" }, "加一張字卡"));
    var accepts = (s.accepts || []).join("\n");
    var area = h("textarea", { name: "accepts", rows: "3" }, accepts);
    tune(area);
    form.append(field("正確排法（一行一個，要和字卡是同一組字）", area));
    form.append(h("div", { class: "row-actions" }, [
      h("button", { type: "button", class: "mini", "data-act": "move-sentence", "data-dir": "up" }, "上移"),
      h("button", { type: "button", class: "mini", "data-act": "move-sentence", "data-dir": "down" }, "下移"),
      h("button", { type: "button", class: "mini", "data-act": "delete-sentence" }, "刪除")
    ]));
    return form;
  }

  function cardRow(ch, pos) {
    var row = h("div", { class: "card-row", "data-card-row": "1" });
    var input = textInput("cchar", ch);
    var sel = h("select", { name: "cpos" });
    var names = Object.keys(bank.posMeta);
    if (pos && names.indexOf(pos) < 0) names.push(pos);
    names.forEach(function (name) {
      var o = h("option", { value: name }, name);
      if (name === pos) o.selected = true;
      sel.append(o);
    });
    row.append(input, sel, h("button", { type: "button", class: "mini", "data-act": "remove-card-row" }, "刪"));
    return row;
  }

  function fieldVal(form, name) {
    var el = form.elements[name];
    if (!el) return "";
    if (el.type === "checkbox") return el.checked;
    return el.value;
  }

  function readCharForm(form, warnings) {
    var ch = String(fieldVal(form, "char") || "").trim();
    var any = ["pinyin", "zhuyin", "radical", "meaning", "words", "similar", "parentNote"].some(function (n) {
      return String(fieldVal(form, n) || "").trim();
    });
    if (!ch) {
      if (any) warnings.push("有一個字沒有填寫「字」，這筆先沒有存。");
      return null;
    }
    if (Array.from(ch).length !== 1) warnings.push("「" + ch + "」不是單一個字，遊戲可能顯示異常。");
    var radical = String(fieldVal(form, "radical") || "").trim();
    var whole = !!fieldVal(form, "whole");
    var radicalRegion = null;
    if (!whole) {
      radicalRegion = normalizeRegion({
        x: fieldVal(form, "rx"),
        y: fieldVal(form, "ry"),
        w: fieldVal(form, "rw"),
        h: fieldVal(form, "rh")
      });
    }
    var build = null;
    if (fieldVal(form, "canBuild")) {
      var parts = [];
      for (var i = 0; i < 3; i++) {
        var partChar = String(fieldVal(form, "part" + i) || "").trim();
        if (!partChar) continue;
        parts.push({ char: partChar, radical: !!fieldVal(form, "rad" + i) });
      }
      if (parts.length >= 2) {
        build = {
          layout: fieldVal(form, "layout") === "vertical" ? "vertical" : "horizontal",
          parts: parts,
          distractors: splitSimilar(fieldVal(form, "distractors"))
        };
      } else {
        warnings.push("「" + ch + "」的拼字部件不足兩個，先不當拼字題。");
      }
    }
    return {
      char: ch,
      lesson: Number(fieldVal(form, "lesson")) || 0,
      kind: fieldVal(form, "kind") || "core",
      pinyin: String(fieldVal(form, "pinyin") || "").trim(),
      zhuyin: String(fieldVal(form, "zhuyin") || "").trim(),
      radical: radical,
      radicalRegion: radicalRegion,
      meaning: String(fieldVal(form, "meaning") || "").trim(),
      picture: String(fieldVal(form, "picture") || "").trim(),
      words: splitTokens(fieldVal(form, "words")),
      similar: splitSimilar(fieldVal(form, "similar")),
      build: build,
      parentNote: String(fieldVal(form, "parentNote") || "").trim(),
      _color: safeColor(fieldVal(form, "radicalColor"), "")
    };
  }

  function readSentenceForm(form, warnings) {
    var cards = [];
    form.querySelectorAll("[data-card-row]").forEach(function (row) {
      var ch = String(row.querySelector("[name=cchar]").value || "").trim();
      var pos = row.querySelector("[name=cpos]").value || "物品";
      if (!ch) return;
      if (Array.from(ch).length > 1) {
        warnings.push("字卡「" + ch + "」只取第一個字。");
        ch = Array.from(ch)[0];
      }
      cards.push({ char: ch, pos: pos });
    });
    if (!cards.length) return null;
    var primary = cards.map(function (c) { return c.char; }).join("");
    if (cards.length < 3 || cards.length > 5) warnings.push("句子「" + primary + "」最好是 3 到 5 個字。");
    var lines = String(form.elements.accepts.value || "").split(/\n+/).map(function (s) { return s.trim(); }).filter(Boolean);
    var accepts = [];
    lines.forEach(function (line) {
      if (sameBag(line, primary)) accepts.push(line);
      else warnings.push("「" + line + "」跟字卡不是同一組字，不能當成另一種正確排法。");
    });
    if (accepts.indexOf(primary) < 0) accepts.unshift(primary);
    cards.forEach(function (card) {
      if (!formUsesPos(card.pos)) warnings.push("詞性「" + card.pos + "」沒有顏色，會用灰色。");
    });
    return {
      id: form.dataset.sid || ("s" + Date.now().toString(36)),
      hint: String(form.elements.hint.value || "").trim(),
      picture: String(form.elements.picture.value || "").trim(),
      note: String(form.elements.note.value || "").trim(),
      cards: cards,
      accepts: accepts
    };
  }

  function formUsesPos(pos) {
    var found = false;
    document.querySelectorAll("[data-pos-row] [name=posname]").forEach(function (input) {
      if (input.value.trim() === pos) found = true;
    });
    return found;
  }

  function scrapeEditor() {
    var warnings = [];
    var characters = [];
    var seen = {};
    function take(form) {
      var c = readCharForm(form, warnings);
      if (!c) return;
      if (seen[c.char]) {
        warnings.push("「" + c.char + "」重複了，只保留前面那個。");
        return;
      }
      seen[c.char] = true;
      characters.push(c);
    }
    document.querySelectorAll("#lesson-list [data-char-form]").forEach(take);
    document.querySelectorAll("#digit-list [data-char-form]").forEach(take);
    document.querySelectorAll("#distractor-list [data-char-form]").forEach(take);
    if (!characters.length) return { bank: null, errors: ["至少要有一個字。"], warnings: warnings };
    var radicalColors = {};
    document.querySelectorAll("[data-radical-color]").forEach(function (input) {
      var key = input.getAttribute("data-radical-color");
      var col = safeColor(input.value, "");
      if (key && col) radicalColors[key] = col;
    });
    characters.forEach(function (c) {
      if (c.radical && c._color) {
        if (radicalColors[c.radical] && radicalColors[c.radical] !== c._color) {
          warnings.push("部首「" + c.radical + "」有多於一個顏色，已用後面的顏色。同一部首會保持同一顏色。");
        }
        radicalColors[c.radical] = c._color;
      }
      delete c._color;
    });
    var posMeta = {};
    document.querySelectorAll("[data-pos-row]").forEach(function (row) {
      var name = row.querySelector("[name=posname]").value.trim();
      var color = safeColor(row.querySelector("[name=poscolor]").value, "#888888");
      if (name) posMeta[name] = { color: color };
    });
    if (!Object.keys(posMeta).length) {
      warnings.push("詞性顏色是空的，已保留原來的顏色。");
      posMeta = bank.posMeta;
    }
    var sentences = [];
    document.querySelectorAll("[data-sentence-form]").forEach(function (form) {
      var s = readSentenceForm(form, warnings);
      if (s) sentences.push(s);
    });
    var lessons = characters.filter(function (c) { return c.kind === "core" || c.kind === "extra"; });
    lessons.sort(byLesson);
    var digits = characters.filter(function (c) { return c.kind === "digit"; });
    digits.sort(byLesson);
    var distractors = characters.filter(function (c) { return c.kind === "distractor"; });
    return {
      bank: normalizeBank({
        version: 1,
        radicalColors: radicalColors,
        posMeta: posMeta,
        characters: lessons.concat(digits, distractors),
        sentences: sentences
      }),
      errors: [],
      warnings: warnings
    };
  }

  function showParentNotes(list, isError) {
    var box = document.querySelector("[data-warn]");
    if (!box) {
      var screen = document.querySelector(".screen");
      if (!screen) return;
      box = warnBox(list);
      var top = screen.querySelector(".topbar");
      if (top && top.nextSibling) screen.insertBefore(box, top.nextSibling);
      else screen.append(box);
    }
    box.textContent = list.join(" ");
    box.className = isError ? "warn" : "warn";
  }

  function persistBank(next) {
    bank = next;
    state.bankSource = "device";
    state.matchRound = null;
    state.similarRound = null;
    state.buildRound = null;
    state.sentenceRound = null;
    return saveStore(KEY_BANK, bank);
  }

  function saveParent(doRender) {
    var result;
    try {
      result = scrapeEditor();
    } catch (e) {
      showParentNotes(["儲存時發生問題：" + e.message], true);
      return false;
    }
    if (!result.bank) {
      showParentNotes(result.errors, true);
      return false;
    }
    if (!persistBank(result.bank)) {
      showParentNotes(["存不到這部 iPad。請改用匯出。"], true);
      return false;
    }
    state.parentWarn = ["已儲存到這部 iPad。"].concat(result.warnings);
    if (doRender) render();
    return true;
  }

  function tryLeaveParent() {
    if (state.screen !== "parent") return true;
    return saveParent(false);
  }

  function download(filename, text, type) {
    var blob = new Blob([text], { type: type });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
  }

  function exportText(kind) {
    var data = bank;
    if (state.screen === "parent") {
      var result = scrapeEditor();
      if (!result.bank) {
        showParentNotes(result.errors, true);
        return null;
      }
      data = result.bank;
    }
    if (kind === "js") {
      return "/* 菲菲認字 · 字庫。可取代原來的 data.js。 */\nwindow.FEIFEI_BANK = " + JSON.stringify(data, null, 2) + ";\n";
    }
    return JSON.stringify(data, null, 2);
  }

  function extractObject(text) {
    var cleaned = String(text || "").replace(/^\uFEFF/, "");
    var marker = cleaned.indexOf("{");
    if (marker < 0) throw new Error("檔案裡找不到字庫");
    var depth = 0;
    var inStr = false;
    var esc = false;
    for (var i = marker; i < cleaned.length; i++) {
      var ch = cleaned[i];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === "\\") esc = true;
        else if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') inStr = true;
      else if (ch === "{") depth += 1;
      else if (ch === "}") {
        depth -= 1;
        if (depth === 0) return cleaned.slice(marker, i + 1);
      }
    }
    throw new Error("字庫的大括號不完整");
  }

  function parseBankText(text) {
    var obj = JSON.parse(extractObject(text));
    if (!obj.characters) throw new Error("需要 characters");
    return normalizeBank(obj);
  }

  function readImport(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var next = parseBankText(String(reader.result || ""));
        if (!persistBank(next)) throw new Error("存不到這部 iPad");
        state.parentWarn = ["已匯入字庫，並存在這部 iPad。"];
        state.screen = "parent";
        render();
      } catch (e) {
        state.parentWarn = ["匯入失敗：" + (e.message || "讀不到檔案")];
        render();
      }
    };
    reader.readAsText(file, "UTF-8");
  }

  function blankChar(kind) {
    var lessons = learnable().map(function (c) { return c.lesson || 0; });
    var nextLesson = lessons.length ? Math.max.apply(null, lessons) + 1 : 1;
    return {
      char: "",
      lesson: kind === "distractor" || kind === "digit" ? 0 : nextLesson,
      kind: kind,
      pinyin: "",
      zhuyin: "",
      radical: "",
      radicalRegion: null,
      meaning: "",
      picture: "",
      words: [],
      similar: [],
      build: null,
      parentNote: ""
    };
  }

  function updatePreview(form) {
    var slot = form.querySelector(".mini-preview");
    if (!slot) return;
    var warnings = [];
    var draft = readCharForm(form, warnings);
    slot.replaceChildren();
    if (!draft || !draft.char) return;
    slot.append(glyphNode(draft, "120px", draft._color || colorOf(draft.radical)));
  }

  function moveWrap(wrap, dir) {
    if (!wrap || !wrap.parentElement) return;
    if (dir === "up" && wrap.previousElementSibling) {
      var prev = wrap.previousElementSibling;
      wrap.parentElement.insertBefore(wrap, prev);
      swapLessons(wrap, prev);
    } else if (dir === "down" && wrap.nextElementSibling) {
      var next = wrap.nextElementSibling;
      wrap.parentElement.insertBefore(next, wrap);
      swapLessons(wrap, next);
    }
  }

  function swapLessons(a, b) {
    var ia = a.querySelector("input[name=lesson]");
    var ib = b.querySelector("input[name=lesson]");
    if (!ia || !ib) return;
    var t = ia.value;
    ia.value = ib.value;
    ib.value = t;
  }

  function onPick(roundName, ch) {
    var round = state[roundName];
    if (!round || round.solved) return;
    if (ch === round.target.char) {
      round.solved = true;
      round.nudgeChar = "";
      round.msg = praise();
      round.msgKind = "ok";
      markChar(round.target.char, true);
      chimeOk();
      speak(round.msg + round.target.char);
    } else {
      round.nudgeChar = ch;
      round.msg = nudgePhrase();
      round.msgKind = "try";
      if (!round.wrongCounted) {
        round.wrongCounted = true;
        markChar(round.target.char, false);
      }
      chimeTry();
      speak(round.msg);
    }
    render();
  }

  function dropBuild(info, drop) {
    var round = state.buildRound;
    if (!round || round.solved) return false;
    var dropKind = drop.dataset.drop;
    if (dropKind === "tray") {
      if (info.from !== "slot") return false;
      round.slots[Number(info.fromIndex)] = null;
      round.msg = "";
      return true;
    }
    if (dropKind !== "build") return false;
    var index = Number(drop.dataset.index);
    var piece = round.tiles.find(function (t) { return t.uid === info.uid; });
    if (!piece) return false;
    var expected = round.target.build.parts[index].char;
    if (piece.char !== expected) {
      round.msg = "再看一看這個位置";
      round.msgKind = "try";
      if (!round.wrongCounted) {
        round.wrongCounted = true;
        markChar(round.target.char, false);
      }
      chimeTry();
      speak("再看一看");
      return true;
    }
    if (info.from === "slot" && Number(info.fromIndex) === index) return false;
    if (info.from === "slot") round.slots[Number(info.fromIndex)] = null;
    round.slots[index] = piece.uid;
    if (round.slots.every(Boolean)) {
      round.solved = true;
      round.msg = praise();
      round.msgKind = "ok";
      markChar(round.target.char, true);
      chimeOk();
      speak(round.msg + round.target.char);
    } else {
      round.msg = "";
      chimeStep();
    }
    return true;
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
      return round.cards.find(function (c) { return c.uid === slotId; });
    });
    if (placed.every(Boolean)) {
      var text = placed.map(function (c) { return c.char; }).join("");
      if (acceptedSet(round.sentence).has(text)) {
        round.solved = true;
        round.msg = "大聲讀出來！";
        round.msgKind = "ok";
        noteSentenceSuccess(placed.map(function (c) { return c.char; }));
        chimeOk();
        speak("好棒！大聲讀出來！");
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

  function setVoice(lang) {
    settings.voice = lang === "zh-HK" ? "zh-HK" : "zh-CN";
    saveStore(KEY_SETTINGS, settings);
    document.querySelectorAll("[data-voice]").forEach(function (b) {
      var on = b.dataset.voice === settings.voice;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    document.querySelectorAll("[data-voice-note]").forEach(function (n) { n.textContent = voiceNoteText(); });
    speak("日");
  }

  function onAct(act, btn) {
    if (act === "speak") {
      speak(btn.dataset.text || "");
      return;
    }
    if (act === "voice") {
      setVoice(btn.dataset.voice);
      return;
    }
    if (act === "focus-prev") return shiftFocus(-1);
    if (act === "focus-next") return shiftFocus(1);
    if (act === "goto-home") {
      if (!tryLeaveParent()) return;
      state.screen = "home";
      render();
      return;
    }
    if (act === "goto-card") {
      state.screen = "card";
      render();
      var entry = focusEntry();
      if (entry) speak(entry.char);
      return;
    }
    if (act === "goto-char") {
      settings.focus = btn.dataset.char;
      saveStore(KEY_SETTINGS, settings);
      state.screen = "card";
      render();
      speak(btn.dataset.char || "");
      return;
    }
    if (act === "goto-match") {
      prepareMatch(true);
      state.screen = "match";
      render();
      return;
    }
    if (act === "goto-similar") {
      prepareSimilar(true);
      state.screen = "similar";
      render();
      return;
    }
    if (act === "goto-build") {
      prepareBuild(true);
      state.screen = "build";
      render();
      return;
    }
    if (act === "goto-sentence") {
      prepareSentence(true);
      state.screen = "sentence";
      render();
      return;
    }
    if (act === "next-match") { prepareMatch(true); render(); return; }
    if (act === "next-similar") { prepareSimilar(true); render(); return; }
    if (act === "next-build") { prepareBuild(true); render(); return; }
    if (act === "next-sentence") { prepareSentence(true); render(); return; }
    if (act === "pick-match") return onPick("matchRound", btn.dataset.char);
    if (act === "pick-similar") return onPick("similarRound", btn.dataset.char);
    if (act === "mode") {
      settings.sentenceMode = btn.dataset.mode === "interview" ? "interview" : "practice";
      saveStore(KEY_SETTINGS, settings);
      render();
      return;
    }
    if (act === "hear-sentence") {
      speak(currentSentenceText());
      return;
    }
    if (act === "reset-build") {
      var b = state.buildRound;
      if (!b || b.solved) return;
      b.slots = b.target.build.parts.map(function () { return null; });
      b.tiles = shuffle(b.tiles);
      b.msg = "";
      b.wrongCounted = false;
      render();
      return;
    }
    if (act === "reset-sentence") {
      var r = state.sentenceRound;
      if (!r || r.solved) return;
      r.tray = shuffle(r.cards.map(function (c) { return c.uid; }));
      r.slots = r.cards.map(function () { return null; });
      r.msg = "";
      render();
      return;
    }
    if (act === "gate-digit") {
      if (state.gateDigits.length >= 2) state.gateDigits = "";
      state.gateDigits += btn.dataset.digit || "";
      if (state.gateDigits.length >= 2) {
        if (state.gateDigits === GATE_ANSWER) {
          state.screen = "parent";
          state.parentWarn = [];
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
    if (act === "save-parent") return saveParent(true);
    if (act === "export-json" || act === "export-js") {
      var kind = act === "export-js" ? "js" : "json";
      var text = exportText(kind);
      if (!text) return;
      download(kind === "js" ? "data.js" : "feifei-bank.json", text, kind === "js" ? "text/javascript" : "application/json");
      showParentNotes(["開始下載。如果沒有存成檔案，請改按「複製字庫」。"], false);
      return;
    }
    if (act === "copy-bank") {
      var copyText = exportText("json");
      if (!copyText) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(copyText).then(function () {
          showParentNotes(["已複製。可以貼到記事本，存成檔案。"], false);
        }).catch(function () { showCopyArea(copyText); });
      } else showCopyArea(copyText);
      return;
    }
    if (act === "import-pick") {
      var input = document.getElementById("import-file");
      if (input) input.click();
      return;
    }
    if (act === "revert-bank") {
      if (!window.confirm("還原後，這部 iPad 上改過的字庫會被清掉。建議先匯出。確定還原內建字庫？")) return;
      localStorage.removeItem(KEY_BANK);
      bank = clone(bundled);
      state.bankSource = "file";
      state.matchRound = null;
      state.similarRound = null;
      state.buildRound = null;
      state.sentenceRound = null;
      state.parentWarn = ["已還原內建字庫。"];
      render();
      return;
    }
    if (act === "clear-progress") {
      if (!window.confirm("確定清除學習紀錄？字庫不會被刪掉。")) return;
      progress = { chars: {}, reversals: {}, stars: 0 };
      saveStore(KEY_PROGRESS, progress);
      state.parentWarn = ["已清除學習紀錄。"];
      render();
      return;
    }
    if (act === "add-char" || act === "add-distractor" || act === "add-digit") {
      var kind = act === "add-distractor" ? "distractor" : act === "add-digit" ? "digit" : "extra";
      var listId = kind === "distractor" ? "distractor-list" : kind === "digit" ? "digit-list" : "lesson-list";
      var list = document.getElementById(listId);
      if (!list) return;
      var details = charDetails(blankChar(kind));
      list.append(details);
      details.open = true;
      var box = details.querySelector("input[name=char]");
      if (box) box.focus();
      return;
    }
    if (act === "add-sentence") {
      var listS = document.getElementById("sentence-list");
      if (!listS) return;
      var blank = { id: "s" + Date.now().toString(36), hint: "", picture: "", note: "", cards: [{ char: "", pos: "物品" }, { char: "", pos: "物品" }, { char: "", pos: "物品" }], accepts: [] };
      var node = sentenceDetails(blank);
      listS.append(node);
      node.open = true;
      return;
    }
    if (act === "add-pos") {
      var posList = document.getElementById("pos-list");
      if (posList) posList.append(posRow("其他", "#888888"));
      return;
    }
    if (act === "delete-pos") {
      var row = btn.closest("[data-pos-row]");
      if (row) row.remove();
      return;
    }
    if (act === "delete-char") {
      var wrap = btn.closest("[data-char-wrap]");
      var name = wrap ? (wrap.querySelector("input[name=char]").value || "這個字") : "這個字";
      if (wrap && window.confirm("確定刪除「" + name + "」？")) wrap.remove();
      return;
    }
    if (act === "delete-sentence") {
      var sw = btn.closest("[data-sentence-wrap]");
      if (sw && window.confirm("確定刪除這一句？")) sw.remove();
      return;
    }
    if (act === "move-char") return moveWrap(btn.closest("[data-char-wrap]"), btn.dataset.dir);
    if (act === "move-sentence") return moveWrap(btn.closest("[data-sentence-wrap]"), btn.dataset.dir);
    if (act === "add-card-row") {
      var form = btn.closest("form");
      var rows = form && form.querySelector(".card-rows");
      if (!rows) return;
      if (rows.querySelectorAll("[data-card-row]").length >= 5) {
        showParentNotes(["一句最多五個字。"], true);
        return;
      }
      rows.append(cardRow("", "物品"));
      return;
    }
    if (act === "remove-card-row") {
      var card = btn.closest("[data-card-row]");
      var parent = card && card.parentElement;
      if (parent && parent.querySelectorAll("[data-card-row]").length <= 1) return;
      if (card) card.remove();
    }
  }

  function showCopyArea(text) {
    var screen = document.querySelector(".screen");
    if (!screen) return;
    var area = h("textarea", { rows: "8" }, text);
    tune(area);
    var box = h("div", { class: "warn" }, "請全選下面的文字，自己存成檔案。");
    box.append(area);
    screen.append(box);
  }

  function render() {
    document.body.dataset.screen = state.screen;
    var view = state.screen === "card" ? viewCard
      : state.screen === "match" ? viewMatch
      : state.screen === "similar" ? viewSimilar
      : state.screen === "build" ? viewBuild
      : state.screen === "sentence" ? viewSentence
      : state.screen === "gate" ? viewGate
      : state.screen === "parent" ? viewParent
      : viewHome;
    document.getElementById("app").replaceChildren(view());
  }

  function onPointerDown(e) {
    unlockFromGesture();
    if (e.target.closest("input, textarea, select, label")) return;
    var tile = e.target.closest("[data-drag]");
    if (!tile) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    try { tile.setPointerCapture(e.pointerId); } catch (err) {}
    drag = {
      pointerId: e.pointerId,
      tile: tile,
      kind: tile.dataset.drag,
      uid: tile.dataset.uid,
      from: tile.dataset.from,
      fromIndex: tile.dataset.index || "",
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      moved: false,
      ghost: null
    };
  }

  function onPointerMove(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    var dx = e.clientX - drag.startX;
    var dy = e.clientY - drag.startY;
    if (!drag.moved) {
      if (dx * dx + dy * dy < 144) return;
      drag.moved = true;
      document.body.dataset.dragging = "1";
      drag.tile.classList.add("lifted");
      var g = drag.tile.cloneNode(true);
      g.classList.remove("lifted");
      g.classList.add("drag-ghost");
      g.style.width = drag.tile.offsetWidth + "px";
      g.style.height = drag.tile.offsetHeight + "px";
      document.body.appendChild(g);
      drag.ghost = g;
    }
    e.preventDefault();
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (drag.ghost) {
      drag.ghost.style.left = e.clientX + "px";
      drag.ghost.style.top = e.clientY + "px";
    }
    var hit = document.elementFromPoint(e.clientX, e.clientY);
    document.querySelectorAll("[data-drop].over").forEach(function (el) { el.classList.remove("over"); });
    var zone = hit && hit.closest("[data-drop]");
    if (zone) zone.classList.add("over");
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

  function onPointerUp(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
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
    var changed = info.kind === "sentence" ? dropSentence(info, zone) : dropBuild(info, zone);
    if (changed) render();
  }

  function cancelHold() {
    if (holdTimer) {
      clearTimeout(holdTimer);
      holdTimer = null;
    }
    document.querySelectorAll(".holding").forEach(function (el) { el.classList.remove("holding"); });
  }

  function nearMark(e, mark, radius) {
    if (!mark || Date.now() >= mark.until) return false;
    var dx = e.clientX - mark.x;
    var dy = e.clientY - mark.y;
    return dx * dx + dy * dy < radius * radius;
  }

  function bind() {
    var app = document.getElementById("app");
    app.addEventListener("click", function (e) {
      if (nearMark(e, swallowClick, 30) || nearMark(e, holdSwallow, 96)) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      var btn = e.target.closest("[data-act]");
      if (!btn) return;
      onAct(btn.dataset.act, btn);
    });
    app.addEventListener("pointerdown", function (e) {
      var p = e.target.closest("[data-hold=parent]");
      if (!p) return;
      unlockFromGesture();
      try { p.setPointerCapture(e.pointerId); } catch (err) {}
      p.classList.add("holding");
      holdPoint = { x: e.clientX, y: e.clientY };
      holdTimer = setTimeout(function () {
        holdTimer = null;
        p.classList.remove("holding");
        if (holdPoint) holdSwallow = { until: Date.now() + 900, x: holdPoint.x, y: holdPoint.y };
        state.screen = "gate";
        state.gateDigits = "";
        state.gateMsg = "";
        render();
      }, 1100);
    });
    app.addEventListener("pointerup", cancelHold);
    app.addEventListener("pointercancel", cancelHold);
    app.addEventListener("input", function (e) {
      var form = e.target.closest("[data-char-form]");
      if (form) updatePreview(form);
    });
    app.addEventListener("change", function (e) {
      if (e.target.id === "set-weak") {
        settings.emphasizeWeak = !!e.target.checked;
        saveStore(KEY_SETTINGS, settings);
        return;
      }
      if (e.target.id === "set-pinyin") {
        settings.showPinyin = !!e.target.checked;
        saveStore(KEY_SETTINGS, settings);
        return;
      }
      if (e.target.id === "import-file" && e.target.files && e.target.files[0]) {
        var file = e.target.files[0];
        e.target.value = "";
        readImport(file);
        return;
      }
      var form = e.target.closest("[data-char-form]");
      if (form) updatePreview(form);
    });
    document.addEventListener("pointerdown", onPointerDown, { capture: true, passive: false });
    document.addEventListener("pointermove", onPointerMove, { capture: true, passive: false });
    document.addEventListener("pointerup", onPointerUp, { capture: true });
    document.addEventListener("pointercancel", function (e) {
      if (drag && e.pointerId === drag.pointerId) cleanupDrag();
    }, { capture: true });
    document.addEventListener("touchmove", function (e) {
      if (document.body.dataset.dragging === "1") e.preventDefault();
    }, { passive: false });
    document.addEventListener("contextmenu", function (e) {
      if (!e.target.closest("input, textarea")) e.preventDefault();
    });
    document.addEventListener("gesturestart", function (e) { e.preventDefault(); }, { passive: false });
    if (window.speechSynthesis) {
      window.speechSynthesis.addEventListener("voiceschanged", function () {
        document.querySelectorAll("[data-voice-note]").forEach(function (n) { n.textContent = voiceNoteText(); });
      });
    }
  }

  function applyQuery() {
    var q = new URLSearchParams(location.search);
    var ch = q.get("char");
    if (ch && findChar(ch) && findChar(ch).kind !== "distractor") settings.focus = ch;
    var screen = q.get("screen");
    var allowed = ["home", "card", "match", "similar", "build", "sentence"];
    if (!screen || allowed.indexOf(screen) < 0) return;
    if (screen === "match") prepareMatch(false);
    if (screen === "similar") prepareSimilar(false);
    if (screen === "build") prepareBuild(false);
    if (screen === "sentence") prepareSentence(false);
    state.screen = screen;
  }

  function registerSW() {
    if (!("serviceWorker" in navigator) || location.protocol !== "https:") return;
    navigator.serviceWorker.register("./sw.js").catch(function () {});
  }

  function loadSettings() {
    var s = readStore(KEY_SETTINGS) || {};
    return {
      voice: s.voice === "zh-HK" ? "zh-HK" : "zh-CN",
      emphasizeWeak: s.emphasizeWeak !== false,
      showPinyin: s.showPinyin !== false,
      sentenceMode: s.sentenceMode === "interview" ? "interview" : "practice",
      focus: typeof s.focus === "string" && s.focus ? s.focus : "一"
    };
  }

  function loadProgress() {
    var p = readStore(KEY_PROGRESS) || {};
    return {
      chars: p.chars && typeof p.chars === "object" ? p.chars : {},
      reversals: p.reversals && typeof p.reversals === "object" ? p.reversals : {},
      stars: Number(p.stars) || 0
    };
  }

  function init() {
    var app = document.getElementById("app");
    if (!window.FEIFEI_BANK) {
      app.textContent = "找不到字庫 data.js。請把 data.js 和 index.html 放在同一個資料夾，然後重新整理。";
      return;
    }
    try {
      bundled = normalizeBank(clone(window.FEIFEI_BANK));
    } catch (e) {
      app.textContent = "內建字庫讀不到：" + e.message;
      return;
    }
    var stored = readStore(KEY_BANK);
    if (stored) {
      try {
        bank = normalizeBank(stored);
        state.bankSource = "device";
      } catch (err) {
        localStorage.removeItem(KEY_BANK);
        bank = clone(bundled);
        state.loadError = "這部 iPad 裡的字庫讀不到，已改用內建字庫。";
      }
    } else {
      bank = clone(bundled);
      state.bankSource = "file";
    }
    settings = loadSettings();
    progress = loadProgress();
    bind();
    applyQuery();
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
