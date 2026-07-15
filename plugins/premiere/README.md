# CREEM Premiere Bridge

Premiere Pro 25.6+ 向けのUXPパネルです。UXP Developer Tool 2.2+でこのフォルダの
`manifest.json` を読み込み、Premiereの「ウィンドウ > UXPプラグイン > CREEM」から開きます。

Creator Consoleに表示される6桁コードで接続します。適用時は元のシーケンスを残したまま
`CREEM Draft - ...` という編集可能なラフシーケンスを作成します。

動画・音声に加えてCanvaから戻した画像もプロジェクトへ読み込みます。動画と音声から
ラフシーケンスを作り、構成・字幕指示をマーカーとして残すため、Premiere内で自由に
手直しできます。CREEMのUndoは作成したDraftシーケンスだけを削除します。
