export const SHARP_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'] as const
export const FLAT_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'] as const

/** Pitch class (0 = C) van een notenaam, bv. "E" -> 4, "F♯" -> 6. */
export function pitchClass(name: string): number {
  const sharp = SHARP_NAMES.indexOf(name as (typeof SHARP_NAMES)[number])
  if (sharp !== -1) return sharp
  const flat = FLAT_NAMES.indexOf(name as (typeof FLAT_NAMES)[number])
  if (flat !== -1) return flat
  throw new Error(`Onbekende noot: ${name}`)
}

export function noteName(pc: number, useFlats: boolean): string {
  const names = useFlats ? FLAT_NAMES : SHARP_NAMES
  return names[normalize(pc)]
}

/** Pitch class van een positie op de hals. */
export function pitchClassAt(openNote: string, fret: number): number {
  return normalize(pitchClass(openNote) + fret)
}

const normalize = (pc: number) => ((pc % 12) + 12) % 12

/** Pitch classes waarvoor een kruis en een mol allebei kunnen. */
export const AMBIGUOUS_PCS = [1, 3, 6, 8, 10]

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

const semitonesFrom = (rootPc: number, pc: number) => normalize(pc - rootPc)

/** Bv. grondtoon C en noot E -> "3"; C en B♭ -> "♭7". */
export function intervalLabel(rootPc: number, pc: number): string {
  return INTERVAL_LABELS[semitonesFrom(rootPc, pc)]
}

export function intervalName(rootPc: number, pc: number): string {
  return INTERVAL_NAMES[semitonesFrom(rootPc, pc)]
}

/** Standaardstemming, van dikke (laagste) naar dunne (hoogste) snaar. */
export const TUNING = ['E', 'A', 'D', 'G', 'B', 'E']

/** MIDI-nummers van de losse snaren, om posities op toonhoogte te sorteren. */
export const TUNING_MIDI = [40, 45, 50, 55, 59, 64]

/** Frets met een inlay-stip; 12 en 24 krijgen er twee. */
export const INLAY_FRETS = [3, 5, 7, 9, 15, 17, 19, 21]
export const DOUBLE_INLAY_FRETS = [12, 24]

/* ------------------------------------------------------------------ *
 * Spelling: welke lettternaam hoort bij een noot?
 * ------------------------------------------------------------------ */

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11]
const ACCIDENTALS: Record<number, string> = { [-2]: '♭♭', [-1]: '♭', 0: '', 1: '♯', 2: '♯♯' }

/**
 * Spelt een pitch class op een opgelegde letter, bv. letter E + pc 3 -> "E♭".
 * Geeft null terug zodra er dubbele voortekens aan te pas komen; die zijn
 * theoretisch juist maar op een gitaarhals alleen maar verwarrend.
 */
function spellOnLetter(letterIndex: number, pc: number): string | null {
  const li = ((letterIndex % 7) + 7) % 7
  let alter = normalize(pc - LETTER_PC[li])
  if (alter > 6) alter -= 12
  if (alter < -1 || alter > 1) return null
  return LETTERS[li] + ACCIDENTALS[alter]
}

/** Gebruikelijke schrijfwijze van een grondtoon: D♭ maar C♯m, A♭ maar G♯m. */
const MAJOR_ROOT_LETTER = [0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6]
const MINOR_ROOT_LETTER = [0, 0, 1, 2, 2, 3, 3, 4, 4, 5, 6, 6]

/* ------------------------------------------------------------------ *
 * Akkoorden
 * ------------------------------------------------------------------ */

export type ChordType = {
  suffix: string
  name: string
  /** [halve tonen vanaf de grondtoon, trapnummer] */
  tones: [number, number][]
  minorish?: boolean
}

/**
 * Volgorde telt: bij gelijke bezetting wint de eerste. Het trapnummer bepaalt
 * de spelling — een terts staat twee letters verder dan de grondtoon, een
 * septiem zes, en zo krijgt C7 vanzelf B♭ in plaats van A♯.
 */
export const CHORD_TYPES: ChordType[] = [
  { suffix: '', name: 'majeur', tones: [[0, 1], [4, 3], [7, 5]] },
  { suffix: 'm', name: 'mineur', tones: [[0, 1], [3, 3], [7, 5]], minorish: true },
  { suffix: '7', name: 'dominantseptiem', tones: [[0, 1], [4, 3], [7, 5], [10, 7]] },
  { suffix: 'maj7', name: 'grote septiem', tones: [[0, 1], [4, 3], [7, 5], [11, 7]] },
  { suffix: 'm7', name: 'mineur septiem', tones: [[0, 1], [3, 3], [7, 5], [10, 7]], minorish: true },
  { suffix: 'm(maj7)', name: 'mineur met grote septiem', tones: [[0, 1], [3, 3], [7, 5], [11, 7]], minorish: true },
  { suffix: '6', name: 'sext', tones: [[0, 1], [4, 3], [7, 5], [9, 6]] },
  { suffix: 'm6', name: 'mineur sext', tones: [[0, 1], [3, 3], [7, 5], [9, 6]], minorish: true },
  { suffix: 'dim', name: 'verminderd', tones: [[0, 1], [3, 3], [6, 5]], minorish: true },
  { suffix: 'dim7', name: 'verminderd septiem', tones: [[0, 1], [3, 3], [6, 5], [9, 7]], minorish: true },
  { suffix: 'm7♭5', name: 'half verminderd', tones: [[0, 1], [3, 3], [6, 5], [10, 7]], minorish: true },
  { suffix: 'aug', name: 'overmatig', tones: [[0, 1], [4, 3], [8, 5]] },
  { suffix: 'sus2', name: 'sus2', tones: [[0, 1], [2, 2], [7, 5]] },
  { suffix: 'sus4', name: 'sus4', tones: [[0, 1], [5, 4], [7, 5]] },
  { suffix: '7sus4', name: 'dominantseptiem sus4', tones: [[0, 1], [5, 4], [7, 5], [10, 7]] },
  { suffix: '5', name: 'power chord', tones: [[0, 1], [7, 5]] },
  { suffix: 'add9', name: 'add9', tones: [[0, 1], [2, 9], [4, 3], [7, 5]] },
  { suffix: 'm(add9)', name: 'mineur add9', tones: [[0, 1], [2, 9], [3, 3], [7, 5]], minorish: true },
  { suffix: '9', name: 'dominant none', tones: [[0, 1], [2, 9], [4, 3], [7, 5], [10, 7]] },
  { suffix: 'maj9', name: 'grote none', tones: [[0, 1], [2, 9], [4, 3], [7, 5], [11, 7]] },
  { suffix: 'm9', name: 'mineur none', tones: [[0, 1], [2, 9], [3, 3], [7, 5], [10, 7]], minorish: true },
  { suffix: '6/9', name: 'sext met none', tones: [[0, 1], [2, 9], [4, 3], [7, 5], [9, 6]] },
]

export type Chord = {
  rootPc: number
  type: ChordType
  /** Naam van de grondtoon zoals ze gespeld wordt, bv. "E♭". */
  rootName: string
  /** Volledig akkoordsymbool, bv. "E♭m7". */
  symbol: string
  /** Spelling per pitch class binnen dit akkoord. */
  spelling: Map<number, string>
  /** Weggelaten akkoordtonen in halve tonen, bv. [7] voor een kwint. */
  omitted: number[]
}

const FIFTH = 7

/**
 * Op gitaar sneuvelt de kwint als eerste: de open C7-greep is C E B♭. Bij
 * akkoorden waar de kwint niets kenmerkends doet mag ze dus ontbreken. Bij
 * sus-akkoorden en de power chord niet, want daar blijft anders te weinig
 * over om iets te herkennen; verminderd en overmatig hebben sowieso geen
 * reine kwint.
 */
const KWINT_VERPLICHT = new Set(['5', 'sus2', 'sus4', '7sus4'])

/**
 * Past deze bezetting op dit akkoord? Geeft de weggelaten tonen terug, of
 * null. Vreemde noten zijn nooit toegestaan — enkel ontbreken mag.
 */
function match(
  pcs: Set<number>,
  rootPc: number,
  type: ChordType,
  maxWeglatingen: number,
): number[] | null {
  const tonen = new Set(type.tones.map(([semi]) => normalize(rootPc + semi)))
  for (const pc of pcs) if (!tonen.has(pc)) return null

  const magWeg = KWINT_VERPLICHT.has(type.suffix) ? -1 : FIFTH
  const weggelaten: number[] = []
  for (const [semi] of type.tones) {
    if (pcs.has(normalize(rootPc + semi))) continue
    if (semi !== magWeg) return null
    weggelaten.push(semi)
  }
  return weggelaten.length <= maxWeglatingen ? weggelaten : null
}

/**
 * Zoekt het akkoord bij een set noten. `rootPc` is de aangeduide grondtoon;
 * is die er niet, dan worden de kandidaten in `candidates` op volgorde
 * geprobeerd (laagste klinkende noot eerst, want die bepaalt de basis).
 *
 * Volledige bezettingen gaan altijd voor op onvolledige, zodat C E G als C
 * gelezen wordt en niet als een C7 zonder septiem.
 */
export function detectChord(
  pcs: Set<number>,
  rootPc: number | null,
  candidates: number[],
): Chord | null {
  const roots = rootPc !== null ? [rootPc] : candidates
  for (let maxWeglatingen = 0; maxWeglatingen <= 1; maxWeglatingen++) {
    for (const root of roots) {
      for (const type of CHORD_TYPES) {
        const weggelaten = match(pcs, root, type, maxWeglatingen)
        if (weggelaten) return buildChord(root, type, weggelaten)
      }
    }
  }
  return null
}

function buildChord(rootPc: number, type: ChordType, omitted: number[] = []): Chord {
  const table = type.minorish ? MINOR_ROOT_LETTER : MAJOR_ROOT_LETTER
  const rootLetter = table[normalize(rootPc)]
  const spelling = new Map<number, string>()

  for (const [semi, degree] of type.tones) {
    const pc = normalize(rootPc + semi)
    // Trap 3 = twee letters verder, trap 7 = zes letters verder, enzovoort.
    const name = spellOnLetter(rootLetter + ((degree - 1) % 7), pc)
    // Zonder bruikbare spelling vallen we terug op de gangbare naam.
    spelling.set(pc, name ?? noteName(pc, semi === 3 || semi === 8 || semi === 10 || semi === 6))
  }

  const rootName = spelling.get(normalize(rootPc))!
  return {
    rootPc: normalize(rootPc),
    type,
    rootName,
    symbol: rootName + type.suffix,
    spelling,
    omitted,
  }
}
