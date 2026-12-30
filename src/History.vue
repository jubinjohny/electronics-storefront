<script setup>
import { ref } from 'vue'
import ItemReturns from './ItemReturns.vue'
import GuestReceipt from './GuestReceipt.vue'
import { RefreshCw } from '@lucide/vue'
import { store, open, time, currency, busy, request, run, notify, visitName } from './shop.js'
const confirm = ref('')
const claim = ref('')
const recovery = ref(null)
function recover() {
  run(async () => {
    await request('claim-receipt', { code: claim.value })
    claim.value = ''
    if (recovery.value) recovery.value.open = false
    notify('Guest receipt added to your orders')
  })
}
function refresh() {
  confirm.value = ''
  run(async () => {
    const owner = store.user?.id
    await request('store')
    if (owner === store.user?.id) notify('Orders refreshed')
  })
}
function cancel(action, data) {
  run(async () => {
    const { receipt } = await request(action, data)
    confirm.value = ''
    notify(
      receipt?.status === 'Expired' ? 'This reservation already expired.' : 'Cancellation saved',
    )
  })
}
</script>
<template>
  <section class="stack">
    <button v-if="store.user" class="soft" :disabled="busy" @click="refresh">
      <RefreshCw /> Refresh orders
    </button>
    <details v-if="store.user?.handle && !store.desk" ref="recovery" @toggle="!$event.target.open && (claim = '')">
      <summary>Recover a guest receipt</summary>
      <form class="stack" @submit.prevent="recover">
        <p>
          Use a private code saved before guest access expired. The completed pickup or delivery
          and its returns will move to {{ store.user.handle }} permanently.
        </p>
        <label>Receipt code
          <input v-model.trim="claim" type="password" required autocomplete="off" maxlength="64" />
        </label>
        <button class="action" :disabled="busy || !claim">Add receipt to my orders</button>
      </form>
    </details>
    <p v-else-if="!store.user">Saved a private receipt code? Sign in to a customer account to recover it.</p>
    <template v-if="store.user && !store.user.handle">
      <p>
        Guest access ends {{ time(store.user.guestExpires) }}. Create an account before then to
        keep your receipts and manage returns. Ending this session cancels unshipped holds and
        upcoming visits. Shipped orders continue.
      </p>
      <button class="soft" @click="open('Account')">Create an account to keep guest history</button>
    </template>
    <article v-for="visit in store.mine" :key="visit.revision" class="block stack">
      <h3>{{ store.products.find((p) => p.id === visit.product)?.name }} · {{ visitName }}</h3>
      <b>{{ time(visit.starts) }}</b>
      <p>In-store demo · 30 minutes · {{ store.timeZone }}</p>
      <div class="row">
        <button class="soft" @click="open('Details', visit.product)">Reschedule</button>
        <button
          class="text"
          :disabled="busy"
          @click="
            confirm === visit.revision
              ? cancel('visit', {
                  product: visit.product,
                  starts: null,
                  expected: visit.starts,
                  revision: visit.revision,
                })
              : (confirm = visit.revision)
          "
        >
          {{ confirm === visit.revision ? 'Confirm cancellation' : 'Cancel visit' }}
        </button>
      </div>
    </article>
    <div class="block" v-for="event in store.visitHistory" :key="event.revision">
      <b>{{ store.products.find((p) => p.id === event.product)?.name }} · Store demo</b>
      <p>{{ time(event.starts) }}</p>
      <p>{{ event.stage === 'Completed' ? 'Demo completed' : event.stage }}</p>
    </div>
    <article v-for="order in store.orders" :key="order.id" class="block stack">
      <div class="row spread">
        <strong>#{{ order.id.slice(0, 8) }}</strong
        ><small>{{ order.status }} · {{ order.method }}</small>
      </div>
      <p>Placed {{ time(order.created) }}</p>
      <b v-if="['Reserved', 'Ready'].includes(order.status)"
        >Held until {{ time(order.expires) }}</b
      >
      <div v-if="order.code" class="handoff">
        <small>Collection code</small>
        <strong>{{ order.code }}</strong>
        <p>Show this code at the pickup counter.</p>
      </div>
      <p v-if="order.tracking">Simulated tracking · {{ order.tracking }}</p>
      <small v-for="event in order.events" :key="event.state">
        {{ event.state }} · {{ time(event.changed) }}
      </small>
      <div v-for="line in order.lines" class="row spread" :key="line.id">
        <span>{{ line.qty }} × {{ line.name }}</span
        ><b>{{ currency(line.qty * line.price) }}</b>
      </div>
      <h3>{{ currency(order.total) }} CAD</h3>
      <GuestReceipt
        v-if="store.user && !store.user.handle && !['Expired', 'Cancelled'].includes(order.status)"
        :order="order"
      />
      <ItemReturns v-if="order.returns" :order="order" :key="order.returns.records.length" />
      <button
        v-if="['Reserved', 'Ready'].includes(order.status)"
        :disabled="busy"
        class="text"
        @click="confirm === order.id ? cancel('cancel', { id: order.id }) : (confirm = order.id)"
      >
        {{ confirm === order.id ? 'Confirm cancellation' : 'Cancel reservation' }}
      </button>
    </article>
    <template v-if="!store.orders.length && !store.mine.length && !store.visitHistory?.length">
      <h3>No reservations yet</h3>
      <button class="action" @click="open('')">Browse the collection</button>
    </template>
  </section>
</template>

<style scoped>
summary {
  cursor: pointer;
  font-weight: 650;
  padding: 12px 0;
}
.handoff {
  background: var(--tint);
  padding: 1rem;
  border-radius: var(--radius);
}
.handoff strong {
  display: block;
  font:
    700 1.6rem/1.5 ui-monospace,
    monospace;
  letter-spacing: 0.15em;
}
</style>
