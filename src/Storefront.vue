<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  Smartphone,
  Laptop,
  LayoutGrid,
  SlidersHorizontal,
  Check,
  Heart,
  UserRound,
  ShoppingBag,
  Package,
  Search,
  ShoppingCart,
  X,
  Star,
  ArrowLeftRight,
  Layers,
} from '@lucide/vue'
import {
  store,
  bag,
  current,
  selected,
  count,
  panel,
  open,
  add,
  addIssue,
  toggle,
  currency,
  picture,
  rating,
  busy,
  notice,
  problem,
  run,
  request,
} from './shop.js'
import Basket from './Basket.vue'
import Account from './Account.vue'
import History from './History.vue'
import Details from './Details.vue'
import Compare from './Compare.vue'
import Operations from './Operations.vue'
const refine = ref(null)
const dialog = ref(null),
  query = ref(''),
  category = ref('All'),
  sort = ref('Featured'),
  savedOnly = ref(false)
const ceiling = ref(0),
  storage = ref(''),
  available = ref(false)
const facetCount = computed(
  () => [ceiling.value, storage.value, available.value].filter(Boolean).length,
)
const capacities = [...new Set(store.products.map((p) => p.specs[1]))].sort(
  (a, b) => toGB(a) - toGB(b),
)
function toGB(text) {
  return Number.parseFloat(text) * (text.endsWith('TB') ? 1000 : 1)
}
function clearFacets() {
  ceiling.value = 0
  available.value = false
  storage.value = ''
}
const categories = computed(() => ['All', ...new Set(store.products.map((p) => p.kind))])
const visible = computed(() => {
  const tokens = query.value.toLowerCase().trim().split(/\s+/)
  const list = store.products.filter((p) => {
    const text = [p.name, p.kind, ...p.specs, p.description].join(' ').toLowerCase()
    return (
      (!savedOnly.value || bag.saved.includes(p.id)) &&
      (category.value === 'All' || p.kind === category.value) &&
      (!ceiling.value || p.price <= ceiling.value * 100) &&
      (!storage.value || p.specs[1] === storage.value) &&
      (!available.value || p.stock > 0) &&
      tokens.every((t) => text.includes(t))
    )
  })
  if (sort.value === 'Low price') list.sort((a, b) => a.price - b.price)
  if (sort.value === 'High price') list.sort((a, b) => b.price - a.price)
  if (sort.value === 'Top rated') list.sort((a, b) => Number(rating(b.id)) - Number(rating(a.id)))
  return list
})
function changeComparison(event, id) {
  toggle('compare', id)
  // Revert the checkbox when the comparison already contains three items.
  event.target.checked = bag.compare.includes(id)
}
function reset() {
  clearFacets()
  query.value = ''
  category.value = 'All'
  sort.value = 'Featured'
  savedOnly.value = false
}
function home() {
  open('')
  reset()
  window.scrollTo({ top: 0 })
}
function browse() {
  document.getElementById('collection').scrollIntoView({ block: 'start' })
}
function saved() {
  const next = !savedOnly.value
  reset()
  savedOnly.value = next
  browse()
}
function refresh() {
  run(() => request('store'))
}
onMounted(() => {
  if (window.innerWidth < 800) refine.value.open = false
  refresh()
  window.addEventListener('focus', refresh)
})
onUnmounted(() => window.removeEventListener('focus', refresh))
watch(
  [() => store.orders, () => store.user?.guestExpires],
  ([orders, guestExpires], previous, onCleanup) => {
    const deadlines = []
    if (guestExpires) deadlines.push(guestExpires)
    for (const order of orders) {
      if (['Reserved', 'Ready'].includes(order.status)) deadlines.push(Date.parse(order.expires))
      if (order.returns && !order.returns.closed) deadlines.push(Date.parse(order.returns.until))
    }
    if (!deadlines.length) return
    const delay = Math.max(1000, Math.min(...deadlines) - Date.now() + 100)
    const timer = window.setTimeout(refresh, delay)
    onCleanup(() => window.clearTimeout(timer))
  },
)
// The keyboard can leave feedback above the visible part of a tall account form.
watch([problem, notice], () => {
  if (panel.value === 'Account' && (problem.value || notice.value)) dialog.value.scrollTop = 0
})
watch(panel, async (name) => {
  await nextTick()
  if (!name) {
    dialog.value.close()
    return
  }
  if (!dialog.value.open) dialog.value.showModal()
  dialog.value.scrollTop = 0
  dialog.value.querySelector('h2')?.focus({ preventScroll: true })
})
function backdrop(event) {
  if (event.target !== dialog.value) return
  const box = dialog.value.getBoundingClientRect()
  if (
    event.clientX < box.left ||
    event.clientX > box.right ||
    event.clientY < box.top ||
    event.clientY > box.bottom
  )
    open('')
}
</script>
<template>
  <header class="mast">
    <div class="shell row spread">
      <a href="#" class="logo" aria-label="Home" @click.prevent="home"
        ><Layers />{{ store.brand }}</a
      >
      <label class="search">
        <Search /><input
          type="search"
          v-model="query"
          aria-label="Search products"
          placeholder="Search phones and laptops"
        />
      </label>
      <nav class="row">
        <button class="tool" aria-label="Saved" :aria-pressed="savedOnly" @click="saved">
          <Heart /><span>Saved</span><b v-if="bag.saved.length">{{ bag.saved.length }}</b>
        </button>
        <button class="tool" aria-label="Orders" @click="open('Orders')">
          <Package /><span>Orders</span>
        </button>
        <button class="tool" aria-label="Account" @click="open('Account')">
          <UserRound /><span>{{ store.user?.handle || 'Account' }}</span>
        </button>
        <button class="tool cart" aria-label="Cart" @click="open('Cart')">
          <ShoppingBag /><span>Cart</span><b>{{ count }}</b>
        </button>
      </nav>
    </div>
  </header>
  <main class="shell">
    <div class="workspace">
      <aside class="facets">
        <nav aria-label="Categories" class="categories">
          <button
            v-for="kind in categories"
            :key="kind"
            :aria-pressed="category === kind"
            @click="category = kind"
          >
            <LayoutGrid v-if="kind === 'All'" /><Smartphone v-else-if="kind === 'Phones'" /><Laptop
              v-else
            />{{ kind }}
          </button>
        </nav>
        <details ref="refine" class="refine" open>
          <summary>
            <SlidersHorizontal /> Filters <span v-if="facetCount">({{ facetCount }})</span>
          </summary>
          <div class="options">
            <label
              >Storage
              <select v-model="storage">
                <option value="">All sizes</option>
                <option v-for="size in capacities" :key="size">{{ size }}</option>
              </select>
            </label>
            <label
              >Maximum price
              <select v-model.number="ceiling">
                <option value="0">Any price</option>
                <option v-for="limit in [500, 750, 1000, 1500]" :value="limit" :key="limit">
                  {{ currency(limit * 100) }}
                </option>
              </select>
            </label>
            <label class="stock-check row"
              ><input v-model="available" type="checkbox" /> In stock only</label
            >
            <button class="text" :disabled="!facetCount" @click="clearFacets">Clear filters</button>
          </div>
        </details>
        <button class="try" @click="open('Details', 1)">
          <img src="/showcase.svg" alt="" />
          <strong>Try a device</strong><span>Book a Camera Phone demo →</span>
        </button>
      </aside>
      <section id="collection">
        <div class="row spread page-heading">
          <div>
            <h1>
              {{ savedOnly ? 'Saved devices' : category === 'All' ? 'Phones & laptops' : category }}
            </h1>
            <p aria-live="polite">
              {{ visible.length }} {{ visible.length === 1 ? 'device' : 'devices' }} · Prices in CAD
            </p>
          </div>
          <select aria-label="Sort by" v-model="sort">
            <option>Featured</option>
            <option>Low price</option>
            <option>High price</option>
            <option>Top rated</option>
          </select>
          <button class="text" v-if="savedOnly" @click="reset">Show all devices</button>
        </div>
        <div v-if="problem && !panel" class="error" role="alert">
          {{ problem }} <button @click="refresh">Refresh</button>
        </div>
        <div class="grid">
          <article v-for="p in visible" :key="p.id" class="card">
            <button class="photo" :aria-label="'See ' + p.name" @click="open('Details', p.id)">
              <img :src="picture(p.id)" :alt="p.name" />
            </button>

            <div class="content">
              <div class="row">
                <small>{{ p.kind }} / {{ p.specs[3] }}</small>
                <small v-if="rating(p.id)" class="row"><Star />{{ rating(p.id) }}</small>
              </div>
              <h2>
                <button @click="open('Details', p.id)">{{ p.name }}</button>
              </h2>
              <p class="spec-line">
                {{ p.specs[0] }} display · {{ p.specs[1] }} storage · {{ p.specs[2] }} RAM
              </p>
              <div class="row tools">
                <label class="row compare">
                  <input
                    type="checkbox"
                    :checked="bag.compare.includes(p.id)"
                    @change="changeComparison($event, p.id)"
                  />
                  Compare
                </label>
                <button
                  class="heart row"
                  :aria-pressed="bag.saved.includes(p.id)"
                  :aria-label="'Save ' + p.name"
                  @click="toggle('saved', p.id)"
                >
                  <Heart />{{ bag.saved.includes(p.id) ? 'Saved' : 'Save' }}
                </button>
              </div>
            </div>
            <div class="price">
              <b>{{ currency(p.price) }}</b>
              <small>{{ addIssue(p) || p.stock + ' available' }}</small>
              <button
                class="action"
                @click="add(p)"
                :disabled="busy || !!addIssue(p)"
                :aria-label="'Add ' + p.name"
              >
                <ShoppingCart /> Add to cart
              </button>
            </div>
          </article>
        </div>
        <div class="empty" v-if="!visible.length">
          <h2>{{ savedOnly ? 'No saved matches' : 'No matches found' }}</h2>
          <p>
            {{
              savedOnly
                ? 'Use Save on any device to add it to this list.'
                : 'Try another name or clear your filters.'
            }}
          </p>
          <button class="soft" @click="reset">Show everything</button>
        </div>
      </section>
    </div>
    <footer class="row spread">
      <b>{{ store.brand }}</b><span>Independent demo · CAD · No real payments or appointments</span
      ><a class="text" href="/NOTICE.txt">Licenses</a
      ><button class="text" @click="home">Back to top ↑</button>
    </footer>
  </main>
  <aside v-if="bag.compare.length" class="tray row">
    <button class="action" @click="open('Compare')">
      <ArrowLeftRight />Compare {{ bag.compare.length }} / 3
    </button>
    <button class="icon" aria-label="Clear comparison" @click="bag.compare = []"><X /></button>
  </aside>
  <div v-if="notice && !panel" class="toast row" role="status">{{ notice }}</div>
  <dialog
    ref="dialog"
    :class="{ wide: panel === 'Compare', operations: panel === 'Store operations' }"
    @click="backdrop"
    @cancel.prevent="open('')"
    aria-labelledby="dialog-title"
  >
    <div class="modal-head row spread">
      <h2 id="dialog-title" tabindex="-1">{{ panel === 'Details' ? current.name : panel }}</h2>
      <button class="icon" aria-label="Close" @click="open('')"><X /></button>
    </div>
    <div class="modal-body">
      <div v-if="problem" role="alert" class="error">{{ problem }}</div>
      <div v-if="notice" role="status" class="success row"><Check />{{ notice }}</div>
      <Basket v-if="panel === 'Cart'" />
      <Account v-else-if="panel === 'Account'" />
      <Details v-else-if="panel === 'Details'" :key="selected" />
      <History v-else-if="panel === 'Orders'" />
      <Operations v-else-if="store.desk && panel === 'Store operations'" />
      <Compare v-else-if="panel === 'Compare'" />
    </div>
  </dialog>
</template>
