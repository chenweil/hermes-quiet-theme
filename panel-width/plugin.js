// panel-width — the right-hand side panel's width (Overview / Browser / file preview / ...):
//   - default: the narrowest allowed width (280px = the Overview pane's 17.5rem floor);
//   - while any preview tile sits in the layout tree — the Browser (preview-tile:url:*),
//     a file preview incl. markdown (preview-tile:file:*), an artifact preview
//     (preview-tile:artifact:*) — or the terminal / review tool is the panel's fronted tab: 820px;
//   - the moment they close (panel back to the Overview only) → narrow again.
//   - the change is animated: the track's flex-basis transitions over 450ms (ease-in-out)
//     while the chat content is width-frozen — otherwise every frame reflows the chat
//     (~100ms frames) and the transition looks stepped / janky — then thawed once the
//     transition has ended.
//
// How: the redesign's tool panel declares its width as
//   flex: 0 1 var(--developer-tool-panel-width, var(--portal-tool-panel-width))
// (DEVELOPER_TOOL_PANEL_WIDTH in app/redesign/developer-tool-panel.ts), and the app
// mirrors its persisted atom hermes.desktop.developerToolPanelWidth onto that CSS var
// on document.documentElement. We write both: the CSS var (immediate) and the storage
// key (survives reload / the app's persistentAtom seeds from it).
const LAYOUT_PREFIX = 'hermes.desktop.layoutTree.v2'
const MODE_KEY = 'hermes.desktop.interfaceMode.v1'
const WIDTH_KEY = 'hermes.desktop.developerToolPanelWidth'
const WIDTH_VAR = '--developer-tool-panel-width'
const NARROW_PX = 280 // 17.5rem — the Overview pane's minWidth in the redesign
const WIDE_PX = 820
const POLL_MS = 500
const ANIM_MS = 450
const OVERVIEW_PANE = 'portal-overview'
// Terminal and Review need the room; the file tree (files) is fine narrow. Unlike the
// preview tiles these sit in the panel group even while hidden in simple mode, so they
// only count while they are the group's active (fronted) tab.
const WIDE_TOOL_PANES = new Set(['terminal', 'review'])

const read = key => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

const layoutKey = () => {
  const shell = document.documentElement.getAttribute('data-shell') === 'portal' ? 'portal' : 'classic'
  const simple = read(MODE_KEY) === 'simple'

  return LAYOUT_PREFIX + (shell === 'portal' ? (simple ? '.portal.simple' : '.portal') : simple ? '.simple' : '')
}

// Does the side panel need the wide width right now?
const needsWide = () => {
  const raw = read(layoutKey())

  if (!raw) {
    return false
  }

  let tree

  try {
    tree = JSON.parse(raw)
  } catch {
    return false
  }

  let preview = false
  let panelActive = null

  const walk = node => {
    if (!node || typeof node !== 'object') {
      return
    }

    if (Array.isArray(node.panes)) {
      for (const pane of node.panes) {
        if (typeof pane !== 'string') {
          continue
        }

        if (pane.startsWith('preview-tile:')) {
          preview = true
        }

        if (pane === OVERVIEW_PANE) {
          panelActive = node.active || node.panes[0] || null
        }
      }
    }

    if (Array.isArray(node.children)) {
      for (const child of node.children) {
        walk(child)
      }
    }
  }

  walk(tree)

  return preview || (typeof panelActive === 'string' && WIDE_TOOL_PANES.has(panelActive))
}

const STYLE_ID = 'panel-width-style'
const STYLE_TEXT = `
[style*="--developer-tool-panel-width"] {
  transition: flex-basis ${ANIM_MS}ms cubic-bezier(0.65, 0, 0.35, 1);
}
@media (prefers-reduced-motion: reduce) {
  [style*="--developer-tool-panel-width"] { transition: none; }
}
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
  id: 'panel-width',
  name: 'Panel width: narrow side panel, widen while a preview or tool needs the room',

  register(ctx) {
    checkHermesCompat('panel-width')

    let mode = null
    let disposed = false
    let frozen = null
    let freezeTimer = null

    // The workspace track = the flex:1 sibling of the side groups; its group is the chat.
    const workspaceParts = () => {
      const wsTrack = [...document.querySelectorAll('[data-tree-group]')]
        .map(e => e.parentElement)
        .find(p => p && (p.getAttribute('style') || '').includes('flex: 1 1 0px'))
      const wsGroup = wsTrack ? wsTrack.firstElementChild : null

      return wsTrack && wsGroup ? { wsTrack, wsGroup } : null
    }

    const thaw = () => {
      clearTimeout(freezeTimer)
      freezeTimer = null

      if (!frozen) {
        return
      }

      const { wsTrack, wsGroup } = frozen
      frozen = null

      try {
        wsGroup.style.width = ''
        wsGroup.style.minWidth = ''
        wsGroup.style.maxWidth = ''
        wsTrack.style.overflow = ''
      } catch {
        // the node may have been replaced meanwhile
      }
    }

    // Freeze the chat at its current width for the duration of the transition, so its
    // text does not reflow on every animation frame (that reflow is what makes the
    // width transition look stepped / janky). Thawed once the transition has ended.
    const freezeChat = () => {
      thaw()

      const parts = workspaceParts()

      if (!parts) {
        return
      }

      const width = Math.round(parts.wsGroup.getBoundingClientRect().width)

      if (!(width > 0)) {
        return
      }

      try {
        parts.wsTrack.style.overflow = 'hidden'
        parts.wsGroup.style.width = `${width}px`
        parts.wsGroup.style.minWidth = `${width}px`
        parts.wsGroup.style.maxWidth = `${width}px`
        frozen = parts
        freezeTimer = setTimeout(thaw, ANIM_MS + 80)
      } catch {
        // the node may have been replaced meanwhile
      }
    }

    const applyWidth = px => {
      try {
        document.documentElement.style.setProperty(WIDTH_VAR, `${px}px`)
      } catch {
        // style is optional
      }

      try {
        localStorage.setItem(WIDTH_KEY, JSON.stringify(px))
      } catch {
        // storage is optional
      }
    }

    const go = wide => {
      mode = wide ? 'wide' : 'narrow'
      freezeChat()
      applyWidth(wide ? WIDE_PX : NARROW_PX)
    }

    const apply = () => {
      if (disposed) {
        return
      }

      const wide = needsWide()
      const next = wide ? 'wide' : 'narrow'

      if (next === mode) {
        return
      }

      go(wide)
    }

    const style = document.createElement('style')
    style.id = STYLE_ID
    style.textContent = STYLE_TEXT
    document.head.appendChild(style)

    apply()

    const timer = setInterval(apply, POLL_MS)

    ctx.onDispose(() => {
      disposed = true
      clearInterval(timer)
      thaw()
      try { document.getElementById(STYLE_ID)?.remove() } catch {}

      try {
        document.documentElement.style.removeProperty(WIDTH_VAR)
      } catch {
        // style is optional
      }
    })
  }
}
