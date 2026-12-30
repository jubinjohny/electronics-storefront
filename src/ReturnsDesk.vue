<script setup>
import { computed, ref } from 'vue'
import { store, request, run, busy, notify, time, picture } from './shop.js'
import { outcomes, declineReasons, requiresInspection } from '../return-policy.js'

const queue = computed(() => store.desk.returns)
const review = ref(null)
function decide() {
  const decision = { ...review.value }
  run(async () => {
    await request('inspect-return', decision)
    review.value = null
    notify('Return recorded')
  })
}
</script>

<template>
  <div class="stack">
    <p class="brief">
      Match the return number, model and quantity at drop-off. Only inspected, resellable devices go
      back into available stock.
    </p>
    <p v-if="!queue.pending.length">No returns waiting for review.</p>
    <article v-for="item in queue.pending" :key="item.id" class="return-card stack">
      <div class="row">
        <img :src="picture(item.product)" alt="" />
        <div class="fill">
          <small>Return #{{ item.id.slice(0, 8) }} · {{ item.handle || 'Guest' }}</small>
          <h3>{{ item.qty }} × {{ item.name }}</h3>
          <p>{{ item.reason }}</p>
        </div>
      </div>
      <small>Order #{{ item.receipt.slice(0, 8) }} · {{ time(item.created) }}</small>
      <p v-if="item.mine">Another staff member must review your return.</p>
      <button
        v-else-if="review?.id !== item.id"
        class="soft"
        @click="review = { id: item.id, outcome: '', explanation: '' }"
      >
        Review return
      </button>
      <form v-else class="stack" @submit.prevent="decide">
        <label
          >Inspection outcome
          <select v-model="review.outcome" required>
            <option value="" disabled>Choose an outcome</option>
            <option v-if="!requiresInspection(item.reason)" value="Restocked">
              Received · resellable
            </option>
            <option value="Inspection">Received · keep off shelf</option>
            <option value="Declined">Decline return</option>
          </select>
        </label>
        <label v-if="review.outcome === 'Declined'"
          >Reason for declining
          <select v-model="review.explanation" required>
            <option disabled value="">Choose a reason</option>
            <option v-for="reason in declineReasons" :key="reason">{{ reason }}</option>
          </select>
        </label>
        <b v-if="review.outcome === 'Restocked'">Add {{ item.qty }} to available stock.</b>
        <p v-else-if="requiresInspection(item.reason)">
          Reported faults and damage require inspection. Keep these units off the shelf.
        </p>
        <p v-else>Available stock will stay unchanged.</p>
        <div class="row">
          <button
            class="action"
            :disabled="
              busy || !review.outcome || (review.outcome === 'Declined' && !review.explanation)
            "
          >
            Confirm outcome
          </button>
          <button type="button" class="text" @click="review = null">Back</button>
        </div>
      </form>
    </article>
    <template v-if="queue.recent.length">
      <h3>Recent decisions</h3>
      <div class="log" v-for="item in queue.recent" :key="item.id">
        <strong>{{ item.qty }} × {{ item.name }} · {{ outcomes[item.state] }}</strong>
        <p v-if="item.explanation">{{ item.explanation }}</p>
        <small>#{{ item.id.slice(0, 8) }} · {{ time(item.decided) }}</small>
      </div>
    </template>
  </div>
</template>

<style scoped>
.brief {
  background: var(--canvas);
  color: var(--muted);
  border-radius: var(--radius);
  padding: 14px;
}
.return-card {
  border: 1px solid var(--line);
  border-top: 4px solid var(--accent);
  border-radius: var(--radius);
  padding: 16px;
  gap: 0.75rem;
}
.fill {
  min-width: 0;
}
img {
  width: 80px;
  border-radius: 10px;
}
small {
  color: var(--muted);
}
.log {
  display: grid;
  gap: 4px;
  padding-bottom: 0.6rem;
  border-bottom: 1px solid var(--line);
}
</style>
