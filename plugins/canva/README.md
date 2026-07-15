# CREEM Canva Bridge

CanvaのDesign Editor intentとして動くPhase 1用パネルです。

1. `npm run canva:dev` で `http://127.0.0.1:8080` を起動します。
2. Canva Developer PortalでDevelopment URLに上記URLを設定します。
3. `canva-app.json` のread/write権限とDesign Editor intentを反映します。
4. Creator Consoleの6桁コードで接続します。

適用内容は一つのグループとして一度だけ`session.sync()`されるため、Canva標準のUndoでも
まとめて戻せます。CREEMからのUndoでは、その制作要求のグループだけを削除します。

「PNGをCREEMへ追加」はCanva標準の書き出し画面を開き、ユーザーが選んだPNGだけを
ローカルのCreator Sessionへ保存します。追加した画像はCreator Barへ表示され、保留中の
Premiere Bridgeにも最新素材として引き継がれます。
