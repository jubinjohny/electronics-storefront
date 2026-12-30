<script setup>
import { ref } from 'vue'
import { busy, identify, notify, open, problem, run, store } from './shop.js'

const password = ref('')
const confirmed = ref(false)
function reset() {
  password.value = ''
  confirmed.value = false
  problem.value = ''
}
function submit() {
  if (!confirmed.value) return
  run(async () => {
    const input = { password: password.value, confirmed: confirmed.value }
    reset()
    const cleared = await identify('close-account', input)
    open('')
    notify(cleared ? 'Account closed' : 'Account closed. Clear site data on this browser.')
  })
}
</script>

<template>
  <details @toggle="!$event.target.open && reset()">
    <summary @click="reset">Close my account</summary>
    <form class="stack" @submit.prevent="submit">
      <p>
        Permanently remove the username {{ store.user.handle }}, password and public reviews.
        This signs you out everywhere. Past transactions and visits stay on file
        under an internal ID.
      </p>
      <p>
        Finish or cancel your orders and visits first. Wait for pending returns and open return windows to end.
        Close other tabs. Clear site data on other devices to remove local selections.
      </p>
      <label>Current password
        <input v-model="password" type="password" autocomplete="current-password" required
          minlength="10" maxlength="128" :disabled="busy" />
      </label>
      <label class="row">
        <input v-model="confirmed" type="checkbox" required :disabled="busy" />
        <span>I understand this cannot be undone.</span>
      </label>
      <button class="soft" :disabled="busy || !confirmed || !password">Permanently close account</button>
    </form>
  </details>
</template>

<style scoped>
summary { cursor: pointer; padding: 14px 0; font-weight: 600; }
button { color: #942821; }
</style>
