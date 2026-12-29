import { computed, reactive, ref, watch } from 'vue'
import catalog from '../catalog.json'
import { allowance } from '../limits.js'

export const store = reactive({
  ...catalog,
  user: null,
  reviews: [],
  mine: [],
  slots: [],
  orders: [],
})
export const vehicles = catalog.mode === 'vehicles'
export const currency = (cents) =>
  (cents / 100).toLocaleString('en-CA', {
    style: 'currency',
    currency: 'CAD',
    maximumFractionDigits: 0,
  })
export const time = (iso) =>
  new Date(iso).toLocaleString('en-CA', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
export const visitName = vehicles ? 'test drive' : 'store demo'
export const picture = (id, n = 1) => '/assets/item-' + id + '-' + n + '.svg'
export const busy = ref(false),
  problem = ref(''),
  notice = ref(''),
  panel = ref(''),
  selected = ref(1)
export const current = computed(() => store.products.find((p) => p.id === selected.value))
export function open(name, id) {
  if (id) selected.value = id
  problem.value = ''
  panel.value = name
}
let timeout
export function notify(text) {
  notice.value = text
  clearTimeout(timeout)
  timeout = setTimeout(() => (notice.value = ''), 3200)
}
let initialized = false
export async function request(path, data) {
  const res = await fetch(
    '/api/' + path,
    data
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Shopper': store.user?.id || 'visitor' },
          body: JSON.stringify(data),
        }
      : {},
  )
  const state = await res.json()
  if (!res.ok) throw Object.assign(new Error(state.error), { status: res.status })
  const previous = bucket()
  Object.assign(store, state)
  if (path === 'store' && !initialized) {
    restore()
    initialized = true
  } else if (path === 'store' && previous !== bucket()) {
    // Dismiss forms and confirmations composed for the previous customer.
    open('')
    notice.value = ''
    restore()
    problem.value = 'Your session changed. Check your account before continuing.'
  }
  return state
}
export async function run(action) {
  if (busy.value) return
  busy.value = true
  problem.value = ''
  try {
    await action()
  } catch (err) {
    try {
      await request('store')
    } catch {
      /* Keep the last catalog and unsent cart available offline. */
    }
    problem.value = err.message || 'Could not reach the store.'
  } finally {
    busy.value = false
  }
}

// Keep customer data in separate browser buckets, including when two shoppers share a device.
const bucket = () => catalog.mode + ':v1:' + (store.user?.id || 'visitor')
const empty = () => ({ cart: {}, saved: [], compare: [], request: '', method: 'Pickup' })
export const bag = reactive(empty())
let restoring = false
export function restore() {
  let data
  try {
    data = JSON.parse(localStorage.getItem(bucket()))
  } catch {
    data = null
  }
  const ids = store.products.map((p) => p.id)
  const valid = (list) => (Array.isArray(list) ? ids.filter((id) => list.includes(id)) : [])
  restoring = true
  Object.assign(bag, empty(), {
    saved: valid(data?.saved),
    compare: valid(data?.compare).slice(0, 3),
  })
  for (const id of ids) {
    const qty = data?.cart?.[id]
    if (Number.isInteger(qty) && qty > 0 && qty <= 50) bag.cart[id] = qty
  }
  bag.method = data?.method === 'Delivery' ? 'Delivery' : 'Pickup'
  bag.request = typeof data?.request === 'string' ? data.request : ''
  restoring = false
}
export function persist() {
  if (restoring) return
  try {
    localStorage.setItem(bucket(), JSON.stringify(bag))
  } catch {
    notify('Browser storage unavailable. Keep this tab open.')
  }
}
watch(bag, persist, { deep: true, flush: 'sync' })
export function changeAccount(previous, transfer) {
  const transferBag = JSON.parse(JSON.stringify(bag))
  restore()
  if (transfer) {
    if (Object.keys(transferBag.cart).length) bag.method = transferBag.method
    for (const [key, qty] of Object.entries(transferBag.cart)) {
      bag.cart[key] = Math.min(50, (bag.cart[key] || 0) + qty)
    }
    bag.saved = [...new Set([...bag.saved, ...transferBag.saved])]
    bag.compare = [...new Set([...bag.compare, ...transferBag.compare])].slice(0, 3)
    bag.request = ''
    try {
      localStorage.removeItem(previous)
    } catch {
      /* Memory state remains usable. */
    }
  }
  persist()
}
export async function identify(action, data = {}) {
  const before = bucket()
  const transfer = !store.user?.handle && action !== 'logout'
  await request(action, data)
  if (before !== bucket()) changeAccount(before, transfer)
}
export const lines = computed(() =>
  store.products.filter((p) => bag.cart[p.id]).map((p) => ({ ...p, qty: bag.cart[p.id] })),
)
export const count = computed(() => lines.value.reduce((sum, p) => sum + p.qty, 0))
export const total = computed(() => lines.value.reduce((sum, p) => sum + p.qty * p.price, 0))
export const remaining = computed(() => allowance(store.orders))
export function addIssue(p) {
  const qty = bag.cart[p.id] || 0
  if (!p.stock) return 'Out of stock'
  if (qty >= p.stock) return 'All in cart'
  if (count.value >= remaining.value.total) return 'Device limit reached'
  if (qty >= remaining.value.model(p.id)) return 'Model limit reached'
  return ''
}
export function quantity(p, qty) {
  if (busy.value) return
  const current = bag.cart[p.id] || 0
  if (!Number.isInteger(qty)) return
  if (qty > current) {
    const space = remaining.value.total - count.value + current
    if (qty > Math.min(p.stock, remaining.value.model(p.id), space)) {
      notify(addIssue(p) || 'Choose a smaller quantity.')
      return
    }
  }
  if (qty < 1) delete bag.cart[p.id]
  else bag.cart[p.id] = qty
  bag.request = ''
}
export function add(p) {
  if (busy.value) return
  quantity(p, (bag.cart[p.id] || 0) + 1)
  open('Cart')
}
export function toggle(key, id) {
  const list = bag[key]
  if (list.includes(id)) list.splice(list.indexOf(id), 1)
  else if (key === 'compare' && list.length >= 3)
    notify('Compare up to three items. Remove one first.')
  else list.push(id)
}
export function rating(id) {
  const rows = store.reviews.filter((r) => r.product === id)
  return rows.length ? (rows.reduce((n, r) => n + r.rating, 0) / rows.length).toFixed(1) : ''
}
export async function checkout() {
  if (!store.user) await identify('guest')
  const retry = bag.request
  if (!retry) bag.request = crypto.randomUUID()
  const items = lines.value.map(({ id, qty }) => ({ id, qty }))
  let receipt
  try {
    receipt = (await request('orders', { items, method: bag.method, request: bag.request })).receipt
  } catch (err) {
    // A definite rejection can be edited. With a lost response we must retry the same payload.
    if (err.status === 412) bag.request = retry
    else if (err.status >= 400 && err.status < 500) bag.request = ''
    throw err
  }
  // A lost response must leave the cart and idempotency key intact for a retry.
  bag.cart = {}
  bag.request = ''
  open('Orders')
  notify('Reservation ' + receipt.id.slice(0, 8) + ' · ' + receipt.status)
}
