# My Trips 手機通知

這個 Worker 獨立於 snow-forecast-maps。請保留原有地圖服務。

## 部署

在已安裝 Node.js 22 或更新版本的電腦解壓縮後，在包含 wrangler.toml 的資料夾開啟終端機。使用原始碼庫時，先進入 server/push。

```sh
npm ci
npx wrangler@4 login
npx wrangler@4 deploy
```

登入時請選擇原本使用 ming30257814.workers.dev 的帳戶。毋須分享密碼、驗證碼或權杖。Worker 使用 SQLite Durable Objects 的 alarm 排程，首次使用會在專用物件內生成 VAPID 金鑰。請勿重設或刪除金鑰。留意 Cloudflare 方案的用量及額度。

預期網址為 https://snow-forecast-reminders.ming30257814.workers.dev/ 。若實際網址不同，請同步修改網站 data/bus-reminders.js 的 endpoint 後再發布網站。僅允許 https://jason33254.github.io 來源。單獨瀏覽 Worker 網址會被拒絕，屬正常行為。

## 手機驗收

1. 確認含提醒功能的網站已發布。iPhone 使用 iOS 16.4 或以上，透過 Safari 分享選單加入主畫面，再從主畫面開啟。主畫面 App 可能使用獨立儲存空間，請先確認 My Trips 內有行程。
2. 在 My Trips 選擇滑雪日及雪場，選公共交通，展開班次與尾班車提醒。沒有內置班表時可以手填發車時間。
3. 選擇提前時間並按開啟手機推送，允許通知。以手填當地日本時間 12 分鐘後出發、提前 10 分鐘作測試，預期約兩分鐘後收到。再試取消推送和轉自駕。
4. 手機離線、專注模式及系統節電可能延遲通知。提醒根據已選班表，不跟蹤即時巴士。Google Maps 不會回傳班次。日曆匯出後需自行更新，避免重複通知。

## 資料

啟用後，排程服務會收到 Web Push 訂閱端點和公開加密資料、語言、雪場代號、班次類型、發車時間及提前分鐘。住宿、位置與備註不會發往排程服務。每次同步替換該訂閱的排程，最後一項完成或取消時清除。請先取消通知再清除瀏覽器資料。每部裝置最多 150 項，限未來 366 天內。正式推廣前請按實際用量設定 Cloudflare 速率限制。
