/* 画面側のモジュールが共有する状態。書き換えるのは進行（screens / loop / input）だけ */
export const game = {
  gfx: null, // Renderer
  sim: null, // いまの Sim。読み込み中は null
  lv: -1, // ステージ番号（0〜）。題字は -1
  screen: 'boot', // boot / title / play / clear / map / end
  loading: null, // 読み込み中のジェネレータ { it, then }
  irisT: 0, // 絞りの開き具合（0〜1）
  irisDir: 0, // 絞りの動く向き
  irisCb: null, // 絞りが動き終わったら呼ぶ
  touch: matchMedia('(pointer: coarse)').matches, // 操作の説明をタッチ向けにするか
  hintKey: '', // いま出しているヒント。変えると出し直す
  aimP: null, // ポインターでのねらい { id, cx, cy }
  kAim: null, // キーでのねらい（本体からの差）{ x, y }
  ctl: { aim: null, dots: null }, // 描画へ渡すねらい（向きと点線）
};

/* 操作を受け付ける画面か */
export const playing = () => game.screen === 'play' || game.screen === 'title' || game.screen === 'end';
