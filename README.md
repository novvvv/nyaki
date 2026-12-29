# Nyaki (ニャキ)

**日本語** · [한국어](README.ko.md)

> ミニマルな単語帳アプリ。

外国語の勉強が好きで、単語アプリをいくつも使ううちに、自分専用の単語帳を作ることにしました。

単語の登録から復習まで、自分が毎日使うことを前提に作っている進行中のプロジェクトです。

---

## 画面

<p>
  <img src="docs/screenshots/mac-chat.png" alt="Mac のチャット画面" width="64%" />
  <img src="docs/screenshots/mac-review.png" alt="Mac の復習画面" width="32%" />
</p>

<sub>macOS アプリ。左はキャプチャした文を読み取ってニャキに質問した画面、右は復習画面。</sub>

---

## 主な機能

- **単語帳:** フォルダ分け、単語の CRUD、タグ、お気に入り、カード写真、例文・発音・メモ
- **間隔反復学習 (SM-2):** アルゴリズムによる復習スケジューリング、決めた時刻に復習通知
- **ニャキ AI チャット:** Claude Haiku に単語や文を質問、Mac とスマホで会話履歴を共有
- **画面の文字読み取り (macOS):** キャプチャした範囲を端末内で OCR・翻訳し、ニャキが解説。回答からそのまま単語を保存
- **スマホアプリ:** nyaki.kr/app をホーム画面に追加して使用、単語帳の写真から単語を追加 (試験中)
- **ゲーミフィケーション:** 出席チェックと今日のタスク、報酬として AI チケットを付与
- **ウェブ専用:** 単語パックのダウンロードと、PC 向けに最適化した単語帳編集

---

## Tech Stack & Skills

### Web (Frontend)
- **Stack:** Next.js 16, React 19, TypeScript, Tailwind CSS 4, Firebase Auth, PWA, Web Push
- **Skills:**
  - ローカルストレージに依存せず、サーバー (API) を原本として直接通信するビューア／エディタの実装
  - PC ウェブとスマホのホーム画面アプリ (PWA) を一つの Next.js プロジェクトで提供し、Web Push で復習通知を受信

### Desktop (macOS)
- **Stack:** Electron, Swift (Apple Vision, Translation)
- **Skills:**
  - 画面で選んだ範囲を Apple Vision で端末内 OCR し、Apple 翻訳で韓国語に訳す流れ（通信・外部送信なし）
  - macOS 15 では翻訳セッションを SwiftUI のビューからしか取得できないため、見えないウィンドウの中で翻訳する小さな Swift ヘルパーを作り、Electron から呼び出す
  - 常に最前面の透明ウィンドウで、ニャキと吹き出しの上だけクリックを受け、それ以外は背後のウィンドウへ通す処理

### Backend
- **Stack:** FastAPI, Python, PostgreSQL, SQLAlchemy 2, Alembic, Anthropic API, pywebpush
- **Skills:**
  - `(id, user_id)` 複合主キーによるユーザー分離と、Firebase Auth 連携のトークン検証
  - AI の呼び出しごとにチケットを差し引き、使用量と API コストに上限を設定

### インフラ・デプロイ (DevOps)
- **Stack:** AWS Lightsail, Docker Compose, Caddy, Cloudflare Workers, Cloudflare R2, GitHub Actions
- **Skills:**
  - GitHub Actions と rsync による自動デプロイパイプラインの構築
  - コードの push 時に API コンテナだけを独立して再ビルドする最適化

---

## アーキテクチャ

<img src="docs/diagrams/web-architecture.ja.svg" alt="ウェブのアーキテクチャ" width="100%" />

<sub>ウェブの画面は Cloudflare Workers が返し、データはブラウザが Lightsail の API を直接呼ぶ。カード写真は署名付き URL で R2 と直接やり取りする。
Mac アプリも同じ API を使い、AI への質問と復習通知もこのサーバーで処理する。
ウェブのデプロイはローカルから手動で行い、API のデプロイは GitHub Actions がテストを通してから自動で行う。</sub>

---

## 構成

```
nyaki/
├── web/     Next.js ウェブ (スマホアプリは src/app/app)
├── desktop/ Electron の Mac アプリ (OCR・翻訳は native/ の Swift)
├── api/     サーバー (FastAPI + Postgres)
└── docs/    運用ドキュメント、アーキテクチャ、企画
```

## 実行

```bash
# サーバー (環境変数は api/README.md を参照)
cd api && docker compose up --build     # http://localhost:8000/docs

# ウェブ
cd web && npm install && npm run dev    # http://localhost:3000

# デスクトップ (macOS、詳細は desktop/README.md)
cd desktop && npm install && npm start
```

## テスト

```bash
cd api && DATABASE_URL=sqlite:// pytest
cd web && npm test
```

## ドキュメント

| ドキュメント | 内容 |
|---|---|
| [docs/OPERATIONS.md](docs/OPERATIONS.md) | デプロイ · サーバー設定 · テスト · ログ (韓国語) |
| [api/README.md](api/README.md) | ローカル実行 · 環境変数 · デプロイ手順 (韓国語) |
| [web/README.md](web/README.md) | ウェブの実行 · 環境変数 · デプロイ (韓国語) |
| [desktop/README.md](desktop/README.md) | デスクトップの実行 · 権限 · 翻訳言語の準備 · 構成 (韓国語) |
