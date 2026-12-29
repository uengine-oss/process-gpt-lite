// What the parts of the goals' board share (ProjectBoard.vue provides it):
//   b      the board on screen — with what the person changed on it, and only one initiative's when one is picked · whole: everyone's, changed too
//   plan   계획을 고치는 중 · owner · en · narrow (a phone's width)
//   add(op | ops) → true, or false (why is said on the screen) · open / show(…): the card or row that is open
//   badge(id) → { n, title, color }: an initiative's number, the same everywhere · pick(e, check): begin to drag a checkpoint
import { inject, provide } from 'vue'

const KEY = Symbol('project-goals-board')
export const provideBoard = (x) => { provide(KEY, x); return x }
export const useBoard = () => inject(KEY)
