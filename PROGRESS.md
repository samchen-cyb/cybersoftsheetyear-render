# 喜氣羊羊 2027 開發紀錄

- 單號未提供。目標為移除狼來了、羊圈抽獎、魔杖對決、羊來運轉快問快答，同步更新玩法文件。
- 已完成前後端、機器人、本機 app 與 Word 更新。後台保留現場主控台、關卡編排、羊群心理學題庫。
- 本機驗證已完成，無卡點。本次交付包含 Git 提交及推送至 origin/main，不含 Render 部署。
- 下一步若要上線，須另行安排部署。舊存檔應先備份，移除的題庫、決賽名單與中獎資料不會寫入新版存檔。

## 檔案與用途

| 位置 | 檔案與修改 |
|---|---|
| source/ClientApp/src/services | IGameClient.ts、gameEngine.ts 同步七關、指令和舊存檔過濾。移除 defaultQuiz.ts。signalrClient.ts、mockGameClient.ts 移除專用事件與操作。mockBots.ts、tapBatcher.ts 移除專用操作與連點。 |
| source/ClientApp/src/pages | admin/AdminPage.tsx 移除快答、抽獎分頁與專用設定。play/PlayPage.tsx、play/FunPads.tsx 移除四款操作。DevSvg.tsx 更新角色展示。 |
| source/ClientApp/src/pages/host | HostPage.tsx、Transitions.tsx 調整舞台、規則與排名。audio.ts、music.ts、sound.ts 移除專用配樂與狼嚎，保留閃電羊使用的 wolfGreen。移除 games 下的 DuelStage、WolfStage、QuizStage、LotteryStage、PenCanvas 元件。 |
| source/ClientApp/src | lib/rules.ts、lib/haptics.ts 移除專用規則與震動。components/svg 的 Fun.tsx、Props.tsx、Wolf.tsx 及 index.css、styles/tokens.css 移除專用圖像、動畫與過時註解，保留共用選項圖形。 |
| source/Server/Game | Contracts.cs、GameHub.cs 同步七關與操作。GameEngine.cs、GameEngine.Games.cs、GameEngine.Fun.cs 移除四款邏輯和計分。GameEngine.Views.cs 過濾舊關卡、完成紀錄與失效階段。GameLoop.cs 同步存檔註解，移除 DefaultQuiz.cs。 |
| 機器人及文件 | source/tools/loadtest/play-bots.mjs 和「如何加入測試機器人說明.txt」同步七關。source/README.md 和 source/ClientApp/public/audio/README.txt 更新操作與曲目。原 Word 更新為七關、18 組圖示，保留系統連結表。 |
| app | 更新 YearEndRanch.dll、wwwroot 的入口、音樂說明、前端資源與對應壓縮檔，移除舊版雜湊檔。 |

## 本機驗證

- npm ci、npm run build、dotnet build 和 dotnet publish -c Release 均通過。node --check 通過。專案未提供 verify.ps1。
- 用隔離舊存檔驗證保留玩家與 85 分、無效階段回大廳、拒絕新增四款舊關卡。模擬引擎另測重複關卡、保留順序及過濾後為空時還原預設七關。
- 在本機 app 使用 Chrome、SignalR、32 隻機器羊和一個手機尺寸頁面驗證後台、報到、試玩、七關、每關 Top 10、累積榜與回到大廳。用主持人指令提前結束部分回合，冰淇淋結束後有 6 筆遲到操作被拒，流程正常。未實測實體手機感測器。
- Word 使用遮罩登入資料的副本檢查 19 頁，核對七關順序、圖號、圖片與原系統連結表。

## 閃電羊反應力修正

- 已確認五輪預設空值被當成漏按。後續依最新需求改採最快單次成績。
- 已完成三輪、試玩、提前結束及文件排版驗證，無卡點。
- 需求更新為正式局 3 輪取最快 1 次，試玩維持 2 輪。同步更新兩套引擎、手機、舞台與文件。
- GameEngine.Party.cs 與 gameEngine.ts 只計已按或結束的輪次。IGameClient.ts 保留既有 avg 欄位名稱以維持介面，內容為最快單次成績。搶按及漏按仍以 1000 ms 計。
- FlashStage.tsx、Transitions.tsx、PartyPads.tsx、PlayPage.tsx 改顯示最快成績。rules.ts、source/README.md、Word 第 9 和 14 頁同步規則，圖 12、13 分別展示紅燈與綠燈的大螢幕和手機。已核對 19 頁。
- npm run build、dotnet build、dotnet publish 均通過。app 同步 DLL、入口、前端資源和壓縮檔。本機 Chrome 與 SignalR 三輪實測 254、301、200 ms，最後為 200 ms。試玩紅燈提前結束保留第一輪 254 ms。模擬引擎 9 組測試通過。

## Host 大廳移除玩家後仍顯示羊

- 單號未提供。目標為讓 Host 草地同步 Admin 移除操作，保留其他羊的位置與新玩家進場動畫。
- 已用 LobbyView 重現人數歸零後仍有羊、部分移除後名單不符，以及延遲加入事件造成殘留的情況。
- 已修改 Lobby.tsx，依 snapshot.lobby 的玩家 ID 保留位置並補位。PlayersJoined 僅觸發音效。元件模擬 6 項通過。
- npm run build、dotnet build 與 dotnet publish 通過。已同步 app/wwwroot 入口、JS 及壓縮檔。專案沒有 verify.ps1。
- 已用隔離的 app 副本、Chromium 和 SignalR 實測。兩人進場，依序移除至零人，再以同一員工編號重新進場並移除。Host 全程未重整，人數與畫面羊隻數均為 2 → 1 → 0 → 1 → 0，未移除的羊位置不變，未發生瀏覽器錯誤。
- 本機驗證結束，無卡點。交付範圍包含提交及推送至 origin/main，不含 Render 部署。既有頁面需載入新版前端才會生效。

## 數羊加難度與羊群心理學題庫

- 單號未提供。目標為數羊加入向左 −1、黃金羊 +2 並縮短時間，羊群心理學增加題目。
- 數羊改由 makeFlock（gameEngine.ts）與 MakeFlock（GameEngine.Games.cs）產生 28～34 隻羊，跑羊約 18 秒（原約 31 秒），作答 10 秒（原 15 秒）。Jump 新增 v，揭曉新增 tally。手機改為 −1、+1、+2 三鍵。
- 羊群心理學預設題庫由 5 題增為 30 題，每局出 8 題（選項 herdPerRound，後台可調 1～20），依序取未出過的題目（存檔欄位 HerdPlayed）。
- 兩套引擎各產生 4 萬局羊群，答案、隻數與累計不為負均正確。本機以 100 隻機器羊、大螢幕、手機與後台頁面實測數羊與四局羊群心理學，無頁面錯誤。
- 舊存檔沿用原題庫，需按「還原預設 30 題」才會換成新題庫。
- 未部署 Render。

## 精簡為五種遊戲、數羊分兩關

- 單號未提供。移除擠冰淇淋大賽與閃電羊反應力，更換預設關卡名稱，調整賽跑、羊群心理學與數羊。以上各節提到這兩款遊戲的內容為當時紀錄。
- 移除兩款遊戲的前後端、機器羊、配樂 wolfGreen 與 three 套件。刪除 softServe.ts、swirl3d.ts、SwirlImage.tsx、IcecreamPad.tsx、IcecreamStage.tsx、FlashStage.tsx。
- 預設名稱放在 IGameClient.ts 的 STAGE_NAMES，後台自訂名稱優先。
- Stage 新增 level（1 或 2，只有數羊使用），預設清單為數羊關卡一、關卡二、羊群心理學、賽跑、畫圓、剪羊毛，共六關。
- 賽跑移除 raceMode 與狂點模式，限時 30 秒、80 下到終點。讀不到感測器的手機保留限速加速鍵。羊群心理學每題 8 秒。
- 舊存檔載入時移除兩款遊戲、保留順序與自訂名稱，並把單一數羊拆成兩關。
- npm run build、dotnet publish 通過。羊群產生器 8 萬局正確（模擬引擎）。本機 app 以機器羊、大螢幕、手機與後台頁面實測，無頁面錯誤。搖晃以模擬事件測試，未實測實體手機。
- 未部署 Render。
