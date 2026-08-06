---
name: 06-operation
description: STEP 10 運用・リリースフェーズ。テスト緑・ビルド成功を確認し CHANGELOG / backlog / retrospective を作成、main へマージして v0.1.0 タグを打つ。リリース作業時に使用。
---

# STEP 10 — 運用・リリース

## 目的
出荷可能であることを検証し、**次の開発サイクルへの入力**（backlog / KPT）を残す。
リリースは終わりではなく、次フェーズの入力を作る工程として扱う。

## 入力
- `develop` の全成果
- 各 STEP の承認結果
- プレイテストの気づき

## やること
1. **検証ゲート**
   - `npm run test` が緑
   - `npm run build` が成功
2. `release/v0.1.0` ブランチを切る。
3. `docs/CHANGELOG.md` を作成する。
   - Keep a Changelog 形式。**各エントリに要件番号（①〜⑧）を付す**。
4. `docs/backlog.md` にプレイテストの気づき（優先度付き）を書く。
5. `docs/retrospective.md` に **KPT**（Keep / Problem / Try）を書く。
6. `develop` → `release/v0.1.0` → `main` へマージし、`main` に **`v0.1.0` タグ**を打つ。
   - マージは `--no-ff`。force push・履歴改変は禁止。
7. `main` の内容を `develop` へ戻す（back-merge）。

## 成果物
- `docs/CHANGELOG.md` / `docs/backlog.md` / `docs/retrospective.md`
- `main` 上の `v0.1.0` タグ

## 承認基準
- [ ] `npm run test` 緑
- [ ] `npm run build` 成功
- [ ] `v0.1.0` タグが `main` に存在する
- [ ] CHANGELOG に要件番号が付いている
- [ ] backlog / retrospective が揃っている
