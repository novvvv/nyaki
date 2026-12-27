# Nyaki (ニャキ)

**日本語** · [한국어](README.ko.md)

> ミニマルな単語帳アプリ。

外国語の勉強が好きで、単語アプリをいくつも使ううちに、自分専用の単語帳を作ることにしました。

単語の登録から復習まで、自分が毎日使うことを前提に作っている進行中のプロジェクトです。

---

## 画面

### Web — 机の上で

<img src="docs/screenshots/web-review.png" alt="ウェブ復習セッション" width="100%" />

<sub>復習セッション。採点は「わからない / 覚えた」の二択だけ。単語帳の編集・全体統計・単語パックのダウンロードもウェブから。</sub>

---

## Tech Stack & Skills

### Web (Frontend)
- **Stack:** Next.js 16, React 19, TypeScript, Tailwind 4
- **Skills:**
  - ローカルストレージに依存せず、サーバー (Hub) を原本として直接通信するビューア／エディタの実装

### Desktop (macOS, プロトタイプ)
- **Stack:** Electron, Swift (Apple Vision · Translation)
- **Skills:**
  - 画面で選んだ範囲を Apple Vision で端末内 OCR し、Apple 翻訳で韓国語に訳す流れ（通信・外部送信なし）
  - macOS 15 では翻訳セッションを SwiftUI のビューからしか取得できないため、見えないウィンドウの中で翻訳する小さな Swift ヘルパーを作り、Electron から呼び出す
  - 常に最前面の透明ウィンドウで、ニャキと吹き出しの上だけクリックを受け、それ以外は背後のウィンドウへ通す処理

### Backend
- **Stack:** FastAPI, Python, PostgreSQL, SQLAlchemy 2, Alembic
- **Skills:**
  - `(id, user_id)` 複合主キーによるユーザー分離と、Firebase Auth 連携のトークン検証

### インフラ・デプロイ (DevOps)
- **Stack:** AWS Lightsail, Docker Compose, Caddy, GitHub Actions
- **Skills:**
  - GitHub Actions と rsync による自動デプロイパイプラインの構築
  - コードの push 時に API コンテナだけを独立して再ビルドする最適化

---

## アーキテクチャ

### Web — デプロイ · 運用

<img src="docs/diagrams/web-architecture.ja.svg" alt="ウェブのアーキテクチャ" width="100%" />

<sub>ウェブの画面は Cloudflare Workers が返し、データはブラウザが Lightsail の API を直接呼ぶ。カード写真は署名付き URL で R2 と直接やり取りする。
ウェブのデプロイはローカルから手動で行い、API のデプロイは GitHub Actions がテストを通してから自動で行う。</sub>

---

## 主な機能

- **単語帳:** 単語の CRUD、タグ、ブックマーク、画像添付、例文・発音・メモ
- **間隔反復学習 (SM-2):** アルゴリズムによる復習スケジューリング
- **ゲーミフィケーション:** KST の深夜 0 時で切り替わる出席チェック
- **ウェブ専用:** 単語パックのダウンロードと、PC 向けに最適化した単語帳編集
- **デスクトップ (macOS, プロトタイプ):** 画面の文字をドラッグで読み取り (OCR)、韓国語訳を吹き出しで表示。Papago・DeepL・Google 翻訳でも続けて見られる
- **OCR での単語保存:** 計画中

---

## 構成

```
nyaki/
├── web/     Next.js ウェブ
├── desktop/ Electron デスクトップ (macOS, プロトタイプ)
├── api/     サーバー (FastAPI + Postgres)
└── docs/    アーキテクチャ · タスク · 企画
```

## 実行

```bash
# サーバー — 環境変数の詳細は api/README.md
cd api && docker compose up --build     # http://localhost:8000/docs

# ウェブ
cd web && npm install && npm run dev    # http://localhost:3000

# デスクトップ (macOS) — 詳細は desktop/README.md
cd desktop && npm install && npm start
```

## テスト

```bash
cd api && pytest      # SRS · ゲーミフィケーション · コンテンツ
```

## ドキュメント

| ドキュメント | 内容 |
|---|---|
| [docs/OPERATIONS.md](docs/OPERATIONS.md) | デプロイ · サーバー設定 · テスト · ログ (韓国語) |
| [api/README.md](api/README.md) | ローカル実行 · 環境変数 · デプロイ手順 |
| [desktop/README.md](desktop/README.md) | デスクトップの実行 · 権限 · 翻訳言語の準備 · 構成 (韓国語) |
