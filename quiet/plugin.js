// Quiet — minimal grayscale + one restrained emerald accent
// Desktop theme plugin for Hermes. Single ESM file, no build step.
import { THEMES_AREA } from '@hermes/plugin-sdk'

const SYSTEM_SANS =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", "Helvetica Neue", "PingFang SC", "Microsoft YaHei", "Noto Sans", sans-serif'
const SYSTEM_MONO =
  '"JetBrains Mono", "Cascadia Code", "Cascadia Mono", "DejaVu Sans Mono", "Liberation Mono", "Noto Sans Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'

const quietTheme = {
  name: 'quiet',
  label: 'Quiet',
  description: 'Minimal grayscale with a restrained emerald accent',

  // Light palette — warm paper neutrals, emerald only where it earns its keep
  colors: {
    background: '#fafafa',
    foreground: '#181818',
    card: '#ffffff',
    cardForeground: '#181818',
    muted: '#f4f4f4',
    mutedForeground: '#525252',
    popover: '#ffffff',
    popoverForeground: '#181818',
    primary: '#059669',
    primaryForeground: '#ffffff',
    secondary: '#e4e4e4',
    secondaryForeground: '#181818',
    accent: '#d1fae5',
    accentForeground: '#065f46',
    border: '#d4d4d4',
    input: '#e4e4e4',
    ring: '#059669',
    midground: '#059669',
    composerRing: '#059669',
    destructive: '#b91c1c',
    destructiveForeground: '#ffffff',
    sidebarBackground: '#f4f4f4',
    sidebarBorder: '#e4e4e4',
    userBubble: '#ecfdf5',
    userBubbleBorder: '#d1fae5'
  },

  // Dark palette — graphite neutrals, emerald lifted to AA on near-black
  darkColors: {
    background: '#0b0b0c',
    foreground: '#f5f5f5',
    card: '#131315',
    cardForeground: '#f5f5f5',
    muted: '#1a1a1c',
    mutedForeground: '#a1a1a3',
    popover: '#161618',
    popoverForeground: '#f5f5f5',
    primary: '#6ee7b7',
    primaryForeground: '#04251a',
    secondary: '#1f1f22',
    secondaryForeground: '#e4e4e5',
    accent: '#123b2e',
    accentForeground: '#a7f3d0',
    border: '#26262a',
    input: '#333337',
    ring: '#6ee7b7',
    midground: '#6ee7b7',
    composerRing: '#6ee7b7',
    destructive: '#f87171',
    destructiveForeground: '#0b0b0c',
    sidebarBackground: '#0b0b0c',
    sidebarBorder: '#1c1c1f',
    userBubble: '#16211d',
    userBubbleBorder: '#1e2a25'
  },

  // Bundled JetBrains Mono — no network font fetch needed
  typography: {
    fontSans: SYSTEM_SANS,
    fontMono: SYSTEM_MONO
  },

  // Light-variant terminal palette, emerald as the green family
  terminal: {
    foreground: '#181818',
    black: '#24292f',
    red: '#cf222e',
    green: '#059669',
    yellow: '#4d2d00',
    blue: '#0969da',
    magenta: '#8250df',
    cyan: '#1b7c83',
    white: '#6e7781',
    brightBlack: '#57606a',
    brightRed: '#a40e26',
    brightGreen: '#047857',
    brightYellow: '#633c01',
    brightBlue: '#218bff',
    brightMagenta: '#a475f9',
    brightCyan: '#3192aa',
    brightWhite: '#8c959f'
  },
  darkTerminal: {
    foreground: '#e6edf3',
    black: '#484f58',
    red: '#ff7b72',
    green: '#6ee7b7',
    yellow: '#d29922',
    blue: '#58a6ff',
    magenta: '#bc8cff',
    cyan: '#39c5cf',
    white: '#b1bac4',
    brightBlack: '#6e7681',
    brightRed: '#ffa198',
    brightGreen: '#a7f3d0',
    brightYellow: '#e3b341',
    brightBlue: '#79c0ff',
    brightMagenta: '#d2a8ff',
    brightCyan: '#56d4dd',
    brightWhite: '#ffffff'
  },

  // Portal window canvas (rails + band) keeps the theme's neutral, not the
  // default skin's. Same surface contract as Noir, just our seeds.
  customCSS: `
    :root {
      --portal-skin-window: #fafafa;
    }
    :root.dark {
      --portal-skin-window: #0b0b0c;
    }
  `
}

// Compatibility: Hermes Desktop >=1.0.8 <2.0.0 (tested 1.0.8 · a6a705983d · Electron 44).
// Hermes' HermesPlugin export has no version field, so the range lives in this comment + the
// README 兼容性 section; register() logs a console.error when the running app is out of it.
const HERMES_COMPAT = '>=1.0.8 <2.0.0'

const checkHermesCompat = id => {
  try {
    const pending = window.hermesDesktop?.getVersion?.()

    if (pending && typeof pending.then === 'function') {
      pending
        .then(info => {
          const m = /(\d+)\.(\d+)\.(\d+)/.exec(String(info?.appVersion || ''))
          const v = m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null
          const outside = v && (v[0] > 1 || (v[0] === 1 && v[1] === 0 && v[2] < 8))

          if (outside) {
            console.error(
              `[${id}] built for Hermes Desktop ${HERMES_COMPAT}, this is ${info.appVersion} — the DOM contract may have changed; check README 兼容性 / update the plugin`
            )
          }
        })
        .catch(() => {})
    }
  } catch {
    // version probe is best-effort
  }
}

export default {
  id: 'quiet',
  name: 'Quiet theme',
  register(ctx) {
    checkHermesCompat('quiet')

    ctx.register({ id: 'quiet-theme', area: THEMES_AREA, data: quietTheme })
  }
}
