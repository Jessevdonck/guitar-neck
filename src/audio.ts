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

/** Speelt de noten als een aanslag van laag naar hoog. */
export function playChord(midiNotes: number[]): void {
  if (midiNotes.length === 0) return

  const ctx = audioContext()
  // Browsers laten geluid pas toe na een klik; die hebben we hier.
  if (ctx.state === 'suspended') void ctx.resume()

  const noten = [...midiNotes].sort((a, b) => a - b)
  const start = ctx.currentTime + 0.03
  const duur = 2.6

  const master = ctx.createGain()
  master.gain.value = 0.9 / Math.sqrt(noten.length)
  master.connect(ctx.destination)

  noten.forEach((midi, i) => {
    const bron = ctx.createBufferSource()
    bron.buffer = createPluck(ctx, midiToFreq(midi), duur)

    // Zachte aanzet en uitdoving, anders klikt het aan begin en eind.
    const envelope = ctx.createGain()
    const t = start + i * 0.035
    envelope.gain.setValueAtTime(0, t)
    envelope.gain.linearRampToValueAtTime(1, t + 0.006)
    envelope.gain.setValueAtTime(1, t + duur - 0.25)
    envelope.gain.linearRampToValueAtTime(0, t + duur)

    // Neemt de scherpste randjes van de ruisaanslag weg.
    const toon = ctx.createBiquadFilter()
    toon.type = 'lowpass'
    toon.frequency.value = 3800

    bron.connect(toon).connect(envelope).connect(master)
    bron.start(t)
    bron.stop(t + duur)
  })
}
