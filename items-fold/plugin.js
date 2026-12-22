// items-fold — keep the Overview "项目 / Items" section compact:
//   - the list shows 10 rows by default; the "显示全部 N" row expands it, the
//     expanded card scrolls — a category chip (全部 included) only switches the
//     filter and goes back to the folded default;
//   - category chips show at most 4 kinds; more sit behind a "…" chip.
//
// Contract used (app DOM, from the desktop source at this commit):
//   section.portal-overview-section[data-section="items"]
//     > h3.portal-overview-section-label
//     > .portal-overview-item-filters > button.portal-overview-filter-chip   (first = 全部, no <span>; kinds carry a <span> count)
//     > .portal-overview-card > button.portal-overview-row
const ROOT_ATTR = 'data-items-fold' // 'collapsed' | 'expanded'
const CHIPS_ATTR = 'data-items-fold-chips' // 'collapsed' | 'open'
const EXTRA_ATTR = 'data-items-fold-extra'
const SHOW_ALL_CLASS = 'items-fold-show-all'
const MORE_CLASS = 'items-fold-more'
const STYLE_ID = 'items-fold-style'
const MAX_ROWS = 10
const MAX_CHIPS = 4

const CSS = `
[${ROOT_ATTR}="collapsed"] > .portal-overview-card > .portal-overview-row:nth-child(n+${MAX_ROWS + 1}) { display: none !important; }
[${ROOT_ATTR}="expanded"] > .portal-overview-card { max-height: 55vh; overflow-y: auto !important; overscroll-behavior: contain; }

[${CHIPS_ATTR}="collapsed"] .portal-overview-item-filters > .portal-overview-filter-chip[${EXTRA_ATTR}] { display: none !important; }

.${SHOW_ALL_CLASS} { justify-content: center; color: var(--portal-text-secondary) !important; font-weight: var(--portal-weight-medium); }
.${SHOW_ALL_CLASS}:hover { color: var(--portal-text-primary) !important; }
.${MORE_CLASS} { min-width: 1.75rem; justify-content: center; }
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
  id: 'items-fold',
  name: 'Fold the Overview items list',

  register(ctx) {
    checkHermesCompat('items-fold')

    let disposed = false
    let cancelTimer = null

    // Per-section UI state (the app owns the filter; we only own compact/expanded).
    const expanded = new WeakSet()
    const chipsOpen = new WeakSet()
    const sigOf = new WeakMap()

    const style = document.createElement('style')
    style.id = STYLE_ID
    style.textContent = CSS
    document.head.appendChild(style)

    const sectionOf = el => el.closest('section.portal-overview-section[data-section="items"]')

    function sync() {
      if (disposed) {
        return
      }

      // Quiet mode off (quiet-toggle): take our folds off the Overview list.
      if (document.documentElement.hasAttribute('data-quiet-off')) {
        for (const section of document.querySelectorAll('section.portal-overview-section[data-section="items"]')) {
          section.removeAttribute(ROOT_ATTR)
          section.removeAttribute(CHIPS_ATTR)

          for (const el of section.querySelectorAll('.' + SHOW_ALL_CLASS)) {
            el.remove()
          }

          for (const el of section.querySelectorAll('.' + MORE_CLASS)) {
            el.remove()
          }

          for (const el of section.querySelectorAll(`[${EXTRA_ATTR}]`)) {
            el.removeAttribute(EXTRA_ATTR)
          }
        }

        return
      }

      let sections = 0
      let collapsedCount = 0
      let expandedCount = 0

      for (const section of document.querySelectorAll('section.portal-overview-section[data-section="items"]')) {
        sections += 1

        const card = section.querySelector(':scope > .portal-overview-card')

        if (!card) {
          continue
        }

        const rows = card.querySelectorAll(':scope > .portal-overview-row')
        const rowCount = rows.length
        // Another chat / another filter → a different row set → drop the expansion.
        const signature = rowCount + '|' + (rows[0]?.textContent || '') + '|' + (rows[rowCount - 1]?.textContent || '')
        const previous = sigOf.get(section)

        if (previous !== undefined && previous !== signature) {
          expanded.delete(section)
        }

        sigOf.set(section, signature)

        const isExpanded = rowCount > MAX_ROWS && expanded.has(section)
        const state = isExpanded ? 'expanded' : 'collapsed'

        if (section.getAttribute(ROOT_ATTR) !== state) {
          section.setAttribute(ROOT_ATTR, state)
        }

        if (isExpanded) {
          expandedCount += 1
        } else {
          collapsedCount += 1
        }

        // "显示全部 N" / "收起" row after the card.
        let showAll = section.querySelector(':scope > .' + SHOW_ALL_CLASS)

        if (rowCount > MAX_ROWS) {
          if (!showAll) {
            showAll = document.createElement('button')
            showAll.type = 'button'
            showAll.className = 'portal-overview-row ' + SHOW_ALL_CLASS
            card.after(showAll)
          }

          const label = isExpanded ? '收起' : `显示全部 ${rowCount}`

          if (showAll.textContent !== label) {
            showAll.textContent = label
          }

          showAll.setAttribute('aria-expanded', String(isExpanded))
        } else if (showAll) {
          showAll.remove()
        }

        // Category chips: at most MAX_CHIPS kinds, the rest behind "…".
        const filters = section.querySelector(':scope > .portal-overview-item-filters')

        if (!filters) {
          continue
        }

        const chips = [...filters.querySelectorAll(':scope > .portal-overview-filter-chip')].filter(
          chip => !chip.classList.contains(MORE_CLASS)
        )
        const kinds = chips.filter(chip => chip.querySelector('span'))
        const extras = kinds.slice(MAX_CHIPS)

        for (const chip of kinds) {
          const extra = extras.includes(chip)

          if (extra) {
            chip.setAttribute(EXTRA_ATTR, '')
          } else if (chip.hasAttribute(EXTRA_ATTR)) {
            chip.removeAttribute(EXTRA_ATTR)
          }
        }

        let more = filters.querySelector(':scope > .' + MORE_CLASS)
        const open = chipsOpen.has(section)

        if (extras.length > 0) {
          if (!more) {
            more = document.createElement('button')
            more.type = 'button'
            more.className = 'portal-overview-filter-chip ' + MORE_CLASS
            filters.appendChild(more)
          }

          const label = open ? '收起' : '…'

          if (more.textContent !== label) {
            more.textContent = label
          }

          more.setAttribute('aria-expanded', String(open))

          if (section.getAttribute(CHIPS_ATTR) !== (open ? 'open' : 'collapsed')) {
            section.setAttribute(CHIPS_ATTR, open ? 'open' : 'collapsed')
          }
        } else {
          if (more) {
            more.remove()
          }

          if (section.hasAttribute(CHIPS_ATTR)) {
            section.removeAttribute(CHIPS_ATTR)
          }
        }
      }

      diag({ t: Date.now(), sections, collapsed: collapsedCount, expanded: expandedCount })
    }

    let lastDiag = ''

    const diag = value => {
      try {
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

    const onClick = event => {
      const target = event.target instanceof Element ? event.target : null

      if (!target) {
        return
      }

      const section = sectionOf(target)

      if (!section) {
        return
      }

      if (target.closest('.' + SHOW_ALL_CLASS)) {
        event.preventDefault()
        event.stopPropagation()

        if (expanded.has(section)) {
          expanded.delete(section)
        } else {
          expanded.add(section)
        }

        sync()

        return
      }

      if (target.closest('.' + MORE_CLASS)) {
        event.preventDefault()
        event.stopPropagation()

        if (chipsOpen.has(section)) {
          chipsOpen.delete(section)
        } else {
          chipsOpen.add(section)
        }

        sync()

        return
      }

      const chip = target.closest('.portal-overview-filter-chip')

      if (chip) {
        // The app owns the filter; any filter switch goes back to the folded default
        // (the "显示全部 N" row — not a chip — is what expands the list).
        expanded.delete(section)
        schedule()
      }
    }

    document.addEventListener('click', onClick, true)

    // quiet-toggle flipped the global quiet mode: resync now.
    ctx.addEventListener(window, 'hermes-quiet-change', () => schedule(0))

    const observer = new MutationObserver(() => schedule())

    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['aria-pressed'],
      childList: true,
      subtree: true
    })

    ctx.onDispose(() => {
      disposed = true

      if (cancelTimer) {
        cancelTimer()
        cancelTimer = null
      }

      observer.disconnect()
      document.removeEventListener('click', onClick, true)
      style.remove()

      for (const section of document.querySelectorAll(`section[data-section="items"]`)) {
        section.removeAttribute(ROOT_ATTR)
        section.removeAttribute(CHIPS_ATTR)
      }

      for (const el of document.querySelectorAll('.' + SHOW_ALL_CLASS)) {
        el.remove()
      }

      for (const el of document.querySelectorAll('.' + MORE_CLASS)) {
        el.remove()
      }

      for (const el of document.querySelectorAll(`[${EXTRA_ATTR}]`)) {
        el.removeAttribute(EXTRA_ATTR)
      }
    })

    schedule(0)
  }
}
