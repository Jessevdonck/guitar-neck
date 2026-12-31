import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { playChord } from './audio'
import { drawDiagram } from './diagram'
import { MoonIcon, MuteIcon, PlayIcon, SunIcon, VolumeIcon } from './icons'
import { useLines, type Line } from './lines'
import {
  AMBIGUOUS_PCS,
  DOUBLE_INLAY_FRETS,
  INLAY_FRETS,
  TUNING,
  TUNING_MIDI,
  detectChord,
  intervalLabel,
  intervalName,
  noteName,
  pitchClassAt,
} from './music'

/** Een aangeklikte positie is ofwel een gewone noot, ofwel de grondtoon. */
type Mark = 'note' | 'root'
type Marks = Record<string, Mark>

/** Handmatige keuze kruis of mol, per pitch class. */
type Spelling = Record<number, 'sharp' | 'flat'>

/** Kruisen of mollen over de hele hals. Auto volgt het herkende akkoord. */
type Accidentals = 'auto' | 'sharp' | 'flat'

const ACCIDENTAL_MODES: { id: Accidentals; label: string; title: string }[] = [
  { id: 'auto', label: 'auto', title: 'Volgt het herkende akkoord' },
  { id: 'sharp', label: '♯', title: 'Overal kruisen' },
  { id: 'flat', label: '♭', title: 'Overal mollen' },
]

type Theme = 'system' | 'light' | 'dark'

const THEMES: { id: Theme; label: ReactNode; title: string }[] = [
  { id: 'system', label: 'Auto', title: 'Volgt je systeeminstelling' },
  { id: 'light', label: <SunIcon />, title: 'Altijd licht' },
  { id: 'dark', label: <MoonIcon />, title: 'Altijd donker' },
]

const STORAGE_KEY = 'guitar-neck:v1'
const FRET_OPTIONS = [12, 15, 17, 19, 22, 24]

const posKey = (stringIndex: number, fret: number) => `${stringIndex}:${fret}`

/** off -> noot -> grondtoon -> off */
function nextMark(current: Mark | undefined): Mark | undefined {
  if (current === undefined) return 'note'
  if (current === 'note') return 'root'
  return undefined
}

type Saved = {
  marks: Marks
  fretCount: number
  accidentals: Accidentals
  /** Alleen nog om oudere opslag te kunnen lezen. */
  useFlats?: boolean
  showAll: boolean
  showIntervals: boolean
  theme: Theme
  spelling: Spelling
  /** Pitch classes die verborgen blijven als alle noten getoond worden. */
  hidden: number[]
  /** 0 tot 1. */
  volume: number
  /** Grondtoon in het oranje, of overal dezelfde kleur. */
  colorRoot: boolean
  /** Aangeduide noten ook op elke andere plek op de hals tonen. */
  wholeNeck: boolean
  /** Getekende lijnen tussen noten. */
  lines: Line[]
}

/** Gemarkeerde posities, van laag naar hoog klinkend. */
function markedNotes(marks: Marks) {
  return Object.entries(marks)
    .map(([key, mark]) => {
      const [stringIndex, fret] = key.split(':').map(Number)
      return {
        key,
        mark,
        pc: pitchClassAt(TUNING[stringIndex], fret),
        midi: TUNING_MIDI[stringIndex] + fret,
      }
    })
    .sort((a, b) => a.midi - b.midi)
}

/**
 * Positie van de automatisch herkende grondtoon, of null. Een zelf aangeduide
 * grondtoon gaat voor, en zit de grondtoon meermaals op de hals dan geldt de
 * laagst klinkende.
 *
 * Bewust een pure functie van `marks`: zo geeft ze hetzelfde antwoord in de
 * render en midden in een reeks snelle kliks, waar de vorige render nog
 * achterloopt.
 */
function autoRootKeyFor(marks: Marks): string | null {
  const notes = markedNotes(marks)
  if (notes.some((n) => n.mark === 'root')) return null
  const pcs = [...new Set(notes.map((n) => n.pc))]
  if (pcs.length < 2) return null
  const chord = detectChord(new Set(pcs), null, pcs)
  if (!chord) return null
  return notes.find((n) => n.pc === chord.rootPc)?.key ?? null
}

const keyParts = (key: string) => key.split(':').map(Number) as [number, number]
const keyMidi = (key: string) => {
  const [stringIndex, fret] = keyParts(key)
  return TUNING_MIDI[stringIndex] + fret
}

/** Oudere opslag kon meerdere grondtonen bevatten; hou de laagste over. */
function normalize(marks: Marks): Marks {
  const roots = Object.keys(marks)
    .filter((key) => marks[key] === 'root')
    .sort((a, b) => keyMidi(a) - keyMidi(b))
  if (roots.length < 2) return marks

  const next = { ...marks }
  for (const key of roots.slice(1)) next[key] = 'note'
  return next
}

function loadSaved(): Partial<Saved> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as Partial<Saved>) : {}
  } catch {
    return {}
  }
}

export default function App() {
  const saved = useMemo(loadSaved, [])

  const [marks, setMarks] = useState<Marks>(normalize(saved.marks ?? {}))
  const [fretCount, setFretCount] = useState(saved.fretCount ?? 15)
  const [accidentals, setAccidentalsState] = useState<Accidentals>(
    saved.accidentals ?? (saved.useFlats ? 'flat' : 'auto'),
  )
  const [showAll, setShowAll] = useState(saved.showAll ?? false)
  const [showIntervals, setShowIntervals] = useState(saved.showIntervals ?? true)
  const [theme, setTheme] = useState<Theme>(saved.theme ?? 'system')
  const [spelling, setSpelling] = useState<Spelling>(saved.spelling ?? {})
  const [hidden, setHidden] = useState<number[]>(saved.hidden ?? [])
  const [volume, setVolume] = useState(saved.volume ?? 0.7)
  const [colorRoot, setColorRoot] = useState(saved.colorRoot ?? true)
  const [wholeNeck, setWholeNeck] = useState(saved.wholeNeck ?? false)

  // Zet data-theme op <html>; bij "Auto" luisteren we naar het systeem.
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', dark ? '#171514' : '#faf7f4')
    }
    apply()
    if (theme !== 'system') return
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [theme])

  function toggle(stringIndex: number, fret: number) {
    setMarks((prev) => {
      const key = posKey(stringIndex, fret)
      const next = { ...prev }
      // Licht een noot al oranje op als herkende grondtoon, dan hoeft ze niet
      // eerst nog eens expliciet grondtoon te worden — dat zou een klik zonder
      // zichtbaar effect zijn. Alles wordt uit `prev` afgeleid, dus dit werkt
      // hetzelfde hoe snel je ook klikt.
      // Alleen als ze ook echt oranje oplicht; staat de kleur uit, dan ziet ze
      // eruit als een gewone noot en hoort ze zich ook zo te gedragen.
      const alOranje = colorRoot && prev[key] === 'note' && autoRootKeyFor(prev) === key
      const value = alOranje ? undefined : nextMark(prev[key])
      if (value === undefined) delete next[key]
      else next[key] = value

      // Hoogstens één grondtoon; een vorige zakt terug naar gewone noot. Meer
      // noten per snaar mogen wel, anders kan je geen toonladder aanduiden.
      if (value === 'root') {
        for (const other of Object.keys(next)) {
          if (other !== key && next[other] === 'root') next[other] = 'note'
        }
      }
      return next
    })
  }

  // Snaren van boven (dunste) naar onder (dikste), zoals op een tab.
  const displayStrings = TUNING.map((_, i) => i).reverse()
  const frets = Array.from({ length: fretCount }, (_, i) => i + 1)
  const markCount = Object.keys(marks).length

  // Alle gemarkeerde posities, van laag naar hoog klinkend.
  const marked = useMemo(() => markedNotes(marks), [marks])

  // Referentie voor de intervallen: de laagst klinkende grondtoon, zodat het
  // resultaat niet van de klikvolgorde afhangt.
  const rootPc = useMemo(() => marked.find((n) => n.mark === 'root')?.pc ?? null, [marked])

  /** Unieke noten, laagste eerst — ook de kandidaat-grondtonen. */
  const pcs = useMemo(() => [...new Set(marked.map((n) => n.pc))], [marked])

  const chord = useMemo(
    () => (pcs.length < 2 ? null : detectChord(new Set(pcs), rootPc, pcs)),
    [pcs, rootPc],
  )

  /**
   * Spelling van een noot. Een eigen keuze voor die ene noot gaat voor. Daarna
   * telt de knop in de balk: op auto volgt ze het herkende akkoord, anders
   * dwingt ze kruisen of mollen af over de hele hals.
   */
  function nameOf(pc: number): string {
    const own = spelling[pc]
    if (own) return noteName(pc, own === 'flat')
    if (accidentals !== 'auto') return noteName(pc, accidentals === 'flat')
    return chord?.spelling.get(pc) ?? noteName(pc, false)
  }

  /** Wisselen van stand wist de losse keuzes, anders blijven die eroverheen staan. */
  function setAccidentals(mode: Accidentals) {
    setAccidentalsState(mode)
    setSpelling({})
  }

  /** Noten waarvoor een kruis en een mol allebei kunnen. */
  const ambiguous = pcs.filter((pc) => AMBIGUOUS_PCS.includes(pc))
  const overrideCount = Object.keys(spelling).length

  // Zonder aangeduide grondtoon nemen we die van het herkende akkoord. Zelf
  // een noot als grondtoon aanduiden gaat daar altijd voor.
  // Er licht er altijd maar één op. De intervalbadges volgen wel gewoon de
  // toonhoogte, dus elke C houdt zijn "1".
  const autoRootKey = useMemo(() => autoRootKeyFor(marks), [marks])
  const autoRootPc = marked.find((n) => n.key === autoRootKey)?.pc ?? null
  const effectiveRootPc = rootPc ?? autoRootPc
  const rootKey = marked.find((n) => n.mark === 'root')?.key ?? autoRootKey

  /** Zonder kleur ziet de grondtoon eruit als een gewone noot. */
  const shownMark = (mark: Mark | undefined) => (!colorRoot && mark === 'root' ? 'note' : mark)

  /** Pitch classes die ergens aangeduid zijn. */
  const markedPcs = useMemo(() => new Set(pcs), [pcs])

  /**
   * Hoe een positie eruitziet. Met "Toon noot op hele nek" krijgt elke plek
   * met dezelfde noot als een aangeduide positie hetzelfde bolletje; de
   * grondtoon kleurt dan overal mee.
   */
  function markAt(stringIndex: number, fret: number): Mark | undefined {
    const own = marks[posKey(stringIndex, fret)]
    if (own) return shownMark(own)
    if (!wholeNeck) return undefined
    const pc = pitchClassAt(TUNING[stringIndex], fret)
    if (!markedPcs.has(pc)) return undefined
    return colorRoot && pc === effectiveRootPc ? 'root' : 'note'
  }

  /** Lijnen lopen enkel tussen noten die je ziet; de losse snaren staan er altijd. */
  function isVisible(key: string): boolean {
    const [stringIndex, fret] = keyParts(key)
    if (fret > fretCount) return false
    if (fret === 0 || markAt(stringIndex, fret)) return true
    return showAll && !hidden.includes(pitchClassAt(TUNING[stringIndex], fret))
  }

  const drawn = useLines(saved.lines ?? [], { fretCount, stringCount: TUNING.length, isVisible })

  /** Tijdens het tekenen kiest een klik de volgende noot van de lijn. */
  function press(stringIndex: number, fret: number) {
    if (drawn.drawing) drawn.clickNote(posKey(stringIndex, fret))
    else toggle(stringIndex, fret)
  }

  useEffect(() => {
    const data: Saved = {
      marks,
      fretCount,
      accidentals,
      showAll,
      showIntervals,
      theme,
      spelling,
      hidden,
      volume,
      colorRoot,
      wholeNeck,
      lines: drawn.lines,
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
    } catch {
      /* storage kan geblokkeerd zijn (private mode) — niet erg */
    }
  }, [
    marks,
    fretCount,
    accidentals,
    showAll,
    showIntervals,
    theme,
    spelling,
    hidden,
    volume,
    colorRoot,
    wholeNeck,
    drawn.lines,
  ])

  // Afbeelding om in een cursus te plakken. De namen komen uit `nameOf`, dus
  // ze volgt vanzelf de spelling van het herkende akkoord.
  const diagram = useMemo(
    () =>
      drawDiagram(
        marked.map((n) => {
          const [stringIndex, fret] = keyParts(n.key)
          return {
            stringIndex,
            fret,
            root: colorRoot && n.key === rootKey,
            name: nameOf(n.pc),
            degree: interval(stringIndex, fret)?.label,
          }
        }),
        TUNING,
      ),
    // nameOf en interval hangen aan het akkoord en de eigen keuzes
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [marked, rootKey, chord, spelling, accidentals, showIntervals, effectiveRootPc, colorRoot],
  )

  /** Trapnummer van een gemarkeerde positie t.o.v. de grondtoon. */
  function interval(stringIndex: number, fret: number) {
    if (!showIntervals || effectiveRootPc === null || !markAt(stringIndex, fret)) {
      return undefined
    }
    const pc = pitchClassAt(TUNING[stringIndex], fret)
    return { label: intervalLabel(effectiveRootPc, pc), name: intervalName(effectiveRootPc, pc) }
  }

  /** Is dit precies de positie van de automatisch herkende grondtoon? */
  const isAutoRoot = (stringIndex: number, fret: number) =>
    colorRoot && autoRootKey !== null && posKey(stringIndex, fret) === autoRootKey


  return (
    <div className="app">
      <header className="topbar">
        <h1>guitar neck</h1>
        <p className="tagline">
          Klik een positie aan om de <span className="white">noot</span> te zien. Klik nog eens en het wordt de{' '}
          <span className="root-word">grondtoon</span>. Een derde klik wist ze. Met de rechtermuisknop, of door
          een noot lang in te drukken en te slepen, teken je een lijn.
        </p>
      </header>

      <div className="actions">
        <label className="volume" title="Volume">
          {volume === 0 ? <MuteIcon /> : <VolumeIcon />}
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(volume * 100)}
            aria-label="Volume"
            onChange={(e) => setVolume(Number(e.target.value) / 100)}
          />
        </label>

        <button
          type="button"
          className="play"
          onClick={() => playChord(marked.map((n) => n.midi), volume)}
          disabled={marked.length === 0 || volume === 0}
          title="Speel de aangeduide noten van laag naar hoog"
        >
          <PlayIcon /> Afspelen
        </button>

        <button
          type="button"
          className="clear"
          onClick={() => {
            setMarks({})
            drawn.clear()
          }}
          disabled={markCount === 0 && drawn.lines.length === 0}
        >
          Wissen{markCount > 0 ? ` (${markCount})` : ''}
        </button>
      </div>

      <div className="board-scroll">
        <div
          {...drawn.boardProps}
          className={`board${drawn.drawing ? ' drawing' : ''}`}
          style={{ ['--frets' as string]: fretCount, ['--strings' as string]: TUNING.length }}
        >
          {/* Fretnummers */}
          <div className="corner" />
          {frets.map((fret) => (
            <div key={`num-${fret}`} className="fret-number" style={{ gridColumn: fret + 1 }}>
              {fret}
            </div>
          ))}

          {/* Inlays achter de snaren */}
          {frets
            .filter((f) => INLAY_FRETS.includes(f) || DOUBLE_INLAY_FRETS.includes(f))
            .map((fret) => (
              <div
                key={`inlay-${fret}`}
                className={`inlay ${DOUBLE_INLAY_FRETS.includes(fret) ? 'double' : 'single'}`}
                style={{ gridColumn: fret + 1, gridRow: `2 / span ${TUNING.length}` }}
              >
                <span className="inlay-dot" />
                {DOUBLE_INLAY_FRETS.includes(fret) && <span className="inlay-dot" />}
              </div>
            ))}

          {/* Snaren */}
          {displayStrings.map((stringIndex, row) => {
            const openNote = TUNING[stringIndex]
            // Dikkere lijn voor de lage snaren.
            const thickness = 1 + (TUNING.length - 1 - stringIndex) * 0.35
            const gridRow = row + 2

            const openInterval = interval(stringIndex, 0)

            return (
              <div className="string-row" key={stringIndex}>
                <div className="cell open-cell" style={{ gridColumn: 1, gridRow }}>
                  <NoteButton
                    className="open-note"
                    label={openNote}
                    mark={markAt(stringIndex, 0)}
                    alwaysShowLabel
                    autoRoot={isAutoRoot(stringIndex, 0)}
                    degree={openInterval?.label}
                    title={`Losse snaar ${openNote}${openInterval ? ` — ${openInterval.name}` : ''}`}
                    onClick={() => press(stringIndex, 0)}
                  />
                </div>
                {frets.map((fret) => {
                  const name = nameOf(pitchClassAt(openNote, fret))
                  const iv = interval(stringIndex, fret)
                  return (
                    <div
                      className={`cell${fret === 1 ? ' first-fret' : ''}`}
                      key={fret}
                      style={{ gridColumn: fret + 1, gridRow, ['--string-w' as string]: `${thickness}px` }}
                    >
                      <NoteButton
                        label={name}
                        mark={markAt(stringIndex, fret)}
                        alwaysShowLabel={showAll && !hidden.includes(pitchClassAt(openNote, fret))}
                        autoRoot={isAutoRoot(stringIndex, fret)}
                        degree={iv?.label}
                        title={`${name} — snaar ${openNote}, fret ${fret}${iv ? ` — ${iv.name}` : ''}`}
                        onClick={() => press(stringIndex, fret)}
                      />
                    </div>
                  )
                })}
              </div>
            )
          })}

          {drawn.layer}
        </div>
      </div>
      {drawn.menu}

      <footer className="legend">
        <span>
          <i className="swatch note" /> noot
        </span>
        {colorRoot && (
          <span>
            <i className="swatch root" /> grondtoon
          </span>
        )}
        {drawn.drawing && (
          <span className="draw-hint" role="status">
            Lijn tekenen: ga van noot naar noot. Klik nog eens op een noot van de lijn om te stoppen.
          </span>
        )}
      </footer>

      <div className="controls">
        <label>
          Frets
          <select value={fretCount} onChange={(e) => setFretCount(Number(e.target.value))}>
            {FRET_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>

        <div className="control">
          <span>Noten</span>
          <div className="segmented" role="group" aria-label="Kruisen of mollen">
            {ACCIDENTAL_MODES.map((mode) => (
              <button
                key={mode.id}
                type="button"
                className={accidentals === mode.id ? 'active' : ''}
                onClick={() => setAccidentals(mode.id)}
                aria-pressed={accidentals === mode.id}
                title={mode.title}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        <div className="control">
          <span>Thema</span>
          <div className="segmented" role="group" aria-label="Thema">
            {THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                className={theme === t.id ? 'active' : ''}
                onClick={() => setTheme(t.id)}
                aria-pressed={theme === t.id}
                aria-label={t.title}
                title={t.title}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <label className="switch">
          <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
          <span>Alle noten tonen</span>
        </label>

        <label className="switch">
          <input
            type="checkbox"
            checked={showIntervals}
            onChange={(e) => setShowIntervals(e.target.checked)}
          />
          <span>Intervallen tonen</span>
        </label>

        <label className="switch">
          <input
            type="checkbox"
            checked={colorRoot}
            onChange={(e) => setColorRoot(e.target.checked)}
          />
          <span>Grondtoon in kleur</span>
        </label>

        <label className="switch">
          <input
            type="checkbox"
            checked={wholeNeck}
            onChange={(e) => setWholeNeck(e.target.checked)}
          />
          <span>Toon noot op hele nek</span>
        </label>
      </div>

      {showAll && (
        <div className="notefilter">
          <span className="notefilter-label">Tonen</span>
          {Array.from({ length: 12 }, (_, pc) => {
            const aan = !hidden.includes(pc)
            return (
              <button
                key={pc}
                type="button"
                className={aan ? 'active' : ''}
                aria-pressed={aan}
                onClick={() =>
                  setHidden(aan ? [...hidden, pc] : hidden.filter((p) => p !== pc))
                }
              >
                {nameOf(pc)}
              </button>
            )
          })}
          {hidden.length > 0 && (
            <button type="button" className="reset" onClick={() => setHidden([])}>
              alles
            </button>
          )}
        </div>
      )}

      {(chord !== null || ambiguous.length > 0) && (
        <section className="spelling" aria-live="polite">
          {(chord !== null || overrideCount > 0) && (
            <h2>
              {chord && (
                <>
                  {chord.symbol}{' '}
                  <span className="chord-quality">
                    {[chord.quality, ...chord.hints].join(' · ')}
                  </span>
                </>
              )}
              {overrideCount > 0 && (
                <button type="button" className="reset" onClick={() => setSpelling({})}>
                  terug naar automatisch
                </button>
              )}
            </h2>
          )}
          <div className="spelling-rows">
            {ambiguous.map((pc) => {
              const sharp = noteName(pc, false)
              const flat = noteName(pc, true)
              const current = nameOf(pc)
              return (
                <div className="segmented" key={pc} role="group" aria-label={`Spelling ${sharp}`}>
                  <button
                    type="button"
                    className={current === sharp ? 'active' : ''}
                    onClick={() => setSpelling({ ...spelling, [pc]: 'sharp' })}
                    aria-pressed={current === sharp}
                  >
                    {sharp}
                  </button>
                  <button
                    type="button"
                    className={current === flat ? 'active' : ''}
                    onClick={() => setSpelling({ ...spelling, [pc]: 'flat' })}
                    aria-pressed={current === flat}
                  >
                    {flat}
                  </button>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* Staat bewust helemaal onderaan: de afbeelding is het eindresultaat. */}
      {diagram && (
        <section className="export">
          <a className="download" href={diagram} download="akkoord.png">
            downloaden
          </a>
          <img src={diagram} alt="De aangeduide greep op de gitaarhals" />
        </section>
      )}
    </div>
  )
}

/**
 * De knop vult het hele fretvak, zodat een klik overal tussen twee fretten
 * telt; het bolletje is enkel de weergave en vangt zelf geen clicks.
 */
function NoteButton({
  label,
  mark,
  onClick,
  title,
  alwaysShowLabel = false,
  autoRoot = false,
  degree,
  className = '',
}: {
  label: string
  mark: Mark | undefined
  onClick: () => void
  title: string
  alwaysShowLabel?: boolean
  autoRoot?: boolean
  degree?: string
  className?: string
}) {
  // Een herkende grondtoon oogt hetzelfde als een zelf aangeduide.
  const state =
    autoRoot && mark === 'note' ? 'root' : (mark ?? (alwaysShowLabel ? 'ghost' : 'empty'))
  return (
    <button
      type="button"
      className="hit"
      onClick={onClick}
      title={title}
      aria-label={title}
      aria-pressed={mark !== undefined}
    >
      <span className={`dot ${state} ${className}`}>
        {label}
        {degree && <span className="degree">{degree}</span>}
      </span>
    </button>
  )
}
