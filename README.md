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
npm start   # http://localhost:8000
npm test    # 全ステージの自動プレイ検証（Node.js 20 以上）
```

テストは、全10層が模範解答で解けることと、最初の練習面を除いて連打や歩くだけの操作では解けないことを確かめます。

## 構成

| ファイル | 役割 |
|---|---|
| `sim.js` | 流体エンジンと仕掛け。DOM に依存せず Node.js でも動く |
| `levels.js` | ステージ定義 |
| `shaders.js` / `render.js` | WebGL2 の描画 |
| `audio.js` | 音の合成（録音素材なし） |
| `main.js` | 進行・入力・画面 |
| `font.css` | 使う文字だけに絞った埋め込みフォント |
| `test/` | 自動プレイ検証 |
| `tools/build_font.py` | `font.css` の再生成。画面の文字を変えたら実行する |
| `ogp.jpg` / `icon.svg` / `apple-touch-icon.png` | 共有用の画像とアイコン |
| `tools/build_ogp.py` | 上の画像の再生成。題字の画面や `icon.svg` を変えたら実行する |

流体は、粒子法の二重密度緩和（Clavet, Beaudoin, Poulin, *Particle-based Viscoelastic Fluid Simulation*, 2005）を土台に、固まった体の弾力をシェイプマッチングで加えています。

## ライセンス

コードは [MIT License](LICENSE) です。

埋め込みフォント Zen Maru Gothic は SIL Open Font License 1.1 です（`licenses/ZenMaruGothic-OFL.txt`）。
