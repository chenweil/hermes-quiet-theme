// auto-fold — fold the sidebar's Agent cards down to the current chat's agent.
//
// Invariant: the agent card that owns the focused chat is expanded; every
// other agent card is collapsed, and a manual expand of another card is
// folded straight back.
//
// Contract used (documented data-slot hooks, no internal class names):
//   [data-slot="agent-group"]            one agent card; aria-current="true"
//                                         on the card owning the focused chat
//   [data-slot="agent-heading"]          the card's heading row
//     button[aria-expanded]              the card's collapse toggle
//       (the heading also holds a Radix menu trigger — aria-haspopup="menu"
//        and aria-expanded — which must NOT be picked as the toggle)
//
// Clicking the toggle is the app's own onToggle → persisted
// $sidebarAgentExpanded store, so a fold survives reloads like a manual click.
// Cards held open by a search have their toggle disabled and are left alone.
import { host } from '@hermes/plugin-sdk'

const COOLDOWN_MS = 250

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
  id: 'auto-fold',
  name: 'Auto-fold sidebar agents',

  register(ctx) {
    checkHermesCompat('auto-fold')

    let disposed = false
    let cancelTimer = null
    let cooldownUntil = 0
    let lastDiag = ''

    const diag = value => {
      try {
        // compare without the timestamp so an unchanged state never rewrites
        const text = JSON.stringify(value, (key, v) => (key === 't' ? undefined : v))

        if (text !== lastDiag) {
          lastDiag = text
          ctx.storage?.set?.('diag', value)
        }
      } catch {
        // diagnostics are best-effort
      }
    }

    const schedule = (delay = 30) => {
      if (disposed || cancelTimer) {
        return
      }

      cancelTimer = ctx.setTimeout(() => {
        cancelTimer = null
        sync()
      }, delay)
    }

    const groups = () => Array.from(document.querySelectorAll('[data-slot="agent-group"]'))

    // The card's own collapse toggle: a plain button[aria-expanded] inside the
    // heading — never the Radix menu trigger (it carries aria-haspopup).
    const toggleOf = card => {
      const heading = card.querySelector('[data-slot="agent-heading"]')

      if (!heading) {
        return null
      }

      return (
        heading.querySelector('button[aria-expanded]:not([aria-haspopup])') ||
        heading.querySelector('button.portal-agent-collapse')
      )
    }

    function sync() {
      if (disposed) {
        return
      }

      // Quiet mode off (quiet-toggle): leave the sidebar exactly as the app has it.
      if (document.documentElement.hasAttribute('data-quiet-off')) {
        return
      }

      const now = Date.now()

      if (now < cooldownUntil) {
        schedule(cooldownUntil - now + 20)

        return
      }

      const cards = groups()

      if (cards.length === 0) {
        return
      }

      const current = cards.find(card => card.getAttribute('aria-current') === 'true')

      if (!current) {
        diag({ t: Date.now(), cards: cards.length, current: null })

        return
      }

      const clicks = []
      const detail = []

      for (const card of cards) {
        const toggle = toggleOf(card)
        const label = (card.getAttribute('aria-label') || card.textContent || '').trim().slice(0, 40)

        if (!toggle) {
          detail.push(`${label}|no-toggle|cur=${card === current}`)

          continue
        }

        const open = toggle.getAttribute('aria-expanded') === 'true'
        const shouldBeOpen = card === current

        detail.push(`${label}|${open ? 'open' : 'closed'}|dis=${toggle.disabled}|cur=${card === current}`)

        if (!toggle.disabled && open !== shouldBeOpen) {
          clicks.push(toggle)
        }
      }

      diag({
        t: Date.now(),
        cards: cards.length,
        current: cards.indexOf(current),
        detail,
        clicks: clicks.length
      })

      if (clicks.length === 0) {
        return
      }

      cooldownUntil = now + COOLDOWN_MS

      for (const toggle of clicks) {
        if (toggle.isConnected) {
          toggle.click()
        }
      }
    }

    // 1. Focus changes — the card that owns the focused chat moves its
    //    aria-current marker; re-align once React has painted.
    const stopFocus = host.state.focusedStoredSessionId.subscribe(() => schedule(60))
    ctx.onDispose(stopFocus)

    // 2. Any sidebar render (cards mount/unmount, a manual expand, a filter
    //    change) triggers a pass. Attribute filter keeps this cheap.
    const observer = new MutationObserver(() => schedule())

    observer.observe(document.body, {
      attributeFilter: ['aria-current', 'aria-expanded'],
      attributes: true,
      childList: true,
      subtree: true
    })

    ctx.onDispose(() => observer.disconnect())
    // quiet-toggle flipped the global quiet mode: resync now.
    ctx.addEventListener(window, 'hermes-quiet-change', () => schedule(0))
    ctx.onDispose(() => {
      disposed = true

      if (cancelTimer) {
        cancelTimer()
        cancelTimer = null
      }
    })

    // First pass as soon as the slot is registered (the sidebar may already
    // be mounted; otherwise the observer catches it).
    schedule(0)
  }
}
