<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { EditorNote } from '../../composables/useSongEditor'

const props = defineProps<{
  notes: EditorNote[]
  duration: number
  currentTime: number
  pixelsPerSecond: number
  selectedId: string | null
}>()
const emit = defineEmits<{
  select: [id: string]
  seek: [time: number]
}>()

const scroller = ref<HTMLElement | null>(null)
const manualUntil = ref(0)
let scrollTimer: number | undefined
const width = computed(() => Math.max(720, props.duration * props.pixelsPerSecond + 80))
const tickStep = computed(() => props.pixelsPerSecond >= 180 ? 1 : 5)
const ticks = computed(() => {
  const result: number[] = []
  for (let second = 0; second <= props.duration; second += tickStep.value) result.push(second)
  return result
})
const playheadLeft = computed(() => props.currentTime * props.pixelsPerSecond)

function format(seconds: number) {
  const minutes = Math.floor(seconds / 60)
  return `${minutes}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`
}
function seekFromPointer(event: PointerEvent) {
  const element = scroller.value
  if (!element) return
  const rect = element.getBoundingClientRect()
  emit('seek', Math.max(0, (event.clientX - rect.left + element.scrollLeft) / props.pixelsPerSecond))
}
function noteStyle(note: EditorNote) {
  return { left: `${note.time * props.pixelsPerSecond}px`, top: `${34 + note.lane * 48}px` }
}
function onScroll() {
  manualUntil.value = Date.now() + 2500
  if (scrollTimer) clearTimeout(scrollTimer)
  scrollTimer = window.setTimeout(() => { manualUntil.value = 0 }, 2500)
}
watch(() => props.currentTime, time => {
  const element = scroller.value
  if (!element || Date.now() < manualUntil.value) return
  const x = time * props.pixelsPerSecond
  if (x < element.scrollLeft + 80 || x > element.scrollLeft + element.clientWidth - 130) element.scrollLeft = Math.max(0, x - element.clientWidth * 0.35)
})
onBeforeUnmount(() => { if (scrollTimer) clearTimeout(scrollTimer) })
</script>

<template>
  <div ref="scroller" class="editor-timeline-scroll" @scroll.passive="onScroll" @pointerdown="seekFromPointer">
    <div class="editor-timeline" :style="{ width: `${width}px` }">
      <div class="timeline-ruler">
        <span v-for="tick in ticks" :key="tick" :style="{ left: `${tick * pixelsPerSecond}px` }">{{ format(tick) }}</span>
      </div>
      <div v-for="lane in 5" :key="lane" class="timeline-lane" :style="{ top: `${34 + (lane - 1) * 48}px` }">
        <span>LANE {{ lane }}</span>
      </div>
      <button
        v-for="note in notes"
        :key="note.id"
        class="timeline-note"
        :class="{ selected: note.id === selectedId }"
        :style="noteStyle(note)"
        :title="`Lane ${note.lane + 1} · ${note.time.toFixed(3)} s · ${Math.round(note.time * 1000)} ms`"
        type="button"
        @pointerdown.stop="emit('select', note.id)"
      />
      <div class="timeline-playhead" :style="{ left: `${playheadLeft}px` }" />
    </div>
  </div>
</template>
