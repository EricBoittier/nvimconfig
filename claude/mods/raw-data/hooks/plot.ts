// Text plots drawn with braille dots: each cell holds 2 x 4 dots, so a W x H cell
// canvas has 2W x 4H points. Pure functions, no engine calls: the pane draws the rows.

export type Series = { name: string; x: number[]; y: number[] }
export type PlotKind = 'scatter' | 'line' | 'hist'
export type PlotSpec = {
  title: string
  kind: PlotKind
  /** Column for x (scatter, line) or for the values (hist). */
  x?: string
  /** Column for y (scatter, line). */
  y?: string
  /** Column whose value splits rows into series. */
  group?: string
  /** Draw y = x (parity plots). */
  diagonal?: boolean
  logx?: boolean
  logy?: boolean
  /** Histogram bins (default 20). */
  bins?: number
  /** x holds times (ISO strings or epoch seconds): ticks print as dates. */
  time?: boolean
  /** Data given inline instead of read from the lane's rows. */
  series?: Series[]
  xlabel?: string
  ylabel?: string
}
export type Segment = { text: string; color?: string; dim?: boolean }
export type Drawn = { rows: Segment[][]; legend: { name: string; color: string; n: number }[]; note: string }

export const PALETTE = ['cyan', 'magenta', 'yellow', 'green', 'blue', 'red', 'white', 'gray']

const DOT = [
  [0x01, 0x08],
  [0x02, 0x10],
  [0x04, 0x20],
  [0x40, 0x80],
]

const num = (v: unknown, time: boolean): number | undefined => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined
  if (typeof v === 'string' && v !== '') {
    if (time) {
      const t = Date.parse(v)
      return Number.isNaN(t) ? undefined : t / 1000
    }
    const n = Number(v)
    return Number.isFinite(n) ? n : undefined
  }
  return undefined
}

/** Builds the series of a spec from the lane's rows (or its inline series). */
export const seriesOf = (spec: PlotSpec, rows: Record<string, unknown>[]): Series[] => {
  if (spec.series) return spec.series
  const time = spec.time === true
  const by = new Map<string, Series>()
  for (const r of rows) {
    const g = spec.group ? String(r[spec.group] ?? '·') : spec.title
    const xv = spec.x ? num(r[spec.x], time) : undefined
    const yv = spec.kind === 'hist' ? 0 : spec.y ? num(r[spec.y], false) : undefined
    if (xv === undefined || yv === undefined) continue
    const s = by.get(g) ?? { name: g, x: [], y: [] }
    s.x.push(xv)
    s.y.push(yv)
    by.set(g, s)
  }
  return [...by.values()]
}

const tick = (v: number, log: boolean, time: boolean): string => {
  const x = log ? 10 ** v : v
  if (time) {
    const d = new Date(x * 1000)
    const p = (n: number) => String(n).padStart(2, '0')
    return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
  }
  const a = Math.abs(x)
  if (a === 0) return '0'
  if (a >= 1e4 || a < 1e-2) return x.toExponential(1)
  return Number(x.toPrecision(3)).toString()
}

const range = (vals: number[]): [number, number] => {
  let lo = Infinity
  let hi = -Infinity
  for (const v of vals) {
    if (v < lo) lo = v
    if (v > hi) hi = v
  }
  if (!Number.isFinite(lo)) return [0, 1]
  if (lo === hi) return [lo - 0.5 || -0.5, hi + 0.5 || 0.5]
  const pad = (hi - lo) * 0.03
  return [lo - pad, hi + pad]
}

/** Draws a spec into rows of coloured segments, `width` x `height` cells including axes. */
export const draw = (spec: PlotSpec, input: Series[], width: number, height: number): Drawn => {
  const time = spec.time === true
  const lx = spec.logx === true
  const ly = spec.logy === true
  let dropped = 0
  const tx = (v: number) => (lx ? Math.log10(v) : v)
  const ty = (v: number) => (ly ? Math.log10(v) : v)
  const ok = (v: number, log: boolean) => Number.isFinite(v) && (!log || v > 0)

  // Histogram: turn values into step series of counts per bin.
  let series: Series[]
  if (spec.kind === 'hist') {
    const all = input.flatMap(s => s.x.filter(v => ok(v, lx)).map(tx))
    const [lo, hi] = range(all)
    const nb = Math.max(2, spec.bins ?? 20)
    const w = (hi - lo) / nb
    series = input.map(s => {
      const counts = new Array<number>(nb).fill(0)
      for (const v0 of s.x) {
        if (!ok(v0, lx)) {
          dropped++
          continue
        }
        const i = Math.min(nb - 1, Math.max(0, Math.floor((tx(v0) - lo) / w)))
        counts[i] = (counts[i] ?? 0) + 1
      }
      const x: number[] = []
      const y: number[] = []
      counts.forEach((c, i) => {
        x.push(lo + i * w, lo + (i + 1) * w)
        y.push(c, c)
      })
      return { name: s.name, x, y }
    })
  } else {
    series = input.map(s => {
      const x: number[] = []
      const y: number[] = []
      s.x.forEach((xv, i) => {
        const yv = s.y[i]
        if (yv === undefined || !ok(xv, lx) || !ok(yv, ly)) {
          dropped++
          return
        }
        x.push(tx(xv))
        y.push(ty(yv))
      })
      return { name: s.name, x, y }
    })
  }

  const allX = series.flatMap(s => s.x)
  const allY = series.flatMap(s => s.y)
  let [x0, x1] = range(allX)
  let [y0, y1] = range(spec.kind === 'hist' ? [0, ...allY] : allY)
  if (spec.diagonal) {
    const lo = Math.min(x0, y0)
    const hi = Math.max(x1, y1)
    x0 = y0 = lo
    x1 = y1 = hi
  }

  const yl = 9
  const W = Math.max(10, width - yl - 1)
  const H = Math.max(4, height - 2)
  const PW = W * 2
  const PH = H * 4
  const bits = Array.from({ length: H }, () => new Array<number>(W).fill(0))
  const color = Array.from({ length: H }, () => new Array<string | undefined>(W).fill(undefined))
  const px = (v: number) => Math.round(((v - x0) / (x1 - x0)) * (PW - 1))
  const py = (v: number) => Math.round((1 - (v - y0) / (y1 - y0)) * (PH - 1))
  const dot = (gx: number, gy: number, c: string | undefined) => {
    if (gx < 0 || gy < 0 || gx >= PW || gy >= PH) return
    const cx = gx >> 1
    const cy = gy >> 2
    const row = bits[cy]
    const crow = color[cy]
    const d = DOT[gy & 3]?.[gx & 1]
    if (!row || !crow || d === undefined) return
    row[cx] = (row[cx] ?? 0) | d
    if (c !== undefined || crow[cx] === undefined) crow[cx] = c
  }
  const seg = (ax: number, ay: number, bx: number, by: number, c: string | undefined) => {
    const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay), 1)
    for (let i = 0; i <= n; i++) dot(Math.round(ax + ((bx - ax) * i) / n), Math.round(ay + ((by - ay) * i) / n), c)
  }

  if (spec.diagonal) seg(px(x0), py(y0), px(x1), py(y1), undefined)
  const legend: Drawn['legend'] = []
  series.forEach((s, si) => {
    const c = PALETTE[si % PALETTE.length] ?? 'white'
    const n = spec.kind === 'hist' ? input[si]?.x.length ?? 0 : s.x.length
    legend.push({ name: s.name, color: c, n })
    if (spec.kind === 'scatter') {
      s.x.forEach((xv, i) => dot(px(xv), py(s.y[i] ?? 0), c))
      return
    }
    const order = spec.kind === 'line' ? s.x.map((_, i) => i).sort((a, b) => (s.x[a] ?? 0) - (s.x[b] ?? 0)) : s.x.map((_, i) => i)
    for (let k = 1; k < order.length; k++) {
      const a = order[k - 1] ?? 0
      const b = order[k] ?? 0
      if (spec.kind === 'hist' && k % 2 === 0) {
        // vertical step between bins
        seg(px(s.x[a] ?? 0), py(s.y[a] ?? 0), px(s.x[b] ?? 0), py(s.y[b] ?? 0), c)
        continue
      }
      seg(px(s.x[a] ?? 0), py(s.y[a] ?? 0), px(s.x[b] ?? 0), py(s.y[b] ?? 0), c)
    }
    if (spec.kind === 'line') s.x.forEach((xv, i) => {
      const gx = px(xv)
      const gy = py(s.y[i] ?? 0)
      dot(gx + 1, gy, c)
      dot(gx, gy + 1, c)
    })
  })

  const rows: Segment[][] = []
  const yTicks = new Map<number, string>([
    [0, tick(y1, ly, false)],
    [Math.floor((H - 1) / 2), tick((y0 + y1) / 2, ly, false)],
    [H - 1, tick(y0, ly, false)],
  ])
  for (let r = 0; r < H; r++) {
    const out: Segment[] = [{ text: `${(yTicks.get(r) ?? '').padStart(yl - 1)} ┤`, dim: true }]
    let cur: Segment | undefined
    for (let c = 0; c < W; c++) {
      const b = bits[r]?.[c] ?? 0
      const ch = String.fromCharCode(0x2800 + b)
      const col = b === 0 ? undefined : color[r]?.[c]
      const dim = b !== 0 && col === undefined
      if (cur && cur.color === col && cur.dim === dim) cur.text += ch
      else {
        cur = { text: ch, color: col, dim }
        out.push(cur)
      }
    }
    rows.push(out)
  }
  rows.push([{ text: `${' '.repeat(yl - 1)} └${'─'.repeat(W)}`, dim: true }])
  const left = tick(x0, lx, time)
  const mid = tick((x0 + x1) / 2, lx, time)
  const right = tick(x1, lx, time)
  const gap1 = Math.max(1, Math.floor(W / 2) - left.length - Math.floor(mid.length / 2))
  const gap2 = Math.max(1, W - left.length - gap1 - mid.length - right.length)
  rows.push([{ text: `${' '.repeat(yl + 1)}${left}${' '.repeat(gap1)}${mid}${' '.repeat(gap2)}${right}`, dim: true }])

  const note = [
    `x: ${spec.xlabel ?? spec.x ?? 'x'}${lx ? ' (log)' : ''}`,
    spec.kind === 'hist' ? 'y: count' : `y: ${spec.ylabel ?? spec.y ?? 'y'}${ly ? ' (log)' : ''}`,
    spec.diagonal ? 'dim line: y = x' : '',
    dropped > 0 ? `${dropped} points not drawn (missing, or ≤ 0 on a log axis)` : '',
  ]
    .filter(s => s !== '')
    .join(' · ')
  return { rows, legend, note }
}
