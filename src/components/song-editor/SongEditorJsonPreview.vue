<script setup lang="ts">
defineProps<{ json: string; copied: boolean }>()
const emit = defineEmits<{ copy: []; download: [] }>()
</script>

<template>
  <section class="editor-json">
    <div class="editor-section-header"><h3>JSON Preview</h3><div><button type="button" @click="emit('copy')">{{ copied ? 'JSON copied' : 'Copy JSON' }}</button><button type="button" @click="emit('download')">Download JSON</button></div></div>
    <pre>{{ json }}</pre>
  </section>
</template>
