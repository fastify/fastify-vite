<script>
export async function getServerSideProps({ req, fetchJSON }) {
  if (Math.random() > 0.5) {
    throw new Error('This error was intentionally thrown')
  }

  const todoList = await fetchJSON('/api/todo-list')
  return { item: todoList[req.params.id] }
}
</script>

<template>
  <p v-if="$error">Error: {{ $error }}</p>
  <p v-else>
    {{ $serverSideProps.item }}
  </p>
  <p>
    <router-link to="/"> Go to the index </router-link>
  </p>
</template>
