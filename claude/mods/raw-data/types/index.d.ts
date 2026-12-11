export type View = {
  lane: number
  row: number
  col: number
  tick: number
  note: string
  /** Table or plots. */
  mode: 'table' | 'plot'
  /** Plot index within the lane. */
  plot: number
  /** Custom plot: kind, x, y and group column indices (group -1 = none). */
  ck: number
  cx: number
  cy: number
  cg: number
}

declare module 'claude-code' {
  interface PluginState {
    'raw-data': { view: Shaped<View> }
  }
}
