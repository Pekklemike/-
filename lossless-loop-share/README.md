# Looproom — 無損循環音頻分享網站

這是一個可部署的 MVP 網站原始碼。功能：
- 任何訪客都可以上傳 WAV，建立獨立分享連結。
- 任何持有連結的人不需登入即可播放。
- 原始 WAV 檔案直接存放在 Supabase Storage，不轉成 MP3、不重新壓縮。
- 使用 Web Audio API 的 AudioBufferSourceNode 原生 loop，播放到 buffer 結尾後直接回到起點，不靠 setTimeout 或播放結束事件重新啟動。
- 支援播放、暫停、拖曳進度、音量、循環開關、複製分享連結。
- 支援標準 PCM WAV（16/24/32-bit integer、32-bit float）；目前不接受 MP3/AAC/FLAC 上傳，避免瀏覽器解碼支援不一致及有損轉碼。

## 1. 建立 Supabase 專案
1. 到 https://supabase.com 建立免費專案。
2. 開啟 SQL Editor，貼上並執行 `supabase.sql`。
3. 到 Project Settings → API，複製 Project URL 和 anon/public key。

## 2. 本機設定及啟動
需要 Node.js 20 或更新版本。

```bash
npm install
```

複製 `.env.example` 為 `.env`，填入：
```env
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```

再執行：
```bash
npm run dev
```

## 3. 部署到 Vercel
1. 將此資料夾上傳到 GitHub repository。
2. 在 https://vercel.com 新增專案並匯入 repository。
3. Framework 選 Vite（通常會自動偵測）。
4. Build command：`npm run build`；Output directory：`dist`。
5. 在 Vercel Project Settings → Environment Variables 加入：
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
6. Deploy。之後可使用 Vercel 網址分享音頻連結。

## 4. 重要限制與正式上線前建議
- 目前單檔上限 100 MiB，並在 Supabase bucket 層設定限制；實際額度取決於你的 Supabase 方案。
- 此版本採公開匿名上傳政策：任何人都可以上傳及建立分享資料。公開檔案也可能被轉發或直接下載，並非私密儲存。
- 公開匿名上傳容易遭濫用。正式公開給大量使用者前，建議加上 CAPTCHA、IP/使用者速率限制、濫用檢舉、每日上傳額度，以及伺服器端檔案格式驗證。
- 瀏覽器和作業系統可能進行取樣率轉換；網站保留原始 WAV，但無法保證每台裝置 DAC bit-perfect。
- 真正「無間隙」播放與「聽感無縫」不同。Web Audio loop 避免程式重啟造成的間隙；若原始 WAV 的首尾波形不連續，仍可能聽見 click 或音色跳變。
- 手機瀏覽器通常要求使用者先點擊播放，才能啟動音訊。
- WAV 是未壓縮 PCM，音質無損但檔案比 FLAC 大。此 MVP 優先保證跨瀏覽器可解碼與循環播放一致性。
