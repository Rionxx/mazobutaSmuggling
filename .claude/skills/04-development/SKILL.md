---
name: 04-development
description: STEP 4/6/7/8/9 の実装フェーズ。core→store→ui→tutorial→theme の順に、依存方向を守って実装する。コードを書く時に使用。
---

# STEP 4 / 6 / 7 / 8 / 9 — 開発

## 目的
設計どおりに実装する。**設計に無い判断が必要になったら実装せず設計へ戻る**。

## 入力
- `docs/03-design.md`
- `docs/02-requirements.md`（受け入れ条件）
- `CLAUDE.md` §2 技術方針

## やること（フェーズ順）

### STEP 4 — core（`feature/04-core-logic`）
- `src/core/{types,account,rules,game}.ts` を実装。
- 金額は整数（匹）のみ。浮動小数を生む演算を書かない。
- **React / Zustand を import しない**。UI・チュートリアルはまだ作らない。

### STEP 6 — UI骨格（`feature/05-ui-turnselect`）
- `src/store`（Zustand）は core を薄く呼ぶだけ。判定を書かない。
- タイトル → 【10/15/20】選択 → 対戦。密輸入力、**査察前の画面秘匿**、
  ラウンド結果 / 両者残高 / 勝敗表示。

### STEP 7 — ダウト3択（`feature/06-doubt-flow`）
- `availableCalls` で `> 査察官の自国口座 × 2` を非活性化。
- ペナルティ計算は必ず core 経由。UI 側で 0.5 を掛けない。

### STEP 8 — チュートリアル（`feature/07-tutorial`）
- `src/tutorial` から**実ゲームと同じ core** を再利用する。core を複製しない。

### STEP 9 — テーマ演出（`feature/08-theme`）
- 単位表記「匹」の統一（億/万区切り）、煽り・罵倒テキスト。
- **core は 1 行も変更しない**（分離が効いている証拠になる）。

## 成果物
- 各 feature ブランチと `feat(scope): ...` コミット

## 承認基準
- [ ] 依存方向 `ui → store → core` が守られている（core から上位を import していない）
- [ ] 判定ロジックが core の外に漏れていない
- [ ] `npm run build` が通る
- [ ] 該当 STEP 固有の承認基準（`CLAUDE.md` §4 の表を参照）を満たす
