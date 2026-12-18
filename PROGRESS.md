# 喜氣羊羊 2027 七關版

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
