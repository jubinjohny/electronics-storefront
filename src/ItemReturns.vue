<script setup>
import { computed, ref } from 'vue'
import { CornerUpLeft, PackageOpen } from '@lucide/vue'
import { busy, request, run, notify, time, picture } from './shop.js'
import { reasons, outcomes } from '../return-policy.js'

const props = defineProps({ order: { type: Object, required: true } })
const options = computed(() => props.order.returns)
const draft = ref(null)
const withdrawal = ref('')
const line = computed(() =>
  options.value.choices.find((choice) => choice.id === draft.value?.product),
)
const itemName = (id) => props.order.lines.find((item) => item.id === id).name
function start() {
  withdrawal.value = ''
  draft.value = { product: options.value.choices[0].id, qty: 1, reason: '' }
}
function submit() {
  if (!line.value) return
  run(async () => {
    await request('return', {
      ...draft.value,
      order: props.order.id,
      revision: line.value.revision,
    })
    draft.value = null
    notify('Return requested')
  })
}
function withdraw(id) {
  if (withdrawal.value !== id) {
    withdrawal.value = id
    draft.value = null
    return
  }
  run(async () => {
    await request('withdraw-return', { id })
    withdrawal.value = ''
    notify('Return withdrawn')
  })
}
</script>

<template>
  <section class="returns stack" aria-label="Item returns">
    <div class="row">
      <span class="symbol"><CornerUpLeft /></span>
      <div class="fill">
        <strong>Returns</strong>
        <p v-if="options.closed">The 14-day return window has ended.</p>
        <p v-else-if="options.choices.length">Request by {{ time(options.until) }}</p>
      </div>
    </div>

    <article class="slip stack" v-for="item in options.records" :key="item.id">
      <div class="row">
        <img :src="picture(item.product)" alt="" />
        <div class="fill">
          <b>{{ item.qty }} × {{ itemName(item.product) }}</b>
          <p>#{{ item.id.slice(0, 8) }} · {{ item.reason }}</p>
        </div>
      </div>
      <div>
        <strong>{{ outcomes[item.state] }}</strong>
        <p v-if="item.explanation">{{ item.explanation }}</p>
        <p>{{ time(item.decided || item.created) }}</p>
      </div>
      <template v-if="item.state === 'Requested'">
        <p>Bring the device and this return number to the simulated returns desk.</p>
        <div class="row">
          <button class="text" :disabled="busy" @click="withdraw(item.id)">
            {{ withdrawal === item.id ? 'Confirm withdrawal' : 'Withdraw return' }}
          </button>
          <button v-if="withdrawal === item.id" class="text" @click="withdrawal = ''">
            Keep request
          </button>
        </div>
      </template>
    </article>

    <template v-if="options.choices.length">
      <button v-if="!draft" class="soft" @click="start"><PackageOpen /> Start a return</button>
      <form v-else class="slip stack" @submit.prevent="submit">
        <label
          >Device
          <select v-model="draft.product" @change="draft.qty = 1" required>
            <option v-for="choice in options.choices" :key="choice.id" :value="choice.id">
              {{ choice.name }} · {{ choice.remaining }} eligible
            </option>
          </select>
        </label>
        <label v-if="line"
          >Quantity to return
          <select v-model="draft.qty">
            <option v-for="qty in line.remaining" :key="qty" :value="qty">{{ qty }}</option>
          </select>
        </label>
        <label
          >Reason for return
          <select v-model="draft.reason" required>
            <option value="" disabled>Choose a reason</option>
            <option v-for="reason in reasons" :key="reason">{{ reason }}</option>
          </select>
        </label>
        <p>
          The returns desk checks each device before it goes back into stock. This demo issues no
          refunds.
        </p>
        <button
          class="action"
          :disabled="busy || !line || draft.qty > line.remaining || !draft.reason"
        >
          Request return
        </button>
        <button type="button" class="text" @click="draft = null">Never mind</button>
      </form>
    </template>
  </section>
</template>

<style scoped>
.returns {
  border-top: 1px dashed #bcb9d8;
  padding-top: 1rem;
}
.symbol {
  display: grid;
  place-items: center;
  border-radius: 50%;
  width: 40px;
  height: 40px;
  background: var(--accent);
}
.slip {
  padding: 14px;
  border-radius: 12px;
  background: white;
  gap: 0.75rem;
}
img {
  width: 64px;
  border-radius: 8px;
}
p {
  color: var(--muted);
  font-size: 0.89rem;
}
.fill {
  min-width: 0;
}
</style>
