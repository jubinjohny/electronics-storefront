<script setup>
import { ref } from 'vue'
import { store, open, time, currency, busy, request, run, notify, visitName } from './shop.js'
const confirm = ref('')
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
    <template v-if="store.user && !store.user.handle">
      <p>Guest reservations and visits are cancelled when this session ends.</p>
      <button class="soft" @click="open('Account')">Create an account to keep guest history</button>
    </template>
    <article v-for="visit in store.mine" :key="visit.starts" class="block stack">
      <h3>{{ store.products.find((p) => p.id === visit.product)?.name }} · {{ visitName }}</h3>
      <b>{{ time(visit.starts) }}</b>
      <div class="row">
        <button class="soft" @click="open('Details', visit.product)">Reschedule</button>
        <button
          class="text"
          :disabled="busy"
          @click="
            confirm === visit.starts
              ? cancel('visit', { product: visit.product, starts: null, expected: visit.starts })
              : (confirm = visit.starts)
          "
        >
          {{ confirm === visit.starts ? 'Confirm cancellation' : 'Cancel visit' }}
        </button>
      </div>
    </article>
    <article v-for="order in store.orders" :key="order.id" class="block stack">
      <div class="row spread">
        <strong>#{{ order.id.slice(0, 8) }}</strong
        ><small>{{ order.status }} · {{ order.method }}</small>
      </div>
      <p>Placed {{ time(order.created) }}</p>
      <b v-if="order.status === 'Reserved'">Held until {{ time(order.expires) }}</b>
      <div v-for="line in order.lines" class="row spread" :key="line.id">
        <span>{{ line.qty }} × {{ line.name }}</span
        ><b>{{ currency(line.qty * line.price) }}</b>
      </div>
      <h3>{{ currency(order.total) }} CAD</h3>
      <button
        v-if="order.status === 'Reserved'"
        :disabled="busy"
        class="text"
        @click="confirm === order.id ? cancel('cancel', { id: order.id }) : (confirm = order.id)"
      >
        {{ confirm === order.id ? 'Confirm cancellation' : 'Cancel reservation' }}
      </button>
    </article>
    <template v-if="!store.orders.length && !store.mine.length">
      <h3>No reservations yet</h3>
      <button class="action" @click="open('')">Browse the collection</button>
    </template>
  </section>
</template>
