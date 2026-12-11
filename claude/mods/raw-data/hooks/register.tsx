import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { View } from '../types'
import { draw, seriesOf } from './plot'
import type { PlotSpec } from './plot'

const PANE = 'raw-data'
const EMPTY: View = { lane: 0, row: 0, col: 0, tick: 0, note: '', mode: 'table', plot: 0, ck: 0, cx: 0, cy: 1, cg: -1 }
const view = atom({ plugin: 'raw-data', key: 'view' } as const, EMPTY, { shape: 'view-2' })

type Lane = { key: string; title: string; note: string; source: string; columns: string[]; rows: Record<string, unknown>[]; plots?: PlotSpec[] }
type Panel = { built: string; lanes: Lane[] }
let cache: { tick: number; panel: Panel } | undefined

// Columns that hold paths: never drawn as table cells, copied by a click instead.
const PATHS = new Set(['path', 'checkpoint'])

const fmt = (v: unknown): string => {
  if (v === null || v === undefined) return '·'
  if (typeof v === 'number') {
    if (!isFinite(v)) return String(v)
    const a = Math.abs(v)
    if (a === 0) return '0'
    if (a >= 1000 || a < 1e-3) return v.toExponential(2)
    return v.toPrecision(4)
  }
  return String(v)
}
const short = (c: string) =>
  c.replace(/rmse_signfixed_e/, 'Zrmse').replace(/_meV_atom|_meV_A/, '').replace(/bec_exact\./, 'ex.').replace(/bec_finitek\./, 'fk.')
const pad = (s: string, w: number) => (s.length > w ? s.slice(0, w - 1) + '…' : s.padEnd(w))

// The data folder comes from the `dataDir` option; a leading ~ is the home folder.
const folder = async ($: { env: { get: (name: string) => Promise<string | undefined> } }, dir: string) =>
  dir.startsWith('~') ? `${(await $.env.get('HOME')) ?? ''}${dir.slice(1)}` : dir

export const register: Register = (on, options) => {
  const dataDir = typeof options.dataDir === 'string' && options.dataDir !== '' ? options.dataDir : '~/.local/share/raw-data'

  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'raw-data', description: 'Show the raw result tables of the paper runs in a pane' })
    void $.ui.open({ id: PANE, title: 'Raw data' })
    return next(e)
  })

  on('command.run', { command: 'raw-data' }, async $ => {
    await $.ui.open({ id: PANE, title: 'Raw data' })
    return { text: 'Raw data pane opened.' }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const v = await read($, view)
    const DIR = await folder($, dataDir)
    const DATA = `${DIR}/panel.json`
    if (!cache || cache.tick !== v.tick) {
      try {
        cache = { tick: v.tick, panel: JSON.parse(await $.fs.read(DATA)) as Panel }
      } catch (err) {
        return (
          <Box flexDirection="column">
            <Text color="red">Could not read {DATA}: {String(err)}</Text>
            <Text dimColor>Put a panel.json there (format: example/panel.json in this mod) or set the Data folder option in /config.</Text>
          </Box>
        )
      }
    }
    const { panel } = cache
    const lane = panel.lanes[Math.min(v.lane, panel.lanes.length - 1)]
    if (!lane) return <Text>No data in {DATA}</Text>
    const cols = e.viewport?.columns ?? 120
    const rowsRoom = Math.max(3, (e.viewport?.rows ?? 30) - 14)
    const runW = Math.min(30, Math.max(8, ...lane.rows.map(r => String(r.run ?? '').length)) + 1)
    const cw = 11
    const data = lane.columns.filter(c => c !== 'run' && !PATHS.has(c))
    const fit = Math.max(1, Math.floor((cols - runW - 4) / (cw + 1)))
    const col = Math.min(v.col, Math.max(0, data.length - fit))
    const shown = data.slice(col, col + fit)
    const row = Math.min(v.row, Math.max(0, lane.rows.length - rowsRoom))
    const body = lane.rows.slice(row, row + rowsRoom)
    const set = (f: (x: View) => View) => () => update($, view, x => f(x ?? EMPTY))

    // Plots: the lane's own specs, then one custom plot built from the buttons.
    const numeric = data.filter(c => lane.rows.some(r => typeof r[c] === 'number'))
    const text = lane.columns.filter(c => !PATHS.has(c) && !numeric.includes(c))
    const kinds = ['scatter', 'line', 'hist'] as const
    const cycle = (i: number, n: number) => (n === 0 ? 0 : ((i % n) + n) % n)
    const custom: PlotSpec = {
      title: 'Custom',
      kind: kinds[cycle(v.ck, kinds.length)] ?? 'scatter',
      x: numeric[cycle(v.cx, numeric.length)],
      y: numeric[cycle(v.cy, numeric.length)],
      group: v.cg < 0 ? undefined : text[cycle(v.cg, text.length)],
    }
    const plots: PlotSpec[] = [...(lane.plots ?? []), custom]
    const pi = Math.min(v.plot, plots.length - 1)
    const spec = plots[pi] ?? custom
    const plotH = Math.max(8, (e.viewport?.rows ?? 30) - 16)
    const drawn = v.mode === 'plot' ? draw(spec, seriesOf(spec, lane.rows), cols - 2, plotH) : undefined
    const isCustom = spec === custom
    const copy = (text: string, surface: typeof e.surface) => async () => {
      const r = await $.ui.copy({ text, surface })
      await update($, view, x => ({ ...(x ?? EMPTY), note: r.isCopied ? `copied: ${text}` : `copy failed (${r.reason}): ${text}` }))
    }
    const refresh = async () => {
      const has = await $.fs.stat(`${DIR}/refresh.sh`).then(() => true, () => false)
      if (!has) {
        await update($, view, x => ({ ...(x ?? EMPTY), note: `no refresh.sh in ${DIR}: reloading panel.json only` }))
        await update($, view, x => ({ ...(x ?? EMPTY), tick: (x ?? EMPTY).tick + 1 }))
        return
      }
      await update($, view, x => ({ ...(x ?? EMPTY), note: 'running refresh.sh…' }))
      // refresh.sh may outlast a press's time limit: run it detached and redraw when it ends.
      void $.process
        .run(['bash', `${DIR}/refresh.sh`])
        .then(r => update($, view, x => ({ ...(x ?? EMPTY), tick: (x ?? EMPTY).tick + 1, note: r.exitCode === 0 ? `refreshed ${new Date().toLocaleTimeString()}` : `refresh failed: ${r.stderr.slice(-160)}` })))
        .catch(err => update($, view, x => ({ ...(x ?? EMPTY), note: `refresh failed: ${String(err)}` })))
    }

    return (
      <Box flexDirection="column">
        <Box flexDirection="row" flexWrap="wrap" gap={1}>
          {panel.lanes.map((l, i) => (
            <Button key={`lane-${l.key}`} label={i === v.lane ? `[${l.title}]` : l.title} onPress={set(x => ({ ...x, lane: i, row: 0, col: 0, plot: 0 }))} />
          ))}
        </Box>
        <Box flexDirection="row" gap={1}>
          <Button key="mode-table" label={v.mode === 'table' ? '[Table]' : 'Table'} onPress={set(x => ({ ...x, mode: 'table' }))} />
          <Button key="mode-plot" label={v.mode === 'plot' ? `[Plots ${plots.length}]` : `Plots ${plots.length}`} onPress={set(x => ({ ...x, mode: 'plot' }))} />
        </Box>
        <Text dimColor>{lane.note}</Text>
        <Button key="source" onPress={copy(lane.source, e.surface)}>
          <Text dimColor>source: </Text>
          <Text color="cyan">{lane.source}</Text>
        </Button>
        {v.mode === 'plot' && drawn !== undefined ? (
          <Box flexDirection="column">
            <Box flexDirection="row" flexWrap="wrap" gap={1}>
              {plots.map((p, i) => (
                <Button key={`plot-${lane.key}-${i}`} label={i === pi ? `[${p.title}]` : p.title} onPress={set(x => ({ ...x, plot: i }))} />
              ))}
            </Box>
            {isCustom && (
              <Box flexDirection="row" flexWrap="wrap" gap={1}>
                <Button key="ck" label={`kind: ${custom.kind}`} onPress={set(x => ({ ...x, ck: x.ck + 1 }))} />
                <Button key="cx" label={`${custom.kind === 'hist' ? 'values' : 'x'}: ${custom.x ?? '—'}`} onPress={set(x => ({ ...x, cx: x.cx + 1 }))} />
                {custom.kind !== 'hist' && <Button key="cy" label={`y: ${custom.y ?? '—'}`} onPress={set(x => ({ ...x, cy: x.cy + 1 }))} />}
                <Button key="cg" label={`group: ${custom.group ?? 'none'}`} onPress={set(x => ({ ...x, cg: x.cg + 1 >= text.length ? -1 : x.cg + 1 }))} />
              </Box>
            )}
            <Text bold>{spec.title}</Text>
            {drawn.rows.map(segs => (
              <Text wrap="truncate-end">
                {segs.map(g => (g.color !== undefined ? <Text color={g.color}>{g.text}</Text> : <Text dimColor={g.dim}>{g.text}</Text>))}
              </Text>
            ))}
            <Text dimColor wrap="truncate-end">{drawn.note}</Text>
            <Text wrap="wrap">
              {drawn.legend.map(l => (
                <Text>
                  <Text color={l.color}>■ </Text>
                  {l.name} <Text dimColor>({l.n})</Text>{'  '}
                </Text>
              ))}
            </Text>
            <Box flexDirection="row" gap={1}>
              <Button key="refresh-p" label="⟳ refresh" onPress={refresh} />
            </Box>
          </Box>
        ) : (
        <Box flexDirection="column">
        <Text dimColor>
          {lane.rows.length} rows · cols {col + 1}–{col + shown.length} of {data.length} · rows {row + 1}–{row + body.length} · built {panel.built} · click a row to copy its path
        </Text>
        <Text bold>  {pad('run', runW)} {shown.map(c => pad(short(c), cw)).join(' ')}</Text>
        {body.map((r, i) => {
          const path = String(r.path ?? lane.source)
          return (
            <Button key={`row-${lane.key}-${row + i}`} label={`${String(r.run ?? '')} ${path}`} onPress={copy(path, e.surface)}>
              {pad(String(r.run ?? ''), runW)} {shown.map(c => pad(fmt(r[c]), cw)).join(' ')}
            </Button>
          )
        })}
        <Box flexDirection="row" gap={1}>
          <Button key="up" label="▲ rows" onPress={set(x => ({ ...x, row: Math.max(0, row - rowsRoom) }))} />
          <Button key="down" label="▼ rows" onPress={set(x => ({ ...x, row: row + rowsRoom }))} />
          <Button key="left" label="◀ cols" onPress={set(x => ({ ...x, col: Math.max(0, col - fit) }))} />
          <Button key="right" label="▶ cols" onPress={set(x => ({ ...x, col: col + fit }))} />
          <Button key="refresh" label="⟳ refresh" onPress={refresh} />
        </Box>
        <Text dimColor wrap="truncate-end">{shown.map(c => `${short(c)}=${c}`).join('  ')}</Text>
        </Box>
        )}
        {v.note !== '' && <Text color="yellow">{v.note}</Text>}
      </Box>
    )
  })
}
