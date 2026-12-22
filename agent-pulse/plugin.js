// agent-pulse — per-agent badge on the sidebar agent card:
//   - a count pill on the avatar: how many conversations are open (unclosed tabs)
//     for that agent;
//   - a status light on the avatar: green = working, yellow = waiting on you,
//     red = an error came back, grey = nothing going on.
//
// Agent identity = `${connectionId}::${profile}` (the card's agent prop). Two
// connections can both run a "default" profile (local "Mac" + tx-vm's own
// agent) — keying by profile alone merged their counts and their rail avatars.
//
// Data doors used (all best-effort — a door that fails just leaves its signal off):
//   host.request('session.active_list')   -> live runtimes { id, session_key (stored id), status }
//   host.onEvent('error' | 'message.start')-> error memory per session
//   localStorage layout tree + session tiles -> which conversations are open tabs
//   host.state.focusedStoredSessionId / focusedSessionProfile -> the chat in front
//
// DOM contract (portal sidebar, verified against the desktop source):
//   [data-slot="agent-group"] > ... [data-slot="agent-heading"] > button.portal-agent-chat
//     (the agent prop — { profile, connectionId, label } — is read from the React fiber
//      of that button; a label match via host.profiles.list() is the fallback).
import { host } from '@hermes/plugin-sdk'

const ATTR = 'data-agent-pulse' // on our overlay span: light state
const STYLE_ID = 'agent-pulse-style'
const POLL_MS = 2500
const ERROR_TTL_MS = 5 * 60 * 1000
const RECENT_TTL_MS = 12 * 60 * 60 * 1000

// Storage keys owned by the app (layout tree scope + the session tiles record).
const LAYOUT_PREFIX = 'hermes.desktop.layoutTree.v2'
const MODE_KEY = 'hermes.desktop.interfaceMode.v1'
const TILES_KEY = 'hermes.desktop.sessionTiles.v2'
const BOT_BUCKET = '__bots_workspace__'

const CSS = `
[data-slot='agent-heading'] .portal-agent-chat { position: relative; }
.agent-pulse { position: absolute; left: 0; top: 50%; width: var(--portal-sidebar-agent-avatar, 2rem); height: var(--portal-sidebar-agent-avatar, 2rem); transform: translateY(-50%); pointer-events: none; }
.agent-pulse-light { position: absolute; right: -3px; bottom: -3px; width: 0.5rem; height: 0.5rem; border-radius: 999px; background: var(--portal-sidebar-dot-ink, #9ca3af); box-shadow: 0 0 0 2px var(--portal-sidebar-card, var(--ui-bg-primary, #fff)); transition: background 120ms linear; }
.agent-pulse[data-agent-pulse='green'] .agent-pulse-light { background: var(--portal-sidebar-green, #22c55e); }
.agent-pulse[data-agent-pulse='yellow'] .agent-pulse-light { background: var(--portal-sidebar-amber, #f59e0b); }
.agent-pulse[data-agent-pulse='red'] .agent-pulse-light { background: var(--portal-raw-danger-soft, #ef4444); }
.agent-pulse-count { position: absolute; top: -0.3rem; right: -0.45rem; display: none; align-items: center; justify-content: center; min-width: 1rem; height: 1rem; padding: 0 0.2rem; border-radius: 999px; background: var(--portal-sidebar-green, #22c55e); color: #fff; font-size: 0.625rem; font-weight: 600; line-height: 1; box-shadow: 0 0 0 2px var(--portal-sidebar-card, var(--ui-bg-primary, #fff)); }
.agent-pulse[data-count]:not([data-count='0']) .agent-pulse-count { display: inline-flex; }
.agent-pulse[data-count]:not([data-count='0']) .agent-pulse-count[data-tone='off'] { background: var(--portal-sidebar-dot-ink, #9ca3af); }
.agent-pulse-rail { display: flex; width: 100%; flex-direction: column; align-items: stretch; flex-shrink: 0; }
.agent-pulse-rail .agent-pulse-rail-divider { margin-inline-end: var(--portal-scrollbar-size, 0px); }
.agent-pulse-rail-list { display: flex; flex-direction: column; align-items: flex-start; gap: 0.375rem; padding: 0.5625rem 0 0.375rem max(0rem, calc(0.5rem - 0.75rem * var(--nav-p, 0))); }
.agent-pulse-rail-btn { position: relative; display: flex; width: 2.5rem; height: 2.5rem; padding: 0; align-items: center; justify-content: center; border: 0; border-radius: 999px; background: transparent; cursor: pointer; }
.agent-pulse-rail-btn:hover { background: var(--portal-nav-fill-hover, transparent); }
.agent-pulse-rail-btn:focus-visible { outline: var(--portal-focus-ring-width, 2px) solid var(--portal-focus-ring-color, var(--ui-accent)); outline-offset: 1px; }
.agent-pulse-rail-btn .portal-agent-orb { width: 1.75rem; height: 1.75rem; }
.agent-pulse-rail-initial { display: flex; width: 1.75rem; height: 1.75rem; align-items: center; justify-content: center; border-radius: 999px; background: var(--portal-nav-fill-hover, var(--ui-bg-tertiary, #e5e7eb)); color: var(--portal-nav-ink, var(--ui-text-secondary)); font-size: 0.75rem; font-weight: 600; }
.agent-pulse-rail-dot { position: absolute; right: 0.3rem; bottom: 0.3rem; width: 0.5rem; height: 0.5rem; border-radius: 999px; background: var(--portal-sidebar-dot-ink, #9ca3af); box-shadow: 0 0 0 2px var(--portal-sidebar-card, var(--ui-bg-primary, #fff)); }
.agent-pulse-rail-btn[data-agent-pulse='green'] .agent-pulse-rail-dot { background: var(--portal-sidebar-green, #22c55e); }
.agent-pulse-rail-btn[data-agent-pulse='yellow'] .agent-pulse-rail-dot { background: var(--portal-sidebar-amber, #f59e0b); }
.agent-pulse-rail-btn[data-agent-pulse='red'] .agent-pulse-rail-dot { background: var(--portal-raw-danger-soft, #ef4444); }
.agent-pulse-rail-btn[data-agent-pulse='off'] .agent-pulse-rail-dot { display: none; }
.agent-pulse-rail-count { position: absolute; top: 0; right: 0; display: inline-flex; align-items: center; justify-content: center; min-width: 1rem; height: 1rem; padding: 0 0.2rem; border-radius: 999px; background: var(--portal-sidebar-green, #22c55e); color: #fff; font-size: 0.625rem; font-weight: 600; line-height: 1; box-shadow: 0 0 0 2px var(--portal-sidebar-card, var(--ui-bg-primary, #fff)); }
.agent-pulse-rail-count[data-tone='off'] { background: var(--portal-sidebar-dot-ink, #9ca3af); }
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
  id: 'agent-pulse',
  name: 'Agent pulse: open-tab count + status light on agent avatars',

  register(ctx) {
    checkHermesCompat('agent-pulse')

    let disposed = false
    let pollTimer = null
    let syncTimer = null
    let active = []
    const errors = new Map() // stored session id -> epoch ms of the last error
    // Recently-active agents: { profile: { t, sid } }. Kept so an agent you were
    // just chatting with stays on the rail after its turn finishes (the app
    // replaces the workspace chat when you switch agents — no tab is left).
    let recent = {}

    try {
      const saved = ctx.storage?.get?.('recent', null)

      if (saved && typeof saved === 'object') {
        recent = saved
      }
    } catch {
      // storage is optional
    }

    let recentPersistedAt = 0

    const store = k => {
      try {
        return localStorage.getItem(k)
      } catch {
        return null
      }
    }

    const parse = raw => {
      try {
        return raw ? JSON.parse(raw) : null
      } catch {
        return null
      }
    }

    // ---- what is open: unclosed session tabs from the layout tree -----------------
    const layoutKey = () => {
      const shell = document.documentElement.getAttribute('data-shell') === 'portal' ? 'portal' : 'classic'
      const simple = store(MODE_KEY) === 'simple'

      return LAYOUT_PREFIX + (shell === 'portal' ? (simple ? '.portal.simple' : '.portal') : simple ? '.simple' : '')
    }

    let hasWorkspacePane = false

    const openTabs = () => {
      hasWorkspacePane = false
      const tree = parse(store(layoutKey()))

      if (!tree) {
        return []
      }

      const found = []

      const walk = node => {
        if (!node || typeof node !== 'object') {
          return
        }

        if (node.type === 'group' && Array.isArray(node.panes)) {
          for (const pane of node.panes) {
            if (pane === 'workspace') {
              hasWorkspacePane = true
            } else if (typeof pane === 'string' && pane.startsWith('session-tile:')) {
              const id = pane.slice('session-tile:'.length)

              if (id && !found.includes(id)) {
                found.push(id)
              }
            }
          }
        }

        if (Array.isArray(node.children)) {
          node.children.forEach(walk)
        }
      }

      walk(tree)

      return found
    }

    // ---- who owns a tab: the tiles record (ownerRoute / bucket), connection-scoped ----
    // Identity = `${connectionId}::${profile}`: two machines can both run a "default"
    // profile (local "Mac" and tx-vm's own agent) — they must NOT merge into one.
    const LOCAL_CONNECTION = 'local'
    const agentKey = (connectionId, profile) => `${connectionId || ''}::${profile}`

    const bucketOwner = bucket => {
      if (bucket === BOT_BUCKET) {
        return null
      }

      const sep = bucket.lastIndexOf('::')

      if (bucket.startsWith('conn:') && sep > 'conn:'.length) {
        return { connectionId: bucket.slice('conn:'.length, sep), profile: bucket.slice(sep + 2) }
      }

      return { connectionId: LOCAL_CONNECTION, profile: bucket }
    }

    const tabsByOwner = () => {
      const map = new Map() // storedSessionId -> agentKey
      const record = parse(store(TILES_KEY))

      if (!record || typeof record !== 'object') {
        return map
      }

      for (const [bucket, tiles] of Object.entries(record)) {
        if (!Array.isArray(tiles)) {
          continue
        }

        const fromBucket = bucketOwner(bucket)

        for (const tile of tiles) {
          const id = tile && tile.storedSessionId
          const route = tile && tile.ownerRoute
          const owner =
            route && typeof route.profile === 'string'
              ? {
                  connectionId: typeof route.connectionId === 'string' ? route.connectionId : LOCAL_CONNECTION,
                  profile: route.profile
                }
              : fromBucket

          if (typeof id === 'string' && owner && owner.profile) {
            map.set(id, agentKey(owner.connectionId, owner.profile))
          }
        }
      }

      return map
    }

    // Owner hints the app records when a chat is opened: a persisted LRU list of
    // [storedSessionId, { connectionId, profile, targetProfile? }] pairs.
    const OWNER_HINTS_KEY = 'hermes.desktop.sessionOwnerHints.v1'

    const hintOwner = id => {
      if (!id) {
        return null
      }

      const list = parse(store(OWNER_HINTS_KEY))

      if (Array.isArray(list)) {
        for (let i = list.length - 1; i >= 0; i -= 1) {
          const entry = list[i]

          if (Array.isArray(entry) && entry[0] === id && entry[1] && typeof entry[1].profile === 'string') {
            return agentKey(entry[1].connectionId, entry[1].profile)
          }
        }
      }

      return null
    }

    // ---- the agent behind one DOM card (fiber → agent prop) -----------------------
    const infoCache = new WeakMap()

    const agentInfo = btn => {
      const cached = infoCache.get(btn)

      if (cached) {
        return cached
      }

      const key = Object.keys(btn).find(k => k.startsWith('__reactFiber$'))
      let fiber = key ? btn[key] : null
      let depth = 0

      while (fiber && depth < 14) {
        const props = fiber.memoizedProps

        if (props && props.agent && typeof props.agent.profile === 'string') {
          const info = {
            profile: props.agent.profile,
            connectionId: props.agent.connectionId ?? null,
            label: props.agent.label ?? props.agent.profile,
            targetProfile:
              typeof props.agent.targetProfile === 'string' && props.agent.targetProfile
                ? props.agent.targetProfile
                : props.agent.profile
          }

          infoCache.set(btn, info)

          return info
        }

        fiber = fiber.return
        depth += 1
      }

      return null
    }

    // ---- live state: session.active_list + gateway error events -------------------
    const refreshActive = async () => {
      try {
        const response = await host.request('session.active_list', {})
        const list = response && Array.isArray(response.sessions) ? response.sessions : Array.isArray(response) ? response : []

        active = list
          .map(item => ({
            runtimeId: typeof item.id === 'string' ? item.id : null,
            storedId: typeof item.session_key === 'string' ? item.session_key : null,
            status: typeof item.status === 'string' ? item.status : 'idle'
          }))
          .filter(item => item.runtimeId && item.storedId)
      } catch {
        // older gateway or no socket — signals stay quiet
      }
    }

    const runtimeToStored = runtimeId => active.find(a => a.runtimeId === runtimeId)?.storedId ?? null

    const recordError = event => {
      const payload = event && event.payload
      const runtimeId = (payload && payload.session_id) || (event && event.session_id) || null
      const storedId = (runtimeId && runtimeToStored(runtimeId)) || (payload && (payload.session_key || payload.stored_session_id)) || null

      if (storedId) {
        errors.set(storedId, Date.now())
        scheduleSync(0)
      }
    }

    const clearErrorFor = event => {
      const sids = [event && event.session_id, event && event.payload && event.payload.session_id].filter(Boolean)

      for (const runtimeId of sids) {
        const storedId = runtimeToStored(runtimeId)

        if (storedId && errors.delete(storedId)) {
          scheduleSync(0)
        }
      }
    }

    // ---- live state straight from the sidebar DOM --------------------------------
    // The app paints live turns on every sidebar agent card: expanded cards list
    // session rows each with [data-slot="session-status"][data-state=...]; collapsed
    // cards carry a [data-slot="collapsed-live-rollup"][data-state=...] plus
    // data-working="true" on the heading. Reading those mirrors exactly what the
    // user sees as "N working", and unlike session.active_list it is per-agent.
    const LIVE_STATES = new Set(['working', 'background', 'delegating', 'stalled', 'needs-input'])

    const liveStats = group => {
      let working = 0
      let waiting = 0
      let marks = 0

      for (const mark of group.querySelectorAll('[data-slot="session-status"]')) {
        const st = mark.getAttribute('data-state')

        if (!st || !LIVE_STATES.has(st)) {
          continue
        }

        marks += 1

        if (st === 'needs-input') {
          waiting += 1
        } else {
          working += 1
        }
      }

      if (marks === 0) {
        const roll = group.querySelector('[data-slot="collapsed-live-rollup"]')

        if (roll) {
          const state = roll.getAttribute('data-state')
          const nums = (String(roll.textContent || '').match(/\d+/g) || []).map(Number)
          const total = nums.length ? nums.reduce((a, b) => a + b, 0) : 1

          if (state === 'needs-input') {
            waiting = total
          } else if (state) {
            working = total
          }
        } else {
          const head = group.querySelector('[data-slot="agent-heading"]')

          if (head && head.getAttribute('data-working') === 'true') {
            working = 1
          }
        }
      }

      return { working, waiting }
    }

    // ---- compute one agent's count + light ---------------------------------------
    let openIds = []
    let owners = new Map()
    let liveByAgent = new Map()

    // The connection-qualified owner of a stored session id (best-effort):
    // tile record first, then the app's owner hints.
    const ownerOf = id => {
      if (!id) {
        return null
      }

      return owners.get(id) || hintOwner(id)
    }

    const compute = key => {
      const tabs = openIds.filter(id => owners.get(id) === key)

      try {
        // the 'workspace' pane = the primary chat beside the tile tabs: its stored id
        // is reached through the runtime id the active_list snapshot pairs it with.
        if (hasWorkspacePane) {
          const runtime = host.state.activeSessionId.get()
          const stored = runtime ? active.find(a => a.runtimeId === runtime)?.storedId : null
          const owner = ownerOf(stored)

          if (stored && owner === key && !tabs.includes(stored)) {
            tabs.push(stored)
          }
        }
      } catch {
        // state atoms are only a bonus signal
      }

      try {
        const focused = host.state.focusedStoredSessionId.get()
        const focusedOwner = host.state.focusedSessionOwner.get()
        const focusedKey = focusedOwner ? agentKey(focusedOwner.connectionId, focusedOwner.profile) : null

        if (focused && focusedKey === key && !tabs.includes(focused)) {
          tabs.push(focused)
        }
      } catch {
        // state atoms are only a bonus signal
      }

      const live = liveByAgent.get(key) || { working: 0, waiting: 0 }
      const liveTotal = live.working + live.waiting
      const genuine = tabs.length > 0 || liveTotal > 0

      const now = Date.now()
      const rec = recent[key]
      const recFresh = rec && rec.sid && now - (rec.t || 0) < RECENT_TTL_MS

      if (!genuine && recFresh && !tabs.includes(rec.sid)) {
        tabs.push(rec.sid)
      }

      const hasError = tabs.some(id => now - (errors.get(id) || 0) < ERROR_TTL_MS)
      const waiting = live.waiting > 0 || tabs.some(id => active.some(a => a.storedId === id && a.status === 'waiting'))
      const working = live.working > 0 || tabs.some(id => active.some(a => a.storedId === id && a.status === 'working'))
      const light = hasError ? 'red' : waiting ? 'yellow' : working ? 'green' : 'off'

      return { count: Math.max(tabs.length, liveTotal), light, tabs, genuine }
    }

    // ---- paint -----------------------------------------------------------------
    const readLocal = () => {
      openIds = openTabs()
      owners = tabsByOwner()
    }

    // ---- leftmost rail: one avatar per agent that HAS open conversations ---------
    const knownAgents = new Map() // agentKey -> { label, avatar } learned from the agent cards
    let railSig = ''
    let railTabs = new Map()

    const buildRailRow = (key, meta) => {
      const { count, light, tabs } = compute(key)

      if (count <= 0) {
        return null
      }

      return {
        key,
        label: (meta && meta.label) || key,
        avatar: (meta && meta.avatar) || '',
        count,
        light,
        tabs
      }
    }

    const syncRail = rows => {
      const nav = document.querySelector('[data-slot="global-nav"]')

      if (!nav) {
        return
      }

      let container = nav.querySelector('.agent-pulse-rail')

      if (!rows.length) {
        railSig = ''
        railTabs = new Map()

        if (container) {
          container.remove()
        }

        return
      }

      const sig = JSON.stringify(rows.map(row => [row.key, row.label, row.count, row.light, row.avatar]))

      if (container && sig === railSig) {
        return
      }

      railSig = sig
      railTabs = new Map(rows.map(row => [row.key, row.tabs]))

      if (!container) {
        // right below the plugin pages (kanban) INSIDE their scroller, so the flex:1
        // of [data-slot="rail-plugins"] doesn't push it to the very bottom
        container = document.createElement('div')
        container.className = 'agent-pulse-rail'
        const divider = document.createElement('div')
        divider.className = 'portal-rail-divider agent-pulse-rail-divider'
        divider.setAttribute('role', 'separator')
        const list = document.createElement('div')
        list.className = 'agent-pulse-rail-list'
        container.append(divider, list)
        const plugins = nav.querySelector(':scope > [data-slot="rail-plugins"]')

        if (plugins) {
          plugins.appendChild(container)
        } else {
          const foot = nav.querySelector(':scope > .portal-rail-foot')

          if (foot && foot.parentNode === nav) {
            nav.insertBefore(container, foot)
          } else {
            nav.appendChild(container)
          }
        }
      }

      const list = container.querySelector(':scope > .agent-pulse-rail-list')
      list.textContent = ''

      for (const row of rows) {
        const btn = document.createElement('button')
        btn.type = 'button'
        btn.className = 'agent-pulse-rail-btn'
        btn.setAttribute('data-agent-profile', row.key)
        btn.setAttribute(ATTR, row.light)
        btn.setAttribute('data-count', String(row.count))
        btn.setAttribute('aria-label', `${row.label} · ${row.count}`)
        btn.title = `${row.label} · ${row.count}`

        if (row.avatar) {
          const holder = document.createElement('span')
          holder.innerHTML = row.avatar

          if (holder.firstElementChild) {
            btn.appendChild(holder.firstElementChild)
          }
        } else {
          const initial = document.createElement('span')
          initial.className = 'agent-pulse-rail-initial'
          initial.textContent = String(row.label || row.key || '?').slice(0, 1).toUpperCase()
          btn.appendChild(initial)
        }

        const dot = document.createElement('span')
        dot.className = 'agent-pulse-rail-dot'
        const count = document.createElement('span')
        count.className = 'agent-pulse-rail-count'
        count.setAttribute('data-tone', row.light === 'off' ? 'off' : 'on')
        count.textContent = String(row.count)
        btn.append(dot, count)
        list.appendChild(btn)
      }
    }

    const railClick = event => {
      const target = event.target instanceof Element ? event.target.closest('.agent-pulse-rail-btn') : null

      if (!target) {
        return
      }

      event.preventDefault()
      event.stopPropagation()

      const key = target.getAttribute('data-agent-profile') || ''
      const tabs = railTabs.get(key) || []

      if (!tabs.length) {
        return
      }

      let next = tabs[0]

      try {
        const focused = host.state.focusedStoredSessionId.get()
        const index = tabs.indexOf(focused)

        if (index >= 0) {
          next = tabs[(index + 1) % tabs.length]
        }
      } catch {
        // fall back to the first open tab
      }

      try {
        // The key is `${connectionId}::${profile}` — an open without the route
        // lands on the launch backend and fails for a remote connection's chat.
        const sep = key.indexOf('::')
        const connectionId = sep > 0 ? key.slice(0, sep) : LOCAL_CONNECTION
        const profile = sep > 0 ? key.slice(sep + 2) : key
        const route = {
          connectionId,
          mode: connectionId === LOCAL_CONNECTION ? 'local' : 'remote',
          profile,
          targetProfile: profile
        }

        void Promise.resolve(host.openSession(next, { route })).catch(() => {})
      } catch {
        // no open door — nothing to do
      }
    }

    document.addEventListener('click', railClick, true)

    const sync = () => {
      if (disposed) {
        return
      }

      readLocal()

      const summary = {}
      liveByAgent = new Map()

      let focusedKey = null

      try {
        const owner = host.state.focusedSessionOwner.get()
        focusedKey = owner ? agentKey(owner.connectionId, owner.profile) : null
      } catch {
        // bonus signal
      }

      for (const group of document.querySelectorAll('[data-slot="agent-group"]')) {
        const btn = group.querySelector('[data-slot="agent-heading"] .portal-agent-chat')

        if (!btn) {
          continue
        }

        const info = agentInfo(btn)

        if (!info) {
          continue
        }

        const key = agentKey(info.connectionId, info.profile)

        liveByAgent.set(key, liveStats(group))

        let pulse = btn.querySelector(':scope > .agent-pulse')

        if (!pulse) {
          pulse = document.createElement('span')
          pulse.className = 'agent-pulse'
          pulse.setAttribute('aria-hidden', 'true')
          const light = document.createElement('span')
          light.className = 'agent-pulse-light'
          const count = document.createElement('span')
          count.className = 'agent-pulse-count'
          pulse.append(light, count)
          btn.appendChild(pulse)
        }

        const { count, light, genuine } = compute(key)

        if (genuine) {
          let sid = recent[key] && recent[key].sid ? recent[key].sid : null

          try {
            if (focusedKey === key) {
              sid = host.state.focusedStoredSessionId.get() || sid
            }
          } catch {
            // bonus signal
          }

          recent[key] = { t: Date.now(), sid }
        }

        const state = pulse.getAttribute(ATTR) || ''

        if (state !== light) {
          pulse.setAttribute(ATTR, light)
        }

        const countText = String(count)

        if (pulse.getAttribute('data-count') !== countText) {
          pulse.setAttribute('data-count', countText)
          pulse.querySelector('.agent-pulse-count').textContent = countText
          pulse.querySelector('.agent-pulse-count').setAttribute('data-tone', light === 'off' ? 'off' : 'on')
        }

        // remember the agent's label + artwork even if the card unmounts later
        const avatarEl = btn.querySelector('.portal-agent-avatar')
        const prev = knownAgents.get(key)
        const label = info.label || info.profile

        knownAgents.set(key, { label, avatar: (avatarEl && avatarEl.outerHTML) || (prev && prev.avatar) || '' })

        summary[label] = { count, light, v: btn.getBoundingClientRect().width > 0 ? 1 : 0 }
      }

      if (Date.now() - recentPersistedAt > 5000) {
        recentPersistedAt = Date.now()

        for (const k of Object.keys(recent)) {
          if (Date.now() - ((recent[k] && recent[k].t) || 0) > RECENT_TTL_MS) {
            delete recent[k]
          }
        }

        try {
          ctx.storage?.set?.('recent', recent)
        } catch {
          // optional
        }
      }

      // rail rows: ONLY agents with at least one open conversation; the rest pass
      const rail = []
      const seen = new Set()

      for (const [key, meta] of knownAgents) {
        const row = buildRailRow(key, meta)

        if (row) {
          rail.push(row)
          seen.add(key)
        }
      }

      for (const key of new Set(owners.values())) {
        if (seen.has(key)) {
          continue
        }

        const row = buildRailRow(key, null)

        if (row) {
          rail.push(row)
          seen.add(key)
        }
      }

      syncRail(rail)

      diag({ agents: Object.keys(summary).length, rail: rail.length, summary })
    }

    // ---- diagnostics (localStorage; picked up by the plugin's own key) ------------
    let lastDiag = ''

    const diag = value => {
      try {
        const text = JSON.stringify({ ...value, t: undefined }, (k, v) => (k === 't' ? undefined : v))

        if (text !== lastDiag) {
          lastDiag = text
          ctx.storage?.set?.('diag', { t: Date.now(), ...value })
        }
      } catch {
        // best effort
      }
    }

    const scheduleSync = (delay = 60) => {
      if (disposed || syncTimer) {
        return
      }

      syncTimer = ctx.setTimeout(() => {
        syncTimer = null
        sync()
      }, delay)
    }

    // ---- wiring ----------------------------------------------------------------
    const style = document.createElement('style')
    style.id = STYLE_ID
    style.textContent = CSS
    document.head.appendChild(style)

    const observer = new MutationObserver(mutations => {
      // our own overlay writes must not re-trigger a sync loop
      const mine = mutations.every(m => {
        const target = m.target
        return (
          target instanceof Element &&
          (target.classList.contains('agent-pulse') ||
            target.closest('.agent-pulse') ||
            target.classList.contains('agent-pulse-rail') ||
            target.closest('.agent-pulse-rail'))
        )
      })

      if (!mine) {
        scheduleSync()
      }
    })

    observer.observe(document.body, { childList: true, subtree: true, characterData: false })

    host.onEvent('error', recordError)
    host.onEvent('message.start', clearErrorFor)
    host.onEvent('message.complete', () => {
      void refreshActive()
    })

    const poll = async () => {
      await refreshActive()
      scheduleSync(0)
    }

    void poll()
    pollTimer = setInterval(() => {
      void poll()
    }, POLL_MS)

    ctx.onDispose(() => {
      disposed = true

      if (pollTimer) {
        clearInterval(pollTimer)
        pollTimer = null
      }

      if (syncTimer) {
        ctx.setTimeout.cancel?.(syncTimer)
        syncTimer = null
      }

      observer.disconnect()
      style.remove()
      document.removeEventListener('click', railClick, true)

      for (const el of document.querySelectorAll('.agent-pulse')) {
        el.remove()
      }

      for (const el of document.querySelectorAll('.agent-pulse-rail')) {
        el.remove()
      }
    })

    scheduleSync(0)
  }
}
