<script setup>
import { ref, watch } from 'vue'
import { busy, notify, request, run, time } from './shop.js'

const props = defineProps({ order: { type: Object, required: true } })
const code = ref('')
const field = ref(null)
watch(() => props.order.claimExpiry, () => { code.value = '' }, { flush: 'sync' })

function issue(revoke) {
  run(async () => {
    code.value = ''
    const result = await request('receipt-code', { order: props.order.id, revoke })
    if (revoke) notify('Receipt code revoked')
    else code.value = result.privateCode
  })
}
</script>

<template>
  <details @toggle="!$event.target.open && (code = '')">
    <summary>Keep this receipt after guest access ends</summary>
    <div class="stack">
      <p>
        Save a private code now. After this guest session expires and the order is delivered or
        collected, sign in to a customer account and choose Orders → Recover a guest receipt.
      </p>
      <p>
        Anyone with the code can claim this one receipt and its returns. Keep it private.
        Signing in or ending this session early revokes the code. Return deadlines stay the same.
      </p>
      <p v-if="order.claimExpiry">Code expires {{ time(order.claimExpiry) }}.</p>
      <template v-if="code">
        <label>
          Private receipt code · shown once
          <textarea ref="field" readonly :value="code" spellcheck="false" autocomplete="off"
            @focus="$event.target.select()"></textarea>
        </label>
        <button class="soft" @click="field.focus(); field.select()">Select code to copy</button>
        <button class="text" @click="code = ''">Hide code</button>
      </template>
      <button v-else class="soft" :disabled="busy" @click="issue(false)">
        {{ order.claimExpiry ? 'Replace and invalidate old code' : 'Create 30-day receipt code' }}
      </button>
      <button v-if="order.claimExpiry" class="text" :disabled="busy" @click="issue(true)">
        Revoke receipt code
      </button>
    </div>
  </details>
</template>

<style scoped>
summary {
  cursor: pointer;
  font-weight: 650;
  padding: 12px 0;
}
textarea {
  font-family: ui-monospace, monospace;
  overflow-wrap: anywhere;
}
</style>
