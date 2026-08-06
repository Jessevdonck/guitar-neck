/**
 * Tekent de greep als losse afbeelding om in een cursus te plakken.
 *
 * Bewust een heel andere stijl dan de app: zwart op wit, dikke lijnen, grote
 * bollen, en enkel het stuk hals waar de greep staat. De hele hals van vijftien
 * frets wordt verkleind onleesbaar; vier of vijf frets blijven ook klein nog
 * te lezen.
 */

export type DiagramNote = {
  stringIndex: number
  fret: number
  root: boolean
  name: string
  /** Trapnummer t.o.v. de grondtoon, bv. "3" of "♭7". Leeg als het uitstaat. */
  degree?: string
}

const SCHAAL = 2 // tekenen op dubbele grootte houdt het scherp bij inzoomen

const FRET = 170 // breed genoeg dat de badge de bol ernaast vrijlaat
const SNAAR = 140 // ruim genoeg dat de grotere bollen elkaar niet raken
const LINKS = 200
const RECHTS = 60
const BOVEN = 96 // ruimte voor de badge rechtsboven de bovenste snaar
const ONDER = 138
const BOL = 56

const BADGE = 33

const INKT = '#111111'
const PAPIER = '#ffffff'
const GRIJS = '#8a8a8a'
const GROND = '#d2673c'

/** Frets die op de afbeelding komen: het venster rond de greep. */
function venster(notes: DiagramNote[]) {
  const gegrepen = notes.filter((n) => n.fret > 0).map((n) => n.fret)
  if (gegrepen.length === 0) return { start: 1, aantal: 4 }

  const laagste = Math.min(...gegrepen)
  const hoogste = Math.max(...gegrepen)
  // Dicht bij de kop tonen we die mee, dat plaatst de greep meteen.
  if (hoogste <= 5) return { start: 1, aantal: Math.max(4, hoogste) }
  return { start: laagste, aantal: Math.max(4, hoogste - laagste + 1) }
}

/** Geeft een PNG als data-URL terug, of een lege string zonder noten. */
export function drawDiagram(notes: DiagramNote[], stringNames: string[]): string {
  if (notes.length === 0) return ''

  const { start, aantal } = venster(notes)
  const snaren = stringNames.length
  const breedte = LINKS + aantal * FRET + RECHTS
  const hoogte = BOVEN + (snaren - 1) * SNAAR + ONDER

  const canvas = document.createElement('canvas')
  canvas.width = breedte * SCHAAL
  canvas.height = hoogte * SCHAAL
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  ctx.scale(SCHAAL, SCHAAL)

  ctx.fillStyle = PAPIER
  ctx.fillRect(0, 0, breedte, hoogte)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  // Bovenaan de dunste snaar, zoals in een tabulatuur.
  const rij = (stringIndex: number) => BOVEN + (snaren - 1 - stringIndex) * SNAAR
  const midden = (fret: number) => LINKS + (fret - start) * FRET + FRET / 2

  // --- snaren, dikker naar de bas toe
  ctx.strokeStyle = INKT
  for (let s = 0; s < snaren; s++) {
    ctx.lineWidth = 2 + (snaren - 1 - s) * 0.9
    ctx.beginPath()
    ctx.moveTo(LINKS, rij(s))
    ctx.lineTo(LINKS + aantal * FRET, rij(s))
    ctx.stroke()
  }

  // --- fretdraden
  const boven = rij(snaren - 1)
  const onder = rij(0)
  for (let f = 0; f <= aantal; f++) {
    const x = LINKS + f * FRET
    const isKop = f === 0 && start === 1
    ctx.lineWidth = isKop ? 14 : 4
    ctx.strokeStyle = INKT
    ctx.beginPath()
    ctx.moveTo(x, boven)
    ctx.lineTo(x, onder)
    ctx.stroke()
  }

  // --- fretnummers onder de hals
  ctx.fillStyle = INKT
  ctx.font = `600 40px ui-sans-serif, system-ui, "Segoe UI", Roboto, sans-serif`
  for (let f = 0; f < aantal; f++) {
    ctx.fillText(String(start + f), midden(start + f), onder + 86)
  }

  /**
   * Het trapnummer als klein bolletje rechtsboven de noot, net als op de hals.
   * Op een zwarte noot oranje, op de oranje grondtoon zwart, met een witte
   * rand ertussen zodat het loskomt.
   */
  const badge = (x: number, y: number, tekst: string, opGrondtoon: boolean) => {
    // Ver genoeg naar buiten dat hij de notennaam vrijlaat, en meer opzij dan
    // omhoog: tussen twee frets is meer plaats dan tussen twee snaren.
    const bx = x + BOL * 1.2
    const by = y - BOL * 0.68

    ctx.font = `700 37px ui-sans-serif, system-ui, "Segoe UI", Roboto, sans-serif`
    // Rond bij één teken, een pil zodra er een voorteken bij komt: ♭13 past
    // anders niet in een bolletje.
    const breed = Math.max(BADGE * 2, ctx.measureText(tekst).width + 18)

    const pil = (b: number, h: number) => {
      const r = h / 2
      ctx.beginPath()
      ctx.arc(bx - b / 2 + r, by, r, Math.PI / 2, Math.PI * 1.5)
      ctx.lineTo(bx + b / 2 - r, by - r)
      ctx.arc(bx + b / 2 - r, by, r, Math.PI * 1.5, Math.PI / 2)
      ctx.closePath()
    }

    ctx.fillStyle = PAPIER
    pil(breed + 8, BADGE * 2 + 8)
    ctx.fill()

    ctx.fillStyle = opGrondtoon ? INKT : GROND
    pil(breed, BADGE * 2)
    ctx.fill()

    ctx.fillStyle = PAPIER
    ctx.fillText(tekst, bx, by + 1)
  }

  // --- snaarnamen en of de snaar meedoet
  ctx.font = `600 34px ui-sans-serif, system-ui, "Segoe UI", Roboto, sans-serif`
  for (let s = 0; s < snaren; s++) {
    const y = rij(s)
    ctx.fillStyle = GRIJS
    ctx.fillText(stringNames[s], 44, y)

    const opSnaar = notes.find((n) => n.stringIndex === s)
    ctx.fillStyle = INKT
    if (!opSnaar) {
      // Kruisje: deze snaar klinkt niet mee.
      ctx.strokeStyle = GRIJS
      ctx.lineWidth = 5
      const r = 15
      ctx.beginPath()
      ctx.moveTo(120 - r, y - r)
      ctx.lineTo(120 + r, y + r)
      ctx.moveTo(120 + r, y - r)
      ctx.lineTo(120 - r, y + r)
      ctx.stroke()
    } else if (opSnaar.fret === 0) {
      // Losse snaar: ring met de notennaam erin, links van de kop.
      ctx.strokeStyle = opSnaar.root ? GROND : INKT
      ctx.fillStyle = opSnaar.root ? GROND : INKT
      ctx.lineWidth = 6
      ctx.beginPath()
      ctx.arc(120, y, BOL - 4, 0, Math.PI * 2)
      ctx.stroke()
      ctx.font = `700 44px ui-sans-serif, system-ui, "Segoe UI", Roboto, sans-serif`
      ctx.fillText(opSnaar.name, 120, y + 1)
      if (opSnaar.degree) badge(120, y, opSnaar.degree, opSnaar.root)
      ctx.font = `600 34px ui-sans-serif, system-ui, "Segoe UI", Roboto, sans-serif`
    }
  }

  // --- de gegrepen noten
  for (const noot of notes) {
    if (noot.fret === 0) continue
    const x = midden(noot.fret)
    const y = rij(noot.stringIndex)

    ctx.fillStyle = noot.root ? GROND : INKT
    ctx.beginPath()
    ctx.arc(x, y, BOL, 0, Math.PI * 2)
    ctx.fill()

    // Witte rand rondom, zodat de bol loskomt van snaar en fretdraad.
    ctx.strokeStyle = PAPIER
    ctx.lineWidth = 5
    ctx.stroke()

    ctx.fillStyle = PAPIER
    ctx.font = `700 54px ui-sans-serif, system-ui, "Segoe UI", Roboto, sans-serif`
    ctx.fillText(noot.name, x, y + 1)

    if (noot.degree) badge(x, y, noot.degree, noot.root)
  }

  // Randje rond het geheel, anders zweeft de afbeelding op een witte pagina.
  ctx.strokeStyle = '#e2e2e2'
  ctx.lineWidth = 2
  ctx.strokeRect(1, 1, breedte - 2, hoogte - 2)

  return canvas.toDataURL('image/png')
}
