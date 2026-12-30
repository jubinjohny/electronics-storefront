<script setup>
import { ref, computed } from 'vue'
import { CalendarDays, RefreshCw, PackageCheck, Boxes, CornerUpLeft } from '@lucide/vue'
import ReturnsDesk from './ReturnsDesk.vue'
import { store, request, run, busy, notify, time } from './shop.js'

const section = ref('orders')
const confirm = ref('')
const codes = ref({})
const edit = ref(null)
const productName = (id) => store.products.find((item) => item.id === id)?.name
const labels = {
  Ready: 'Ready for pickup',
  'Picked up': 'Confirm pickup',
  Shipped: 'Ship order',
  Delivered: 'Mark delivered',
}
const confirmations = { Shipped: 'Confirm dispatch', Delivered: 'Confirm delivery' }
const method = ref('All')
const queue = computed(() =>
  store.desk.orders.filter((item) => method.value === 'All' || item.method === method.value),
)
function changeSection(name) {
  section.value = name
  confirm.value = ''
  edit.value = null
}
function refresh() {
  run(async () => {
    await request('store')
    if (store.desk) notify('Queue refreshed')
  })
}
function advance(order, next) {
  const key = order.id + next
  if (['Cancelled', 'Shipped', 'Delivered'].includes(next) && confirm.value !== key) {
    confirm.value = key
    return
  }
  run(async () => {
    await request('dispatch', {
      id: order.id,
      expected: order.status,
      next,
      code: codes.value[order.id],
    })
    delete codes.value[order.id]
    confirm.value = ''
    notify('#' + order.id.slice(0, 8) + ' · ' + next)
  })
}
function attendance(visit, next) {
  const key = visit.revision + next
  if (next !== 'In progress' && confirm.value !== key) {
    confirm.value = key
    return
  }
  run(async () => {
    await request('attendance', { revision: visit.revision, next })
    confirm.value = ''
    notify(next === 'Completed' ? 'Demo finished' : next)
  })
}
function stockVersion(item) {
  return store.desk.stockVersions[item.id] ?? 0
}
function stale(item) {
  return edit.value.expected !== item.stock || edit.value.revision !== stockVersion(item)
}
function startEdit(item) {
  edit.value = {
    product: item.id,
    available: item.stock,
    expected: item.stock,
    revision: stockVersion(item),
    reason: 'Recount',
  }
}
function saveCount() {
  run(async () => {
    await request('stock', edit.value)
    edit.value = null
    notify('Available stock updated')
  })
}
</script>
<template>
  <section class="stack desk">
    <div class="desk-tools">
      <div class="row sections" aria-label="Staff tools" role="group">
        <button :aria-pressed="section === 'orders'" @click="changeSection('orders')">
          <PackageCheck /> Orders {{ store.desk.orders.length }}
        </button>
        <button
          aria-label="Store demos"
          :aria-pressed="section === 'visits'"
          @click="changeSection('visits')"
        >
          <CalendarDays /> Demos {{ store.desk.visits.length }}
        </button>
        <button :aria-pressed="section === 'stock'" @click="changeSection('stock')">
          <Boxes /> Inventory
        </button>
        <button :aria-pressed="section === 'returns'" @click="changeSection('returns')">
          <CornerUpLeft /> Returns {{ store.desk.returns.pending.length }}
        </button>
      </div>
      <button class="icon" aria-label="Refresh staff queue" :disabled="busy" @click="refresh">
        <RefreshCw />
      </button>
    </div>
    <template v-if="section === 'orders'">
      <div class="row spread">
        <label
          >Handoff<select v-model="method" @change="confirm = ''">
            <option>All</option>
            <option>Pickup</option>
            <option>Delivery</option>
          </select></label
        >
        <small>Oldest reservations first</small>
      </div>
      <p v-if="!queue.length" class="blank">No open orders in this queue.</p>
      <article v-for="order in queue" :key="order.id" class="ticket stack">
        <div class="row spread">
          <b>#{{ order.id.slice(0, 8) }} · {{ order.handle || 'Guest' }}</b>
          <span class="badge">{{ order.method }} · {{ order.status }}</span>
        </div>
        <div>
          <p v-for="line in order.lines" :key="line.id">{{ line.qty }} × {{ line.name }}</p>
          <small v-if="order.status !== 'Shipped'">Held until {{ time(order.expires) }}</small>
          <small v-else>Simulated parcel in transit</small>
        </div>
        <p v-if="order.mine">Another staff member must handle your reservation.</p>
        <template v-else>
          <label v-if="order.status === 'Ready'">
            Customer’s collection code
            <input
              type="text"
              inputmode="numeric"
              maxlength="6"
              pattern="[0-9]{6}"
              autocomplete="off"
              v-model="codes[order.id]"
            />
          </label>
          <div class="row">
            <button
              v-if="order.next"
              class="action"
              :disabled="busy || (order.status === 'Ready' && !/^\d{6}$/.test(codes[order.id]))"
              @click="advance(order, order.next)"
            >
              {{
                confirm === order.id + order.next ? confirmations[order.next] : labels[order.next]
              }}
            </button>
            <button
              v-if="order.status !== 'Shipped'"
              class="text"
              :disabled="busy"
              @click="advance(order, 'Cancelled')"
            >
              {{ confirm === order.id + 'Cancelled' ? 'Confirm cancellation' : 'Cancel hold' }}
            </button>
            <button v-if="confirm.startsWith(order.id)" class="text" @click="confirm = ''">
              Back
            </button>
          </div>
        </template>
      </article>
      <template v-if="store.desk.activity.length">
        <h3>Recent updates</h3>
        <div class="activity" v-for="log in store.desk.activity" :key="log.id + log.state">
          <b>#{{ log.id.slice(0, 8) }} · {{ log.state }}</b>
          <small>{{ log.handle }} · {{ time(log.changed) }}</small>
        </div>
      </template>
    </template>
    <ReturnsDesk v-else-if="section === 'returns'" />
    <template v-else-if="section === 'visits'">
      <p class="brief">
        Start the demo during the scheduled 30-minute window. Refresh the queue when the customer
        arrives.
      </p>
      <p v-if="!store.desk.visits.length" class="blank">No active or upcoming demos.</p>
      <article class="ticket stack" v-for="visit in store.desk.visits" :key="visit.revision">
        <div>
          <small>{{ time(visit.starts) }} · {{ visit.stage }}</small>
          <h3>{{ productName(visit.product) }}</h3>
          <p>{{ visit.handle || 'Guest' }}</p>
        </div>
        <p v-if="visit.mine">Another staff member must manage this appointment.</p>
        <div v-else-if="visit.stage === 'In progress'" class="row">
          <button class="action" :disabled="busy" @click="attendance(visit, 'Completed')">
            {{ confirm === visit.revision + 'Completed' ? 'Confirm finish' : 'Finish demo' }}
          </button>
          <button
            v-if="confirm === visit.revision + 'Completed'"
            class="text"
            @click="confirm = ''"
          >
            Back
          </button>
        </div>
        <div v-else class="row">
          <button
            class="action"
            :disabled="busy || !visit.canStart"
            @click="attendance(visit, 'In progress')"
          >
            Start demo
          </button>
          <button class="text" :disabled="busy" @click="attendance(visit, 'Cancelled by staff')">
            {{
              confirm === visit.revision + 'Cancelled by staff'
                ? 'Confirm cancellation'
                : 'Cancel booking'
            }}
          </button>
          <button
            v-if="confirm === visit.revision + 'Cancelled by staff'"
            class="text"
            @click="confirm = ''"
          >
            Back
          </button>
        </div>
      </article>
    </template>
    <template v-else>
      <p class="brief">
        Count only units available to reserve. Exclude stock already set aside for customers.
      </p>
      <article v-for="item in store.products" :key="item.id" class="ticket stack">
        <div class="row spread">
          <div>
            <b>{{ item.name }}</b>
            <p>{{ item.stock }} available</p>
          </div>
          <button
            class="soft"
            :aria-label="'Adjust ' + item.name"
            :disabled="busy"
            @click="startEdit(item)"
          >
            Adjust
          </button>
        </div>
        <form v-if="edit?.product === item.id" class="stack" @submit.prevent="saveCount">
          <p v-if="stale(item)" class="error">
            Stock changed. Choose Adjust again to start from the current count.
          </p>
          <label
            >New available count
            <input
              v-model.number="edit.available"
              type="number"
              inputmode="numeric"
              min="0"
              max="999"
              step="1"
              required
            />
          </label>
          <label
            >Reason<select v-model="edit.reason">
              <option>Recount</option>
              <option>Received</option>
              <option>Removed</option>
            </select></label
          >
          <div class="row">
            <button
              class="action"
              :disabled="busy || stale(item) || edit.available === item.stock"
            >
              Save count
            </button>
            <button class="text" type="button" @click="edit = null">Discard</button>
          </div>
        </form>
      </article>
      <template v-if="store.desk.audit.length">
        <h3>Stock history</h3>
        <div class="activity" v-for="entry in store.desk.audit" :key="entry.seq">
          <b>{{ productName(entry.product) }} · {{ entry.previous }} → {{ entry.available }}</b>
          <small>{{ entry.reason }} · {{ entry.handle }} · {{ time(entry.logged) }}</small>
        </div>
      </template>
    </template>
  </section>
</template>
<style scoped>
.desk {
  overflow-wrap: anywhere;
}
.desk-tools {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 6px;
}
.sections {
  gap: 4px;
}
.sections button {
  display: inline-flex;
  gap: 0.4rem;
  min-height: 44px;
  align-items: center;
  color: var(--muted);
  padding: 8px;
  border-radius: 8px;
}
@media (max-width: 600px) {
  .sections {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .sections button {
    justify-content: center;
    font-size: 0.9rem;
    padding: 6px;
  }
}
@media (max-width: 365px) {
  .sections svg {
    display: none;
  }
}
.sections button[aria-pressed='true'] {
  background: var(--ink);
  color: white;
}
.ticket {
  gap: 0.85rem;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  padding: 16px;
}
.brief,
.blank {
  background: var(--canvas);
  color: var(--muted);
  border-radius: var(--radius);
  padding: 14px;
}
.activity {
  display: grid;
  gap: 4px;
  padding-bottom: 0.6rem;
  border-bottom: 1px solid var(--line);
}
.badge {
  background: var(--tint);
  color: var(--brand);
  font-weight: 650;
  border-radius: 5px;
  padding: 4px 8px;
  font-size: 0.85rem;
}
:global(dialog.operations) {
  width: min(100vw, 620px);
}
</style>
