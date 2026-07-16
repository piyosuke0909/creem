# CREEM Phase 1

CREEMは、アイデアをAIが約70%の編集可能なベースへ変え、残りをCanvaやPremiere Proでユーザー自身が手直しするデスクトップ制作環境です。

Phase 1では、CREEMホーム、プロジェクト専用Creator Console、常時最前面のCreator Bar、Terminal AI Provider、Canva Bridge、Premiere Pro UXP Bridgeを実装しています。AIは変更案を作るだけで制作アプリへ直接書き込まず、ユーザーがCREEMと各アプリ内パネルの両方で承認した変更だけが反映されます。

## 起動

開発版を起動します。

```sh
npm install
npm run tauri -- dev
```

## macOS（Apple Silicon / Intel）

macOS 11以降を対象に、`.app`と`.dmg`を生成します。Xcode Command Line ToolsとRustが必要です。

```sh
xcode-select --install
# https://rustup.rs の手順でRustをインストール
npm install
npm run tauri:dev:mac
npm run tauri:build:mac
```

生成先は`apps/desktop/src-tauri/target/release/bundle/macos/`と
`apps/desktop/src-tauri/target/release/bundle/dmg/`です。Apple SiliconとIntel Macは、
それぞれのアーキテクチャのMacでビルドしてください。外部へ配布する場合は、Apple Developerの
署名と公証を行ってください。

## Windows

Windowsセットアップを作成します。

```powershell
.\scripts\tauri-build.cmd
```

生成先は`apps/desktop/src-tauri/target/release/bundle/nsis/`です。

## AI Provider

次のうち一つがインストール・ログイン済みなら制作を開始できます。

- Google Antigravity CLI (`agy`)
- Claude Code (`claude`)
- Codex CLI (`codex`)

未接続のProviderで「セットアップ」を押すと公式セットアップまたはログインへ進みます。認証情報はCREEMへ保存せず、各ProviderとOSの認証情報領域に残します。AI CLIは読み取り専用の計画モードで実行し、制作アプリへの書き込みはローカルBridgeだけが担当します。

## 制作アプリ

- Canva: `npm run canva:dev`を実行し、[Canva Bridge](plugins/canva/README.md)をDesign Editor intentとして登録します。
- Premiere Pro 25.6以降: [Premiere Bridge](plugins/premiere/README.md)をUXP Developer Toolから読み込みます。

Creator Consoleに表示される6桁コードを各パネルへ一度入力します。Bridgeは`127.0.0.1:38321`だけで待ち受け、プロジェクトごとのコードでCreator Sessionを分離します。

## データと安全性

Creator Session、取り込んだ素材、操作要求、適用前スナップショットはTauriのローカルアプリデータ内にプロジェクト単位で保存します。CanvaではCREEM Draftを一つの編集可能なグループ、Premiereでは元シーケンスを残した新しい`CREEM Draft`シーケンスとして作成します。どちらもCREEMからUndoでき、制作アプリ標準のUndoや手作業による修正も利用できます。

## 検証

```powershell
npm test
npm run build
npm run canva:build
.\scripts\cargo-test.cmd
node --check plugins\premiere\index.js
```

詳細な要件と受け入れ条件は[Phase 1仕様](Manual/docs/fease_1.md)を参照してください。
