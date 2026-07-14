# Phase 2：Creator DNA

## 概要

Creator DNAは、クリエイター本人の価値観、表現、好み、判断、成長を保存する機能です。

Phase 1で作ったCreator BarにCreator DNAを接続し、AIや制作アプリが変わっても、本人らしさを引き継げる状態を作ります。

Creator DNAはAIが勝手に作るものではありません。ユーザーが内容を確認・修正・削除・書き出しできる、ユーザー所有のデータです。

---

## Phase 2の目標

> ユーザーのアイデアと判断を残したまま、Creator DNAに合った動画構成をAIと共同で作れる状態にする。

---

## 使用技術

| 対象 | 技術 |
|---|---|
| UI | React、TypeScript |
| ローカルDB | SQLite |
| データ検証 | Zod |
| AI接続 | AI Provider Interface |
| 外部ツール | MCP Client |
| 機密情報 | OSの安全な認証情報領域 |
| データ出力 | JSON |

---

## Creator DNAの構造

```ts
type CreatorDNA = {
  id: string;
  name: string;

  identity: {
    purpose: string;
    audience: string;
    contentThemes: string[];
  };

  communication: {
    tone: string[];
    preferredWords: string[];
    avoidedWords: string[];
  };

  visualStyle: {
    colors: string[];
    fonts: string[];
    captionStyle: string;
  };

  editingStyle: {
    pace: "slow" | "normal" | "fast";
    musicMoods: string[];
    cutPreferences: string[];
  };

  lockedRules: string[];
  platformProfiles: PlatformProfile[];
  preferences: CreatorPreference[];
  createdAt: string;
  updatedAt: string;
};
```

---

## Platform Profile

同じCreator DNAでも、投稿先ごとに表現を変えます。

```ts
type PlatformProfile = {
  platform: "youtube" | "instagram" | "tiktok";
  role: string;
  preferredDuration?: number;
  captionStyle?: string;
  hookStyle?: string;
  callToAction?: string;
};
```

例：

```text
YouTube：
背景や理由まで丁寧に伝える

Instagram：
世界観とビジュアルを重視する

TikTok：
短時間で興味を持ってもらう
```

すべて同じ投稿へ変換するのではなく、本人らしさを保ちながら投稿先に合わせます。

---

## Creator DNAの作成画面

最初から大量の設定項目を表示せず、AIとの会話形式で作成します。

### 質問例

1. どのような動画を作りたいですか
2. 誰に見てもらいたいですか
3. 見た人にどう感じてほしいですか
4. 好きな動画の雰囲気は何ですか
5. したくない表現はありますか
6. 字幕は多い方と少ない方のどちらが好きですか
7. 動画のテンポはどのくらいが好きですか
8. YouTubeを通して何を実現したいですか

回答後、AIがCreator DNAの下書きを作ります。

ユーザーが確認してから保存します。

---

## AI Provider Interface

Phase 1で作成したTerminal AI Provider AdapterをCreator DNAへ接続します。ユーザーはターミナルを操作せず、CREEMのUIから使用中のProviderを選択します。

~~~ts
type AIProviderId = "agy" | "claude-code" | "codex";

interface TerminalAIProvider {
  id: AIProviderId;
  label: string;

  detect(): Promise<boolean>;
  getAuthStatus(): Promise<"authenticated" | "required" | "unavailable">;
  startSession(input: ProviderSessionInput): Promise<ProviderSession>;

  generateEditPlan(input: PlanInput): Promise<EditPlan>;

  reviseEditPlan(
    plan: EditPlan,
    instruction: string
  ): Promise<EditPlan>;

  explainSuggestion(
    suggestion: CreatorSuggestion
  ): Promise<string>;

  streamEvents(sessionId: string): AsyncIterable<AIProviderEvent>;
  cancel(sessionId: string): Promise<void>;
}
~~~

対応するProvider：

~~~text
AgyCliProvider
ClaudeCodeCliProvider
CodexCliProvider
~~~

最初から三つすべての接続を要求しません。ユーザーは一つのProviderへ接続すれば制作を開始でき、残りは後から設定できます。

Providerは編集プランと構造化された実行要求を作成します。Premiere ProやCanvaへの実際の反映は、Providerが制作ファイルを直接操作するのではなく、CREEMのPermission Policyを通過したNative Creator PanelとConnectorが担当します。

---

## ログインと権限

ログインと権限は、初回起動時にまとめて要求せず、必要になった時点で段階的に確認します。

~~~text
CREEMを起動
↓
アイデアを入力
↓
AIが必要になった時だけ一つのProviderへ接続
↓
制作アプリを使う時だけNative Creator Panelへ接続
↓
実際に変更する直前だけユーザーが承認
~~~

原則：

- CREEMは各Providerのパスワードや認証トークンを直接保存しない
- インストール済みCLIと既存のログイン状態を検出する
- 未ログインの場合はProvider公式のブラウザ認証を開く
- 認証情報の保存はProvider自身とOSの安全な認証情報領域へ任せる
- ユーザーへターミナルコマンド、JSON、MCP、sandboxを表示しない
- Provider AdapterがCREEMの共通権限を各CLI固有の設定へ変換する
- AIへPC全体やユーザーホーム全体のアクセスを許可しない

権限は次の段階に分けます。

| 権限 | 内容 | 確認タイミング |
|---|---|---|
| 閲覧 | 選択したプロジェクト、素材、シーケンスを読む | 初めて対象へ接続する時 |
| 提案 | 編集プランと変更予定を作る。書き込みは行わない | 追加確認なし |
| 反映 | 複製したシーケンスまたはデザインへ変更する | 変更予定ごと |
| 書き出し | 完成物や素材を指定先へ保存する | 書き出し前 |
| 公開・削除・上書き | 元に戻しにくい操作を行う | 常に個別確認 |

権限確認では技術名ではなく、「何を読むか」「何を変更するか」「元の作品が残るか」「戻せるか」を表示します。

---

## Edit Plan

AIは最初に編集可能な構成案と変更予定を返します。ユーザーが承認した後、CREEMが構成案を安全な実行命令へ変換し、Native Creator Panelを通して既存の制作アプリへ反映します。

```ts
type EditPlan = {
  title: string;
  platform: string;
  goal: string;

  sections: {
    id: string;
    name: string;
    duration: number;
    instruction: string;
  }[];

  captionRules: string[];
  musicDirection: string[];
  protectedMoments: string[];
  creatorDNAReferences: string[];
};
```

AIの出力はZodで検証し、不正なデータをそのまま制作アプリへ渡さないようにします。

---

## AI提案の確認画面

```text
AIからの提案

冒頭15秒を短くして、完成映像を先に表示します。

提案理由：
過去に「最初に結論を見せたい」という設定を
Creator DNAに登録しています。

[採用する]
[今回は採用しない]
[自分で修正する]
```

AIはCreator DNAを参照した理由を表示します。

---

## 判断履歴

ユーザーの判断を記録します。

```ts
type CreatorDecision = {
  id: string;
  projectId: string;
  proposal: string;
  result: "accepted" | "rejected" | "edited";
  reason?: string;
  applyToDNA: boolean;
  createdAt: string;
};
```

一回の却下だけでCreator DNAを自動変更しません。

同じ判断が複数回続いた場合に、次のように確認します。

```text
字幕を短くする修正が3回続いています。

今後のCreator DNAに、
「字幕は1文15文字程度」と追加しますか？

[追加する]
[今回だけ]
[追加しない]
```

---

## ロック機能

ユーザーが重要なCreator DNAをロックできます。

例：

- 過剰なクリックベイトを使わない
- 本人の失敗談を削除しない
- 商品のデメリットも伝える
- AIが投稿を自動実行しない
- 顔を自動生成・加工しない

ロックされた項目を変更する場合は、必ずユーザーへ確認します。

---

## Creator Barへの追加機能

Phase 1のCreator Barに、以下を追加します。

- 使用中のCreator DNA
- DNAとの一致状態
- AI提案
- 提案理由
- 採用・却下・修正
- ロックされたルール
- 今回だけの設定
- AI Provider選択
- Creator DNA編集画面

表示例：

```text
CREEM

Creator DNA一致度：89%

✓ 親しみやすい口調
✓ 落ち着いたBGM
△ サムネイルの表現が通常より強めです

[違いを確認]
[今回だけ許可]
[Canvaへ戻る]
```

一致度は絶対的な評価ではなく、確認が必要な違いを発見するために使用します。

---

## Creator DNAの書き出し

Creator DNAはJSONとして書き出せるようにします。

```text
creator-dna.json
```

目的：

- 別のPCへ移動する
- 別のAIで使用する
- バックアップする
- CREEMを利用しなくなってもデータを保持する

---

## 実装手順

### Step 1

SQLiteへCreator DNAのテーブルを追加します。

### Step 2

Creator DNA作成画面を実装します。

### Step 3

Creator DNAの確認・編集・ロックを実装します。

### Step 4

Phase 1のTerminal AI Provider AdapterをCreator DNAへ接続します。

### Step 5

AGY、Claude Code、Codexのいずれか一つからEdit Planを生成します。

### Step 6

AI案の採用・却下・修正を実装します。

### Step 7

判断履歴を保存します。

### Step 8

Creator DNAへの追加候補を提示します。

### Step 9

Creator BarへDNA一致状態を表示します。

### Step 10

Creator DNAのJSON入出力を実装します。

---

## Phase 2では作らないもの

- Creator Flowストア
- 他ユーザーとの共有
- Community Connector
- 投稿結果による完全自動学習
- AIによるCreator DNAの自動書き換え
- 全AIモデルへの対応
- 全制作アプリへの対応

---

## Phase 2の完成条件

- ユーザーがCreator DNAを作成できる
- Creator DNAを確認・編集・削除できる
- 重要なルールをロックできる
- アイデアからEdit Planを生成できる
- AGY、Claude Code、Codexを後から追加・切り替えできる
- Providerへのログインと制作アプリへの権限を段階的に確認できる
- ユーザーがターミナル権限を直接設定しなくてよい
- AI提案の理由を確認できる
- AI案を採用・却下・修正できる
- 判断履歴を保存できる
- Creator DNAをJSONで書き出せる
- CanvaとPremiere ProへCreator DNAを引き継げる
- AIが勝手にCreator DNAを書き換えない

---

## Phase 2の検証方法

初心者ユーザーにCreator DNAを作成してもらい、実際に動画の下書きを作ってもらいます。

確認する内容：

- Creator DNAの質問に答えやすかったか
- AIの構成案を自分らしいと感じたか
- AIの提案理由を理解できたか
- 自分で変更する余地があったか
- 完成物を自分の作品だと感じたか
- 次回もCreator DNAを使いたいと思ったか
