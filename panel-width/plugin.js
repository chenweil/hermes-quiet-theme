// panel-width — the right-hand side panel (Overview / Browser tabs):
//   - default: the narrowest allowed width (280px = the Overview tab's 17.5rem floor);
//   - while a Browser tab (preview-tile:url:*) exists in the layout tree: 820px;
//   - the moment the Browser tab closes (panel back to the Overview only) → narrow again.
//
// How: the redesign's tool panel declares its width as
//   width: var(--developer-tool-panel-width, var(--portal-tool-panel-width))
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

const browserTabOpen = () => {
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

  let found = false

  const walk = node => {
    if (found || !node || typeof node !== 'object') {
      return
    }

    if (Array.isArray(node.panes)) {
      for (const pane of node.panes) {
        if (typeof pane === 'string' && pane.startsWith('preview-tile:url:')) {
          found = true
          return
        }
      }
    }

    if (Array.isArray(node.children)) {
      for (const child of node.children) {
        walk(child)

        if (found) {
          return
        }
      }
    }
  }

  walk(tree)

  return found
}

const STYLE_ID = 'panel-width-style'
const STYLE_TEXT = `
[style*="--developer-tool-panel-width"] {
  transition: flex-basis 280ms cubic-bezier(0.22, 0.61, 0.36, 1);
}
@media (prefers-reduced-motion: reduce) {
  [style*="--developer-tool-panel-width"] { transition: none; }
}
`

export default {
  id: 'panel-width',
  name: 'Panel width: narrow side panel, widen while the Browser is open',

  register(ctx) {
    let mode = null
    let disposed = false

    const apply = () => {
      if (disposed) {
        return
      }

      const wide = browserTabOpen()
      const next = wide ? 'wide' : 'narrow'

      if (next === mode) {
        return
      }

      mode = next
      const px = wide ? WIDE_PX : NARROW_PX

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

    const style = document.createElement('style')
    style.id = STYLE_ID
    style.textContent = STYLE_TEXT
    document.head.appendChild(style)

    apply()

    const timer = setInterval(apply, POLL_MS)

    ctx.onDispose(() => {
      disposed = true
      clearInterval(timer)
      try { document.getElementById(STYLE_ID)?.remove() } catch {}

      try {
        document.documentElement.style.removeProperty(WIDTH_VAR)
      } catch {
        // style is optional
      }
    })
  }
}
