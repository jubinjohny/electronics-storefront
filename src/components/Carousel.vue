<template>
  <section class="intro">
    <div>
      <small>STUDENT PROJECT · DEMO CATALOG</small>
      <h1>Phones and laptops</h1>
      <p>Compare five fictional devices and try a simulated checkout.</p>
      <router-link to="/product">Explore the camera phone →</router-link>
    </div>
    <img src="/assets/item-1-1.svg" alt="Illustration of the camera phone" />
  </section>
</template>

<style scoped>
.intro {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 2rem;
  padding: 3rem 8%;
  background: #13263b;
  color: #fff;
  text-align: left;
}
.intro div {
  flex: 1 1 20rem;
}
.intro small,
.intro a {
  color: #86efcb;
}
.intro h1 {
  font-size: clamp(2.2rem, 5vw, 4.25rem);
  font-weight: 700;
  margin: 1rem 0;
}
.intro img {
  width: min(100%, 26rem);
  border-radius: 1rem;
}
</style>
