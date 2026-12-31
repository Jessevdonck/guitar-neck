/**
 * Lijnen tussen noten: rekenwerk, bediening met muis en vinger, en de weergave.
 *
 * Een lijn is de reeks posities waar ze langs loopt, in tekenvolgorde. Met de
 * muis klik je noot per noot, met de vinger sleep je er na lang indrukken
 * overheen. Verwijderen gebeurt altijd met de hele lijn tegelijk.
 */
import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react'

export type Line = string[]

type Point = { x: number; y: number }
type Drawing = { keys: Line; pointer: Point | null; snap: string | null }
type Menu = Point & { line: number | null; start: string | null }

type Board = {
  fretCount: number
  stringCount: number
  /** Staat er op deze positie een noot die je kan zien? */
  isVisible: (key: string) => boolean
}

const OPEN_WIDTH = 64 // breedte van de kolom met de losse snaren
const LONG_PRESS_MS = 450
const MOVE_TOLERANCE = 10 // meer bewegen voor het lang indrukken telt: scrollen
const DRAG_RADIUS = 22 // zo dicht bij een noot loopt de gesleepte lijn erlangs

const parts = (key: string) => key.split(':').map(Number) as [number, number]
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

function distanceToSegment(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length = dx * dx + dy * dy
  const t = length ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length)) : 0
  return distance(p, { x: a.x + t * dx, y: a.y + t * dy })
}

const segments = (line: Line) => line.slice(1).map((to, i) => [line[i], to] as const)

/** Dezelfde lijn nog eens tekenen zou er onzichtbaar een tweede op leggen. */
function addLine(lines: Line[], line: Line): Line[] {
  if (line.length < 2) return lines
  const same = [line.join(), [...line].reverse().join()]
  return lines.some((l) => same.includes(l.join())) ? lines : [...lines, line]
}

export function useLines(initial: Line[], board: Board) {
  const [lines, setLines] = useState<Line[]>(initial)
  const [drawing, setDrawingState] = useState<Drawing | null>(null)
  const [menu, setMenu] = useState<Menu | null>(null)
  const boardRef = useRef<HTMLDivElement>(null)
  const layerRef = useRef<SVGSVGElement>(null)
  const touching = useRef(false)

  // De touch-luisteraars hangen maar één keer vast en lezen de stand hieruit.
  const drawingRef = useRef<Drawing | null>(null)
  const latest = useRef({ board, lines })
  latest.current = { board, lines }

  const setDrawing = useCallback((next: Drawing | null) => {
    drawingRef.current = next
    setDrawingState(next)
  }, [])

  const finish = useCallback(
    (keys: Line) => {
      setLines((prev) => addLine(prev, keys))
      setDrawing(null)
    },
    [setDrawing],
  )

  /** Schermcoördinaten naar coördinaten binnen de tekenlaag. */
  const toLocal = useCallback((x: number, y: number): Point => {
    const rect = layerRef.current!.getBoundingClientRect()
    return { x: x - rect.left, y: y - rect.top }
  }, [])

  const centerOf = useCallback((key: string): Point => {
    const { width, height } = layerRef.current!.getBoundingClientRect()
    const { fretCount, stringCount } = latest.current.board
    const [stringIndex, fret] = parts(key)
    return {
      x: fret === 0 ? -OPEN_WIDTH / 2 : ((fret - 0.5) / fretCount) * width,
      y: ((stringCount - stringIndex - 0.5) / stringCount) * height,
    }
  }, [])

  /** De zichtbare noot in het fretvak onder dit punt. */
  const noteAt = useCallback((p: Point): string | null => {
    const { width, height } = layerRef.current!.getBoundingClientRect()
    const { fretCount, stringCount, isVisible } = latest.current.board
    if (p.x < -OPEN_WIDTH || p.x >= width || p.y < 0 || p.y >= height) return null
    const fret = p.x < 0 ? 0 : Math.floor((p.x / width) * fretCount) + 1
    const stringIndex = stringCount - 1 - Math.floor((p.y / height) * stringCount)
    const key = `${stringIndex}:${fret}`
    return isVisible(key) ? key : null
  }, [])

  /**
   * Wat ligt er onder dit punt: een noot of een lijn? Op het bolletje zelf wint
   * de noot, ernaast de lijn, en anders telt het hele fretvak als noot.
   */
  const targetAt = useCallback(
    (p: Point, touch: boolean): { note: string | null; line: number | null } => {
      const note = noteAt(p)
      if (note && distance(p, centerOf(note)) <= (touch ? 14 : 18)) return { note, line: null }

      let line: number | null = null
      let best = touch ? 18 : 9
      const { lines, board } = latest.current
      lines.forEach((l, i) => {
        for (const [a, b] of segments(l)) {
          if (!board.isVisible(a) || !board.isVisible(b)) continue
          const d = distanceToSegment(p, centerOf(a), centerOf(b))
          if (d <= best) {
            best = d
            line = i
          }
        }
      })
      return line === null ? { note, line } : { note: null, line }
    },
    [noteAt, centerOf],
  )

  // ---------- muis ----------

  function onContextMenu(e: MouseEvent) {
    e.preventDefault()
    // Android stuurt dit ook bij lang indrukken; dat handelen we zelf af.
    if (touching.current || (e.nativeEvent as PointerEvent).pointerType === 'touch') return
    if (drawing) return finish(drawing.keys)
    const { note, line } = targetAt(toLocal(e.clientX, e.clientY), false)
    setMenu({ x: e.clientX, y: e.clientY, line, start: note })
  }

  function onMouseMove(e: MouseEvent) {
    if (!drawing || touching.current) return
    const pointer = toLocal(e.clientX, e.clientY)
    setDrawing({ ...drawing, pointer, snap: noteAt(pointer) })
  }

  /** Klik op een positie tijdens het tekenen. */
  function clickNote(key: string) {
    if (!drawing || !board.isVisible(key)) return
    const { keys } = drawing
    if (!keys.includes(key)) return setDrawing({ ...drawing, keys: [...keys, key] })
    // Een noot die al op de lijn ligt sluit af. Terug over het laatste stuk
    // hoeft niet nog eens getekend; naar een eerdere noot sluit de vorm.
    finish(keys.indexOf(key) >= keys.length - 2 ? keys : [...keys, key])
  }

  function startFromMenu() {
    setDrawing({ keys: menu?.start ? [menu.start] : [], pointer: null, snap: null })
    setMenu(null)
  }

  function removeFromMenu() {
    setLines((prev) => prev.filter((_, i) => i !== menu?.line))
    setMenu(null)
  }

  function clear() {
    setLines([])
    setDrawing(null)
  }

  const clickDrawing = drawing !== null
  useEffect(() => {
    if (!clickDrawing && !menu) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setMenu(null)
      if (drawingRef.current) finish(drawingRef.current.keys)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [clickDrawing, menu, finish])

  // ---------- vinger ----------

  // Rechtstreeks op het element: React hangt touchmove passief vast, en dan
  // kunnen we het scrollen niet tegenhouden terwijl je tekent.
  useEffect(() => {
    const el = boardRef.current!
    let timer = 0
    let origin: Point | null = null
    /** Lang ingedrukt: vanaf nu is het gebaar van ons, niet van de pagina. */
    let held = false
    let dragging = false

    const reset = () => {
      window.clearTimeout(timer)
      origin = null
      held = false
      dragging = false
    }

    /** Laat de lijn langs deze noot lopen; teruggaan neemt het laatste stuk weg. */
    const visit = (keys: Line, key: string): Line => {
      if (keys[keys.length - 1] === key) return keys
      if (keys[keys.length - 2] === key) return keys.slice(0, -1)
      return [...keys, key]
    }

    const start = (e: TouchEvent) => {
      touching.current = true
      if (e.touches.length > 1) {
        // Tweede vinger erbij: dit is zoomen, geen tekenen.
        if (dragging) setDrawing(null)
        return reset()
      }
      if (drawingRef.current) return
      const { clientX: x, clientY: y } = e.touches[0]
      origin = { x, y }
      timer = window.setTimeout(() => {
        const pointer = toLocal(x, y)
        const { note, line } = targetAt(pointer, true)
        if (line !== null) {
          held = true
          setMenu({ x, y: y - 64, line, start: null })
        } else if (note) {
          held = true
          dragging = true
          setDrawing({ keys: [note], pointer, snap: note })
        }
      }, LONG_PRESS_MS)
    }

    const move = (e: TouchEvent) => {
      if (!origin) return
      const { clientX: x, clientY: y } = e.touches[0]
      if (!held) {
        if (distance(origin, { x, y }) > MOVE_TOLERANCE) reset()
        return
      }
      e.preventDefault()
      const current = drawingRef.current
      if (!dragging || !current) return
      const pointer = toLocal(x, y)
      const snap = noteAt(pointer)
      const reached = snap && distance(pointer, centerOf(snap)) <= DRAG_RADIUS
      setDrawing({ keys: reached ? visit(current.keys, snap) : current.keys, pointer, snap })
    }

    const end = (e: TouchEvent) => {
      touching.current = e.touches.length > 0
      if (held) {
        e.preventDefault() // anders volgt er nog een klik op de noot
        const current = drawingRef.current
        if (dragging && current) {
          finish(current.snap ? visit(current.keys, current.snap) : current.keys)
        }
      }
      reset()
    }

    const cancel = () => {
      touching.current = false
      if (dragging) setDrawing(null)
      reset()
    }

    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchmove', move, { passive: false })
    el.addEventListener('touchend', end, { passive: false })
    el.addEventListener('touchcancel', cancel)
    return () => {
      reset()
      el.removeEventListener('touchstart', start)
      el.removeEventListener('touchmove', move)
      el.removeEventListener('touchend', end)
      el.removeEventListener('touchcancel', cancel)
    }
  }, [toLocal, targetAt, noteAt, centerOf, setDrawing, finish])

  return {
    lines,
    drawing,
    clickNote,
    clear,
    boardProps: { ref: boardRef, onContextMenu, onMouseMove },
    layer: (
      <LineLayer svgRef={layerRef} lines={lines} drawing={drawing} selected={menu?.line ?? null} board={board} />
    ),
    menu: menu && (
      <LineMenu
        menu={menu}
        onDraw={startFromMenu}
        onRemove={removeFromMenu}
        onClose={() => setMenu(null)}
        ignoreContextMenu={() => touching.current}
      />
    ),
  }
}

/**
 * De laag beslaat de frets, zonder de kolom met losse snaren. Zo volstaan
 * percentages en schuiven de lijnen vanzelf mee als de hals van breedte wijzigt.
 */
function LineLayer({
  svgRef,
  lines,
  drawing,
  selected,
  board,
}: {
  svgRef: React.Ref<SVGSVGElement>
  lines: Line[]
  drawing: Drawing | null
  selected: number | null
  board: Board
}) {
  const place = (key: string) => {
    const [stringIndex, fret] = parts(key)
    return {
      x: fret === 0 ? -OPEN_WIDTH / 2 : `${((fret - 0.5) / board.fretCount) * 100}%`,
      y: `${((board.stringCount - stringIndex - 0.5) / board.stringCount) * 100}%`,
    }
  }
  const draw = (line: Line) =>
    segments(line)
      .filter(([a, b]) => board.isVisible(a) && board.isVisible(b))
      .map(([a, b], i) => {
        const from = place(a)
        const to = place(b)
        return <line key={i} x1={from.x} y1={from.y} x2={to.x} y2={to.y} />
      })

  const last = drawing?.keys[drawing.keys.length - 1]
  const from = last ? place(last) : null
  const target = drawing?.snap ? place(drawing.snap) : drawing?.pointer

  return (
    <svg ref={svgRef} className="lines" aria-hidden="true">
      {lines.map((line, i) => (
        <g key={line.join()} className={i === selected ? 'line selected' : 'line'}>
          {draw(line)}
        </g>
      ))}
      {drawing && (
        <g className="line">
          {draw(drawing.keys)}
          {from && target && (
            <line className="loose" x1={from.x} y1={from.y} x2={target.x} y2={target.y} />
          )}
          {[...new Set([...drawing.keys, ...(drawing.snap ? [drawing.snap] : [])])].map((key) => {
            const { x, y } = place(key)
            return <circle key={key} cx={x} cy={y} r={22} />
          })}
        </g>
      )}
    </svg>
  )
}

function LineMenu({
  menu,
  onDraw,
  onRemove,
  onClose,
  ignoreContextMenu,
}: {
  menu: Menu
  onDraw: () => void
  onRemove: () => void
  onClose: () => void
  ignoreContextMenu: () => boolean
}) {
  return (
    <div
      className="menu-backdrop"
      onClick={onClose}
      onContextMenu={(e) => {
        e.preventDefault()
        if (!ignoreContextMenu()) onClose()
      }}
    >
      <div
        className="menu"
        role="menu"
        style={{
          left: Math.max(8, Math.min(menu.x, window.innerWidth - 148)),
          top: Math.max(8, Math.min(menu.y, window.innerHeight - 60)),
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {menu.line === null ? (
          <button type="button" role="menuitem" autoFocus onClick={onDraw}>
            Teken lijn
          </button>
        ) : (
          <button type="button" role="menuitem" autoFocus onClick={onRemove}>
            Verwijderen
          </button>
        )}
      </div>
    </div>
  )
}
