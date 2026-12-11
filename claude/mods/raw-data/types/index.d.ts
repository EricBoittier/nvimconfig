export type View = { lane: number; row: number; col: number; tick: number; note: string }

declare module 'claude-code' {
  interface PluginState {
    'raw-data': { view: Shaped<View> }
  }
}
