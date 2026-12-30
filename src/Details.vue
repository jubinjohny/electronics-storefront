<script setup>
import { ref, computed, watch } from 'vue'
import { Star, Heart, CalendarDays } from '@lucide/vue'
import {
  current as p,
  store,
  visitName,
  picture,
  currency,
  bag,
  toggle,
  busy,
  add,
  addIssue,
  open,
  run,
  request,
  identify,
  notify,
  time,
} from './shop.js'
const view = ref(1),
  slot = ref('')
const rows = computed(() => store.reviews.filter((r) => r.product === p.value.id))
const own = rows.value.find((r) => r.handle === store.user?.handle)
const comment = ref(own?.comment || ''),
  score = ref(own?.rating || 5)
const existing = computed(() => store.mine.find((v) => v.product === p.value.id))
watch(
  () => existing.value?.revision,
  () => {
    slot.value = ''
  },
)
watch(
  () => store.slots,
  (times) => {
    if (!times.includes(slot.value)) slot.value = ''
  },
)
function reserve() {
  const visit = {
    product: p.value.id,
    starts: slot.value,
    expected: existing.value?.starts ?? null,
    revision: existing.value?.revision ?? null,
  }
  run(async () => {
    if (!store.user) await identify('guest')
    await request('visit', visit)
    open('Orders')
    notify('Visit scheduled')
  })
}
function publish() {
  run(async () => {
    await request('review', {
      product: p.value.id,
      rating: score.value,
      comment: comment.value.trim(),
    })
    notify('Review saved')
  })
}
</script>
<template>
  <article class="stack">
    <img class="hero-photo" :src="picture(p.id, view)" :alt="p.name + ' illustration ' + view" />
    <div class="thumbs">
      <button
        v-for="n in 4"
        :key="n"
        :aria-label="'View ' + n"
        :aria-pressed="view === n"
        @click="view = n"
      >
        <img :src="picture(p.id, n)" alt="" />
      </button>
    </div>
    <div class="row spread">
      <b>{{ p.kind }} · {{ p.specs[3] }}</b>
      <b>{{ currency(p.price) }}</b>
    </div>
    <p>{{ p.description }}</p>
    <dl class="specs">
      <div v-for="(spec, i) in p.specs" :key="i">
        <dt>{{ store.units[i] }}</dt>
        <dd>{{ spec }}</dd>
      </div>
    </dl>
    <div class="row">
      <button class="action fill" @click="add(p)" :disabled="busy || !!addIssue(p)">
        {{ addIssue(p) || 'Add to cart' }}
      </button>
      <button class="soft" @click="toggle('saved', p.id)" :aria-pressed="bag.saved.includes(p.id)">
        <Heart /> {{ bag.saved.includes(p.id) ? 'Saved' : 'Save' }}
      </button>
    </div>
    <form class="block stack" @submit.prevent="reserve">
      <h3 class="row"><CalendarDays /> {{ existing ? 'Reschedule' : 'Book' }} a {{ visitName }}</h3>
      <p v-if="existing">Current visit · {{ time(existing.starts) }}</p>
      <label
        >Available times · {{ store.timeZone }}<select v-model="slot" required>
          <option value="" disabled>
            {{ store.slots.length ? 'Choose a time' : 'No times available' }}
          </option>
          <option v-for="s in store.slots" :key="s" :value="s">{{ time(s) }}</option>
        </select></label
      >
      <button class="soft" :disabled="busy || !store.slots.includes(slot)">
        {{ existing ? 'Change time' : 'Confirm visit' }}
      </button>
    </form>
    <h3>Reviews ({{ rows.length }})</h3>
    <p v-if="!rows.length">Be the first to review this item.</p>
    <div v-for="r in rows" :key="r.handle" class="block">
      <b class="row"><Star /> {{ r.rating }} / 5 · {{ r.handle }}</b>
      <p>{{ r.comment }}</p>
    </div>
    <button v-if="!store.user?.handle" class="soft" @click="open('Account')">
      Sign in to review
    </button>
    <form v-else class="stack" @submit.prevent="publish">
      <label
        >Your rating<select v-model.number="score">
          <option v-for="n in [5, 4, 3, 2, 1]" :key="n" :value="n">{{ n }} / 5</option>
        </select></label
      >
      <label
        >Your review<textarea v-model="comment" required minlength="2" maxlength="500"></textarea>
      </label>
      <button class="soft" :disabled="busy || comment.trim().length < 2">Save review</button>
    </form>
  </article>
</template>
