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
