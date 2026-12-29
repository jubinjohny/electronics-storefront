import { createApp } from 'vue'
import Storefront from './Storefront.vue'
import { store } from './shop.js'
import './style.css'
document.title = store.brand + ' · ' + store.label
document.documentElement.dataset.store = store.mode
createApp(Storefront).mount('#app')
