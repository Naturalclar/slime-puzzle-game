# ぬるり

流体シミュレーションでできたスライムが主人公の、ブラウザで遊べるパズルゲームです。光の差す竪穴の泉を、十の層にわたって降りていきます。

**https://smashcat.dev/slime-puzzle-game/** で遊べます。

WebGL2 に対応したブラウザが必要です。依存ライブラリもビルドもありません。

## 遊び方

| 動き | キーボード・マウス | タッチ |
|---|---|---|
| あるく | ← → / A D | 左のボタン |
| はねる | Space / ↑ / W | 「はねる」 |
| とける | ↓ / S / Shift を長押し | 「とける」を長押し |
| 体の一部を飛ばす | 画面を押してねらい、離す（X でも可） | 画面を押してねらい、離す |
| やりなおす | R | 右上のボタン |
| ステージ一覧 | Esc / M | 右上のボタン |

体の量が、重さ・ジャンプの高さ・得点を兼ねます。固まっていれば水に浮き、とけると沈みます。

## 動かす

```sh
npm start       # http://localhost:8000
npm test        # 全ステージの自動プレイ検証（Node.js 20 以上）
npm run format  # コードの整形（Prettier）
```

テストは、全10層が模範解答で解けることと、最初の練習面を除いて連打や歩くだけの操作では解けないことを確かめます。

## 構成

ビルドなしの ES Modules です。ブラウザが `src/main.js` から順に読み込みます。

| 場所 | 役割 |
|---|---|
| `src/main.js` | 起動 |
| `src/sim/` | 流体エンジンと仕掛け。DOM に依存せず Node.js でも動く。1 ステップの順序は `sim.js`、各段の計算は隣のファイル |
| `src/levels/` | ステージ定義（`levels.js`）と、題字・結びの場面（`scenes.js`） |
| `src/render/` | WebGL2 の描画。1 フレームの順序は `renderer.js`、各段は `passes.js`、ステージの下ごしらえは `bake.js` と `decor.js` |
| `src/shaders/` | シェーダー（GLSL） |
| `src/audio/` | 音の合成（録音素材なし） |
| `src/game/` | 進行・入力・画面。共有する状態は `state.js` |
| `styles/` | 画面の見た目。`index.html` に書いた順に効く |
| `font.css` | 使う文字だけに絞った埋め込みフォント |
| `test/` | 自動プレイ検証。模範解答は `solutions.js` |
| `tools/build_font.py` | `font.css` の再生成。画面の文字を変えたら実行する |
| `ogp.jpg` / `icon.svg` / `apple-touch-icon.png` | 共有用の画像とアイコン |
| `tools/build_ogp.py` | 上の画像の再生成。題字の画面や `icon.svg` を変えたら実行する |

よくある変更の入口:

- **ステージを直す・足す**: `src/levels/levels.js`。足すときは `test/solutions.js` に模範解答も足す
- **動きの手触り**: `src/sim/control.js`（はねる・吐く）、`forces.js`（歩く・浮く）、`shape.js`（弾力）。変えたら `npm test` で、解けなくなった層がないか確かめる
- **ヒントや表示**: `src/game/hud.js`
- **効果音**: `src/audio/effects.js`

開発中は、ブラウザのコンソールで `__game.go(3)` とすると第四層へ飛べます。

流体は、粒子法の二重密度緩和（Clavet, Beaudoin, Poulin, *Particle-based Viscoelastic Fluid Simulation*, 2005）を土台に、固まった体の弾力をシェイプマッチングで加えています。

## ライセンス

コードは [MIT License](LICENSE) です。

埋め込みフォント Zen Maru Gothic は SIL Open Font License 1.1 です（`licenses/ZenMaruGothic-OFL.txt`）。
