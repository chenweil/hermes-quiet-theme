// machine-icons — a per-machine emoji in front of the sidebar machine name
// ("This device", "tx-vm"): the local PC and remote servers get different
// defaults, and clicking the emoji lets you set your own.
//
// Contract used (app DOM, from the desktop source at this commit):
//   [data-slot="gateway-heading"]     a machine row header
//   .portal-machine-name              the label span inside it (text = connection label)
// host.connections()                  the saved-connection registry ({id, kind, label, …})
import { host } from '@hermes/plugin-sdk'

const STYLE_ID = 'machine-icons-style'
const ATTR = 'data-machine-emoji'
const STORE_KEY = 'emojis'
const KIND_DEFAULTS = { local: '💻', ssh: '☁️', remote: '🌐', cloud: '☁️' }
const FALLBACK = '🖥️'

const CSS = `
[${ATTR}] {
  display: inline-flex; align-items: center; flex: none;
  margin-inline-end: -2px;
  font-size: 1.05em; font-weight: 400; line-height: 1;
  cursor: pointer; user-select: none;
  transition: transform .12s ease;
}
[${ATTR}]:hover { transform: scale(1.12); }

.machine-emoji-pop {
  position: fixed; z-index: 2147483000;
  display: flex; flex-direction: column; gap: 8px;
  min-width: 196px; padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--portal-stroke-floating, rgb(128 128 128 / .35));
  background: var(--portal-surface-elevated, var(--background, #fafafa));
  color: var(--ui-text-primary, inherit);
  box-shadow: var(--portal-shadow-floating, 0 8px 24px rgb(0 0 0 / .22));
  font-size: 12px;
}
.machine-emoji-pop .mi-title { font-weight: 600; }
.machine-emoji-pop .mi-title small { font-weight: 400; opacity: .65; }
.machine-emoji-pop .mi-input {
  width: 100%; box-sizing: border-box;
  padding: 6px 8px; border-radius: 6px;
  border: 1px solid var(--portal-stroke-floating, rgb(128 128 128 / .4));
  background: transparent; color: inherit;
  font-size: 16px; line-height: 1.2; outline: none;
}
.machine-emoji-pop .mi-input:focus { border-color: var(--portal-accent, #10b981); }
.machine-emoji-pop .mi-row { display: flex; gap: 6px; justify-content: flex-end; }
.machine-emoji-pop .mi-btn {
  padding: 4px 10px; border-radius: 6px; cursor: pointer;
  border: 1px solid var(--portal-stroke-floating, rgb(128 128 128 / .35));
  background: transparent; color: inherit; font-size: 12px;
}
.machine-emoji-pop .mi-btn:hover { background: rgb(128 128 128 / .14); }
.machine-emoji-pop .mi-btn[data-act="save"] { border-color: transparent; background: var(--portal-accent, #10b981); color: #fff; }
`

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
  id: 'machine-icons',
  name: 'Machine emoji icons',

  register(ctx) {
    checkHermesCompat('machine-icons')

    let disposed = false
    let cancelTimer = null

    // label -> { id, kind, … } from the saved-connection registry.
    const connectionsByLabel = new Map()
    let loadingConnections = false

    const style = document.createElement('style')
    style.id = STYLE_ID
    style.textContent = CSS
    document.head.appendChild(style)

    const config = () => ctx.storage?.get?.(STORE_KEY, {}) || {}

    const loadConnections = () => {
      if (loadingConnections || disposed || !host?.connections) {
        return
      }

      loadingConnections = true

      Promise.resolve()
        .then(() => host.connections())
        .then(rows => {
          if (disposed || !Array.isArray(rows)) {
            return
          }

          connectionsByLabel.clear()

          for (const row of rows) {
            if (row && typeof row.label === 'string') {
              connectionsByLabel.set(row.label, row)
            }
          }

          schedule(0)
        })
        .catch(() => {})
        .finally(() => {
          loadingConnections = false
        })
    }

    const emojiFor = label => {
      const own = config()[label]

      if (typeof own === 'string' && own.trim()) {
        return own
      }

      const kind = connectionsByLabel.get(label)?.kind

      if (kind && KIND_DEFAULTS[kind]) {
        return KIND_DEFAULTS[kind]
      }

      if (label === 'This device') {
        return KIND_DEFAULTS.local
      }

      return FALLBACK
    }

    let popover = null

    const closeEditor = () => {
      if (popover) {
        popover.remove()
        popover = null
      }
    }

    const saveEmoji = (label, value) => {
      const next = { ...config() }
      const text = value.trim()

      if (text) {
        next[label] = text
      } else {
        delete next[label]
      }

      ctx.storage?.set?.(STORE_KEY, next)
      closeEditor()
      sync()
    }

    const openEditor = emojiEl => {
      closeEditor()

      const label = emojiEl.dataset.machineLabel || ''
      const rect = emojiEl.getBoundingClientRect()

      popover = document.createElement('div')
      popover.className = 'machine-emoji-pop'
      popover.innerHTML =
        '<div class="mi-title">设备图标 <small></small></div>' +
        '<input class="mi-input" maxlength="8" spellcheck="false" />' +
        '<div class="mi-row">' +
        '<button type="button" class="mi-btn" data-act="reset">默认</button>' +
        '<button type="button" class="mi-btn" data-act="save">保存</button>' +
        '</div>'

      popover.querySelector('small').textContent = label
      document.body.appendChild(popover)

      const width = popover.offsetWidth || 196
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))

      popover.style.left = left + 'px'
      popover.style.top = Math.min(rect.bottom + 6, window.innerHeight - 120) + 'px'

      const input = popover.querySelector('.mi-input')
      input.value = emojiEl.textContent || ''
      input.focus()
      input.select()

      input.addEventListener('keydown', event => {
        if (event.key === 'Enter') {
          event.preventDefault()
          saveEmoji(label, input.value)
        } else if (event.key === 'Escape') {
          event.preventDefault()
          closeEditor()
        }
      })

      popover.querySelector('[data-act="save"]').addEventListener('click', () => saveEmoji(label, input.value))
      popover.querySelector('[data-act="reset"]').addEventListener('click', () => saveEmoji(label, ''))
    }

    function sync() {
      if (disposed) {
        return
      }

      for (const heading of document.querySelectorAll('[data-slot="gateway-heading"]')) {
        const nameEl = heading.querySelector('.portal-machine-name')

        if (!nameEl) {
          continue
        }

        const label = (nameEl.textContent || '').trim()

        if (!label) {
          continue
        }

        let el = heading.querySelector(`[${ATTR}]`)

        if (!el) {
          el = document.createElement('span')
          el.setAttribute(ATTR, '')
          nameEl.before(el)
        }

        const emoji = emojiFor(label)

        if (el.textContent !== emoji) {
          el.textContent = emoji
        }

        el.dataset.machineLabel = label
        el.title = `${label} · 点击设置 emoji`

        if (!connectionsByLabel.has(label) && label !== 'This device') {
          loadConnections()
        }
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

    const onClick = event => {
      const target = event.target instanceof Element ? event.target : null

      if (!target) {
        return
      }

      const emojiEl = target.closest(`[${ATTR}]`)

      if (emojiEl) {
        // Do not let the click reach the row button (it would fold the machine).
        event.preventDefault()
        event.stopPropagation()
        openEditor(emojiEl)

        return
      }

      if (popover && !target.closest('.machine-emoji-pop')) {
        closeEditor()
      }
    }

    document.addEventListener('click', onClick, true)

    const observer = new MutationObserver(() => schedule())

    observer.observe(document.body, { childList: true, subtree: true })

    ctx.onDispose(() => {
      disposed = true

      if (cancelTimer) {
        cancelTimer()
        cancelTimer = null
      }

      closeEditor()
      observer.disconnect()
      document.removeEventListener('click', onClick, true)
      style.remove()

      for (const el of document.querySelectorAll(`[${ATTR}]`)) {
        el.remove()
      }
    })

    loadConnections()
    schedule(0)
  }
}
