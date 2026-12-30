# How to basic 筆記 (HTBnote)

AI、系統架構、產品設計與增長知識庫 — 採用 **Astro SSG + Notion 同步引擎 + 每日自動上架排程 + Cloudflare Pages 免費托管**。

## 核心功能

- **1:1 還原 `htbnote.com` 介面與功能**：三欄式 Notion 風格排版、深／淺色模式、繁體／简体即時轉換、四大 AI 模型即時榜單、`⌘K` 站內搜尋、隨機抽一篇、必讀精選 5 篇、彩色標籤索引、文章目錄（TOC）、列印樣式。
- **SEO 最佳化**：全靜態 HTML 預渲染（SSG）、獨立 Meta / OG / Twitter Card、JSON-LD（`WebSite`、`Article`、`BreadcrumbList`）、自動生成 `sitemap-index.xml` 與 `rss.xml`。
- **Notion 同步與每日自動上架（1 篇／日）**：
  - 自動比對原本 `htbnote.com` 已上架的 349 篇文章，全部直接上架。
  - 其餘 Notion 內未上架文章自動進入排程佇列，每日 **香港時間 10:00** 由 GitHub Actions 自動上架 1 篇並觸發 Cloudflare Pages 重新部署。
- **內建 CMS 後台（`/admin`）**：
  - 一鍵觸發 Notion 同步、調整未上架排程順序、手動立即上架或暫停、管理必讀精選，以及設定日後推廣 SaaS 產品的 SEO CTA 卡片。

---

## 部署步驟（GitHub + Cloudflare Pages 免費托管）

### 1. 設定 GitHub Repository Secrets
到 GitHub Repo → **Settings → Secrets and variables → Actions → New repository secret**：
- `NOTION_TOKEN`：你的 Notion Internal Integration Token（需已連接至 `HTB-note` 頁面）。
- `ARTIFICIAL_ANALYSIS_API_KEY`（可選）：用於每 6 小時自動抓取 Artificial Analysis 最新 AI 模型分數。

### 2. 連接 Cloudflare Pages（免費）
1. 登入 [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages → Create → Pages → Connect to Git**。
2. 選擇本 GitHub Repo（`Mk7676R8/htbnote`）。
3. Build 設定：
   - **Framework preset**: `Astro`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
4. 到 Cloudflare Pages 專案 → **Settings → Environment variables** 新增：
   - `ADMIN_PASSWORD`：登入 `/admin` CMS 後台的密碼。
   - `GITHUB_TOKEN`：GitHub Personal Access Token（Fine-grained PAT，需授予本 Repo 的 `Contents: Read and write` 與 `Actions: Read and write` 權限）。
   - `GITHUB_REPO`：`Mk7676R8/htbnote`
   - `SUBSCRIBE_WEBHOOK_URL`（可選）：接收電郵訂閱名單的 Webhook（如 ConvertKit / Beehiiv / Make / Zapier）。

---

## 本地開發指令

```bash
npm install
NOTION_TOKEN=ntn_xxx npm run sync:notion   # 從 Notion 同步文章
npm run publish:daily                      # 發布排程佇列下一篇文章
npm run dev                                # 本地預覽
npm run build                              # 建置靜態網站到 dist/
```
