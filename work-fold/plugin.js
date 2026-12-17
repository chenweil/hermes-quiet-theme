// work-fold — a running turn shows ONE "Working" line; its thinking and tool
// rows fold behind it (click the line to see them).
//
// Contract used (app DOM, from the desktop source at this commit):
//   [data-slot="aui_response-group"]       one response block
//   [data-message-streaming="true"]        sits on the StreamingMarker inside a message that is still running
//   [data-slot="aui_response-loading"]     the "waiting for the first token" row (placeholder message)
//   [data-slot="aui_turn-activity"]        the live activity ticker (current command / wait)
//   [data-slot="aui_thinking-disclosure"]  a thinking row (one per reasoning block)
//   [data-slot="tool-block"]               a tool row / tool run group
//
// While a response group is live (a message still running, or one of the wait
// rows above — that covers the wait before the first token, when there are no
// process rows yet) the plugin puts data-work-fold="collapsed|open" on the
// group and prepends its own summary line (data-slot="work-fold-summary").
// CSS hides the rows unless open; a live group with no rows yet shows just the
// "Working" line instead of the app's "waiting for …" row.
// Once the turn settles, the marker goes away, the attribute + summary are
// removed, and the app's own "Worked for …" fold takes over.
// Cards the user must act on (approvals, clarify, image, …) use their own
// data-slots and are NOT hidden.
const ROOT_ATTR = 'data-work-fold'
const SUMMARY_SLOT = 'work-fold-summary'
const STYLE_ID = 'work-fold-style'

const SUMMARY_HTML =
  '<button type="button" class="wf-toggle" aria-expanded="false">' +
  '<span class="wf-label">Working</span>' +
  '<svg class="wf-caret" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" ' +
  'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 4l4 4-4 4"/></svg>' +
  '</button>'

const CSS = `
[${ROOT_ATTR}="collapsed"] [data-slot="aui_thinking-disclosure"],
[${ROOT_ATTR}="collapsed"] [data-slot="tool-block"],
[${ROOT_ATTR}="collapsed"] [data-slot="aui_response-loading"],
[${ROOT_ATTR}="collapsed"] [data-slot="aui_turn-activity"] { display: none !important; }

[data-slot="${SUMMARY_SLOT}"] { display: flex; min-width: 0; }
[data-slot="${SUMMARY_SLOT}"] .wf-toggle {
  display: flex; align-items: center; gap: 4px;
  margin: 0; padding: 0; border: 0; background: none;
  font-family: inherit; cursor: pointer;
  font-size: var(--conversation-tool-font-size);
  line-height: var(--conversation-line-height, 1.4);
  color: var(--conversation-scaffold-text, var(--ui-text-tertiary));
  transition: color .15s;
}
[data-slot="${SUMMARY_SLOT}"] .wf-toggle:hover { color: var(--foreground); }
[data-slot="${SUMMARY_SLOT}"] .wf-caret { width: 12px; height: 12px; flex: none; opacity: .55; transition: transform .15s ease; }
[${ROOT_ATTR}="open"] [data-slot="${SUMMARY_SLOT}"] .wf-caret { transform: rotate(90deg); }
`

export default {
  id: 'work-fold',
  name: 'Fold running work into one line',

  register(ctx) {
    let disposed = false
    let cancelTimer = null
    let lastDiag = ''

    // Response groups the user opened by clicking the summary line.
    const expanded = new WeakSet()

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

    const style = document.createElement('style')
    style.id = STYLE_ID
    style.textContent = CSS
    document.head.appendChild(style)

    const buildSummary = () => {
      const el = document.createElement('div')
      el.setAttribute('data-slot', SUMMARY_SLOT)
      el.setAttribute('data-conversation-scaffold', '')
      el.innerHTML = SUMMARY_HTML

      return el
    }

    const summaryOf = group => group.querySelector(`:scope > [data-slot="${SUMMARY_SLOT}"]`)

    function sync() {
      if (disposed) {
        return
      }

      const groups = Array.from(document.querySelectorAll('[data-slot="aui_response-group"]'))
      let live = 0
      let collapsed = 0
      let openCount = 0

      for (const group of groups) {
        // A live group: a message still streaming, or a wait row (the app's own
        // "waiting for …" placeholder / activity ticker) before any row exists.
        const running = Boolean(
          group.querySelector(
            '[data-message-streaming="true"], [data-slot="aui_response-loading"], [data-slot="aui_turn-activity"][data-state="active"]'
          )
        )
        const wanted = running
        const summary = summaryOf(group)

        if (!wanted) {
          if (group.hasAttribute(ROOT_ATTR)) {
            group.removeAttribute(ROOT_ATTR)
          }

          if (summary) {
            summary.remove()
          }

          if (!running) {
            expanded.delete(group)
          }

          continue
        }

        live += 1

        const open = expanded.has(group)
        const state = open ? 'open' : 'collapsed'

        if (group.getAttribute(ROOT_ATTR) !== state) {
          group.setAttribute(ROOT_ATTR, state)
        }

        if (open) {
          openCount += 1
        } else {
          collapsed += 1
        }

        if (!summary) {
          group.prepend(buildSummary())
        }

        const button = (summary || summaryOf(group))?.querySelector('.wf-toggle')

        if (button && button.getAttribute('aria-expanded') !== String(open)) {
          button.setAttribute('aria-expanded', String(open))
        }
      }

      diag({ t: Date.now(), groups: groups.length, live, collapsed, open: openCount })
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

    // One delegated listener: the summary node is ours and may be re-created
    // whenever React re-renders the group.
    const onClick = event => {
      const target = event.target instanceof Element ? event.target : null
      const button = target?.closest(`[data-slot="${SUMMARY_SLOT}"] .wf-toggle`)

      if (!button) {
        return
      }

      const group = button.closest('[data-slot="aui_response-group"]')

      if (!group) {
        return
      }

      event.preventDefault()
      event.stopPropagation()

      if (expanded.has(group)) {
        expanded.delete(group)
      } else {
        expanded.add(group)
      }

      sync()
    }

    document.addEventListener('click', onClick, true)

    const observer = new MutationObserver(() => schedule())

    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['data-message-streaming', 'data-state'],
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

      for (const group of document.querySelectorAll(`[${ROOT_ATTR}]`)) {
        group.removeAttribute(ROOT_ATTR)
      }

      for (const summary of document.querySelectorAll(`[data-slot="${SUMMARY_SLOT}"]`)) {
        summary.remove()
      }
    })

    schedule(0)
  }
}
