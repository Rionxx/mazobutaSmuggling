---
name: 03-design
description: STEP 3 設計フェーズ。型定義・core純粋関数のシグネチャ・状態遷移図・依存方向を docs/03-design.md に記述する。実装前の設計時に使用。
---

# STEP 3 — 設計

## 目的
実装の前に「型」と「関数の境界」を固定する。ここで決めた **state → 新state** の形を
STEP 4 以降で崩さない。**このフェーズでは実装コードを書かない**。

## 入力
- `docs/02-requirements.md`
- `CLAUDE.md` §2 技術方針

## やること
1. **型を定義**する。
   - `PlayerId`, `Player`, `Accounts`, `Phase`, `GameState`
   - `CallOption` は union 型（`25_000_000 | 50_000_000 | 100_000_000`）
   - 結果型（`RoundResult`, `Outcome`, `Winner`）
2. **core 公開関数のシグネチャ**を確定する。
   - `submitSmuggle(state, amount): Result<GameState>`
   - `pass(state): GameState`
   - `doubt(state, call): GameState`
   - `nextRound(state): GameState`
   - `judgeWinner(state): Winner`
   - `availableCalls(state): CallOptionAvailability[]`
3. **状態遷移図**を Mermaid で書く。
4. **依存方向** `ui → store → core`（+ `cpu → core`）を図示し、禁止事項を明記する。
5. 金額はすべて整数（匹）。除算が必要な箇所（ペナルティ50%）で整数化方針を明記する。

## 成果物
- `docs/03-design.md`
- ブランチ `feature/03-design`、`docs(design): ...` コミット

## 承認基準
- [ ] core 公開関数がすべて「state → 新state」の純粋関数として設計されている
- [ ] 引数 state を破壊しない（immutable）ことが明記されている
- [ ] エラー（不正な密輸額など）の表現方法が型で決まっている
- [ ] Mermaid 状態遷移図が全 Phase を網羅している
- [ ] 実装コードを書いていない
