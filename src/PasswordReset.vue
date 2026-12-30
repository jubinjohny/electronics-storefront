<script setup>
import { ref, onMounted } from 'vue'
import { busy, run, request, notify, problem } from './shop.js'

const handle = defineModel({ type: String, required: true })
const emit = defineEmits(['back'])
const code = ref(''),
  password = ref(''),
  confirmation = ref('')
const heading = ref(null)
onMounted(() => heading.value.focus())

function submit() {
  if (password.value !== confirmation.value) {
    problem.value = 'The two passwords must match.'
    return
  }
  run(async () => {
    await request('reset', {
      handle: handle.value,
      code: code.value,
      newPassword: password.value,
    })
    emit('back')
    notify('Password reset. Sign in with your new password.')
  })
}
</script>

<template>
  <form class="stack" @submit.prevent="submit">
    <h3 ref="heading" tabindex="-1">Reset your password</h3>
    <p>
      Ask the local store operator for a one-time code. It expires after 10 minutes. Resetting your
      password signs you out on all devices.
    </p>
    <label
      >Username
      <input v-model.trim="handle" autocomplete="username" required minlength="3" maxlength="32" />
    </label>
    <label
      >Reset code
      <input
        type="password"
        autocomplete="one-time-code"
        v-model.trim="code"
        required
        autocapitalize="none"
        spellcheck="false"
      />
    </label>
    <label
      >New password · 10–128 characters
      <input
        type="password"
        autocomplete="new-password"
        v-model="password"
        required
        minlength="10"
        maxlength="128"
      />
    </label>
    <label
      >Confirm new password
      <input
        type="password"
        autocomplete="new-password"
        v-model="confirmation"
        required
        minlength="10"
        maxlength="128"
      />
    </label>
    <button class="action" :disabled="busy">Reset password</button>
    <button type="button" class="text" :disabled="busy" @click="emit('back')">
      Back to sign in
    </button>
  </form>
</template>
