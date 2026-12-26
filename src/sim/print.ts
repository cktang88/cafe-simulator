import type {Brand} from './types'

export const emblems = ['sun','cup','leaf','peak','cat','flower','wheat','pastry'] as const
export const layouts = ['seal','wordmark','arch'] as const
export const maxStrokes = 24
export const maxPoints = 128

// Check for a visible base glyph without stripping joiners from real names.
export function visibleName(name:string) {
  return /[^\s\p{C}\p{M}\p{Default_Ignorable_Code_Point}\u2800]/u.test(name)
}

// A decomposed accent belongs to the letter before it. Keep the same limit
// when the player uses a keyboard, pastes text or imports a save.
export function letters(text:string) {
  return (text.normalize().replace(/\p{Default_Ignorable_Code_Point}/gu,'').match(/\p{L}\p{M}{0,4}/gu) ?? []).slice(0,3).join('')
}

export function monogram(b:Brand) {
  if (b.initials) return b.initials
  const words = b.name.normalize().match(/\p{L}[\p{L}\p{M}]*/gu) ?? []
  return letters(words.map(word => word.match(/^\p{L}\p{M}*/u)![0]).join('').toUpperCase()) || 'C'
}

export function validPrint(b:Brand) {
  if (!visibleName(b.name)) return false
  if (b.layout !== undefined && !layouts.includes(b.layout)) return false
  if (b.initials !== undefined && (typeof b.initials !== 'string' || !visibleName(b.initials) ||
      b.initials.length > 30 || letters(b.initials) !== b.initials.normalize())) return false
  // Store bounded coordinates only. Never parse player-supplied SVG or paths.
  if (b.strokes !== undefined && (!Array.isArray(b.strokes) || b.strokes.length === 0 ||
      b.strokes.length > maxStrokes || !b.strokes.every(s => Array.isArray(s) &&
      s.length >= 2 && s.length <= maxPoints * 2 && s.length % 2 === 0 &&
      s.every(p => Number.isInteger(p) && p >= 0 && p <= 100)))) return false
  return b.logo === 'drawing' ? !!b.strokes : b.logo === 'monogram' || emblems.some(id => id === b.logo)
}
