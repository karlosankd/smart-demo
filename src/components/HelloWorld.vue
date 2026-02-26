<template>
  <div class="hello">
    <h2>{{ msg }}</h2>
    <button @click="increment">Count is: {{ count }}</button>
    <button @click="fetchData">Fetch Data</button>
    <pre v-if="data">{{ data }}</pre>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useCounterStore } from '@/stores/counter';
import axios from 'axios';

const props = defineProps<{
  msg: string;
}>();

const counterStore = useCounterStore();
const count = ref(counterStore.count);
const data = ref<string | null>(null);

function increment() {
  counterStore.increment();
  count.value = counterStore.count;
}

async function fetchData() {
  try {
    const response = await axios.get('/endpoint'); // replace with your endpoint
    data.value = JSON.stringify(response.data, null, 2);
  } catch (error) {
    data.value = `Error: ${error}`;
  }
}
</script>

<style scoped>
.hello {
  margin-top: 20px;
}
button {
  margin-right: 10px;
}
pre {
  background: #f4f4f4;
  padding: 10px;
}
</style>