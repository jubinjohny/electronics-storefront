<template>
  <footer>
    <nav aria-label="Footer">
      <router-link to="/">Home</router-link>
      <router-link to="/product">Camera Phone</router-link>
      <router-link to="/product2">Travel Phone</router-link>
      <router-link to="/product3">Compact Phone</router-link>
      <router-link to="/product4">Studio Laptop</router-link>
      <router-link to="/product5">Travel Laptop</router-link>
      <router-link to="/about">About the demo</router-link>
    </nav>
    <p>Demo only. No payments or deliveries.</p>
    <small>Copyright © All Rights Reserved 2022</small>
  </footer>
</template>

<style scoped>
footer {
  padding: 2rem;
  background: #13263b;
  color: #fff;
}
nav {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.5rem 1.25rem;
}
a {
  color: #86efcb;
}
p {
  margin: 1.5rem 0 0;
}
</style>
