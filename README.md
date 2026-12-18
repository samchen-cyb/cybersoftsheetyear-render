# 喜氣羊羊 2027 經貿牧場

公司尾牙用的多人即時遊戲（ASP.NET Core 10 + SignalR + React）。

| 資料夾 | 內容 |
|---|---|
| `source/` | 原始碼：`ClientApp/`（前端）、`Server/`（後端），開發與建置方式見 `source/README.md` |
| `app/` | 建置好的伺服器檔案，Render 用 `Dockerfile` 直接部署這個資料夾 |

更新部署檔：

```bash
cd source/ClientApp && npm ci && npm run build        # 輸出到 source/Server/wwwroot
cd ../Server && dotnet publish -c Release -o ../publish
# 再把 source/publish 的 YearEndRanch.dll、.deps.json、.runtimeconfig.json 和 wwwroot/ 複製到 app/
```

Render 的服務設定是手動部署（`autoDeployTrigger: off`），推上 GitHub 後要到 Render 按 Deploy 才會上線。

## 壓力測試：機器羊

`source/tools/loadtest/play-bots.mjs` 會放一群機器羊連進遊戲，自動玩後台正在進行的關卡，真人可以同時用手機一起玩。主持人照常在 `/admin` 操作。需要 Node.js 18 以上。

```bash
cd source/tools/loadtest
npm install
node play-bots.mjs --url https://cybersoftsheetyear-render.onrender.com --count 200
# 測完把機器羊從玩家名單移除（需要後台 PIN）
node play-bots.mjs --url https://cybersoftsheetyear-render.onrender.com --remove --pin 你的PIN
```

- 每 5 秒印一行：在線人數、伺服器回應時間（平均／最慢）、錯誤數、目前關卡。
- 機器羊的員工編號是 `BOT001`～，暱稱「機器羊001」～，身分存在 `bots-<主機>.json`，再跑一次會用同一批羊，不會一直多出新玩家。`--remove` 只移除 `BOT` 開頭的玩家。
- 新舊版本的擠冰淇淋都會玩（舊版擠到目標線、新版繞圈疊高）。
