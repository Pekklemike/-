# Looproom v2.1 — Private Library + Drag & Drop + Custom Domain

## 本版更新
- 私人 Library：只有登入的擁有者能管理 Project 和音軌。
- Project 私人預設；可個別開啟分享，訪客持分享連結即可聆聽。
- WAV 拖放上傳區：可直接拖入多個 WAV，也可點擊選取；會合併檔案佇列並避免重複加入。
- 保留原始 PCM WAV，不轉碼；單檔上限 100 MiB。
- Supabase Auth 使用 Email / 密碼登入。若要取消註冊後的 Email 驗證，請依下方 Supabase 設定操作。
- 支援綁定自訂網域，例如 `looproom.com`（網域需先由你註冊/持有，並在 Cloudflare Worker 綁定）。

## A. Supabase：取消 Email 驗證
1. 登入 Supabase Dashboard，選擇目前 Looproom 使用的專案。
2. 進入 **Authentication → Sign In / Providers → Email**（部分 Dashboard 版本顯示為 Authentication → Providers → Email）。
3. 將 **Confirm email / Email confirmations** 關閉並儲存。
4. 保持 Email provider 啟用。關閉 Confirm email 代表註冊後不必點驗證信即可登入；它不等於關閉密碼登入。
5. 回到 Looproom 首頁，選「還沒有帳號？建立帳號」，用你的 Email 和密碼註冊。確認可直接進入 Library。
6. 如果這個 Library 只打算由你一人管理，完成自己的帳號註冊後，可在 **Authentication → Settings / User Signups** 關閉 **Allow new users to sign up**。這會阻止其他人再註冊；不要在建立自己的帳號前關閉。

> 若你之前已建立帳號，不需要重新註冊；關閉 Confirm email 後直接登入即可。這個設定不會自動驗證或改動已存在的帳號。

## B. Cloudflare：把網站改成 looproom.com
先確認你已註冊並擁有 `looproom.com`。如果尚未購買，需先在 Cloudflare Registrar 或其他網域註冊商查詢可用性並註冊；程式碼不能代替購買網域。

1. 登入 Cloudflare Dashboard，選擇目前部署 Looproom 的帳號。
2. 開啟 **Workers & Pages → Workers → loop**（Worker 名稱以你目前部署的 `loop` 為準）。
3. 進入 **Settings → Domains & Routes**，選 **Add → Custom Domain**。
4. 輸入 `looproom.com`，依畫面指示完成 DNS 設定。Cloudflare 會為該 Worker 建立所需 DNS 記錄及 TLS 憑證。若網域在其他註冊商，先依 Cloudflare 指示將網域 DNS/Nameservers 設定到 Cloudflare；以 Dashboard 顯示的指示為準。
5. 建議也新增 `www.looproom.com` 作為 Custom Domain，並設定轉址至 `https://looproom.com`（可用 Cloudflare Redirect Rule）。
6. 完成後用 `https://looproom.com` 測試首頁、登入、上傳及分享連結。分享連結會自動使用當前網域產生。

### 更新 Supabase Auth 網址白名單
完成網域綁定後，到 Supabase → **Authentication → URL Configuration**：
- **Site URL** 設為 `https://looproom.com`
- **Redirect URLs** 加入 `https://looproom.com/**` 和 `https://www.looproom.com/**`（若未使用 www 可只加主網域）
- 保留目前舊的 `https://loop.mikepekkle.workers.dev/**` 一段時間，確認新網域正常後再視需要移除。

## C. 更新 Cloudflare 部署原始碼
1. 解壓縮本 ZIP。
2. 將 `lossless-loop-share` 內檔案覆蓋到目前 GitHub repository 對應位置。
3. 保留現有 Cloudflare 環境變數 `VITE_SUPABASE_URL` 和 `VITE_SUPABASE_ANON_KEY`，不要把 Secret 或 `service_role` key 放進前端或 GitHub。
4. Cloudflare 自動重新部署成功後，先用原網址測試，再綁定新網域。
5. 本版只改前端上傳操作、說明文件和 favicon，不要求重建 Supabase 專案，也不需要重新執行會變更資料庫的 SQL migration。

## WAV 格式與上傳
- 只接受 PCM WAV（16 / 24 / 32-bit integer、32-bit float），單檔最多 100 MiB。
- 可拖曳多個 WAV 到 Project 的虛線上傳區，也可點擊區域選取多個檔案。
- 加入佇列後按「開始上傳」。
- 不會轉碼成 MP3；保留原始 WAV。

## 本機測試
需要 Node.js 20+：
```bash
npm install
npm run build
npm run dev
```

## 注意
- 自訂網域必須由你註冊/持有；`looproom.com` 是否可註冊及價格需以註冊商即時查詢為準。
- 關閉 Email confirmation 會降低註冊時的 Email 所有權驗證。若 Library 只供自己使用，建議建立自己的帳號後關閉新使用者註冊。
- 拖放上傳仍受 Supabase Storage 配額、單檔限制及 RLS 權限影響。

## v2.2 navigation update

When a visitor opens a track from a shared Project page, the player now shows **返回分享頁** and returns to that exact Project. The track URL carries a validated `from=/project/<share-token>` return path. Tracks opened from the private Library continue to show **我的 Library**.
