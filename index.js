// =============================================================================
// PRICE HUNTER AGENT — index.js
// DCIT 403: Designing Intelligent Agents
// =============================================================================
// Architecture:  Monitoring Agent → Decision Agent → Notification System → User
// Agent loop:    Perceive → Decide → Act  (runs every `speedMs` milliseconds)
// =============================================================================



const PRODUCTS = [
  { name: 'Sony WH-1000XM5', base: 349, target: 290, platform: 'Amazon' },
  {
    name: 'Samsung 55" OLED TV',
    base: 1199,
    target: 999,
    platform: 'Best Buy'
  },
  { name: 'Apple AirPods Pro', base: 249, target: 199, platform: 'Amazon' },
  { name: 'Logitech MX Master 3', base: 99, target: 79, platform: 'Newegg' }
]

// ─── 2. SYSTEM STATE ─────────────────────────────────────────────────────────
//
//  Shared memory used by all three agents.

let prices = PRODUCTS.map(p => p.base) // live price for each product
let checks = 0 // total price observations
let alerts = 0 // total notifications sent
let totalSavings = 0 // cumulative savings for user
let agentTimer = null // reference to the running loop
let speedMs = 3000 // polling interval in ms
let logEntries = [] // agent log history
let notifs = [] // notification history
let activeIdx = -1 // which product is being checked now

// =============================================================================
// AGENT 1: MONITORING AGENT
// Responsibility: observe the environment and produce a percept
// =============================================================================

// Simulates fetching the current price from an e-commerce platform.
// In production, replace this with a real HTTP request to a product API.
function simulatePriceFetch (productIndex) {
  const p = PRODUCTS[productIndex]

  // 15% chance of a genuine price drop to at/below target (keeps demo exciting)
  if (Math.random() < 0.15) {
    prices[productIndex] = p.target - Math.random() * (p.target * 0.05)
  } else {
    // Random walk: small drift up or down, clamped between 90% and 112% of base
    const drift = (Math.random() - 0.47) * p.base * 0.05
    prices[productIndex] = Math.max(
      p.target * 0.9,
      Math.min(p.base * 1.12, prices[productIndex] + drift)
    )
  }
}

// The Monitoring Agent picks a product, fetches its price, and returns a percept.
// A percept is the structured observation that gets sent to the Decision Agent.
function monitoringAgent () {
  const i = Math.floor(Math.random() * PRODUCTS.length)
  activeIdx = i

  simulatePriceFetch(i) // observe the environment

  const percept = {
    product: PRODUCTS[i],
    price: prices[i],
    timestamp: new Date()
  }

  log(
    `[Monitor] Observed ${percept.product.name} on ${
      percept.product.platform
    } → $${percept.price.toFixed(2)}`,
    'system'
  )
  updatePerceptDisplay(percept)
  renderProducts()

  return percept // hand off to the Decision Agent
}

// =============================================================================
// AGENT 2: DECISION AGENT
// Responsibility: evaluate the percept and decide whether to act
// =============================================================================

// Generates a human-readable explanation of the decision.
// In production, replace this function body with a call to the Claude API:
//
//   const response = await fetch("https://api.anthropic.com/v1/messages", { ... });
//   return response.content[0].text;
//
function generateReasoning (product, curPrice, targetPrice) {
  const gap = curPrice - targetPrice
  const pctOff = (((product.base - curPrice) / product.base) * 100).toFixed(1)
  const aboveBase = curPrice > product.base
  const atTarget = curPrice <= targetPrice

  if (atTarget) {
    const save = (product.base - curPrice).toFixed(2)
    return (
      `ALERT CONDITION MET. ${product.name} is now $${curPrice.toFixed(2)}, ` +
      `which is $${Math.abs(gap).toFixed(
        2
      )} below the user's target of $${targetPrice}. ` +
      `This represents a ${pctOff}% drop from the base price of $${product.base}. ` +
      `Immediate notification recommended — this may be a limited-time deal on ${product.platform}. ` +
      `Estimated user saving: $${save}.`
    )
  }

  if (aboveBase) {
    return (
      `No action. ${product.name} is currently $${curPrice.toFixed(2)}, ` +
      `which is $${(curPrice - product.base).toFixed(
        2
      )} above the base price of $${product.base}. ` +
      `This is likely a temporary price surge on ${product.platform}. ` +
      `User's target of $${targetPrice} is $${gap.toFixed(2)} away. ` +
      `Continue monitoring. Do not buy at current price.`
    )
  }

  return (
    `No action. ${product.name} is at $${curPrice.toFixed(2)} on ${
      product.platform
    }. ` +
    `Price is ${pctOff}% below base ($${product.base}) but still $${gap.toFixed(
      2
    )} above ` +
    `the user's target of $${targetPrice}. ` +
    `Positive trend detected — price is moving in the right direction. ` +
    `Recommendation: keep watching.`
  )
}

// The Decision Agent receives a percept, reasons about it, and decides to act or not.
function decisionAgent (percept) {
  const { product, price } = percept

  document.getElementById('reasoning-box').textContent =
    'Decision Agent is thinking…'
  document.getElementById('p-decision').textContent = 'evaluating…'
  document.getElementById('p-decision').className = 'pval'

  // Simulate processing time (in production this is the real API round-trip delay)
  setTimeout(() => {
    const reasoning = generateReasoning(product, price, product.target)
    document.getElementById('reasoning-box').textContent = reasoning

    if (price <= product.target) {
      // ── ACT: price condition met → notify the user ──
      document.getElementById(
        'p-decision'
      ).textContent = `✅ ALERT — $${price.toFixed(2)} ≤ $${
        product.target
      } target`
      document.getElementById('p-decision').className = 'pval alert-yes'
      log(
        `[Decision] Threshold met for ${product.name} → firing notification`,
        'alert'
      )
      notificationSystem(percept) // hand off to Notification System
    } else {
      // ── NO ACTION: keep watching ──
      const gap = (price - product.target).toFixed(2)
      document.getElementById(
        'p-decision'
      ).textContent = `⏳ No action — $${gap} above target`
      document.getElementById('p-decision').className = 'pval alert-no'
      log(
        `[Decision] ${product.name}: no action. $${gap} above target.`,
        'thinking'
      )
    }

    activeIdx = -1
    renderProducts()
  }, 700)
}


// AGENT 3: NOTIFICATION SYSTEM
// Responsibility: format and deliver the alert to the user


function notificationSystem (percept) {
  const { product, price } = percept
  const save = (product.base - price).toFixed(2)

  // Update counters
  alerts++
  totalSavings += parseFloat(save)
  document.getElementById('m-alerts').textContent = alerts
  document.getElementById('m-savings').textContent =
    '$' + totalSavings.toFixed(2)

  // Add notification to the UI
  notifs.unshift({
    product: product.name,
    price,
    target: product.target,
    save,
    ts: timestamp()
  })
  document.getElementById('no-notif-msg')?.remove()
  document.getElementById('notif-area').innerHTML = notifs
    .map(
      n => `
    <div class="notif">
      <span class="notif-icon">🔔</span>
      <div>
        <div class="notif-title">${n.product} — price alert!</div>
        <div class="notif-sub">
          Price dropped to <strong>$${n.price.toFixed(2)}</strong>
          (target $${n.target}) · Save <strong>$${n.save}</strong> · ${n.ts}
        </div>
      </div>
    </div>
  `
    )
    .join('')

  log(`[Notify] Alert dispatched to user — save $${save}`, 'alert')
}


// AGENT LOOP


function agentLoop () {
  checks++
  document.getElementById('m-checks').textContent = checks

  const percept = monitoringAgent() // Perceive
  decisionAgent(percept) // Decide → Act
}



function startAgent () {
  document.getElementById('btn-start').disabled = true
  document.getElementById('btn-stop').disabled = false
  document.getElementById('status-badge').textContent = 'LIVE'
  document.getElementById('status-badge').className = 'badge badge-live'
  log(
    `[System] Agent started. Monitoring ${PRODUCTS.length} products.`,
    'system'
  )
  agentLoop() // run immediately on start
  agentTimer = setInterval(agentLoop, speedMs) // then repeat every speedMs
}

function stopAgent () {
  clearInterval(agentTimer)
  agentTimer = null
  document.getElementById('btn-start').disabled = false
  document.getElementById('btn-stop').disabled = true
  document.getElementById('status-badge').textContent = 'Stopped'
  document.getElementById('status-badge').className = 'badge badge-stopped'
  log('[System] Agent stopped.', 'system')
  activeIdx = -1
  renderProducts()
}

function triggerManualAlert () {
  prices[0] = PRODUCTS[0].target - 5 // force a price drop on the first product
  log('[Manual] Forcing price drop on ' + PRODUCTS[0].name, 'system')
  agentLoop()
}

function setSpeed (v) {
  speedMs = parseInt(v) * 1000
  document.getElementById('speed-val').textContent = v + 's'
  if (agentTimer) {
    stopAgent()
    startAgent()
  }
}


function timestamp () {
  return new Date().toLocaleTimeString('en-US', { hour12: false })
}

function log (msg, type = '') {
  logEntries.unshift({ t: timestamp(), msg, type })
  if (logEntries.length > 60) logEntries.pop()
  document.getElementById('log-area').innerHTML = logEntries
    .map(
      e =>
        `<div class="log-entry">
       <span class="log-t">${e.t}</span>
       <span class="log-m ${e.type}">${e.msg}</span>
     </div>`
    )
    .join('')
}

function updatePerceptDisplay (percept) {
  document.getElementById('p-product').textContent = percept.product.name
  document.getElementById('p-platform').textContent = percept.product.platform
  document.getElementById('p-price').textContent = `$${percept.price.toFixed(
    2
  )}`
  document.getElementById('p-target').textContent = `$${percept.product.target}`
}

function renderProducts () {
  document.getElementById('product-list').innerHTML = PRODUCTS.map((p, i) => {
    const cur = prices[i]
    const diff = cur - p.base
    const cls =
      cur <= p.target ? 'price-down' : diff > 0 ? 'price-up' : 'price-flat'
    const sign = diff > 0 ? '+' : ''
    const dot =
      i === activeIdx
        ? 'dot-checking'
        : cur <= p.target
        ? 'dot-alert'
        : 'dot-watch'
    return `
      <div class="product-row">
        <div class="dot ${dot}"></div>
        <div style="flex:1">
          <div class="p-name">${p.name}</div>
          <div class="p-sub">${p.platform} · target $${p.target}</div>
        </div>
        <div>
          <div class="p-price ${cls}">$${cur.toFixed(0)}</div>
          <div class="p-diff  ${cls}">${sign}$${diff.toFixed(0)}</div>
        </div>
      </div>`
  }).join('')
}

renderProducts()
