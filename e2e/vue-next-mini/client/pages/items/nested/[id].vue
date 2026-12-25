<script>
export async function getServerSideProps({ req, fetchJSON }) {
  const todoList = await fetchJSON('/api/todo-list')
  return { item: todoList[req.params.id] }
}
</script>

<template>
  <p>{{ $serverSideProps.item }}</p>
  <p>
    <router-link to="/"> Go to the index </router-link>
  </p>
</template>
