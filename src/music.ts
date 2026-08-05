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

/** Pitch class van een positie op de hals. */
export function pitchClassAt(openNote: string, fret: number): number {
  return (pitchClass(openNote) + fret) % 12
}

/** Trapnummer per afstand in halve tonen vanaf de grondtoon. */
const INTERVAL_LABELS = ['1', '♭2', '2', '♭3', '3', '4', '♭5', '5', '♭6', '6', '♭7', '7']

/** Voluit, voor de tooltip. */
const INTERVAL_NAMES = [
  'grondtoon',
  'kleine secunde',
  'grote secunde',
  'kleine terts',
  'grote terts',
  'kwart',
  'tritonus',
  'kwint',
  'kleine sext',
  'grote sext',
  'kleine septiem',
  'grote septiem',
]

const semitonesFrom = (rootPc: number, pc: number) => (((pc - rootPc) % 12) + 12) % 12

/** Bv. grondtoon C en noot E -> "3"; C en Bb -> "♭7". */
export function intervalLabel(rootPc: number, pc: number): string {
  return INTERVAL_LABELS[semitonesFrom(rootPc, pc)]
}

export function intervalName(rootPc: number, pc: number): string {
  return INTERVAL_NAMES[semitonesFrom(rootPc, pc)]
}

/** Standaardstemming, van dikke (laagste) naar dunne (hoogste) snaar. */
export const TUNING = ['E', 'A', 'D', 'G', 'B', 'E']

/** Frets met een inlay-stip; 12 en 24 krijgen er twee. */
export const INLAY_FRETS = [3, 5, 7, 9, 15, 17, 19, 21]
export const DOUBLE_INLAY_FRETS = [12, 24]
