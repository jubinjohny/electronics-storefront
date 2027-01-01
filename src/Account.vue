<script setup>
import CloseAccount from './CloseAccount.vue'
import PasswordReset from './PasswordReset.vue'
import { computed, ref } from 'vue'
import {
  problem,
  store,
  bag,
  open,
  identify,
  busy,
  notify,
  run,
  panel,
  time,
  checkoutSignIn,
} from './shop.js'
const mode = ref(store.user && !store.user.handle ? 'register' : 'login')
const create = computed(() => mode.value === 'register')
const recovering = computed(() => mode.value === 'reset')
const handle = ref(''),
  password = ref(''),
  confirmEnd = ref(false)
const guestHolds = computed(
  () =>
    !store.user?.handle &&
    (store.mine.length ||
      store.orders.some((order) => ['Reserved', 'Ready'].includes(order.status))),
)
const guestHistory = computed(
  () => !store.user?.handle && (store.mine.length || store.orders.length || store.visitHistory?.length),
)
const logoutLabel = computed(() => {
  if (store.user?.handle) return 'Sign out'
  if (!confirmEnd.value || !guestHistory.value) return 'End guest session'
  return guestHolds.value ? 'Cancel holds and end session' : 'Lose guest history and end session'
})
function changeForm(next) {
  problem.value = ''
  password.value = ''
  mode.value = next
}
function submit() {
  run(async () => {
    await identify(create.value ? 'register' : 'login', {
      handle: handle.value,
      password: password.value,
    })
    if (panel.value === 'Account') open(bag.request || checkoutSignIn.value ? 'Cart' : '')
    notify('Signed in as ' + store.user.handle)
  })
}
function logout() {
  if (guestHistory.value && !confirmEnd.value) {
    confirmEnd.value = true
    return
  }
  run(async () => {
    await identify('logout')
    open('')
    notify('Signed out')
  })
}
</script>
<template>
  <section class="stack">
    <template v-if="store.user && !recovering">
      <button v-if="store.desk" class="soft" @click="open('Store operations')">
        Store operations
      </button>
      <h3>{{ store.user.handle || 'Guest session' }}</h3>
      <button class="action" @click="open('Orders')">Orders and visits</button>
      <p v-if="!store.user.handle">
        Guest access ends {{ time(store.user.guestExpires) }}. Ending this session cancels
        unshipped holds and upcoming visits. You lose access to guest receipts and returns.
        <template v-if="store.orders.some((order) => order.claimExpiry)">
          Signing in or ending this session early also revokes saved receipt codes.
        </template>
      </p>
      <button :disabled="busy" class="soft" @click="logout">
        {{ logoutLabel }}
      </button>
      <CloseAccount v-if="store.user.handle && !store.desk" />
    </template>
    <PasswordReset v-if="recovering" v-model="handle" @back="changeForm('login')" />
    <form v-else-if="!store.user?.handle" class="stack" @submit.prevent="submit">
      <h3>{{ create ? 'Create a local account' : 'Sign in' }}</h3>
      <p v-if="store.user && create">
        Your new account keeps this guest session’s orders, returns, visits and cart.
      </p>
      <p v-else-if="store.user">Signing in transfers this cart and ends the guest session.</p>
      <p>Your username appears beside reviews. Use a test password on this local demo.</p>
      <label
        >Username<input
          autocomplete="username"
          required
          v-model.trim="handle"
          pattern="[a-zA-Z0-9_.\-]{3,32}"
          minlength="3"
          maxlength="32"
      /></label>
      <label
        >Password · 10 or more characters<input
          :key="mode"
          v-model="password"
          :autocomplete="create ? 'new-password' : 'current-password'"
          type="password"
          required
          minlength="10"
          maxlength="128"
      /></label>
      <label class="row" v-if="!create && guestHistory">
        <input type="checkbox" required />
        <span>
          I understand that signing in to an existing account ends access to guest history and returns.
          <template v-if="guestHolds">It also cancels unshipped holds and upcoming visits.</template>
        </span>
      </label>
      <button class="action" :disabled="busy">{{ create ? 'Create account' : 'Sign in' }}</button>
      <button type="button" v-if="!create" class="text" :disabled="busy" @click="changeForm('reset')">
        Forgot password?
      </button>
      <button
        type="button"
        class="text"
        :disabled="busy"
        @click="changeForm(create ? 'login' : 'register')"
      >
        {{ create ? 'Already registered? Sign in' : 'Create an account' }}
      </button>
    </form>
  </section>
</template>
