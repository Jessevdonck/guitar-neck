/**
 * Geluid zonder samples of externe bestanden, zodat de app statisch blijft.
 *
 * De klank komt van Karplus-Strong: vul een korte buffer met ruis en middel
 * die daarna telkens met zichzelf, één periode terug. Dat filtert de hoge
 * boventonen er geleidelijk uit — precies wat een aangeslagen snaar doet.
 */

let context: AudioContext | null = null

function audioContext(): AudioContext {
  if (!context) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    context = new Ctor()
  }
  return context
}

export const midiToFreq = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

/** Bouwt de klank van één aangeslagen snaar. */
export function createPluck(ctx: BaseAudioContext, freq: number, seconds: number): AudioBuffer {
  const rate = ctx.sampleRate
  const length = Math.round(rate * seconds)
  const buffer = ctx.createBuffer(1, length, rate)
  const data = buffer.getChannelData(0)

  // Een vertraging kan alleen een heel aantal samples lang zijn, en dat maakt
  // hoge noten hoorbaar vals. De middeling hieronder vertraagt zelf al een
  // halve sample; de rest van de periode vult een allpass-filter aan. Dat
  // verschuift de fase zonder iets weg te dempen, dus de klank blijft heel.
  const totaal = rate / freq
  const heel = Math.max(2, Math.floor(totaal - 0.5))
  const rest = Math.min(0.999, Math.max(0, totaal - heel - 0.5))
  const allpass = (1 - rest) / (1 + rest)

  // De aanslag moet rond nul liggen. De middeling in de lus laat gelijkstroom
  // ongemoeid, terwijl de compensatie hieronder alles versterkt: een scheve
  // ruis groeit dan uit tot een constante en de toon verdwijnt erin.
  let som = 0
  for (let i = 0; i < heel; i++) {
    data[i] = Math.random() * 2 - 1
    som += data[i]
  }
  const gemiddelde = som / heel
  for (let i = 0; i < heel; i++) data[i] -= gemiddelde

  // Aanslagpositie. Een snaar die je een eind van de brug raakt, kan niet
  // trillen in de boventonen die daar juist een knoop hebben: elke veelvoud
  // van de zevende valt weg. Dat maakt de klank herkenbaar als een gitaar en
  // haalt tegelijk een hoop laag-middengerommel weg.
  const aanslag = Math.max(1, Math.round(heel * 0.14))
  for (let i = heel - 1; i >= aanslag; i--) data[i] -= data[i - aanslag] * 0.85

  // De middeling dempt de grondtoon een beetje per omwenteling. Een hoge toon
  // gaat veel vaker per seconde rond en zou dus veel sneller uitsterven; die
  // demping rekenen we uit en compenseren we, zodat elke snaar ongeveer even
  // lang naklinkt. Na `seconds` blijft er nog net een restje over.
  const omega = (2 * Math.PI * freq) / rate
  const middeling = Math.abs(Math.cos(omega / 2)) || 1
  const perOmwenteling = 0.02 ** (1 / Math.max(1, freq * seconds))
  const perSample = (perOmwenteling / middeling) ** (1 / heel)

  const bij = (i: number) => (i >= 0 ? data[i] : 0)
  let vorigeIn = 0
  let vorigeUit = 0
  let drift = 0

  for (let i = heel; i < length; i++) {
    const gemiddeld = 0.5 * (bij(i - heel) + bij(i - heel - 1))
    const uit = allpass * gemiddeld + vorigeIn - allpass * vorigeUit
    vorigeIn = gemiddeld
    vorigeUit = uit
    // Houdt de lus rond nul; grijpt pas onder ~7 Hz in en laat elke speelbare
    // toon dus ongemoeid.
    drift += (uit - drift) * 0.001
    data[i] = (uit - drift) * perSample
  }
  return buffer
}

/** Speelt de noten als een aanslag van laag naar hoog. `volume` loopt 0 tot 1. */
export function playChord(midiNotes: number[], volume = 0.7): void {
  if (midiNotes.length === 0 || volume <= 0) return

  const ctx = audioContext()
  // Browsers laten geluid pas toe na een klik; die hebben we hier.
  if (ctx.state === 'suspended') void ctx.resume()
  schedule(ctx, midiNotes, volume, ctx.currentTime + 0.03)
}

/** Dezelfde aanslag naar een buffer, om de klank te kunnen narekenen. */
export function renderChord(midiNotes: number[], volume: number, seconds: number) {
  const rate = 44100
  const ctx = new OfflineAudioContext(1, Math.round(rate * seconds), rate)
  schedule(ctx, midiNotes, volume, 0.02)
  return ctx.startRendering()
}

function schedule(
  ctx: BaseAudioContext,
  midiNotes: number[],
  volume: number,
  start: number,
): void {
  const noten = [...midiNotes].sort((a, b) => a - b)
  const duur = 2.6

  // --- klankregeling over het geheel
  // Weg met het gerommel, maar onder de lage E (82 Hz) zodat die zijn
  // grondtoon houdt.
  const hoogdoorlaat = ctx.createBiquadFilter()
  hoogdoorlaat.type = 'highpass'
  hoogdoorlaat.frequency.value = 65

  // Zes snaren stapelen hun boventonen op rond 200 à 400 Hz; net daar zit het
  // modderige. Een schepje eruit maakt het akkoord leesbaar, maar met mate:
  // noten in die streek hebben er ook hun grondtoon.
  const modder = ctx.createBiquadFilter()
  modder.type = 'peaking'
  modder.frequency.value = 260
  modder.Q.value = 0.8
  modder.gain.value = -3.5

  // Vangt de pieken op als alle snaren toevallig samenvallen.
  const rem = ctx.createDynamicsCompressor()
  rem.threshold.value = -8
  rem.knee.value = 12
  rem.ratio.value = 4
  rem.attack.value = 0.004
  rem.release.value = 0.18

  // Alleen om de snaren bij elkaar op te tellen zonder over te sturen.
  const master = ctx.createGain()
  master.gain.value = 0.95 / Math.sqrt(noten.length)

  // Het volume staat bewust ná de limiter: ervóór zou die het verschil tussen
  // half en helemaal open weer wegdrukken.
  const uitgang = ctx.createGain()
  uitgang.gain.value = volume

  master.connect(hoogdoorlaat).connect(modder).connect(rem).connect(uitgang).connect(ctx.destination)

  noten.forEach((midi, i) => {
    const bron = ctx.createBufferSource()
    bron.buffer = createPluck(ctx, midiToFreq(midi), duur)

    // Zachte aanzet en uitdoving, anders klikt het aan begin en eind.
    const envelope = ctx.createGain()
    const t = start + i * 0.032
    envelope.gain.setValueAtTime(0, t)
    envelope.gain.linearRampToValueAtTime(1, t + 0.006)
    envelope.gain.setValueAtTime(1, t + duur - 0.25)
    envelope.gain.linearRampToValueAtTime(0, t + duur)

    // Neemt de scherpste randjes van de ruisaanslag weg, maar hoog genoeg om
    // de aanslag hoorbaar te houden.
    const toon = ctx.createBiquadFilter()
    toon.type = 'lowpass'
    toon.frequency.value = 6000
    toon.Q.value = 0.4

    bron.connect(toon).connect(envelope).connect(master)
    bron.start(t)
    bron.stop(t + duur)
  })
}
