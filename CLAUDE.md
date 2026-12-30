# 單字練習站／句型練習站

花蓮國中英文老師給學生用的練習網站，部署在 GitHub Pages：
- 單字練習站：https://lucy9590850.github.io/vocab/
- 句型練習站：https://lucy9590850.github.io/vocab/patterns.html
- 老師後台：https://lucy9590850.github.io/vocab/#teacher

使用者是老師，用繁體中文（台灣用語）溝通。回覆用淺白的話說明做了什麼，不要丟一堆技術名詞。給學生看的文字要親切、簡短、鼓勵性。

## 檔案在哪裡

| 檔案 | 用途 |
|---|---|
| `src/vocab.html` | **單字練習站的原始碼**（HTML＋CSS＋JS 全在一個檔，沒有 doctype/head）。所有單字資料也在這裡。 |
| `src/patterns/page.html` | 句型練習頁的樣板。`/*VOCAB_CSS*/` 會換成 vocab.html 的 `<style>`，`/*PAT_JSON*/` 會換成句型資料。 |
| `src/patterns/g7.txt` `g8.txt` `g9.txt` | 七、八、九年級句型與題目（格式見下方）。 |
| `cloud/Code.gs` | Google Apps Script 後端（雲端帳號、廣場、練習紀錄、老師任務）。密碼是佔位字，**不要把老師真正的密碼寫進來**。 |
| `tools/build.py` | 檢查內容並建置 `index.html`、`patterns.html`。 |
| `index.html` `patterns.html` | **建置出來的檔案**，GitHub Pages 直接提供給學生。不要手改，改 `src/` 再建置。 |

## 工作流程

1. 只改 `src/` 和 `cloud/` 裡的檔案。
2. 執行 `python3 tools/build.py`。它會檢查句型格式、兩頁 JS 語法、兩頁雲端網址是否一致，通過才會寫出 `index.html`、`patterns.html`。
3. 用瀏覽器看過改到的畫面（手機寬度 400px 也要看）。本機預覽：`python3 -m http.server 8000` 後開 http://localhost:8000/ 。注意雲端功能只在 `*.github.io` 網域啟用，本機看不到廣場和雲端備份。
4. commit 訊息用中文，簡短說明給老師看得懂的改動。推到 `main` 後，GitHub Pages 約 1–2 分鐘更新。
5. 改了 `cloud/Code.gs` 時，GitHub 不會自動更新 Google 那邊：要請老師把整份程式碼貼到試算表的「擴充功能 → Apps Script」，**保留她自己那行 `TEACHER_PASSWORD`**，再「部署 → 管理部署作業 → 編輯 → 版本：新版本 → 部署」。如果部署網址變了，`src/vocab.html` 和 `src/patterns/page.html` 的 `const CLOUD={url:"..."}` 都要換。

## 程式架構重點（src/vocab.html）

- 沒有框架。`h(tag, attrs, ...kids)` 建 DOM；`render()` 重畫整個 `#view`。網址有 `#teacher` 時改顯示老師後台 `TeacherApp()`。
- 「我的背包」不在地圖上，是個人檔案旁的小按鈕（`.me-bag`，在 `updateHeader()`），冒險森林放在原本背包的位置。
- 介面是「動物村莊」：登入後是大地圖 `VillageHome()`（`villageSVG()`；底圖、建築、村長、學習方式圖示是 ChatGPT 畫的插圖，放在 `art/`（webp），設定在 `VIMG`（建築）、`VPOS`（位置）、`VAP`（村長站的位置）、`MIMG`（村長）；沒有插圖時會退回向量圖 `VBLD`、`vAnimal()`），點建築進入區域 `ZoneView()`。區域設定在 `ZONES`（`tab` 對應舊分頁：learn 單字訓練站、quiz 挑戰競技場、style 造型沙龍、draw 樂透屋、garden 開心農場、plaza 勇士廣場、tower 我的背包；句型騎士城連到 patterns.html。單字郵局（sets）只在老師後台的「單字郵局」按鈕；`lv` 為解鎖等級）。單字學校／競技場分層：`route.step` 為 grade → set →（mode）→ play，用 `go(zone, step)` 切換並推入瀏覽器歷史（手機返回鍵可用）。舊程式只要設定 `tab=...; render()`，`render()` 會自動換到對應區域。上方舊的分頁列、年級列、課別列都隱藏不用了。
- 等級：練習時（單字學校的 play、作答中的檢測、句型頁作答中）有操作，每 1 分鐘 `p.xp += 1`；`lvTotal(n)` 是升到 Lv n 的累積分鐘，`TITLES` 是稱號。`checkLevel()` 發升級獎勵（每級 1 張券、每 5 級一件稀有造型）並跳出升級視窗（作答中會等做完才跳）。改版前就有練習紀錄的帳號至少從 Lv4 開始。
- 全部狀態在 `S`，存在 localStorage 的 `"vocab-site"`；目前學生是 `P()`。改了學生資料要呼叫 `save()`（會更新 `p.u` 並排程雲端同步）。
- 雲端同步的欄位清單是 `PKEYS`，**vocab.html 和 patterns/page.html 各有一份，新增欄位兩邊都要加**。兩頁同網域、共用同一份 localStorage，靠 `storage` 事件互相更新。
- 題型與點數 `TYPES`：listen 10、meaning 15、speak 20、spell 30、order 40，用提示只拿一半。答對一半以上得 1 張抽獎券，全對 2 張；`p.quizCount` 累積到 100 次解鎖紋面（`earn:100` 的道具）。句型頁沿用同樣規則（填空 10、重組 15、找錯 15、改寫 20）。
- 道具 `ITEMS`：稀有度 N/R/SR/SSR/UR，季節道具用 MM-DD 區間，泰雅族道具附文化說明。造型只有一種畫風（flat），只有淺色主題。
- 小農場（`tab==="garden"`，`Garden()`；動物、蛋、鳥巢、植物是 ChatGPT 插圖 `art/a-*.webp`、`art/e-*.webp`、`art/p-*.webp`（植物圖已裁成 320×320、花盆同大小同位置，成長階段共用 p-stage0~3），尺寸表 `GIMG`，有圖就用 `gImg()` 畫，沒圖退回向量圖）：資料在 `p.garden`（`sun` 陽光、`pots` 3 個花盆、`nests` 3 個鳥巢、`pets`、`got` 圖鑑、`partner` 夥伴），用 `fixGarden()` 整理。物種清單 `GSP`（植物 9、動物 9，`r` 為 N/R/SR），圖案是 SVG：植物成熟樣子在 `PLANT_ART`、動物在 `PET_ART`，共用漸層在 `GDEFS`（啟動時插入頁面一次）。`gArt(id, 階段0–4)` 畫出各成長階段。檢測答對 1 題得 1 個陽光（單字站 `addSun`、句型頁 Results 也會加），照顧 1 次用 1 個；數值設定在 `G_NEED`、`G_PRICE`、`G_REWARD`、`G_DAY`、`G_MYST`。
- 1200 單字很多，清單採分頁（每頁 50）、例句點開才產生、搜尋有防抖。新增大量內容時注意效能。
- 語音：`say()` 用瀏覽器語音合成，`VOICE_RANK` 挑最自然的聲音。說的題型用 SpeechRecognition（Chrome／Edge 支援；嵌在別的網頁或預覽框裡時麥克風常被擋，要用正式網址測）。
- 成績送老師：Google 表單（`FORM`）＋ Apps Script 的 `action:'result'`。句型頁的紀錄代號是 `PAT-句型編號`。

## 單字資料格式

在 `src/vocab.html`：`LESSONS7`（七年級）、`LESSONS`（八年級）、`LESSONS9`（九年級）、`LESSONS1200`，以及各年級總複習 `ALL7/ALL8/ALL9/ALL1200`。順序由 `BUILTIN` 決定。每課：

```js
{"id":"G7L1","name":"第 1 課","grade":"7","builtin":true,"words":[
  {"w":"family","m":"家庭；家人","x":"I’m from a big family.","t":"我來自一個大家庭。","a":"family"}
]}
```
`w` 單字、`m` 中文、`x` 例句、`t` 例句中文、`a` 單字在例句裡實際出現的樣子（例如 child → children），用來在例句中標示單字。1200 表另有 `f`（完整詞性與中文）。課別 id 不可以重複，也不要改舊 id（學生的最佳成績和老師任務用 id 對應）。

## 句型資料格式（src/patterns/g*.txt）

```
@P 7-01|be 動詞 am / is / are|I am… / He is… / They are…     ← 編號|名稱|公式
!說明文字（一行一點，可多行）
EX|英文例句|中文翻譯                                          ← 至少 2 句
F|My brother ___ twelve years old.|is;are;am|0|解說         ← 填空：正確答案放第一個，答案欄固定 0
R|改成否定句|She is a teacher.|She is not a teacher.||可接受的另一種答案
O|中文句子|English sentence.                                 ← 重組：照空格切成字卡
E|He are my best friend.|are|is;am;be|解說                  ← 找錯：錯字|正確改法放第一個;其他選項
```
每個句型固定 4 題填空、3 題改寫、3 題重組、3 題找錯。改寫題比對時不分大小寫、忽略標點，縮寫和完整寫法都算對（don't = do not）。找錯的錯字如果在句子出現兩次，程式取最後一次。要「刪除」某字時正確選項寫 `(刪除 so)`。

## 注意事項

- 課本課文和插圖有著作權，網站公開在網路上：單字和自編例句可以，整篇課文不要放上來。
- 不要放學生個資或老師密碼到這個 repo（它是公開的）。
- 大改動前先確認老師要的範圍；小修正直接做完再說明。

## 進行中的工作（2026-12-15）

- **角色造型改用 ChatGPT 插圖（紙娃娃）**：老師正在請 ChatGPT 畫。規劃是把造型分開畫：衣服 `outfit-*.png`（只畫肩膀到胸口，形狀都跟 outfit-tee 一樣）、動物頭 `head-*.png`、髮型帽子 `hair-*.png`、臉部裝飾 `face-*.png`、配件 `acc-*.png`、背景 `bg-*.png`，檔名後半段就是 `ITEMS` 的 id（例如 `head-cat.png` → id `cat`）。先試做 7 張：outfit-tee、outfit-hero、head-cat、head-rabbit、hair-witch、acc-glasses、bg-sky，確認疊得齊再畫其他的。收到圖後：裁掉透明空白、轉 webp 放 `art/`，在 `avatarSVG()` 裡有圖的造型改用 `<image>`，位置用每一類的固定錨點（頭中心 (60,58)、半徑 28；身體在 y≥91），個別造型再微調；沒有圖的繼續用向量圖。學生已擁有的造型 id 不變。
- **進度（2026-12-15）**：16 件衣服插圖已收到。除了泰雅織衣，其他 15 件已放進 `art/outfit-*.webp`（ChatGPT 原圖 1536×1024，全部同一畫框，統一裁切 (251,245)–(1255,886) 再縮成寬 360），設定在 `OIMG`（有圖的衣服 id）和 `OBOX`（寬 86、上緣 y=76）。有插圖的衣服不畫向量的 `back`（披風已畫在圖裡）。泰雅織衣的圖已經畫好，但還在等老師確認，所以還沒放進網站。12 個動物頭也已放進 `art/head-*.webp`（原圖同一畫框、下巴都在 y≈950，統一裁切 (250,0)–(1286,960) 縮成寬 360），設定在 `HIMG`、`HBOX`（寬 72、上緣 y=19）。小狗、無尾熊原圖的臉畫得比較小，用 `HSCALE` 放大約 1.45 倍（老師指定；下巴位置不變）。有插圖的動物不畫向量的耳朵、臉、眼睛、`top`；向量的臉部裝飾（face）往下移 3 對齊插圖的眼睛。13 個髮型帽子也已放進 `art/hair-*.webp`（ChatGPT 這批不是同一畫框，依透明範圍各自裁切），設定在 `HRIMG`（每個：原圖寬、原圖高、上緣 y、可選的左右位移；棒球帽左移 3 下移 3、聖誕帽右移 5；比例統一「原圖 850px = 62」、水平置中），`hairImg()` 畫出。青蛙眼睛在頭頂，`HAIR_BEHIND` 讓髮型帽子改畫在青蛙頭後面並上移。13 個配件也已放進 `art/acc-*.webp`，設定在 `ACIMG`（每個：中心 x、中心 y、寬、高寬比），`accImg()` 畫出。泰雅族的彈弓、獵人陷阱圖也畫好了，但跟泰雅織衣一樣等老師確認，先沒放進網站（圖只暫存在對話裡，換新對話要請老師重傳）。小鬍子、星星臉貼也已放進 `art/face-*.webp`，設定在 `FCIMG`（中心 x、中心 y、寬、高寬比），`faceImg()` 畫出；紋面仍用向量圖。12 個背景也已放進 `art/bg-*.webp`（320×320，鋪滿 120×120），設定在 `BGIMG`、`bgImg()`。彩虹背景還沒有插圖（用向量圖）；泰雅山林的圖已畫好，等老師確認（同樣只暫存在對話裡）。
- **草地背景（2026-12-15／16）**：學生端每一頁（登入、村莊地圖、各區域、句型騎士城）整頁背景都用 `art/map.webp`（`body[data-route]::before`；句型頁在 page.html 設 `data-route="zone"`），上方沒有黃色長條，標題白字咖啡色描邊浮在圖上，卡片半透明圓角。進入區域後背景再蓋一層米白（75%）並模糊（`body[data-route="zone"]::after`），副標改咖啡色。區域裡的 `.panel` 和句型方格 `.pat-card` 改成深咖啡色（老師 2026-12-17 要求，淺色太多不好讀）：用 CSS 變數讓 --ink/--muted 在深色方格裡變淺色，裡面本身是淺底的小方塊（按鈕、選項、pill、成績卡等，清單在 vocab.html 的「深色方格裡本身是淺底的小方塊」那行）再改回深色；新增淺底元件時要加進那份清單。老師後台沒有 data-route，維持原樣。
- **最後一併處理（老師 2026-12-15 決定）**：角色保留動物、不換成人。等全部造型插圖放完後，做一張「12 動物 × 13 髮型帽子」總表給老師圈出不自然的組合，再個別調整（例如獨角獸戴髮型時不畫自己的前髮、兔子長耳朵露出帽子）；向量紋面也要對齊新的動物臉。
- **髮型下架（老師 2026-12-15 決定）**：人類髮型戴在動物上很怪，齊瀏海、刺刺頭、丸子頭、捲捲頭、妹妹頭、雙馬尾、彩虹瀏海、呆毛都加上 `off:1`（`shown()`、`obtainable()`）：商店、抽獎、升級獎勵、圖鑑都不再出現，新學生拿不到；已經擁有的學生還能在造型沙龍穿。呆毛已不是預設造型。「髮型」分類改名「頭飾」，現在只剩帽子（毛線帽、棒球帽、魔法帽、南瓜帽、聖誕帽）。2026-12-17 新增 8 個頭飾插圖：蝴蝶結、小花髮夾、運動頭帶（N）、草帽、貝雷帽、廚師帽（R）、花圈、海盜帽（SR，扭蛋機）；HRIMG 一樣用「原圖 850px = 62」換算。
- **樂透屋機器插圖（2026-12-17）**：夾娃娃機、扭蛋機、寶箱改用 ChatGPT 插圖 `art/draw-{claw,capsule,chest}.webp`，設定在 `DRAW_IMG`（獎品球出現的位置 x%、y%、往下掉的距離）；`machineArt()` 有圖就畫圖（搖一搖再掉出獎品球），沒圖退回向量動畫。
- **競賽與交易（2026-12-25）**：勇士廣場（Lv4）分成「廣場／競賽／交易」三個分頁（`plazaView`）。競賽：單字對戰（`duel`，兩人同一課同樣 10 題，用種子 `compQuestions()` 出題，比答對題數、一樣多比秒數，贏的領 1 張券、每天最多 3 次）、老師後台「限時挑戰」開的全班挑戰（`live`，前三名 3/2/1 張券；村莊地圖上 `GameBanner()` 提醒，不受等級限制）、每週班級排行榜（用 Apps Script「練習紀錄」的得分加總，週一重算，上週前三名領 3/2/1 張券）。交易：交換造型（同稀有度、對方答應才成交，一天沒回覆自動取消；`off`、`free`、`earn` 的造型不能換）、送禮物（1 張券或 5 個陽光，每天送 2 次、每人每天收 3 份）。作答畫面是蓋在頁面上的 `cpDraw()`。雲端在 `Code.gs` 新增「競賽」「交易」「每週排行獎」三個分頁；學生端用 `p.settled`（已同步欄位）記住哪些交易、獎勵已經算過，避免重複加減。本機測試：scratchpad 的 `gas.js` 可以在 Node 裡執行 Code.gs。測試捷徑：座號 98、99（任何班級）和 `TESTERS` 裡的帳號（目前 802-16，老師指定）是測試帳號（`isTester()`、`openLv()`），所有區域不用等級、新建時多給 10 張券和 500 點；測完請老師到試算表「雲端帳號」刪掉那兩列。
- **冒險森林（2026-12-25）**：地圖中間新建築（`ZONES` 的 forest，`tab:"adventure"`，Lv3），原創的橫向跳躍遊戲 `Forest()`／`playAdv()`，用 canvas 畫（`advDraw()`）。主角是學生自己的角色：`advMakeSprite()` 把 `avatarSVG()`（`avNoBg` 去背景）連同插圖轉成圖片。關卡用種子產生（`advLevel()`，同一課同一關地形固定），3 關（`ADV_STAGES`，要先過前一關）。撞問號磚（每關 8 個）出 `compQuestions()` 的題目，答對金幣 +3、答錯扣愛心；終點拼字。過關 1 張券、全對又拼對 2 張，每天最多 `ADV_DAILY`（6）張；答對 1 題 10 點＋1 陽光、金幣 1 枚 1 點。紀錄在 `p.adv`（best 星星、day 當天券數，已加進兩頁的 `PKEYS`）。建築目前是向量圖 `VBLD.forest`、村長是向量企鵝；等老師的 `b-forest.webp`、`m-penguin.webp`。
- **冒險森林三個遊戲（2026-12-30）**：森林入口先選遊戲（`FOREST_GAMES`）：跳躍闖關（原本的 `playAdv`）、湖邊釣魚（`playFish`，3 分鐘 `FISH_TIME`，答對釣一條魚，魚種 `FISH`（12 種含舊雨鞋，向量圖 `fishSVG()`），每答對 3 題釣竿升級（`FISH_ODDS`），偶爾有幸運魚餌／閃亮魚鉤／沙漏；15 公斤 1 張券、45 公斤 2 張；圖鑑 `p.adv.fish`、紀錄 `p.adv.fishBest`）、魔法射擊（`playShoot`，canvas；一場 `SH_Q` 15 題，答對 1 題 5 發魔法彈，點畫面往那裡射，怪物碰虛線扣愛心；20 分 1 張券、40 分 2 張；紀錄 `p.adv.shootBest`）。三個遊戲共用每天 `ADV_DAILY` 張券。釣魚和射擊共用外框 `mgShell`／`mgClose`／`mgAsk`／`mgReward`，目前的遊戲存在 `fg`（`mg` 已被配對遊戲用掉）。插圖（2026-12-30）：魚 `art/fish-*.webp`（`fishArt()`）、怪物 `art/foe-{slime,bat,rock}.webp`、釣魚背景 `art/bg-fish.webp`（直式 2:3 的 `.fs-stage`，主角、釣竿、浮標用百分比放在碼頭上；手機太窄時靠左裁掉右邊）、射擊背景 `art/bg-shoot.webp`（`shDraw` 讓圖裡草地 y≈810 對齊主角）、跳躍闖關三關遠景 `art/adv-bg{1,2,3}.webp`（`advBg`，左右交替翻面鋪開避免接縫）。
- **新衣服（2026-12-28 放進網站）**：睡衣、雨衣（N）、廚師服、水手服（R）、騎士盔甲（SR）、星空法師袍（SSR）。這批原圖不是同一畫框，各自依透明範圍裁切成寬 360，高寬比記在 `ORATIO`（法師袍比較長）。
- **新造型插圖（2026-12-28 放進網站）**：動物頭 倉鼠、小綿羊（N）、小鹿（R）、小恐龍（SR）、雪豹（SSR）（原圖同畫框，下巴對齊 953 再用舊的裁切；小綿羊 `HSCALE` 0.9）；頭飾 貓耳髮箍（N）、學士帽、偵探帽（R）、維京頭盔（SR）；配件 紅氣球、英文小書（N）、金牌（R）、魔法棒（SR）；臉 愛心腮紅（N）、海盜眼罩（R）；背景 教室（N）、冒險森林（R）、海底世界（SR）、糖果屋（SSR）。冒險森林建築改用 `art/b-forest.webp`（`VIMG.forest`）。還缺：m-penguin（森林村長）、彩虹背景。
- **新造型清單（2026-12-25 給老師）**：衣服 pajamas、raincoat、chef、sailor、knight、wizard；動物頭 hamster、sheep、deer、trex、snowleopard；頭飾 catears、grad、detective、viking；配件 balloon、book、medal、wand；臉 hearts、eyepatch；背景 classroom、woods、ocean、candy。檔名就是 `類別-id`，等老師請 ChatGPT 畫好再放。
- 泰雅族紋面（ptasan-m、ptasan-f）和泰雅織衣：AI 容易畫錯，要老師（最好請族人）確認過才換；不確定就保留向量圖。
- 處理 ChatGPT 圖片的方法：上傳的 PNG 都是透明背景；用 Pillow 依透明範圍裁切、縮到需要的寬度、存成 webp（quality 86）。植物圖用「找出橘色花盆再對齊」的方式統一花盆大小位置（見 git 紀錄 0cf16ab 的做法）。
