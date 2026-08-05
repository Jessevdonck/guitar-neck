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
 * Spelling: welke letternaam hoort bij een noot?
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
 *
 * Geen vaste lijst met akkoordsoorten, want die heeft altijd een einde.
 * In plaats daarvan krijgt elke noot een rol toegewezen — terts, kwint,
 * septiem, none, undecime, terts-decime — en wordt de naam uit die rollen
 * opgebouwd. Zo krijgt ook 7♭9♯11 een sluitende naam.
 *
 * De rol bepaalt meteen de spelling: trap 9 staat één letter verder dan de
 * grondtoon, trap 11 drie, trap 13 vijf. Daarom wordt de ♯9 van C7♯9 een
 * D♯ en niet een E♭ — de E is al door de terts bezet.
 * ------------------------------------------------------------------ */

/** Een klinkende akkoordtoon: afstand in halve tonen plus zijn trap. */
type Tone = { semi: number; degree: number }

type Analysis = {
  tones: Tone[]
  /** Alles achter de grondtoonnaam, bv. "m7♭5" of "13♯11". */
  suffix: string
  /** Nederlandse omschrijving van de soort. */
  quality: string
  /** Mineurachtig? Bepaalt of de grondtoon als C♯ of D♭ geschreven wordt. */
  minorish: boolean
  /** Opmerkingen bij de lezing, bv. "zonder kwint". */
  hints: string[]
  /** Hoe overtuigend deze lezing is; kiest de grondtoon als jij er geen aanduidt. */
  score: number
}

export type Chord = {
  rootPc: number
  /** Naam van de grondtoon zoals ze gespeld wordt, bv. "E♭". */
  rootName: string
  /** Volledig akkoordsymbool, bv. "E♭m7". */
  symbol: string
  quality: string
  hints: string[]
  /** Spelling per pitch class binnen dit akkoord. */
  spelling: Map<number, string>
}

/**
 * Deelt de noten rollen toe vanaf een gegeven grondtoon en bouwt daar de
 * naam mee op. Geeft null als de grondtoon zelf niet klinkt.
 */
function analyse(rootPc: number, pcs: Set<number>): Analysis | null {
  const has = (semi: number) => pcs.has(normalize(rootPc + semi))
  if (!has(0)) return null

  const tones: Tone[] = []
  const hints: string[] = []
  const used = new Set<number>()
  const add = (semi: number, degree: number) => {
    tones.push({ semi, degree })
    used.add(semi)
  }

  add(0, 1)

  // --- terts, of een sus die haar plaats inneemt
  const third = has(4) ? 4 : has(3) ? 3 : null
  if (third !== null) add(third, 3)
  const sus = third !== null ? null : has(5) ? 5 : has(2) ? 2 : null
  if (sus !== null) add(sus, sus === 5 ? 4 : 2)

  // --- kwint; een verlaagde of verhoogde telt alleen als kwint zolang de
  //     reine kwint niet meeklinkt, anders is het een ♯11 of ♭13
  const fifth = has(7) ? 7 : has(6) ? 6 : has(8) ? 8 : null
  if (fifth !== null) add(fifth, 5)

  // --- septiem, sext of verminderde septiem
  const seventh = has(10) ? 10 : has(11) ? 11 : null
  if (seventh !== null) add(seventh, 7)
  const dim7 = seventh === null && third === 3 && fifth === 6 && has(9)
  const sixth = seventh === null && !dim7 && has(9)
  if (dim7 || sixth) add(9, dim7 ? 7 : 6)

  // --- wat overblijft zijn spanningen. Een noot die al een rol heeft slaan
  //     we over, dus de ♯9 komt er alleen als de terts niet die 3 al is.
  const tensions: string[] = []
  const tension = (semi: number, degree: number, label: string) => {
    if (!has(semi) || used.has(semi)) return
    add(semi, degree)
    tensions.push(label)
  }
  tension(1, 9, '♭9')
  tension(2, 9, '9')
  tension(3, 9, '♯9')
  tension(5, 11, '11')
  tension(6, 11, '♯11')
  tension(8, 13, '♭13')
  tension(9, 13, '13')

  // Vangnet: alles krijgt een trap, want een noot zonder rol zou zonder
  // spelling op de hals belanden. In de praktijk enkel een grote septiem
  // naast een kleine.
  for (let semi = 1; semi < 12; semi++) {
    tension(semi, semi === 11 ? 7 : 9, semi === 11 ? '♮7' : INTERVAL_LABELS[semi])
  }

  const heeft = (label: string) => tensions.includes(label)
  const zonder = (...labels: string[]) => tensions.filter((t) => !labels.includes(t))

  let suffix: string
  let quality: string
  let minorish = third === 3
  let rest = tensions

  if (third === 3 && fifth === 6) {
    // verminderde wereld
    minorish = true
    if (dim7) {
      suffix = 'dim7'
      quality = 'verminderd septiem'
    } else if (seventh === 10) {
      suffix = 'm7♭5'
      quality = 'half verminderd'
    } else if (seventh === 11) {
      suffix = 'm(maj7)♭5'
      quality = 'mineur met grote septiem en verlaagde kwint'
    } else {
      suffix = 'dim'
      quality = 'verminderd'
    }
  } else if (third === 4 && fifth === 8 && seventh === null) {
    suffix = 'aug'
    quality = 'overmatig'
  } else if (third === null && sus === null && seventh === null && !sixth && fifth === 7) {
    suffix = '5'
    quality = 'power chord'
  } else {
    // --- gewone wereld: basis uit terts en septiem, spanningen erachter
    const basis = third === 3 ? 'm' : sus === 5 ? 'sus4' : sus === 2 ? 'sus2' : ''
    const negen = heeft('9')
    const dertien = heeft('13')
    const elf = heeft('11')

    // Bij sus komt het cijfer vooraan: 7sus4, niet sus47.
    const opgebruikt = (cijfer: string) =>
      cijfer === '13' ? ['9', '11', '13'] : cijfer === '11' ? ['9', '11'] : cijfer === '9' ? ['9'] : []
    const hoogste = () => (negen && dertien ? '13' : negen && elf ? '11' : negen ? '9' : '7')

    if (seventh === 10) {
      // dominant: hoogste doorlopende spanning bepaalt het cijfer
      const cijfer = hoogste()
      suffix = sus !== null ? cijfer + basis : basis + cijfer
      rest = zonder(...opgebruikt(cijfer))
      quality = third === 3 ? 'mineur septiem' : sus !== null ? 'dominantseptiem sus' : 'dominantseptiem'
    } else if (seventh === 11) {
      const cijfer = hoogste()
      suffix =
        third === 3 ? `m(maj${cijfer})` : sus !== null ? `maj${cijfer}${basis}` : `maj${cijfer}`
      rest = zonder(...opgebruikt(cijfer))
      quality = third === 3 ? 'mineur met grote septiem' : 'grote septiem'
    } else if (sixth) {
      suffix = sus !== null ? `6${basis}` : basis + (negen ? '6/9' : '6')
      rest = negen && sus === null ? zonder('9') : rest
      quality = third === 3 ? 'mineur sext' : 'sext'
    } else if (negen) {
      suffix = basis + 'add9'
      rest = zonder('9')
      quality = third === 3 ? 'mineur add9' : 'add9'
    } else {
      suffix = basis
      quality = third === 3 ? 'mineur' : sus === 5 ? 'sus4' : sus === 2 ? 'sus2' : 'majeur'
    }

    // een verlaagde of verhoogde kwint hangt als alteratie aan het symbool
    if (fifth === 6) rest = ['♭5', ...rest]
    if (fifth === 8) rest = ['♯5', ...rest]
  }

  // Een dominant met een gealtereerde kwint én een gealtereerde none heet
  // gewoon alt; alle varianten los uitschrijven leest niemand meer.
  const gealtereerdeKwint = fifth === 6 || fifth === 8
  const gealtereerdeNone = heeft('♭9') || heeft('♯9')
  if (third === 4 && seventh === 10 && gealtereerdeKwint && gealtereerdeNone) {
    suffix = '7alt'
    quality = 'altered dominant'
    rest = []
  }

  suffix += rest.join('')

  if (third === null && sus === null && suffix !== '5') hints.push('zonder terts')
  if (fifth === null && suffix !== '5') hints.push('zonder kwint')

  // Hoe gewoner de bezetting, hoe geloofwaardiger de lezing. Bewust geteld op
  // de spanningen zelf en niet op wat er in het symbool belandt: anders zou
  // 7alt gratis punten krijgen omdat die naam alles samenvat.
  // Een verlaagde kwint hoort thuis op een mineurterts (verminderd), een
  // verhoogde op een majeurdrieklank (overmatig). Buiten die twee is ze
  // uitzonderlijk en dus een minder waarschijnlijke lezing.
  const vreemdeKwint =
    (fifth === 6 && third !== 3) || (fifth === 8 && !(third === 4 && seventh === null))

  let score = 0
  if (third !== null) score += 3
  else if (sus !== null) score += 2
  if (fifth === 7) score += 2
  else if (fifth !== null) score += 1.5
  if (seventh !== null || sixth || dim7) score += 1
  score -= tensions.length * 0.5
  if (vreemdeKwint) score -= 0.5
  // Een dominant met vreemde noten erin is veruit het gewoonste akkoord dat
  // je tegenkomt; zonder dit duwtje wint een exotische lezing te makkelijk.
  if (third === 4 && seventh === 10) score += 0.75

  return { tones, suffix, quality, minorish, hints, score }
}

/**
 * Zoekt het akkoord bij een set noten. `rootPc` is de aangeduide grondtoon;
 * is die er niet, dan wint de kandidaat met de geloofwaardigste lezing. Bij
 * een gelijke stand telt de laagst klinkende noot, want die bepaalt de basis.
 */
export function detectChord(
  pcs: Set<number>,
  rootPc: number | null,
  candidates: number[],
): Chord | null {
  if (rootPc !== null) {
    const analysis = analyse(rootPc, pcs)
    return analysis && build(rootPc, analysis)
  }

  let beste: { root: number; analysis: Analysis; score: number } | null = null
  for (const [i, root] of candidates.entries()) {
    const analysis = analyse(root, pcs)
    if (!analysis) continue
    // De basnoot weegt mee, maar haalt het niet van een duidelijk gewoner
    // akkoord: B D F A met B onderaan is Bm7♭5, C E A blijft Am.
    const score = analysis.score + (i === 0 ? 0.75 : 0)
    if (beste === null || score > beste.score) beste = { root, analysis, score }
  }
  return beste && build(beste.root, beste.analysis)
}

function build(rootPc: number, analysis: Analysis): Chord {
  const table = analysis.minorish ? MINOR_ROOT_LETTER : MAJOR_ROOT_LETTER
  const rootLetter = table[normalize(rootPc)]
  const spelling = new Map<number, string>()

  for (const { semi, degree } of analysis.tones) {
    const pc = normalize(rootPc + semi)
    // Trap 3 = twee letters verder, trap 7 zes, trap 9 één, trap 13 vijf.
    const name = spellOnLetter(rootLetter + ((degree - 1) % 7), pc)
    // Zonder bruikbare spelling vallen we terug op de gangbare naam. Een mol
    // ligt voor de hand bij verlaagde trappen, een kruis bij verhoogde.
    spelling.set(pc, name ?? noteName(pc, [1, 3, 6, 8, 10].includes(semi)))
  }

  const rootName = spelling.get(normalize(rootPc))!
  return {
    rootPc: normalize(rootPc),
    rootName,
    symbol: rootName + analysis.suffix,
    quality: analysis.quality,
    hints: analysis.hints,
    spelling,
  }
}
