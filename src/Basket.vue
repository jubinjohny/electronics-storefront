<script setup>
import { Minus, Plus, Trash2 } from '@lucide/vue'
import { limits } from '../limits.js'
import {
  store,
  bag,
  busy,
  lines,
  quantity,
  remaining,
  count,
  addIssue,
  picture,
  total,
  time,
  currency,
  checkout,
  run,
  open,
} from './shop.js'
</script>
<template>
  <section class="stack">
    <template v-if="lines.length">
      <p v-if="bag.request && !busy" class="error">
        The previous attempt may have been saved. Retry to retrieve its receipt without placing a
        second order.
        <span v-if="bag.next">Your new items will return to the cart after recovery.</span>
      </p>
      <p v-if="!bag.request && count > remaining.total" class="error">
        You can reserve {{ remaining.total }} more devices. Reduce the cart or cancel an active
        reservation.
      </p>
      <article class="line" v-for="p in lines" :key="p.id">
        <img :src="picture(p.id)" alt="" />
        <div>
          <button class="text" @click="open('Details', p.id)">{{ p.name }}</button>
          <div class="row">
            <button
              class="icon"
              :aria-label="'Decrease ' + p.name"
              :disabled="busy || !!bag.request || p.qty === 1"
              @click="quantity(p, p.qty - 1)"
            >
              <Minus />
            </button>
            <strong>{{ p.qty }}</strong>
            <button
              class="icon"
              :aria-label="'Increase ' + p.name"
              :disabled="busy || !!addIssue(p)"
              @click="quantity(p, p.qty + 1)"
            >
              <Plus />
            </button>
            <button
              class="icon"
              :aria-label="'Remove ' + p.name"
              :disabled="busy || !!bag.request"
              @click="quantity(p, 0)"
            >
              <Trash2 />
            </button>
          </div>
          <p v-if="!bag.request && p.qty > remaining.model(p.id)" class="error">
            You can reserve {{ remaining.model(p.id) }} more of this model. Reduce the quantity or
            remove it.
          </p>
          <p v-else-if="!bag.request && p.qty > p.stock" class="error">
            Only {{ p.stock }} available. Reduce the quantity or remove this item.
          </p>
        </div>
        <b>{{ currency(p.price * p.qty) }}</b>
      </article>
      <label
        >Handoff<select v-model="bag.method" :disabled="busy || !!bag.request">
          <option>Pickup</option>
          <option>Delivery</option>
        </select></label
      >
      <div class="row spread">
        <b>Subtotal · CAD</b>
        <h3>{{ currency(total) }}</h3>
      </div>
      <p>
        Limit of {{ limits.perModel }} per model and {{ limits.total }} devices across active
        reservations.
      </p>
      <p>
        Uncollected and unshipped holds expire in {{ store.holdHours }} hours. No charges, taxes or
        real deliveries.
      </p>
      <p v-if="!store.user?.handle">
        <template v-if="store.user">Guest access ends {{ time(store.user.guestExpires) }}.</template>
        <template v-else>Guest access lasts seven days.</template>
        Create an account before it ends to use the full 14-day return window.
      </p>
      <button
        class="action"
        :disabled="
          busy ||
          (!bag.request &&
            (count > remaining.total ||
              lines.some((p) => p.qty > Math.min(p.stock, remaining.model(p.id)))))
        "
        @click="run(checkout)"
      >
        {{
          busy
            ? 'Saving…'
            : bag.request
              ? 'Recover receipt'
              : store.user?.handle
                ? 'Confirm reservation'
                : 'Confirm as guest'
        }}
      </button>
      <button v-if="!store.user?.handle" class="text" @click="open('Account')">
        {{
          store.user ? 'Create an account to keep guest history' : 'Sign in to keep your history'
        }}
      </button>
    </template>
    <template v-else
      ><h3>Your cart is empty</h3>
      <button class="action" @click="open('')">Keep browsing</button></template
    >
  </section>
</template>
