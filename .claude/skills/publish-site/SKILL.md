---
name: publish-site
description: 網站改完要建置、檢查並上傳到 GitHub Pages（讓學生看到新版本）時使用；也包含製作網站 QR code。
---

# 建置與上傳

1. `python3 tools/build.py`。有錯誤就先修，不要跳過檢查。
2. 預覽：`python3 -m http.server 8000`，用瀏覽器開 http://localhost:8000/ 和 /patterns.html，至少看：
   - 這次改到的畫面（桌機寬度和手機 400px 各一次）
   - 瀏覽器主控台沒有紅色錯誤
   - 登入 → 學習 → 檢測做一次 → 結果頁能出現
3. 確認沒有密碼或學生個資進到檔案：`git diff` 看一遍，`cloud/Code.gs` 的 `TEACHER_PASSWORD` 必須還是 `'請改成你的密碼'`。
4. `git add` 改到的 `src/`、`cloud/`、`tools/` 檔案和建置出的 `index.html`、`patterns.html`，用中文寫 commit 訊息，推到 `main`。
5. 告訴老師：改了什麼、大約 1–2 分鐘後重新整理網頁就會看到。如果改了 `cloud/Code.gs`，提醒她要到 Apps Script 貼上並部署新版本（保留她自己的密碼那行）。

## QR code
需要時用 Python 的 `qrcode` 套件（`pip install qrcode pillow`）產生，黃底（#ffc83a）白框、上方寫網站名稱、下方寫「掃描 QR code 開始練習」，字型用 Noto Sans CJK TC。做完用 OpenCV 的 `QRCodeDetector` 解碼一次，確認網址正確再交給老師。
