import { A, start, setMood, toggle } from './synth.js';
import { play } from './effects.js';
import { tickAmbience } from './ambience.js';

/* 画面側から使う入口。on: 音を出すか、ctx: AudioContext（start を呼ぶまでは null） */
export const AU = Object.assign(A, { start, mood: setMood, toggle, play, frame: tickAmbience });
