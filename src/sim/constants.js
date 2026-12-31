/* 流体エンジンの定数。世界の広さは W×H、地形の格子は周囲に PADX / PADY の余白を持つ */
export const W = 1280,
  H = 720;
export const PADX = 40,
  PADY = 80,
  CELL = 2;
export const GW = (W + PADX * 2) / CELL,
  GH = (H + PADY * 2) / CELL;

/* HR: 影響半径、SP: 初期の粒の間隔、RHO0: 静止密度、PR: 粒の半径（地形との距離） */
export const HR = 13,
  SP = 5.5,
  RHO0 = 2.55,
  PR = 3.0;

/* MAX: 粒の上限、MAXP: 近傍ペアの上限 */
export const MAX = 4000,
  MAXP = MAX * 22;

/* 1 サブステップの秒数 */
export const SUB = 1 / 120;

/* 粒の種類 */
export const SLIME = 0,
  WATER = 1;

/* 器の口のくぼみの深さ */
export const DIP = 16;
