# Claude Code Deck

Claude Code のセッションの状態と、プランの使用量を Stream Deck に表示する macOS 用プラグインです。

## 表示するもの

### セッションキー

- 動いているセッションから 1 件を選び、リポジトリ名、題名、状態を表示します。
  - 待ち（許可待ち・入力待ち）、完了、作業中、待機中の順に選びます。同じ状態のものが複数あれば、状態が変わったのが新しいものを選びます。
  - 題名が無いセッションでは、代わりにブランチ名を表示します。
  - 作業が終わったセッションは、2 分間だけ「完了」と表示し、そのあと「待機中」に変わります。
- 状態は、色と動く絵でも見分けられます。待機中の絵だけは動きません。
- 下の段に、待ちと作業中の件数を点の数で表示します。待ちはオレンジ、作業中は青です。背景がオレンジのときは、待ちの点が黒になります。
- 押すと次のセッションに移り、点の代わりに「2 / 18」のように何件目かを表示します。最後に押してから 10 秒たつと、先頭に戻ります。

### 使用量キー（5 時間・週・モデル別）

- 使用率と、リセットまでの時間を表示します。モデル別のキーには、使用率の高い 2 つを表示します。
- 取得から 15 分を超えた値には、「32分前」のように、いつの値かを表示します。
- 5 分ごとに更新します。押すとその場で更新し、失敗すると警告の印を表示します。

## 必要なもの

- macOS 13 以降
- Stream Deck 7.1 以降
- Claude Code（`claude` コマンドが使え、サブスクリプションでログインしていること）
- Node.js 24 と pnpm（ビルドに使います）

## 導入

```bash
pnpm install
pnpm build
pnpm deck:link
```

`pnpm deck:link` で、このフォルダが Stream Deck に登録されます。登録したら、Stream Deck を一度終了して起動し直します。Stream Deck は、Mac に入っている Node.js とは別に、専用の Node.js でプラグインを動かします。専用の Node.js 24 がまだ無ければ、起動時に自動でダウンロードされます。

そのあと、Stream Deck のアクション一覧にある「Claude Code Deck」からキーを配置します。

## 仕組み

Claude Code の設定ファイルや hook は変更しません。次の 2 つを毎秒確認します。

- `~/.claude/sessions/<pid>.json`：セッションの状態
- `~/.claude.json` の `cachedUsageUtilization`：使用量

使用量は、Claude Code が自分から更新しないことがあります。そのため、使用量キーが見えている間だけ、プラグインが `claude -p "/usage"` を動かして更新させます。モデルは呼び出しません。Claude Code は取得から 60 秒ほどは取り直さないので、続けて押しても値は変わりません。

どちらのファイルも公開された仕様ではないため、Claude Code の更新で読めなくなる可能性があります。

## 開発

- `pnpm check`：型チェック
- `pnpm test`：テスト
- `pnpm deck:validate`：マニフェストと画像の検証
- `pnpm build && pnpm deck:restart`：変更の反映
  - 先に `pnpm exec streamdeck dev` で開発者モードを有効にしておきます。無効のままだと、「Restarted」と表示されても反映されません。

コードは次のように分かれています。

- `src/claude/`：Claude Code のファイルを読む処理と、使用量の更新
- `src/board.ts`：セッションの並び順と、表示する 1 件の選択
- `src/draw/`：キー画像（SVG）の組み立て
- `src/keys.ts`、`src/plugin.ts`：Stream Deck との接続

ログは `com.k-ibaraki.claude-code-deck.sdPlugin/logs/` に出力されます。

## 着想元

[JulienCr/streamdeck-claude](https://github.com/JulienCr/streamdeck-claude) を使った経験をもとに、コードを新しく書いたものです。

## ライセンス

MIT ライセンスです。全文は [LICENSE](LICENSE) にあります。
