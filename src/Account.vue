<script setup>
import { ref } from 'vue'
import { store, open, identify, busy, notify, run } from './shop.js'
const create = ref(!!store.user && !store.user.handle),
  handle = ref(''),
  password = ref('')
function submit() {
  run(async () => {
    await identify(create.value ? 'register' : 'login', {
      handle: handle.value,
      password: password.value,
    })
    open('')
    notify('Signed in as ' + store.user.handle)
  })
}
function logout() {
  run(async () => {
    await identify('logout')
    open('')
    notify('Signed out')
  })
}
</script>
<template>
  <section class="stack">
    <template v-if="store.user">
      <h3>{{ store.user.handle || 'Guest session' }}</h3>
      <button class="action" @click="open('Orders')">Orders and visits</button>
      <p v-if="!store.user.handle">
        Guest reservations stay in this session. Signing out ends access to them.
      </p>
      <button :disabled="busy" class="soft" @click="logout">
        {{ store.user.handle ? 'Sign out' : 'End guest session' }}
      </button>
    </template>
    <form v-if="!store.user?.handle" class="stack" @submit.prevent="submit">
      <h3>{{ create ? 'Create a local account' : 'Sign in' }}</h3>
      <p v-if="store.user && create">
        Your new account keeps this guest session’s reservations, visits and cart.
      </p>
      <p v-else-if="store.user">
        Signing in moves this cart to your existing account and ends access to guest reservations
        and visits.
      </p>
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
          v-model="password"
          :autocomplete="create ? 'new-password' : 'current-password'"
          type="password"
          required
          minlength="10"
          maxlength="128"
      /></label>
      <button class="action" :disabled="busy">{{ create ? 'Create account' : 'Sign in' }}</button>
      <button type="button" class="text" @click="create = !create">
        {{ create ? 'Already registered? Sign in' : 'Create an account' }}
      </button>
    </form>
  </section>
</template>
