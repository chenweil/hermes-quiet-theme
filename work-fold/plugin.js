// work-fold — a turn's thinking and tool rows fold into ONE "Working" line.
// While the turn runs it is a fold of our own; after it settles the same line
// proxies the app's own "Worked for …" fold (hidden) so the look stays the
// same: one "Working" line, click to see the original process rows.
//
// Contract used (app DOM, from the desktop source at this commit):
//   [data-slot="aui_response-group"]        one response block
//   [data-message-streaming="true"]         sits on the StreamingMarker inside a message that is still running
//   [data-slot="aui_response-loading"]      the "waiting for the first token" row (placeholder message)
//   [data-slot="aui_turn-activity"]         the live activity ticker (current command / wait)
//   [data-slot="aui_thinking-disclosure"]   a thinking row (one per reasoning block)
//   [data-slot="tool-block"]                a tool row / tool run group
//   [data-slot="aui_turn-work-summary"]     the app's own summary line of a finished turn ("Worked for …"),
//                                           holding a button[aria-expanded] (data-slot="disclosure-row-toggle")
//
// LIVE group: data-work-fold="collapsed|open" + a prepended summary line
// (data-slot="work-fold-summary"); CSS hides the process rows unless open.
// SETTLED group (has the app's TurnWorkSummary): the app summary is hidden by
// CSS, our summary line stands in its place, and clicking it calls .click() on
// the app's own toggle so the app's fold state stays the single source of
// truth (aria-expanded on the app button drives our open/collapsed state).
// Cards the user must act on (approvals, clarify, image, …) use their own
// data-slots and are NOT hidden.
//
// Alerts on the folded line (data-wf-alert="fail" | "stall" on the summary):
//   fail  — a tool row inside the fold failed ([class*="text-destructive"] on a
//           leaf [data-slot="tool-block"] — the app's error glyph / title tint),
//           or the turn carries an error card ([data-slot="aui_error-card"]).
//           Text: "· N failed" (or "· failed" for a card without a failed row).
//   stall — the turn is still running but its own live rows say the wait is
//           long: [data-prolonged="true"] (the app's 45s "taking longer than
//           usual" mark; on aui_turn-activity / aui_response-loading) or an
//           [data-slot="activity-timer"] ≥ 45s (a pending tool call's own
//           timer). Text: "· stalled 1:23".
const ROOT_ATTR = 'data-work-fold'
const SUMMARY_SLOT = 'work-fold-summary'
const STYLE_ID = 'work-fold-style'
const APP_SUMMARY = '[data-slot="aui_turn-work-summary"]'
const PROCESS_ROWS = '[data-slot="aui_thinking-disclosure"], [data-slot="tool-block"]'
const STALL_S = 45

const SUMMARY_HTML =
  '<button type="button" class="wf-toggle" aria-expanded="false">' +
  '<span class="wf-label">Working</span>' +
  '<span class="wf-flag"></span>' +
  '<svg class="wf-caret" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" ' +
  'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 4l4 4-4 4"/></svg>' +
  '</button>'

const CSS = `
[${ROOT_ATTR}="collapsed"] [data-slot="aui_thinking-disclosure"],
[${ROOT_ATTR}="collapsed"] [data-slot="tool-block"],
[${ROOT_ATTR}="collapsed"] [data-slot="aui_response-loading"],
[${ROOT_ATTR}="collapsed"] [data-slot="aui_turn-activity"] { display: none !important; }

[${ROOT_ATTR}] > ${APP_SUMMARY} { display: none !important; }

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
[data-slot="${SUMMARY_SLOT}"] .wf-flag { display: none; white-space: nowrap; font-variant-numeric: tabular-nums; }
[data-slot="${SUMMARY_SLOT}"][data-wf-alert="fail"] .wf-flag,
[data-slot="${SUMMARY_SLOT}"][data-wf-alert="stall"] .wf-flag { display: inline; }
[data-slot="${SUMMARY_SLOT}"][data-wf-alert="fail"] .wf-toggle,
[data-slot="${SUMMARY_SLOT}"][data-wf-alert="fail"] .wf-toggle:hover { color: var(--dt-destructive); }
[data-slot="${SUMMARY_SLOT}"][data-wf-alert="stall"] .wf-toggle,
[data-slot="${SUMMARY_SLOT}"][data-wf-alert="stall"] .wf-toggle:hover { color: var(--ui-status-warning); }
[data-slot="${SUMMARY_SLOT}"] .wf-caret { width: 12px; height: 12px; flex: none; opacity: .55; transition: transform .15s ease; }
[${ROOT_ATTR}="open"] [data-slot="${SUMMARY_SLOT}"] .wf-caret { transform: rotate(90deg); }
`

// Timer text from the app's ActivityTimerText: "42s" or "1:05".
const parseTimer = text => {
  const t = (text || '').trim()
  const clock = /^(\d+):(\d{2})$/.exec(t)

  if (clock) {
    return Number(clock[1]) * 60 + Number(clock[2])
  }

  const secs = /^(\d+)s$/.exec(t)

  return secs ? Number(secs[1]) : null
}

// What (if anything) the folded line should warn about.
const alertFor = (group, running) => {
  let failed = 0

  for (const block of group.querySelectorAll('[data-slot="tool-block"]')) {
    // A tool-run group contains its rows; count only the leaf rows.
    if (block.querySelector('[data-slot="tool-block"]')) {
      continue
    }

    if (block.querySelector('[class*="text-destructive"]')) {
      failed += 1
    }
  }

  if (failed > 0) {
    return { kind: 'fail', text: `· ${failed} failed` }
  }

  if (group.querySelector('[data-slot="aui_error-card"]')) {
    return { kind: 'fail', text: '· failed' }
  }

  if (running) {
    let max = null
    let maxText = ''

    for (const timer of group.querySelectorAll('[data-slot="activity-timer"]')) {
      const text = (timer.textContent || '').trim()
      const seconds = parseTimer(text)

      if (seconds !== null && (max === null || seconds > max)) {
        max = seconds
        maxText = text
      }
    }

    if (group.querySelector('[data-prolonged="true"]') || (max !== null && max >= STALL_S)) {
      return { kind: 'stall', text: maxText ? `· stalled ${maxText}` : '· stalled' }
    }
  }

  return null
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
  id: 'work-fold',
  name: 'Fold a turn\'s work into one line',

  register(ctx) {
    checkHermesCompat('work-fold')

    let disposed = false
    let cancelTimer = null
    let lastDiag = ''

    // Live response groups the user opened by clicking the summary line.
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
    const appSummaryOf = group => group.querySelector(`:scope > ${APP_SUMMARY}`)
    const appToggleOf = appSummary => appSummary?.querySelector('button[aria-expanded]')

    function sync() {
      if (disposed) {
        return
      }

      const groups = Array.from(document.querySelectorAll('[data-slot="aui_response-group"]'))
      let live = 0
      let settled = 0
      let own = 0
      let collapsed = 0
      let openCount = 0

      // Quiet mode off (quiet-toggle): give the app's native transcript back.
      if (document.documentElement.hasAttribute('data-quiet-off')) {
        for (const group of groups) {
          if (group.hasAttribute(ROOT_ATTR)) {
            group.removeAttribute(ROOT_ATTR)
          }

          const summary = summaryOf(group)

          if (summary) {
            summary.remove()
          }
        }

        return
      }

      for (const group of groups) {
        // A live group: a message still streaming, or a wait row (the app's own
        // "waiting for …" placeholder / activity ticker) before any row exists.
        const running = Boolean(
          group.querySelector(
            '[data-message-streaming="true"], [data-slot="aui_response-loading"], [data-slot="aui_turn-activity"][data-state="active"]'
          )
        )
        const appSummary = running ? null : appSummaryOf(group)
        const summary = summaryOf(group)
        // A settled turn the app did not fold (no tools → no TurnWorkSummary) but
        // which still shows process rows (a thinking row): fold it ourselves.
        const ownFold = !running && !appSummary && group.querySelector(PROCESS_ROWS) !== null

        if (!running && !appSummary && !ownFold) {
          if (group.hasAttribute(ROOT_ATTR)) {
            group.removeAttribute(ROOT_ATTR)
          }

          if (summary) {
            summary.remove()
          }

          expanded.delete(group)

          continue
        }

        let open

        if (running) {
          live += 1
          open = expanded.has(group)
        } else if (appSummary) {
          settled += 1
          expanded.delete(group)
          open = appToggleOf(appSummary)?.getAttribute('aria-expanded') === 'true'
        } else {
          own += 1
          open = expanded.has(group)
        }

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

        const line = summary || summaryOf(group)
        const button = line?.querySelector('.wf-toggle')

        if (button && button.getAttribute('aria-expanded') !== String(open)) {
          button.setAttribute('aria-expanded', String(open))
        }

        // Failure / stall marks on the folded line.
        if (line) {
          const alert = alertFor(group, running)
          const kind = alert ? alert.kind : ''

          if ((line.getAttribute('data-wf-alert') || '') !== kind) {
            if (kind) {
              line.setAttribute('data-wf-alert', kind)
            } else {
              line.removeAttribute('data-wf-alert')
            }
          }

          const flag = line.querySelector('.wf-flag')
          const text = alert ? alert.text : ''

          if (flag && flag.textContent !== text) {
            flag.textContent = text
          }
        }
      }

      diag({ t: Date.now(), groups: groups.length, live, settled, own, collapsed, open: openCount })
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

      const appToggle = appToggleOf(appSummaryOf(group))

      if (appToggle) {
        // Settled turn: the app owns the fold state — toggle through its button.
        appToggle.click()

        return
      }

      if (expanded.has(group)) {
        expanded.delete(group)
      } else {
        expanded.add(group)
      }

      sync()
    }

    document.addEventListener('click', onClick, true)

    // quiet-toggle flipped the global quiet mode: resync now.
    ctx.addEventListener(window, 'hermes-quiet-change', () => schedule(0))

    const observer = new MutationObserver(() => schedule())

    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['data-message-streaming', 'data-state', 'aria-expanded', 'data-prolonged'],
      childList: true,
      subtree: true
    })

    // The stall/timer marks change with time, not only with mutations: re-check
    // once a second so the folded line turns stale on its own.
    const tick = setInterval(() => schedule(0), 1000)

    ctx.onDispose(() => {
      disposed = true

      if (cancelTimer) {
        cancelTimer()
        cancelTimer = null
      }

      clearInterval(tick)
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
