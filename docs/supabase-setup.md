# Supabase でオンライン対戦を動かす手順

作成: 2026-08-06（v0.3.0）

オンライン対戦には2つのバックエンドがある。
`.env` の設定によって**自動で切り替わる**。

| バックエンド | 使う条件 | 用途 |
|---|---|---|
| ローカル WebSocket サーバ | 何も設定しない（既定） | 開発・同一ネットワークでの動作確認 |
| **Supabase** | `VITE_SUPABASE_URL` と `VITE_SUPABASE_ANON_KEY` を設定 | 別ネットワークの端末同士で対戦 |

タイトル → オンライン対戦の画面右下に、いま繋ぎに行く先が表示される。

---

## 設計方針（読み飛ばさないでほしい部分）

`CLAUDE.md` §1.10 は次の2点を要求している。

1. **サーバ権威型**であること
2. **サーバは査察官のクライアントへ密輸額を送信しない**こと
   （クライアント側で表示を隠すだけの秘匿は禁止）

これを満たすため、次の構成にしている。

```
クライアント ──HTTP──▶ Edge Function (Deno / TypeScript)
                          │  判定 = src/core をそのまま使う
                          │  応答 = 必ず redactFor を通す
                          ▼
                       Postgres（保存のみ）
                          │  RLS で anon からの直接読み取りを全面禁止
                          ▼
クライアント ◀─Realtime── room_events（「更新があった」通知のみ・盤面を含まない）
```

- **ゲームのルールを SQL に書いていない。** PL/pgSQL に書くと core の複製になり、
  `CLAUDE.md` §2 の「ロジックの複製禁止」に反するため。
  Edge Function が `supabase/functions/_shared/core`（`src/core` の自動生成コピー）を使う。
  生成物が最新であることは `supabase/functions/_shared/sync.test.ts` が検証している。
- **`rooms` テーブルはクライアントから読めない。** 密輸額 (`game.caseAmount`) を含むため。
  RLS を有効化した上でポリシーを1つも作らず、デフォルト拒否にしている。
- **Realtime で流すのは通知だけ。** 盤面を載せると相手の端末に密輸額が届いてしまう。
  クライアントは通知を受けたら、自分のトークンで盤面を取り直す。

---

## セットアップ

### 1. プロジェクトを作る

[supabase.com](https://supabase.com) でプロジェクトを作成する。
作成後、**Project Settings → API** から次の2つを控える。

- Project URL（例 `https://xxxxxxxx.supabase.co`）
- `anon` `public` キー

> `service_role` キーはクライアントに**絶対に置かない**。
> Edge Function 側で自動的に注入されるため、こちらで設定する必要はない。

### 2. CLI を用意してリンクする

```bash
npm install -g supabase
supabase login
supabase link --project-ref <あなたのプロジェクトref>
```

### 3. スキーマを流す

```bash
supabase db push
```

`supabase/migrations/0001_init.sql` が適用され、
`mazobuta` スキーマにテーブル・RLS・Realtime publication が作られる。

### 4. Edge Function をデプロイする

```bash
npm run sync:core        # src/core を Deno 向けに複写（変更したら毎回）
supabase functions deploy game --no-verify-jwt
```

`--no-verify-jwt` を付けるのは、匿名のプレイヤーが遊べるようにするため。
認可はルームコードと席トークンで行っている。

### 5. クライアントの環境変数を設定する

リポジトリ直下に `.env` を作る（`.gitignore` 済み）。

```bash
VITE_SUPABASE_URL=https://xxxxxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
```

### 6. 動かす

```bash
npm run dev
```

タイトル →「オンラインで対戦」→「ルームを作る」でコードが表示される。
別端末で同じ URL を開き、「ルームに参加する」でそのコードを入力する。

---

## 動作確認のチェックリスト

- [ ] ルーム作成後、**4文字のコードが画面に表示される**
- [ ] 別端末からコードで参加でき、双方に相手の名前が出る
- [ ] ホストが総額とターン数を選ぶとゲームが始まる
- [ ] 密輸人が額を選んだあと、**査察官の端末に額が表示されない**
  - ブラウザの開発者ツール → Network で `game` のレスポンスを開き、
    `caseAmount` と `myCaseAmount` がどちらも `null` であることを確認する
- [ ] 開封後は双方に額が表示される
- [ ] 相手の手番のときに操作しようとしても弾かれる

---

## 運用メモ

### 古いルームの掃除

`mazobuta.sweep_rooms()` を用意している。
Supabase の **Database → Cron**（pg_cron）で定期実行するとよい。

```sql
select cron.schedule(
  'sweep-mazobuta-rooms',
  '0 * * * *',
  $$select mazobuta.sweep_rooms('1 hour'::interval)$$
);
```

### `src/core` を変更したとき

**必ず `npm run sync:core` を実行し、Edge Function を再デプロイすること。**
忘れると `npm run test` が落ちる（`sync.test.ts` が検知する）が、
デプロイ忘れはテストでは検知できないので注意。

```bash
npm run sync:core
supabase functions deploy game --no-verify-jwt
```

### ローカル WebSocket サーバに戻す

`.env` の2行をコメントアウトすれば、`npm run server` を使う構成に戻る。
