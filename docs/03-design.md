# STEP 3 — 設計 / マゾ豚密輸ゲーム

対象バージョン: v0.1.0
準拠: `CLAUDE.md` §1 絶対ルール / §2 技術方針
入力: `docs/02-requirements.md`

> **このフェーズでは実装コードを書かない。** 型と関数の境界のみを確定する。

---

## 1. 依存方向

```mermaid
flowchart LR
  ui["src/ui<br/>表示・入力のみ"] --> store["src/store<br/>Zustand 薄いラッパ"]
  store --> core["src/core<br/>純粋関数（判定・口座・進行）"]
  tutorial["src/tutorial<br/>ガイド進行"] --> core
  tutorial --> ui
  cpu["src/cpu<br/>CPU戦略（要件⑧）"] --> core
  theme["src/theme<br/>整形・煽りテキスト"] --> core

  style core fill:#3a2f2b,stroke:#c98a5e,color:#fff
```

### 禁止事項（設計制約）

| 対象 | 禁止 |
|---|---|
| `src/core` | `react` / `zustand` / DOM / `Math.random` / `Date` の使用 |
| `src/core` | 引数 state の破壊的変更（`state.accounts.P1.home = x` の類） |
| `src/store` | 判定ロジックの実装（core の関数を呼ぶだけ） |
| `src/ui` | 金額計算・勝敗判定（表示整形は `src/theme`、判定は core） |
| `src/cpu` | `Math.random` の直接使用（乱数は引数で注入する） |
| `src/tutorial` | core ロジックの複製 |

`src/theme` は core の**型のみ**を参照する表示層ヘルパ（`ui` から使う）。core を変更しない。

---

## 2. 型定義

### 2.1 基本型

```ts
/** プレイヤー識別子 */
type PlayerId = 'P1' | 'P2';

/** 1ラウンドで選べるコール額（離散3択） */
type CallOption = 25_000_000 | 50_000_000 | 100_000_000;

/** 各プレイヤーが密輸人を務める回数 */
type RoundsPerPlayer = 10 | 15 | 20;

/** 口座。単位は「匹」。常に非負の整数 */
interface Accounts {
  /** 自国口座（手元・勝敗判定の対象） */
  readonly home: number;
  /** 相手国口座（密輸原資・勝敗判定に含めない） */
  readonly foreign: number;
}
```

### 2.2 フェーズ

```ts
type Phase =
  | 'setup'     // ターン数選択前
  | 'smuggle'   // 密輸人が金額を入力
  | 'handoff'   // 画面秘匿・端末の受け渡し（密輸額を表示しない）
  | 'inspect'   // 査察官がパス/ダウトを選ぶ
  | 'call'      // ダウトを選んだのでコール3択を選ぶ
  | 'result'    // 当該ラウンドの判定が確定・結果表示中
  | 'finished'; // 全ラウンド消化・勝敗確定
```

### 2.3 結果型

```ts
/** ラウンドの決着種別 */
type Outcome =
  | 'pass'              // パス（密輸成立）
  | 'inspector-win'     // ダウト成功（コール ≧ 密輸額）
  | 'smuggler-win';     // ダウト失敗（コール < 密輸額）+ ペナルティ

interface RoundResult {
  readonly roundIndex: number;
  readonly smugglerId: PlayerId;
  readonly inspectorId: PlayerId;
  readonly caseAmount: number;          // 密輸額
  readonly outcome: Outcome;
  readonly call: CallOption | null;     // パス時は null
  readonly seized: number;              // 没収額（inspector-win 以外は 0）
  readonly smuggled: number;            // 密輸成功額（inspector-win 時は 0）
  readonly penaltyRequested: number;    // ペナルティ要求額（= floor(call/2)）
  readonly penaltyPaid: number;         // 実際に移動した額（FR-09）
}

type Winner =
  | { readonly kind: 'win'; readonly playerId: PlayerId }
  | { readonly kind: 'draw' };
```

`penaltyRequested` と `penaltyPaid` を分けて保持することで、AC-09-4（残高不足を演出で区別）を満たす。

### 2.4 GameState

```ts
interface GameState {
  readonly phase: Phase;
  readonly roundsPerPlayer: RoundsPerPlayer;
  /** 総ラウンド数 = roundsPerPlayer * 2 */
  readonly totalRounds: number;
  /** 0 始まり。偶数ラウンドは firstPlayer が密輸人 */
  readonly roundIndex: number;
  readonly firstPlayer: PlayerId;
  readonly accounts: Readonly<Record<PlayerId, Accounts>>;
  /** 提出済みの密輸額。smuggle フェーズでは null */
  readonly caseAmount: number | null;
  /** 直近ラウンドの結果。未確定なら null */
  readonly lastResult: RoundResult | null;
  /** 全ラウンドの履歴（新しいものが末尾） */
  readonly history: readonly RoundResult[];
}
```

> `caseAmount` / `lastResult` は `?:` ではなく `| null` を使う。
> `exactOptionalPropertyTypes: true` 下で「存在しない」と「null」の揺れを避けるため。

### 2.5 エラー表現

例外は投げない。**Result 型**で失敗を型に載せる。

```ts
type Result<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: GameError };

type GameError =
  | { readonly code: 'WRONG_PHASE'; readonly message: string }
  | { readonly code: 'AMOUNT_NOT_INTEGER'; readonly message: string }
  | { readonly code: 'AMOUNT_NEGATIVE'; readonly message: string }
  | { readonly code: 'AMOUNT_OVER_LIMIT'; readonly message: string }
  | { readonly code: 'AMOUNT_OVER_BALANCE'; readonly message: string }
  | { readonly code: 'CALL_NOT_AVAILABLE'; readonly message: string }
  | { readonly code: 'INVALID_ROUNDS'; readonly message: string };
```

理由: UI は `error.code` で分岐し、`message` をそのまま表示できる。
例外にすると純粋性の検証（AC-13）と型による網羅性チェックが弱くなる。

### 2.6 コール選択肢

```ts
interface CallAvailability {
  readonly value: CallOption;
  readonly enabled: boolean;
  /** 無効な理由（有効なら null） */
  readonly reason: string | null;
}
```

---

## 3. core 公開関数のシグネチャ

すべて `state → 新state`（または state → 値）の純粋関数。**引数を破壊しない。**

### 3.1 `src/core/types.ts`
型定義と定数のみ。ロジックを置かない。

```ts
const INITIAL_HOME = 100_000_000;
const INITIAL_FOREIGN = 300_000_000;
const TOTAL_PER_PLAYER = 400_000_000;   // INITIAL_HOME + INITIAL_FOREIGN
const MAX_SMUGGLE = 100_000_000;
const CALL_OPTIONS: readonly CallOption[] = [25_000_000, 50_000_000, 100_000_000];
const ROUNDS_CHOICES: readonly RoundsPerPlayer[] = [10, 15, 20];
```

### 3.2 `src/core/account.ts` — 口座操作（GameState を知らない）

| 関数 | シグネチャ | 役割 |
|---|---|---|
| `createAccounts` | `(): Accounts` | 初期口座（自国1億 / 相手国3億） |
| `moveForeignToHome` | `(a: Accounts, amount: number): Accounts` | 相手国 → 自国（パス / 密輸成立） |
| `transferPenalty` | `(from: Accounts, to: Accounts, requested: number): { from: Accounts; to: Accounts; paid: number }` | **FR-09**: `paid = min(requested, from.home)`。`from.home` を負にしない |
| `totalOf` | `(a: Accounts): number` | `home + foreign`（不変条件検証用） |

`transferPenalty` が「要求額」と「実支払額」を返すことで、FR-09 の確定仕様を1箇所に閉じ込める。

### 3.3 `src/core/rules.ts` — 判定規則（state を書き換えない読み取り専用）

| 関数 | シグネチャ | 役割 |
|---|---|---|
| `smugglerOf` | `(state: GameState): PlayerId` | ラウンド番号から密輸人を決定 |
| `inspectorOf` | `(state: GameState): PlayerId` | 密輸人でない方 |
| `maxSmuggleFor` | `(state: GameState): number` | `min(MAX_SMUGGLE, 密輸人の相手国口座)` |
| `validateSmuggle` | `(state: GameState, amount: number): Result<number>` | AC-03-1 〜 7 |
| `penaltyFor` | `(call: CallOption): number` | `Math.floor(call / 2)`（整数保証） |
| `availableCalls` | `(state: GameState): readonly CallAvailability[]` | AC-06-1 〜 5。`call > 査察官.home * 2` を無効化 |
| `canDoubt` | `(state: GameState): boolean` | **FR-19**: 有効なコールが1件以上あるか |
| `judgeOutcome` | `(caseAmount: number, call: CallOption): Outcome` | `call >= caseAmount` なら `inspector-win`、さもなくば `smuggler-win` |

### 3.4 `src/core/game.ts` — 進行（state → 新state）

| 関数 | シグネチャ | 役割 |
|---|---|---|
| `createGame` | `(roundsPerPlayer: number, firstPlayer?: PlayerId): Result<GameState>` | AC-01-1 / AC-02-1 / AC-02-4 |
| `submitSmuggle` | `(state: GameState, amount: number): Result<GameState>` | `smuggle` → `handoff`。`caseAmount` を格納（**UI には出さない**） |
| `revealToInspector` | `(state: GameState): Result<GameState>` | `handoff` → `inspect`（AC-04-2） |
| `chooseDoubt` | `(state: GameState): Result<GameState>` | `inspect` → `call`。`canDoubt` が false なら `CALL_NOT_AVAILABLE` |
| `pass` | `(state: GameState): Result<GameState>` | `inspect` → `result`。FR-05 を適用 |
| `doubt` | `(state: GameState, call: CallOption): Result<GameState>` | `inspect` または `call` → `result`。FR-07 / FR-08 / FR-09 を適用 |
| `nextRound` | `(state: GameState): Result<GameState>` | `result` → 次ラウンドの `smuggle`、最終ラウンドなら `finished` |
| `judgeWinner` | `(state: GameState): Winner` | FR-10。自国口座のみ比較、同数は `draw` |
| `isFinished` | `(state: GameState): boolean` | `phase === 'finished'` |

#### 判定の適用順（`doubt`）

```
1. call が availableCalls で enabled か検証        → NG なら CALL_NOT_AVAILABLE
2. outcome = judgeOutcome(caseAmount, call)
3. inspector-win:
     密輸人.foreign -= caseAmount
     査察官.home    += caseAmount
     penaltyRequested = 0 / penaltyPaid = 0
4. smuggler-win:
     密輸人 = moveForeignToHome(密輸人, caseAmount)
     { paid } = transferPenalty(査察官, 密輸人, penaltyFor(call))
5. RoundResult を組み立て、phase = 'result'
```

> `caseAmount === 0` の場合、3 の加減算はすべて 0 になり口座は変化しない（AC-07-3）。
> 特別分岐を書かず、同じ式で自然に満たす。

---

## 4. 状態遷移図

```mermaid
stateDiagram-v2
  [*] --> setup

  setup --> smuggle : createGame(10|15|20)

  smuggle --> handoff : submitSmuggle(amount)<br/>0 ≦ amount ≦ min(1億, 相手国口座)

  handoff --> inspect : revealToInspector()<br/>※密輸額は表示しない

  inspect --> result : pass()
  inspect --> call : chooseDoubt()<br/>[canDoubt() === true]
  inspect --> inspect : chooseDoubt()<br/>[canDoubt() === false] → CALL_NOT_AVAILABLE

  call --> result : doubt(call)<br/>[availableCalls で enabled]
  call --> call : doubt(call)<br/>[無効な call] → CALL_NOT_AVAILABLE

  result --> smuggle : nextRound()<br/>[roundIndex + 1 < totalRounds]
  result --> finished : nextRound()<br/>[roundIndex + 1 === totalRounds]

  finished --> [*] : judgeWinner()

  note right of handoff
    パス＆プレイの秘匿点。
    caseAmount は state に存在するが
    UI はこのフェーズで描画しない。
  end note

  note right of result
    RoundResult に
    penaltyRequested / penaltyPaid を
    両方保持（FR-09）
  end note
```

### 不正遷移の扱い
フェーズに合わない関数を呼んだ場合は例外を投げず `{ ok: false, error: { code: 'WRONG_PHASE' } }` を返す。
これにより UI のバグが state を壊さない。

---

## 5. 整数演算の方針（浮動小数厳禁）

| 箇所 | 式 | 保証 |
|---|---|---|
| ペナルティ | `Math.floor(call / 2)` | `call` は 2500万/5000万/1億 のいずれかで 2 で割り切れるため、`floor` は保険。結果は必ず整数 |
| 口座の加減算 | 整数 ± 整数 | 上限 8億 は `Number.MAX_SAFE_INTEGER`（約 9.0 × 10^15）に対して十分小さく、誤差は生じない |
| 密輸額入力 | `Number.isInteger(amount)` で検証 | 非整数は `AMOUNT_NOT_INTEGER` で拒否（AC-03-7） |
| コール上限判定 | `call > inspector.home * 2` | 乗算のみ。除算を使わないため誤差なし |

**除算は `penaltyFor` の1箇所だけ**に閉じ込める。他の場所で `/` を使わない。

---

## 6. core 外モジュールの設計（参考・実装は後続STEP）

### 6.1 `src/store/gameStore.ts`（STEP 6）
```ts
interface GameStore {
  state: GameState | null;
  error: GameError | null;
  start(rounds: RoundsPerPlayer, mode: 'pvp' | 'cpu'): void;
  submitSmuggle(amount: number): void;
  reveal(): void;
  chooseDoubt(): void;
  pass(): void;
  doubt(call: CallOption): void;
  next(): void;
  reset(): void;
}
```
各メソッドは対応する core 関数を呼び、`ok` なら `state` を差し替え、`!ok` なら `error` に載せるだけ。
**判定式を1つも書かない。**

### 6.2 `src/theme/format.ts`（STEP 9）
```ts
function formatHiki(amount: number): string; // 125_000_000 → "1億2,500万匹"
```
億 → 万 → 端数 の順に分解し、0 の桁は出力しない（AC-12-1 〜 5）。

### 6.3 `src/cpu/strategy.ts`（要件⑧）
```ts
type Rng = () => number; // 0 以上 1 未満。外部から注入（AC-18-5）
function decideSmuggle(state: GameState, rng: Rng): number;
function decideInspection(state: GameState, rng: Rng):
  | { readonly kind: 'pass' }
  | { readonly kind: 'doubt'; readonly call: CallOption };
```
`availableCalls` / `maxSmuggleFor` を使い、**合法手のみ**を返す（AC-18-2 〜 4）。

---

## 7. ファイル構成

```
src/
  core/
    types.ts       型・定数（ロジックなし）
    account.ts     口座操作
    rules.ts       判定規則（読み取り専用）
    game.ts        進行（state → 新state）
    index.ts       公開 API の再エクスポート
  store/
    gameStore.ts   Zustand（core の薄いラッパ）
  theme/
    format.ts      金額整形
    taunt.ts       煽り・罵倒テキスト
  cpu/
    strategy.ts    CPU戦略（core のみ依存）
  tutorial/
    script.ts      ガイド手順
    Tutorial.tsx   チュートリアル画面
  ui/
    App.tsx など   表示・入力のみ
  history/
    storage.ts     localStorage 永続化（要件⑧）
```

---

## 8. STEP 3 承認基準の自己チェック

- [x] core 公開関数がすべて「state → 新state」（または state → 値）の純粋関数として設計されている（§3）
- [x] 引数 state を破壊しないことが明記されている（§1 禁止事項 / §3 冒頭）
- [x] エラーの表現方法が型で決まっている（§2.5 `Result<T>` / `GameError`）
- [x] Mermaid 状態遷移図が全 Phase（setup / smuggle / handoff / inspect / call / result / finished）を網羅している（§4）
- [x] 実装コードを書いていない（本書はシグネチャのみ）
