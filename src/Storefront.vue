<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  ArrowRight,
  Check,
  ChevronRight,
  Heart,
  UserRound,
  ShoppingBag,
  Package,
  Search,
  Plus,
  X,
  Star,
  ArrowLeftRight,
  Zap,
  Layers,
} from '@lucide/vue'
import {
  store,
  vehicles,
  bag,
  current,
  selected,
  count,
  panel,
  open,
  add,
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
const dialog = ref(null),
  query = ref(''),
  category = ref('All'),
  sort = ref('Featured'),
  savedOnly = ref(false)
const categories = computed(() => ['All', ...new Set(store.products.map((p) => p.kind))])
const visible = computed(() => {
  const tokens = query.value.toLowerCase().trim().split(/\s+/)
  const list = store.products.filter((p) => {
    const text = [p.name, p.kind, ...p.specs, p.description].join(' ').toLowerCase()
    return (
      (!savedOnly.value || bag.saved.includes(p.id)) &&
      (category.value === 'All' || p.kind === category.value) &&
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
  refresh()
  window.addEventListener('focus', refresh)
})
onUnmounted(() => window.removeEventListener('focus', refresh))
watch(() => store.orders, (orders, previous, onCleanup) => {
  const deadlines = orders.filter((o) => o.status === 'Reserved').map((o) => Date.parse(o.expires))
  if (!deadlines.length) return
  const delay = Math.max(1000, Math.min(...deadlines) - Date.now() + 100)
  const timer = window.setTimeout(refresh, delay)
  onCleanup(() => window.clearTimeout(timer))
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
        ><span><Zap v-if="vehicles" /><Layers v-else /></span>{{ store.brand }}</a
      >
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
    <section class="hero">
      <div class="hero-content">
        <span class="label"
          >{{ store.label }} · {{ store.products.length }}
          {{ vehicles ? 'models' : 'devices' }}</span
        >
        <h1>{{ store.pitch }}</h1>
        <p>{{ store.subtitle }}</p>
        <button class="action" @click="browse">Shop the collection <ArrowRight /></button>
      </div>
      <button
        class="feature"
        :aria-label="'View featured ' + store.products[0].name"
        @click="open('Details', 1)"
      >
        <img src="/showcase.svg" alt="" />
        <span>{{ store.products[0].name }} <ChevronRight /></span>
      </button>
    </section>
    <section id="collection">
      <div class="row spread">
        <h2>
          {{ savedOnly ? 'Saved items' : 'The collection' }} <small>{{ visible.length }}</small>
        </h2>
        <div class="filters row">
          <label class="search"
            ><Search /><input
              type="search"
              placeholder="Search products"
              aria-label="Search products"
              v-model="query"
          /></label>
          <select aria-label="Sort by" v-model="sort">
            <option>Featured</option>
            <option>Low price</option>
            <option>High price</option>
            <option>Top rated</option>
          </select>
        </div>
      </div>
      <div class="row pills">
        <button
          v-for="kind in categories"
          :key="kind"
          :aria-pressed="category === kind"
          @click="category = kind"
        >
          {{ kind }}
        </button>
        <button v-if="savedOnly" class="soft" @click="reset">Show all <X /></button>
      </div>
      <div v-if="problem && !panel" class="error" role="alert">
        {{ problem }} <button @click="refresh">Refresh</button>
      </div>
      <div class="grid">
        <article v-for="p in visible" :key="p.id" class="card">
          <button class="photo" :aria-label="'See ' + p.name" @click="open('Details', p.id)">
            <img :src="picture(p.id)" :alt="p.name" />
          </button>
          <button
            class="icon heart"
            :aria-pressed="bag.saved.includes(p.id)"
            :aria-label="'Save ' + p.name"
            @click="toggle('saved', p.id)"
          >
            <Heart />
          </button>
          <div class="content">
            <div class="row spread">
              <small>{{ p.kind }}</small
              ><small v-if="rating(p.id)" class="row"><Star /> {{ rating(p.id) }}</small>
            </div>
            <h3>
              <button @click="open('Details', p.id)">{{ p.name }}</button>
            </h3>
            <p>
              {{ p.specs[0] }} · {{ p.specs[1] }}{{ vehicles ? ' seats' : '' }} · {{ p.specs[2] }}
            </p>
            <div class="row spread price">
              <b>{{ currency(p.price) }}</b>
              <button
                class="icon"
                @click="add(p)"
                :disabled="busy || p.stock <= (bag.cart[p.id] || 0)"
                :aria-label="'Add ' + p.name"
              >
                <Plus v-if="p.stock" /><X v-else />
              </button>
            </div>
            <div class="row spread">
              <label class="row compare"
                ><input
                  type="checkbox"
                  :checked="bag.compare.includes(p.id)"
                  @change="changeComparison($event, p.id)"
                />
                Compare</label
              >
              <small>{{ p.stock ? p.stock + ' available' : 'Out of stock' }}</small>
            </div>
          </div>
        </article>
      </div>
      <div class="empty" v-if="!visible.length">
        <h3>{{ savedOnly ? 'No saved matches' : 'No matches found' }}</h3>
        <p>
          {{
            savedOnly
              ? 'Save a product using its heart button.'
              : 'Try another name or clear your filters.'
          }}
        </p>
        <button class="soft" @click="reset">Show everything</button>
      </div>
    </section>
    <footer class="row spread">
      <b>{{ store.brand }}</b
      ><span>Independent demo · CAD · No real payments or appointments</span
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
    :class="{ wide: panel === 'Compare' }"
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
      <Compare v-else-if="panel === 'Compare'" />
    </div>
  </dialog>
</template>
