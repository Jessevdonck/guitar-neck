import { useEffect, useMemo, useState } from 'react'
import { DOUBLE_INLAY_FRETS, INLAY_FRETS, TUNING, noteAt } from './music'

/** Een aangeklikte positie is ofwel een gewone noot, ofwel de grondtoon. */
type Mark = 'note' | 'root'
type Marks = Record<string, Mark>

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
  useFlats: boolean
  showAll: boolean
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

  const [marks, setMarks] = useState<Marks>(saved.marks ?? {})
  const [fretCount, setFretCount] = useState(saved.fretCount ?? 15)
  const [useFlats, setUseFlats] = useState(saved.useFlats ?? false)
  const [showAll, setShowAll] = useState(saved.showAll ?? false)

  useEffect(() => {
    const data: Saved = { marks, fretCount, useFlats, showAll }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
    } catch {
      /* storage kan geblokkeerd zijn (private mode) — niet erg */
    }
  }, [marks, fretCount, useFlats, showAll])

  function toggle(stringIndex: number, fret: number) {
    setMarks((prev) => {
      const key = posKey(stringIndex, fret)
      const next = { ...prev }
      const value = nextMark(prev[key])
      if (value === undefined) delete next[key]
      else next[key] = value
      return next
    })
  }

  // Snaren van boven (dunste) naar onder (dikste), zoals op een tab.
  const displayStrings = TUNING.map((_, i) => i).reverse()
  const frets = Array.from({ length: fretCount }, (_, i) => i + 1)
  const markCount = Object.keys(marks).length

  return (
    <div className="app">
      <header className="topbar">
        <h1>guitar neck</h1>
        <p className="tagline">
          Klik een positie aan om de <span className="white">noot</span> te zien. Klik nog eens en het wordt de{' '}
          <span className="root-word">grondtoon</span>. Een derde klik wist ze.
        </p>
      </header>

      <div className="board-scroll">
        <div
          className="board"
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

            return (
              <div className="string-row" key={stringIndex}>
                <div className="cell open-cell" style={{ gridColumn: 1, gridRow }}>
                  <NoteButton
                    className="open-note"
                    label={openNote}
                    mark={marks[posKey(stringIndex, 0)]}
                    alwaysShowLabel
                    title={`Losse snaar ${openNote}`}
                    onClick={() => toggle(stringIndex, 0)}
                  />
                </div>
                {frets.map((fret) => {
                  const name = noteAt(openNote, fret, useFlats)
                  return (
                    <div
                      className={`cell${fret === 1 ? ' first-fret' : ''}`}
                      key={fret}
                      style={{ gridColumn: fret + 1, gridRow, ['--string-w' as string]: `${thickness}px` }}
                    >
                      <NoteButton
                        label={name}
                        mark={marks[posKey(stringIndex, fret)]}
                        alwaysShowLabel={showAll}
                        title={`${name} — snaar ${openNote}, fret ${fret}`}
                        onClick={() => toggle(stringIndex, fret)}
                      />
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>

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

        <div className="segmented" role="group" aria-label="Kruisen of mollen">
          <button
            type="button"
            className={!useFlats ? 'active' : ''}
            onClick={() => setUseFlats(false)}
            aria-pressed={!useFlats}
          >
            ♯
          </button>
          <button
            type="button"
            className={useFlats ? 'active' : ''}
            onClick={() => setUseFlats(true)}
            aria-pressed={useFlats}
          >
            ♭
          </button>
        </div>

        <label className="switch">
          <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
          <span>Alle noten tonen</span>
        </label>

        <button type="button" className="clear" onClick={() => setMarks({})} disabled={markCount === 0}>
          Wissen{markCount > 0 ? ` (${markCount})` : ''}
        </button>
      </div>

      <footer className="legend">
        <span>
          <i className="swatch note" /> noot
        </span>
        <span>
          <i className="swatch root" /> grondtoon
        </span>
      </footer>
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
  className = '',
}: {
  label: string
  mark: Mark | undefined
  onClick: () => void
  title: string
  alwaysShowLabel?: boolean
  className?: string
}) {
  const state = mark ?? (alwaysShowLabel ? 'ghost' : 'empty')
  return (
    <button
      type="button"
      className="hit"
      onClick={onClick}
      title={title}
      aria-label={title}
      aria-pressed={mark !== undefined}
    >
      <span className={`dot ${state} ${className}`}>{label}</span>
    </button>
  )
}
