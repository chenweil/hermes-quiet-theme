// quiet-toggle — one global hotkey toggles "quiet mode" (the folding plugins).
//
//   quiet ON  (default): work-fold folds each turn's process rows into one
//                        "Working" line, auto-fold folds the sidebar to the
//                        focused chat's agent, items-fold trims the Overview
//                        items list (10 rows + 4 chips).
//   quiet OFF: those three stop folding — the app's native layout comes back
//              (process rows visible, sidebar cards as-is, whole items list).
//
// State: localStorage `hermes.quiet.off` ('1' = off) + `<html data-quiet-off>`
// (the attribute is what the other plugins read on each sync). This plugin
// paints the attribute at register time from storage, flips it on toggle, and
// dispatches `hermes-quiet-change` on window; the folding plugins listen to
// that event and resync (and read the attribute). Persisted across reloads.
//
// Hotkey: KEYBINDS_AREA contribution, default mod+alt+q (rebindable in
// Settings → Keyboard Shortcuts → view → "Toggle quiet mode"); also a palette
// command. host.notify shows a short toast on toggle.
import { KEYBINDS_AREA, PALETTE_AREA, host } from '@hermes/plugin-sdk'

const KEY = 'hermes.quiet.off'
const ATTR = 'data-quiet-off'
const EVENT = 'hermes-quiet-change'

const readOff = () => {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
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
  id: 'quiet-toggle',
  name: 'Quiet mode hotkey (fold ⇄ expand everything)',

  register(ctx) {
    checkHermesCompat('quiet-toggle')

    let off = readOff()

    const paint = () => {
      try {
        if (off) {
          document.documentElement.setAttribute(ATTR, '')
        } else {
          document.documentElement.removeAttribute(ATTR)
        }
      } catch {
        // the root is always there; harmless if not
      }
    }

    const broadcast = () => {
      try {
        window.dispatchEvent(new CustomEvent(EVENT, { detail: { off } }))
      } catch {
        // best-effort
      }
    }

    const toggle = () => {
      off = !off

      try {
        localStorage.setItem(KEY, off ? '1' : '0')
      } catch {
        // storage is optional
      }

      paint()
      broadcast()

      try {
        host.notify({
          kind: 'info',
          message: off ? '安静模式：关 — 全部展开' : '安静模式：开 — 折叠'
        })
      } catch {
        // toast is optional
      }
    }

    paint()

    ctx.registerMany([
      {
        id: 'toggle',
        area: KEYBINDS_AREA,
        data: {
          id: 'quiet-toggle.toggle',
          category: 'view',
          defaults: ['mod+alt+q'],
          label: 'Toggle quiet mode (fold ⇄ expand everything)',
          run: toggle
        }
      },
      {
        id: 'toggle-palette',
        area: PALETTE_AREA,
        data: {
          id: 'quiet-toggle.toggle.palette',
          label: 'Toggle quiet mode (fold ⇄ expand everything)',
          keywords: ['quiet', 'fold', 'folded', 'expand', 'compact', '安静', '折叠'],
          run: toggle
        }
      }
    ])

    // Another window wrote the key (same localStorage origin).
    ctx.addEventListener(window, 'storage', event => {
      if (event.key !== KEY) {
        return
      }

      off = readOff()
      paint()
      broadcast()
    })

    ctx.onDispose(() => {
      try {
        document.documentElement.removeAttribute(ATTR)
      } catch {
        // best-effort
      }
    })
  }
}
