<template>
  <section class="catalog">
    <h2>Browse the collection</h2>
    <nav aria-label="Product gallery">
      <router-link to="/product">
        <img src="/assets/item-1-1.svg" alt="" />
        Camera Phone
      </router-link>
      <router-link to="/product2">
        <img src="/assets/item-2-1.svg" alt="" />
        Travel Phone
      </router-link>
      <router-link to="/product3">
        <img src="/assets/item-3-1.svg" alt="" />
        Compact Phone
      </router-link>
      <router-link to="/product4">
        <img src="/assets/item-4-1.svg" alt="" />
        Studio Laptop
      </router-link>
      <router-link to="/product5">
        <img src="/assets/item-5-1.svg" alt="" />
        Travel Laptop
      </router-link>
    </nav>
  </section>
</template>

<style scoped>
.catalog {
  margin: 3rem 8%;
  text-align: left;
}
nav {
  display: grid;
  gap: 1.25rem;
  grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
}
img {
  display: block;
  width: 100%;
  border-radius: 0.75rem;
  margin: 0.75rem 0;
}
a {
  color: #13263b;
  font-weight: 700;
}
a:hover {
  color: #13736a;
}
</style>
