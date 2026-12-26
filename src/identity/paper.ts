import {contrast,readable} from '../design/contrast'

// Give pale pigments a dark ground instead of changing the ink the player
// chose. Keep gold tooling on the book and other dark HUD surfaces as-is.
export function underprint(paper:string|undefined,ink:string) {
  return paper && contrast(paper,ink)<4.5 ? readable(ink,'#fff5de') : undefined
}
