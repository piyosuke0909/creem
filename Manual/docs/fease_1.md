# Phase 1：Creator Bar

## 概要

Creator Barは、CREEMの操作画面です。

Canva、Premiere Pro、CapCutなどの制作アプリ上に小さなウィンドウとして表示され、現在の制作状況、次に行う作業、使用する素材、AIへの指示を管理します。

CREEMのホームは、ターミナルAIを初心者でも使えるプロンプト中心のCreator Consoleとして提供します。制作を開始すると一つのプロジェクト専用コンソールになり、制作アプリを開いた後は同じCreator Sessionを保ったままCreator Barへ縮小します。

Phase 1では、AIが制作のベースを約70%まで実際に作り、残り約30%をユーザーがCanvaやPremiere Proなどの既存アプリで判断・手直しできる状態を作ります。AIは変更予定を先に提示し、ユーザーが承認した場合だけ制作アプリへ反映します。

---

## Phase 1の目標

> アイデアを編集可能な制作物へ素早く変え、CanvaからPremiere Proへ移動しても、素材・構成・制作意図・現在の作業状態を失わないCreator Barを作る。

---

## 使用技術

| 対象 | 技術 |
|---|---|
| デスクトップアプリ | Tauri 2 |
| UI | React、Vite、TypeScript |
| 状態管理 | Zustand |
| ローカル保存 | JSON、後からSQLiteへ移行 |
| AI接続 | Terminal AI Provider Adapter |
| AI Provider | AGY、Claude Code、Codex |
| アプリ起動 | Tauri Shell、Deep Link |
| Premiere連携 | Adobe UXP |
| Canva連携 | Deep Link、ファイル受け渡し、Canva Apps SDK |
| 権限管理 | CREEM Permission Policy、OSの安全な認証情報領域 |

---

## 最初に作る画面

### 1. CREEMホーム

CREEMホームは、ターミナルの自由度を保ちながら、コマンドや技術用語を表示しないプロンプト中心のUIにします。

~~~text
CREEM

今日は何を形にしますか？

[新しいカメラのレビュー動画を作りたい……]

[YouTube動画] [Shorts] [サムネイル] [アイデア相談]

制作中
・カメラレビュー #01　Premiere Proで編集中
・夏のVlog　　　　　構成を確認中
~~~

### 2. プロジェクト作成画面

入力項目は以下です。

- プロジェクト名
- 作りたい動画の概要
- 投稿先
- 使用する制作アプリ
- 素材フォルダ
- 目標とする動画時間

### 3. プロジェクト専用コンソール

制作を開始すると、一つのCreator Sessionだけを扱う専用コンソールへ移動します。

- AIとの会話
- 動画のアイデア
- 使用中のAI Provider
- 素材
- 編集プラン
- 現在の制作アプリ
- AIが加えた変更
- ユーザーの手直し
- Undo履歴

ホームへ戻るか、ユーザーが明示的にプロジェクトを切り替えるまで、別プロジェクトの会話・素材・Creator DNA・AI処理を混ぜません。

### 4. Creator Bar

```text
CREEM

カメラレビュー #01

現在：Canvaでサムネイル作成
次へ：Premiere Proで本編編集

✓ プロジェクト作成
✓ 動画構成
△ サムネイル
○ 本編編集

[Premiere Proで続ける]
[AIに相談する]
```

Creator ConsoleとCreator Barは別の会話ではなく、同じCreator Sessionの表示形態です。

~~~text
CREEMホーム
↓ 制作開始
プロジェクト専用コンソール
↓ 制作アプリを開く
Creator Barへ縮小
↓ 詳細を確認
確認カードへ展開
~~~

### 5. 素材受け渡し画面

```text
Canvaで作成した素材を追加

[ファイルをドロップ]

thumbnail.png
✓ 読み込み完了

[Premiere Proへ渡す]
```

---

## プロジェクト構成

```text
creem/
├── apps/
│   └── desktop/
│       ├── src/
│       │   ├── features/
│       │   │   ├── home/
│       │   │   ├── creator-console/
│       │   │   ├── creator-bar/
│       │   │   ├── project/
│       │   │   ├── assets/
│       │   │   ├── handoff/
│       │   │   ├── ai-provider/
│       │   │   └── permissions/
│       │   ├── stores/
│       │   └── types/
│       └── src-tauri/
├── plugins/
│   ├── premiere/
│   └── canva/
└── packages/
    ├── domain/
    ├── provider-adapters/
    └── permission-policy/
```

---

## Creator Session

Creator Barでは、プロジェクトの現在地を`CreatorSession`として保存します。

```ts
type CreatorSession = {
  id: string;
  projectName: string;
  idea: string;
  platform: "youtube" | "instagram" | "tiktok";
  aiProvider?: "agy" | "claude-code" | "codex";
  aiConversationId?: string;
  currentApp: string;
  nextApp?: string;
  currentStep: string;
  completedSteps: string[];
  assets: CreatorAsset[];
  permissions: SessionPermission[];
  createdAt: string;
  updatedAt: string;
};

type CreatorAsset = {
  id: string;
  name: string;
  path: string;
  type: "video" | "image" | "audio" | "subtitle";
  sourceApp?: string;
};

type SessionPermission = {
  id: string;
  scope: "project_read" | "proposal" | "app_write" | "export" | "publish";
  app?: string;
  status: "not_requested" | "granted" | "denied";
  grantedAt?: string;
};
```

プロジェクトフォルダにも、外部アプリ向けのJSONを保存します。

```text
CREEMProjects/
└── camera-review-01/
    ├── creator-session.json
    ├── assets/
    ├── exports/
    └── backups/
```

---

## 実装手順

### Step 1：Tauriアプリを作成する

```bash
pnpm create tauri-app creem
```

以下を選択します。

```text
TypeScript
pnpm
React
TypeScript
```

起動します。

```bash
cd creem
pnpm install
pnpm tauri dev
```

---

### Step 2：CREEMホームとプロジェクト専用コンソールを作る

実装する内容：

- アイデアを入力するプロンプト
- 制作中プロジェクトの一覧
- 一つのCreator Sessionに固定された専用コンソール
- AIとの会話履歴
- 素材と編集プラン
- Creator ConsoleからCreator Barへの状態共有

---

### Step 3：Creator Barのウィンドウを作る

実装する内容：

- 横長の小型ウィンドウ
- 常時最前面
- 最小化と展開
- 画面端への移動
- グローバルショートカット
- 現在のプロジェクト表示

最初は通常ウィンドウとして作り、動作確認後にCreator Barへ変更します。

---

### Step 4：Creator Sessionを保存する

最初はZustandとJSONを使用します。

実装する操作：

- プロジェクト作成
- プロジェクトを開く
- 現在の制作ステップを変更
- 使用中アプリを変更
- 素材を追加
- 完了した作業を記録
- JSONとして保存

---

### Step 5：Terminal AI Providerを接続する

最初に対応するProvider：

- AGY
- Claude Code
- Codex

CREEMがインストール済みのCLIとログイン状態を確認し、利用できるProviderを表示します。最初から三つすべての設定を求めず、一つ接続すれば制作を開始できるようにします。

ユーザーへターミナル、コマンド、JSON、MCP設定、sandbox設定を直接操作させません。Providerごとの差はAdapterで吸収します。

---

### Step 6：アプリを開く

最初に対応するアプリ：

- Canva
- Premiere Pro

ボタンを押すと、対象アプリまたはURLを開きます。

```text
[Canvaでサムネイルを作る]
[Premiere Proで編集を始める]
```

最初は自動的に現在のアプリを検出せず、CREEMから開いたアプリを現在のアプリとして記録します。

---

### Step 7：ファイルを受け渡す

最初はAPI連携をせず、ファイルのドラッグ＆ドロップで対応します。

```text
Canva
↓
PNGを書き出す
↓
Creator Barへドロップ
↓
assetsフォルダへ保存
↓
Premiere Proへ渡す
```

---

### Step 8：Native Creator Panelを作る

Premiere ProのUXPとCanva Apps SDKを使用し、既存の制作アプリを作品の正本として扱います。

最初のPremiereプラグインには、次の機能を実装します。

- Creator Sessionを選択
- 素材一覧を表示
- 現在のシーケンスと選択中の素材を取得
- 素材をPremiereへ読み込む
- 編集指示を表示
- AI編集用の複製シーケンスを作成
- 承認済みの編集内容を反映
- 変更を取り消す
- 作業完了をCreator Sessionへ戻す

最初の画面：

```text
CREEM for Premiere Pro

プロジェクト：
カメラレビュー #01

素材：
✓ thumbnail.png
✓ camera.mov

[素材を読み込む]
[編集完了として記録]
```

CanvaのNative Creator Panelには、現在のデザイン取得、承認済み変更の反映、素材の書き出し、Premiere Proへの引き継ぎを実装します。

---

### Step 9：AIによる実編集と承認を実装する

基本フロー：

~~~text
アイデアと素材
↓
AIが編集プランを作成
↓
変更予定を表示
↓
ユーザーが承認
↓
複製したシーケンスまたはデザインへ反映
↓
既存アプリでユーザーが手直し
↓
必要に応じてUndo
~~~

AIは元の作品を直接上書きせず、変更前に対象、変更内容、戻し方を表示します。

---

### Step 10：操作履歴を残す

Creator Barで実行した操作を記録します。

```ts
type SessionEvent = {
  id: string;
  sessionId: string;
  action: string;
  app: string;
  status: "pending" | "completed" | "failed";
  createdAt: string;
};
```

この履歴は、Phase 3でCreator Flowを作るために使用します。

---

## Phase 1では作らないもの

- Creator DNAの本格的な学習
- AIによるCreator DNAの自動書き換え
- 全AIモデルと全AI Providerへの対応
- SNSへの投稿
- Creator Flowの公開
- Community Connector
- ユーザー承認のないアプリ操作
- ユーザー承認のない公開・削除・上書き

---

## Phase 1の完成条件

- Creator Barをショートカットで表示できる
- CREEMホームからアイデアを入力できる
- 制作開始後、一つのプロジェクト専用コンソールになる
- 専用コンソールとCreator Barで同じCreator Sessionが続く
- プロジェクトを作成できる
- 現在の制作ステップを確認できる
- AGY、Claude Code、Codexのいずれか一つを接続できる
- ターミナルを操作せずにAIへ指示できる
- AIが編集可能なベースを実際に作れる
- AIの変更予定を確認・修正・却下できる
- 承認した変更だけが制作アプリへ反映される
- 反映後に既存アプリで自由に手直しできる
- AIによる変更を取り消せる
- CanvaをCreator Barから開ける
- Canva素材をCreator Barへ追加できる
- Premiere Proへ素材を渡せる
- アプリを移動してもCreator Sessionが残る
- 別プロジェクトの会話や素材が混ざらない
- 技術用語を知らない人でも操作できる

---

## Phase 1の検証方法

初心者ユーザーに、以下の作業をしてもらいます。

1. CREEMホームへ動画のアイデアを入力する
2. 一つのAI Providerへ接続する
3. AIが構成と編集可能なベースを作る
4. 変更予定を確認して反映する
5. Canvaでサムネイルを手直しする
6. Creator Barへサムネイルを追加する
7. Premiere Proへ移動する
8. サムネイルと動画素材を読み込む
9. AIが作ったシーケンスを手直しする
10. 必要な変更を取り消す

確認する内容：

- 次に何をするか理解できたか
- ターミナルを意識せずAIへ接続できたか
- AIが行う変更と権限の範囲を理解できたか
- AIが作ったベースを既存アプリで直しやすかったか
- アプリ移動で迷わなかったか
- ファイル保存場所で困らなかったか
- Creator Barが邪魔にならなかったか
- 技術的な説明なしで操作できたか
