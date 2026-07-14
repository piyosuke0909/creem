# Phase 3：Creator Flow

## 概要

Creator Flowは、クリエイターが実際に成功した制作手順を保存・再利用・共有する機能です。

Phase 1のCreator Barで記録した操作履歴と、Phase 2のCreator DNAを組み合わせ、他のクリエイターの作り方を借りながら本人らしい作品を作れる環境を作ります。

---

## Phase 3の目標

> 他のクリエイターの制作方法を利用しても、Creator DNAによって本人らしい作品を作れる状態を実現する。

---

## 使用技術

| 対象 | 技術 |
|---|---|
| Web | Next.js、TypeScript |
| データベース | PostgreSQL、Prisma |
| 認証 | OAuth |
| Flow実行 | Creator Flow Engine |
| Connector | Creator Bridge Spec |
| 外部AI・アプリ | MCP、API、Plugin、CLI |
| 配布 | Creator Flow Store |
| ローカル実行 | Creator Bar、Tauri |

---

## Creator Flowの構造

```ts
type CreatorFlow = {
  id: string;
  name: string;
  description: string;
  category: string;

  targetCreator: {
    level: "beginner" | "intermediate" | "advanced";
    faceRequired: boolean;
    estimatedMinutes: number;
  };

  platforms: string[];
  requiredApps: string[];
  steps: CreatorFlowStep[];

  authorId: string;
  version: string;
  visibility: "private" | "community" | "verified" | "official";

  createdAt: string;
  updatedAt: string;
};
```

---

## Flow Step

```ts
type CreatorFlowStep = {
  id: string;
  order: number;
  name: string;
  description: string;

  app?: string;
  action: FlowAction;
  requiredAssets: string[];
  creatorDNAFields: string[];

  requiresApproval: boolean;
  canSkip: boolean;
};
```

対応する操作：

```ts
type FlowAction =
  | { type: "open_app"; app: string }
  | { type: "open_url"; url: string }
  | { type: "generate_plan"; provider: string }
  | { type: "request_file"; fileType: string }
  | { type: "import_asset"; targetApp: string }
  | { type: "export_asset"; format: string }
  | { type: "call_mcp"; serverId: string; toolName: string }
  | { type: "request_user_decision"; message: string };
```

最初は自由なプログラム実行を許可せず、安全な操作だけを宣言形式で扱います。

---

## Creator Flowの作成方法

ユーザーにNodeやWorkflowを編集させません。

Creator Barが、実際に成功した制作履歴からFlowの候補を作ります。

```text
今回の制作手順を保存しますか？

1. Claudeで構成を作成
2. Canvaでサムネイルを作成
3. Premiere Proで本編を編集
4. CapCutでShorts版を作成
5. YouTubeへ投稿

[自分用として保存]
[他のクリエイターへ公開]
[保存しない]
```

ユーザーは技術的なConnectorではなく、「動画の作り方」を保存します。

---

## Creator Flow Store

Flowはアプリ名ではなく、作りたい作品や目的から探せるようにします。

### 検索カテゴリ

- 初投稿
- 顔出しなし
- Vlog
- 商品レビュー
- 解説動画
- ゲーム実況
- Podcast
- YouTube Shorts
- Instagram Reels
- TikTok
- 広告動画

### 表示例

```text
初投稿向け・顔出しなしYouTube

使用アプリ：
Claude、Canva、CapCut

制作時間：
約90分

必要な素材：
スマートフォン動画5本以上

Creator DNA対応：
口調、字幕、カラー、BGM、NG表現

利用者：
1,240人

[この作り方を使う]
```

---

## CREEMアカウントとログイン

ローカルでアイデアを形にするPhase 1・Phase 2の制作機能には、CREEMアカウントへのログインを必須にしません。

Phase 3で次の機能を使用する時に、初めてCREEMアカウントへのログインを求めます。

- Creator Flowの公開
- Flow Storeでの保存、評価、同期
- 複数PC間の同期
- Community Connectorの公開
- 投稿結果のクラウド記録

AI ProviderへのログインとCREEMアカウントへのログインは別に扱います。CREEMへログインしても、AGY、Claude Code、Codexの認証情報や制作アプリの権限を自動的に取得したことにはしません。

ログイン後も、ローカル素材、未公開プロジェクト、Creator DNAの秘密項目を、ユーザーの許可なくクラウドへ送信しません。

---

## Creator DNAの適用

Creator Flowは作り方だけを提供します。

実行時にユーザーのCreator DNAを適用します。

```text
共通のFlow：
冒頭で視聴者の興味を引く

AさんのCreator DNA：
落ち着いた問いかけから始める

BさんのCreator DNA：
完成映像を最初に見せる

CさんのCreator DNA：
自分の失敗談から始める
```

同じFlowを使用しても、作品が同じにならない設計にします。

---

## Flowの実行

1. ユーザーがCreator Flowを選択する
2. 必要なアプリと素材を確認する
3. Creator DNAを適用する
4. 実行予定の操作を表示する
5. ユーザーが開始を承認する
6. Creator Barが各ステップを案内する
7. 重要な判断でユーザーへ確認する
8. 完了したステップを記録する
9. 失敗した場合は途中から再開する
10. 完成後に改善内容を記録する

---

## アプリ連携の成長段階

| 段階 | 内容 |
|---|---|
| Personal | 一人のユーザーがローカルで利用 |
| Community | コミュニティへ公開された連携 |
| Verified | 安全性と動作が確認された連携 |
| Official | CREEMが継続管理する公式連携 |

---

## Personal Connectorの作成

ユーザーが以下のように依頼します。

```text
「この字幕ソフトもCREEMで使いたい」
```

CREEMは次の順序で接続方法を探します。

1. 既存の公式Connector
2. 既存のMCP
3. 公式API
4. プラグインSDK
5. CLI
6. ファイル入出力
7. ディープリンク
8. 操作ガイド

連携方法が見つかった場合、必要な権限と実行予定の操作を表示します。

---

## Creator Bridge Spec

CREEM独自の連携定義として、Creator Bridge Specを作ります。

```yaml
name: Example Subtitle Bridge
app: Example Subtitle
version: 1.0.0

actions:
  - import_video
  - export_subtitles
  - apply_caption_style

creator_dna:
  reads:
    - communication.tone
    - visualStyle.captionStyle
    - visualStyle.colors

permissions:
  files:
    - selected_only
  network:
    - api.example.com

approval:
  before_write: true
```

定義する内容：

- 対応アプリ
- 利用できる操作
- 必要な権限
- Creator DNAの参照項目
- 入出力形式
- 対応バージョン
- テスト方法
- 失敗時の戻し方

---

## Community Connectorの公開

ユーザーが公開できるもの：

- Connectorの定義
- 使用したCreator Flow
- 対応アプリ
- 成功した操作
- 匿名化されたエラー情報
- 対応バージョン

公開しないもの：

- APIキー
- OAuthトークン
- 個人の動画素材
- 未公開プロジェクト
- Creator DNAの秘密項目
- ユーザーの許可がない会話履歴

---

## VerifiedとOfficial

利用者が増えたConnectorは、CREEM側で確認します。

### 確認項目

- 利用者数
- 成功率
- 失敗率
- 必要な権限
- 対応アプリのバージョン
- セキュリティ上の問題
- 利用規約への適合
- Creator DNAの扱い
- 自動テストの有無

条件を満たしたConnectorは、VerifiedまたはOfficialへ昇格します。

---

## Flowのバージョン管理

制作アプリの更新でFlowが壊れる可能性があるため、バージョンを管理します。

```text
Creator Flow 1.2.0

対応：
Premiere Pro 26.x
Canva 2026
CREEM 0.8以上
```

必要な機能：

- 更新通知
- 自動テスト
- 以前のバージョンへ戻す
- 壊れたFlowの一時停止
- 代替Flowの提案

---

## 投稿結果の記録

ユーザーの許可がある場合、投稿後の結果をCreator Flowへ記録します。

記録候補：

- 投稿先
- 公開日時
- 再生数
- 視聴維持率
- クリック率
- コメント
- ユーザー自身の満足度
- 制作時間
- 次回改善したいこと

数字だけでCreator DNAを自動変更しません。

AIは改善案を提示し、採用するかどうかはユーザーが判断します。

---

## 実装手順

### Step 1

Creator BarのSession EventからFlow候補を作ります。

### Step 2

Flowを自分用として保存できるようにします。

### Step 3

保存したFlowを再実行できるようにします。

### Step 4

FlowへCreator DNAを適用します。

### Step 5

Next.jsとPostgreSQLでFlow Storeを作ります。

### Step 6

Flowの公開・検索・取得を実装します。

### Step 7

Personal Connectorを追加します。

### Step 8

Creator Bridge Specを実装します。

### Step 9

Community、Verified、Officialの区分を追加します。

### Step 10

Connectorの権限確認と自動テストを追加します。

### Step 11

投稿結果と本人の評価を記録します。

### Step 12

対応アプリとFlowカテゴリを拡張します。

---

## Phase 3では最初から作らないもの

- 任意コードを無制限に実行するConnector
- ユーザーの承認がない自動投稿
- 投稿結果だけによるCreator DNAの変更
- すべての制作アプリへの完全対応
- 素材やAPIキーのコミュニティ共有
- 壊れたConnectorの自動実行

---

## Phase 3の完成条件

- 制作履歴をCreator Flowとして保存できる
- 過去のFlowを再利用できる
- Flowへ自分のCreator DNAを適用できる
- Creator Flowをコミュニティへ公開できる
- 他のユーザーがFlowを利用できる
- 同じFlowでも本人らしい作品になる
- Personal Connectorを作成できる
- 人気のConnectorを公式化できる
- アプリ更新時にFlowを停止・修正できる
- ユーザーが技術用語を理解しなくても利用できる

---

## Phase 3の検証方法

1人目のクリエイターがCreator Flowを公開し、別のクリエイターが自分のCreator DNAで利用します。

確認する内容：

- Flowの内容を理解できたか
- 必要なアプリと素材が分かったか
- 途中で迷わず完成できたか
- 元の作品のコピーにならなかったか
- 本人らしい作品になったか
- 再び同じFlowを使いたいと思ったか
- 技術的な連携設定で困らなかったか
