# KB Code (KazutBank Code)

VS Code 風のブラウザ用コードエディタ。右側にプレビューとコンソールがあり、書いたコードをその場で試運転できます。
単一の HTML（`dist/index.html`）として動きます。

- Monaco Editor 0.52.2（CDN から読み込み）
- HTML / CSS / JavaScript / TypeScript / ES Modules、画像などのファイル追加
- ダーク / ライト（初期値はシステムに合わせる）
- Ctrl+S でブラウザ保存、`.hcjp` ファイル、ZIP 書き出し（エディタ内のファイルをそのまま）
- ZIP / `.hcjp` の読み込み、プロジェクト名の変更、保存済みプロジェクトを開く
- 画像など大きなデータは IndexedDB に保存

## ビルド

```
npm i monaco-editor@0.52.2   # Monaco の CSS / アイコンフォントをインライン化するために使用
python3 build.py             # src/ → dist/index.html
```

`src/` を編集して `build.py` を実行すると `dist/index.html` が再生成されます。
