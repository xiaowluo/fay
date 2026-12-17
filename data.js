/* ============================================================
   菲菲認字 · 字庫
   ------------------------------------------------------------
   這是給家長改的檔案，用「記事本」或任何純文字編輯器即可。
   請不要用 Word，引號要保持直的 " "。

   改完請儲存，再重新整理網頁。

   注意：
   如果曾經在網頁右上角「家長」頁按過儲存，
   這部 iPad 會優先用家長頁裡的字庫，而不是這個檔案。
   想改回這個檔案：到家長頁按「還原內建字庫」。

   怎麼改：
   - characters：一個字一筆。kind 可以是
       core        課文（會出現在字卡和遊戲）
       extra       造句或組字才加的字（字卡上會標「加字」）
       digit       可選的阿拉伯數字（字卡上會標「數字」，跟課文分開）
       distractor  形近干擾字（只拿來比一比，不算課文）
   - sentences：一句 3 到 5 張字卡。
       cards 的順序是其中一種正確排法。
       accepts 寫其他也可以接受的排法（同一組字）。
       pos 是詞性，練習模式會用顏色框幫她看語序：
       誰、地點、動作、物品、數量、形容。
       hint 只給家長看。練習模式只顯示 picture 的圖，不顯示 hint 的字。
   - radicalColors：同一個部首永遠用同一個顏色。
   - radicalRegion：部首在字裡的大約位置（百分比）。
       null 表示這個字本身就是部首：筆畫保持黑色，顏色貼在筆畫旁邊。
       有範圍時，只有那一塊筆畫用部首顏色，其餘保持黑色。
       x, y 是左上角，w, h 是寬和高，0 到 100。
   - build：偏旁拼字。左右用 horizontal，上下用 vertical。
   - 最後一項後面不要加逗號。

   檔案最下面有一段可以複製的空白範例。
   ============================================================ */
window.FEIFEI_BANK = {
  "version": 1,
  "radicalColors": {
    "一": "#E25D4A",
    "二": "#D4920A",
    "囗": "#7A5CC4",
    "日": "#F07A1A",
    "月": "#3A78D4",
    "阝": "#1F9A6A",
    "大": "#C23B86",
    "土": "#B07A2A",
    "人": "#1AA0A0",
    "目": "#5C6B7A",
    "曰": "#8A6A4A",
    "入": "#6A7A3A",
    "犬": "#A05A3A",
    "用": "#3A6A8A"
  },
  "posMeta": {
    "誰": { "color": "#E56B93" },
    "地點": { "color": "#1F9A6A" },
    "動作": { "color": "#F07A1A" },
    "物品": { "color": "#3A78D4" },
    "數量": { "color": "#7A5CC4" },
    "形容": { "color": "#D4920A" }
  },
  "characters": [
    {
      "char": "一",
      "lesson": 1,
      "kind": "core",
      "pinyin": "yī",
      "zhuyin": "ㄧ",
      "radical": "一",
      "radicalRegion": null,
      "meaning": "數字一",
      "picture": "1️⃣",
      "words": ["一日", "一月"],
      "similar": ["二"],
      "build": null,
      "parentNote": ""
    },
    {
      "char": "二",
      "lesson": 2,
      "kind": "core",
      "pinyin": "èr",
      "zhuyin": "ㄦˋ",
      "radical": "二",
      "radicalRegion": null,
      "meaning": "數字二",
      "picture": "2️⃣",
      "words": ["二月"],
      "similar": ["三"],
      "build": null,
      "parentNote": ""
    },
    {
      "char": "三",
      "lesson": 3,
      "kind": "core",
      "pinyin": "sān",
      "zhuyin": "ㄙㄢ",
      "radical": "一",
      "radicalRegion": null,
      "meaning": "數字三",
      "picture": "3️⃣",
      "words": ["三日"],
      "similar": ["二"],
      "build": null,
      "parentNote": "部首是「一」，所以跟「一」「上」同一顏色。"
    },
    {
      "char": "四",
      "lesson": 4,
      "kind": "core",
      "pinyin": "sì",
      "zhuyin": "ㄙˋ",
      "radical": "囗",
      "radicalRegion": null,
      "meaning": "數字四",
      "picture": "4️⃣",
      "words": ["四月"],
      "similar": [],
      "build": null,
      "parentNote": ""
    },
    {
      "char": "五",
      "lesson": 5,
      "kind": "core",
      "pinyin": "wǔ",
      "zhuyin": "ㄨˇ",
      "radical": "二",
      "radicalRegion": null,
      "meaning": "數字五",
      "picture": "5️⃣",
      "words": ["五日"],
      "similar": [],
      "build": null,
      "parentNote": "部首是「二」，所以跟「二」同一顏色。"
    },
    {
      "char": "日",
      "lesson": 6,
      "kind": "core",
      "pinyin": "rì",
      "zhuyin": "ㄖˋ",
      "radical": "日",
      "radicalRegion": null,
      "meaning": "太陽",
      "picture": "☀️",
      "words": ["一日", "日月"],
      "similar": ["目", "曰"],
      "build": null,
      "parentNote": ""
    },
    {
      "char": "月",
      "lesson": 7,
      "kind": "core",
      "pinyin": "yuè",
      "zhuyin": "ㄩㄝˋ",
      "radical": "月",
      "radicalRegion": null,
      "meaning": "月亮",
      "picture": "🌙",
      "words": ["一月", "日月"],
      "similar": ["用", "日"],
      "build": null,
      "parentNote": ""
    },
    {
      "char": "陽",
      "lesson": 8,
      "kind": "core",
      "pinyin": "yáng",
      "zhuyin": "ㄧㄤˊ",
      "radical": "阝",
      "radicalRegion": { "x": 0, "y": 2, "w": 36, "h": 96 },
      "meaning": "太陽",
      "picture": "☀️",
      "words": ["太陽"],
      "similar": [],
      "build": {
        "layout": "horizontal",
        "parts": [
          { "char": "阝", "radical": true },
          { "char": "昜", "radical": false }
        ],
        "distractors": ["日", "月"]
      },
      "parentNote": ""
    },
    {
      "char": "天",
      "lesson": 9,
      "kind": "core",
      "pinyin": "tiān",
      "zhuyin": "ㄊㄧㄢ",
      "radical": "大",
      "radicalRegion": { "x": 4, "y": 26, "w": 92, "h": 72 },
      "meaning": "天空",
      "picture": "🌤️",
      "words": ["天上"],
      "similar": ["夫", "大"],
      "build": {
        "layout": "vertical",
        "parts": [
          { "char": "一", "radical": false },
          { "char": "大", "radical": true }
        ],
        "distractors": ["月", "土"]
      },
      "parentNote": ""
    },
    {
      "char": "地",
      "lesson": 10,
      "kind": "core",
      "pinyin": "dì",
      "zhuyin": "ㄉㄧˋ",
      "radical": "土",
      "radicalRegion": { "x": 0, "y": 4, "w": 48, "h": 92 },
      "meaning": "地面",
      "picture": "🌍",
      "words": ["地上"],
      "similar": [],
      "build": {
        "layout": "horizontal",
        "parts": [
          { "char": "土", "radical": true },
          { "char": "也", "radical": false }
        ],
        "distractors": ["日", "大"]
      },
      "parentNote": ""
    },
    {
      "char": "太",
      "lesson": 11,
      "kind": "extra",
      "pinyin": "tài",
      "zhuyin": "ㄊㄞˋ",
      "radical": "大",
      "radicalRegion": null,
      "meaning": "太、很",
      "picture": "☀️",
      "words": ["太陽"],
      "similar": ["大", "犬"],
      "build": null,
      "parentNote": "造句加字，用來組「太陽」。不是第一批十個課文，可以改或刪。"
    },
    {
      "char": "大",
      "lesson": 12,
      "kind": "extra",
      "pinyin": "dà",
      "zhuyin": "ㄉㄚˋ",
      "radical": "大",
      "radicalRegion": null,
      "meaning": "大",
      "picture": "⬜",
      "words": ["大人", "大地"],
      "similar": ["太", "犬", "天"],
      "build": null,
      "parentNote": "造句和組字用。天＝一＋大。可以改或刪。"
    },
    {
      "char": "上",
      "lesson": 13,
      "kind": "extra",
      "pinyin": "shàng",
      "zhuyin": "ㄕㄤˋ",
      "radical": "一",
      "radicalRegion": null,
      "meaning": "上面",
      "picture": "⬆️",
      "words": ["天上", "地上"],
      "similar": ["下"],
      "build": null,
      "parentNote": "造句加字，用來組「天上」「地上」。可以改或刪。"
    },
    {
      "char": "有",
      "lesson": 14,
      "kind": "extra",
      "pinyin": "yǒu",
      "zhuyin": "ㄧㄡˇ",
      "radical": "月",
      "radicalRegion": { "x": 8, "y": 40, "w": 84, "h": 56 },
      "meaning": "有",
      "picture": "✨",
      "words": ["有人"],
      "similar": [],
      "build": null,
      "parentNote": "造句加字。部首「月」在下半部。可以改或刪。"
    },
    {
      "char": "人",
      "lesson": 15,
      "kind": "extra",
      "pinyin": "rén",
      "zhuyin": "ㄖㄣˊ",
      "radical": "人",
      "radicalRegion": null,
      "meaning": "人",
      "picture": "🧍",
      "words": ["大人", "有人"],
      "similar": ["入"],
      "build": null,
      "parentNote": "造句加字。可以改或刪。"
    },
    {
      "char": "在",
      "lesson": 16,
      "kind": "extra",
      "pinyin": "zài",
      "zhuyin": "ㄗㄞˋ",
      "radical": "土",
      "radicalRegion": { "x": 6, "y": 48, "w": 88, "h": 50 },
      "meaning": "在",
      "picture": "📍",
      "words": ["在天"],
      "similar": [],
      "build": null,
      "parentNote": "造句加字。部首「土」在下半部。可以改或刪。"
    },
    {
      "char": "明",
      "lesson": 17,
      "kind": "extra",
      "pinyin": "míng",
      "zhuyin": "ㄇㄧㄥˊ",
      "radical": "日",
      "radicalRegion": { "x": 0, "y": 8, "w": 50, "h": 84 },
      "meaning": "明亮",
      "picture": "🌟",
      "words": ["明月", "日月"],
      "similar": [],
      "build": {
        "layout": "horizontal",
        "parts": [
          { "char": "日", "radical": true },
          { "char": "月", "radical": false }
        ],
        "distractors": ["土", "大"]
      },
      "parentNote": "組字加字：日＋月＝明。可以改或刪。"
    },
    {
      "char": "1",
      "lesson": 0,
      "kind": "digit",
      "pinyin": "yī",
      "zhuyin": "ㄧ",
      "radical": "一",
      "radicalRegion": null,
      "meaning": "數字 1",
      "picture": "",
      "words": [],
      "similar": [],
      "build": null,
      "parentNote": "可選。第一批若是指阿拉伯數字 1、2、3、4、5，用這一組。課文仍是「一、二、三、四、五」。不需要可以刪。"
    },
    {
      "char": "2",
      "lesson": 0,
      "kind": "digit",
      "pinyin": "èr",
      "zhuyin": "ㄦˋ",
      "radical": "二",
      "radicalRegion": null,
      "meaning": "數字 2",
      "picture": "",
      "words": [],
      "similar": [],
      "build": null,
      "parentNote": "可選的阿拉伯數字，對應「二」。不需要可以刪。"
    },
    {
      "char": "3",
      "lesson": 0,
      "kind": "digit",
      "pinyin": "sān",
      "zhuyin": "ㄙㄢ",
      "radical": "一",
      "radicalRegion": null,
      "meaning": "數字 3",
      "picture": "",
      "words": [],
      "similar": [],
      "build": null,
      "parentNote": "可選的阿拉伯數字，對應「三」。不需要可以刪。"
    },
    {
      "char": "4",
      "lesson": 0,
      "kind": "digit",
      "pinyin": "sì",
      "zhuyin": "ㄙˋ",
      "radical": "囗",
      "radicalRegion": null,
      "meaning": "數字 4",
      "picture": "",
      "words": [],
      "similar": [],
      "build": null,
      "parentNote": "可選的阿拉伯數字，對應「四」。不需要可以刪。"
    },
    {
      "char": "5",
      "lesson": 0,
      "kind": "digit",
      "pinyin": "wǔ",
      "zhuyin": "ㄨˇ",
      "radical": "二",
      "radicalRegion": null,
      "meaning": "數字 5",
      "picture": "",
      "words": [],
      "similar": [],
      "build": null,
      "parentNote": "可選的阿拉伯數字，對應「五」。不需要可以刪。"
    },
    {
      "char": "目",
      "lesson": 0,
      "kind": "distractor",
      "pinyin": "mù",
      "zhuyin": "ㄇㄨˋ",
      "radical": "目",
      "radicalRegion": null,
      "meaning": "眼睛",
      "picture": "👁️",
      "words": [],
      "similar": ["日"],
      "build": null,
      "parentNote": "形近干擾，用來分辨「日」。不算課文。"
    },
    {
      "char": "曰",
      "lesson": 0,
      "kind": "distractor",
      "pinyin": "yuē",
      "zhuyin": "ㄩㄝ",
      "radical": "曰",
      "radicalRegion": null,
      "meaning": "說",
      "picture": "💬",
      "words": [],
      "similar": ["日"],
      "build": null,
      "parentNote": "形近干擾，比「日」扁一點。不算課文。"
    },
    {
      "char": "夫",
      "lesson": 0,
      "kind": "distractor",
      "pinyin": "fū",
      "zhuyin": "ㄈㄨ",
      "radical": "大",
      "radicalRegion": null,
      "meaning": "丈夫",
      "picture": "🧑",
      "words": [],
      "similar": ["天"],
      "build": null,
      "parentNote": "形近干擾，用來分辨「天」。不算課文。"
    },
    {
      "char": "犬",
      "lesson": 0,
      "kind": "distractor",
      "pinyin": "quǎn",
      "zhuyin": "ㄑㄩㄢˇ",
      "radical": "犬",
      "radicalRegion": null,
      "meaning": "狗",
      "picture": "🐶",
      "words": [],
      "similar": ["大", "太"],
      "build": null,
      "parentNote": "形近干擾，用來分辨「大」。不算課文。"
    },
    {
      "char": "入",
      "lesson": 0,
      "kind": "distractor",
      "pinyin": "rù",
      "zhuyin": "ㄖㄨˋ",
      "radical": "入",
      "radicalRegion": null,
      "meaning": "進入",
      "picture": "🚪",
      "words": [],
      "similar": ["人"],
      "build": null,
      "parentNote": "形近干擾，用來分辨「人」。不算課文。"
    },
    {
      "char": "用",
      "lesson": 0,
      "kind": "distractor",
      "pinyin": "yòng",
      "zhuyin": "ㄩㄥˋ",
      "radical": "用",
      "radicalRegion": null,
      "meaning": "使用",
      "picture": "🧰",
      "words": [],
      "similar": ["月"],
      "build": null,
      "parentNote": "形近干擾，用來分辨「月」。不算課文。"
    },
    {
      "char": "下",
      "lesson": 0,
      "kind": "distractor",
      "pinyin": "xià",
      "zhuyin": "ㄒㄧㄚˋ",
      "radical": "一",
      "radicalRegion": null,
      "meaning": "下面",
      "picture": "⬇️",
      "words": [],
      "similar": ["上"],
      "build": null,
      "parentNote": "形近干擾，用來分辨「上」。不算課文。"
    }
  ],
  "sentences": [
    {
      "id": "yi-ri-yi-yue",
      "hint": "一個太陽，一個月亮",
      "picture": "☀️🌙",
      "note": "只用第一批的字。一月一日也可以（像一月一日）。",
      "cards": [
        { "char": "一", "pos": "數量" },
        { "char": "日", "pos": "物品" },
        { "char": "一", "pos": "數量" },
        { "char": "月", "pos": "物品" }
      ],
      "accepts": ["一日一月", "一月一日"]
    },
    {
      "id": "tian-shang-you-ri",
      "hint": "天上有太陽",
      "picture": "🌤️",
      "note": "",
      "cards": [
        { "char": "天", "pos": "地點" },
        { "char": "上", "pos": "地點" },
        { "char": "有", "pos": "動作" },
        { "char": "日", "pos": "物品" }
      ],
      "accepts": ["天上有日"]
    },
    {
      "id": "tian-shang-you-yue",
      "hint": "天上有月亮",
      "picture": "🌙",
      "note": "",
      "cards": [
        { "char": "天", "pos": "地點" },
        { "char": "上", "pos": "地點" },
        { "char": "有", "pos": "動作" },
        { "char": "月", "pos": "物品" }
      ],
      "accepts": ["天上有月"]
    },
    {
      "id": "di-shang-you-ren",
      "hint": "地上有一個人",
      "picture": "🧍",
      "note": "",
      "cards": [
        { "char": "地", "pos": "地點" },
        { "char": "上", "pos": "地點" },
        { "char": "有", "pos": "動作" },
        { "char": "人", "pos": "誰" }
      ],
      "accepts": ["地上有人"]
    },
    {
      "id": "ren-zai-di-shang",
      "hint": "人在地上",
      "picture": "🧍",
      "note": "",
      "cards": [
        { "char": "人", "pos": "誰" },
        { "char": "在", "pos": "動作" },
        { "char": "地", "pos": "地點" },
        { "char": "上", "pos": "地點" }
      ],
      "accepts": ["人在地上"]
    },
    {
      "id": "yue-zai-tian-shang",
      "hint": "月亮在天上",
      "picture": "🌙",
      "note": "",
      "cards": [
        { "char": "月", "pos": "物品" },
        { "char": "在", "pos": "動作" },
        { "char": "天", "pos": "地點" },
        { "char": "上", "pos": "地點" }
      ],
      "accepts": ["月在天上"]
    },
    {
      "id": "tai-yang-da",
      "hint": "太陽很大",
      "picture": "☀️",
      "note": "「大太陽」也算對。",
      "cards": [
        { "char": "太", "pos": "物品" },
        { "char": "陽", "pos": "物品" },
        { "char": "大", "pos": "形容" }
      ],
      "accepts": ["太陽大", "大太陽"]
    },
    {
      "id": "ri-yue-ming",
      "hint": "太陽和月亮很亮",
      "picture": "🌟",
      "note": "",
      "cards": [
        { "char": "日", "pos": "物品" },
        { "char": "月", "pos": "物品" },
        { "char": "明", "pos": "形容" }
      ],
      "accepts": ["日月明"]
    },
    {
      "id": "tian-shang-you-ri-yue",
      "hint": "天上有太陽和月亮",
      "picture": "🌤️",
      "note": "五張字卡。",
      "cards": [
        { "char": "天", "pos": "地點" },
        { "char": "上", "pos": "地點" },
        { "char": "有", "pos": "動作" },
        { "char": "日", "pos": "物品" },
        { "char": "月", "pos": "物品" }
      ],
      "accepts": ["天上有日月"]
    }
  ]
};

/*
複製下面這段，可以新增一個字（貼進 characters 陣列，記得逗號）：

{
  "char": "水",
  "lesson": 18,
  "kind": "extra",
  "pinyin": "shuǐ",
  "zhuyin": "ㄕㄨㄟˇ",
  "radical": "水",
  "radicalRegion": null,
  "meaning": "水",
  "picture": "💧",
  "words": ["水"],
  "similar": [],
  "build": null,
  "parentNote": "kind：core 課文，extra 加字，digit 阿拉伯數字，distractor 形近干擾。"
}

複製下面這段，可以新增一句（貼進 sentences 陣列）：

{
  "id": "my-sentence",
  "hint": "只給家長看，小朋友看不到這行字",
  "picture": "☀️",
  "note": "給家長看的備註",
  "cards": [
    { "char": "天", "pos": "地點" },
    { "char": "上", "pos": "地點" },
    { "char": "有", "pos": "動作" },
    { "char": "日", "pos": "物品" }
  ],
  "accepts": ["天上有日"]
}
*/
