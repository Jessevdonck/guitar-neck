export const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const
export const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const

/** Pitch class (0 = C) van een notenaam, bv. "E" -> 4, "F#" -> 6. */
export function pitchClass(name: string): number {
  const sharp = SHARP_NAMES.indexOf(name as (typeof SHARP_NAMES)[number])
  if (sharp !== -1) return sharp
  const flat = FLAT_NAMES.indexOf(name as (typeof FLAT_NAMES)[number])
  if (flat !== -1) return flat
  throw new Error(`Onbekende noot: ${name}`)
}

export function noteName(pc: number, useFlats: boolean): string {
  const names = useFlats ? FLAT_NAMES : SHARP_NAMES
  return names[((pc % 12) + 12) % 12]
}

/** Noot op een snaar/fret. `openNote` is de losse snaar, bv. "A". */
export function noteAt(openNote: string, fret: number, useFlats: boolean): string {
  return noteName(pitchClass(openNote) + fret, useFlats)
}

/** Standaardstemming, van dikke (laagste) naar dunne (hoogste) snaar. */
export const TUNING = ['E', 'A', 'D', 'G', 'B', 'E']

/** Frets met een inlay-stip; 12 en 24 krijgen er twee. */
export const INLAY_FRETS = [3, 5, 7, 9, 15, 17, 19, 21]
export const DOUBLE_INLAY_FRETS = [12, 24]
