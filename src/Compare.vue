<script setup>
import { computed } from 'vue'
import { store, picture, bag, currency, toggle, open } from './shop.js'
const chosen = computed(() => store.products.filter((p) => bag.compare.includes(p.id)))
</script>
<template>
  <section class="stack">
    <p v-if="chosen.length < 2">Choose two or three products to compare.</p>
    <div class="comparison" v-if="chosen.length">
      <table>
        <thead>
          <tr>
            <th scope="col">Specs</th>
            <th v-for="p in chosen" :key="p.id" scope="col">
              <button @click="open('Details', p.id)">
                <img :src="picture(p.id)" alt="" />{{ p.name }}
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Price</th>
            <td v-for="p in chosen" :key="p.id">{{ currency(p.price) }}</td>
          </tr>
          <tr v-for="(unit, i) in store.units" :key="unit">
            <th scope="row">{{ unit }}</th>
            <td v-for="p in chosen" :key="p.id">{{ p.specs[i] }}</td>
          </tr>
          <tr>
            <th scope="row">In stock</th>
            <td v-for="p in chosen" :key="p.id">{{ p.stock }}</td>
          </tr>
          <tr>
            <td></td>
            <td v-for="p in chosen" :key="p.id">
              <button class="text" @click="toggle('compare', p.id)">Remove</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <button class="soft" @click="open('')">Back to collection</button>
  </section>
</template>
