<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import SongEditorJsonPreview from '../components/song-editor/SongEditorJsonPreview.vue'
import SongEditorTimeline from '../components/song-editor/SongEditorTimeline.vue'
import { useSongEditor } from '../composables/useSongEditor'
import type { Lane } from '../game/songTypes'

const emit = defineEmits<{ exit: [] }>()
const editor = useSongEditor()
const zoom = ref(100)
const copied = ref(false)
const importMessage = ref('')
const audioElement = ref<HTMLAudioElement | null>(null)
const laneKeys = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG'] as const
const selectedTime = computed({
  get: () => editor.selectedNote.value?.time ?? 0,
  set: (time: number) => { if (editor.selectedNote.value) editor.updateNote(editor.selectedNote.value.id, { time }) },
})
const selectedLane = computed({
  get: () => editor.selectedNote.value?.lane ?? 0,
  set: (lane: Lane) => { if (editor.selectedNote.value) editor.updateNote(editor.selectedNote.value.id, { lane }) },
})

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60)
  const wholeSeconds = Math.floor(seconds % 60)
  const milliseconds = Math.floor((seconds % 1) * 1000)
  return `${minutes.toString().padStart(2, '0')}:${wholeSeconds.toString().padStart(2, '0')}.${milliseconds.toString().padStart(3, '0')}`
}
function isFormTarget(target: EventTarget | null) {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement
}
function onKeyDown(event: KeyboardEvent) {
  if (isFormTarget(event.target)) return
  if (event.repeat) return
  if (event.code === 'Space') {
    event.preventDefault()
    editor.togglePlayback()
    return
  }
  if ((event.ctrlKey || event.metaKey) && event.code === 'KeyZ') {
    event.preventDefault()
    if (event.shiftKey) editor.redo()
    else editor.undo()
    return
  }
  if ((event.ctrlKey || event.metaKey) && event.code === 'KeyY') {
    event.preventDefault()
    editor.redo()
    return
  }
  if (event.code === 'Delete' || event.code === 'Backspace') {
    event.preventDefault()
    editor.deleteSelected()
    return
  }
  if (editor.selectedNote.value && (event.code === 'ArrowLeft' || event.code === 'ArrowRight')) {
    event.preventDefault()
    const direction = event.code === 'ArrowLeft' ? -1 : 1
    editor.updateNote(editor.selectedNote.value.id, { time: editor.selectedNote.value.time + direction * (event.shiftKey ? 0.01 : 0.001) })
    return
  }
  const lane = laneKeys.indexOf(event.code as typeof laneKeys[number])
  if (lane >= 0) {
    event.preventDefault()
    editor.addNote(lane as Lane)
  }
}
function onAudioFile(event: Event) {
  const file = (event.currentTarget as HTMLInputElement).files?.[0]
  if (file) editor.selectAudio(file)
}
async function onChartFile(event: Event) {
  const file = (event.currentTarget as HTMLInputElement).files?.[0]
  if (!file) return
  importMessage.value = editor.importChart(await file.text()) ? 'Chart loaded' : 'Invalid chart JSON'
}
async function copyJson() {
  try {
    await editor.copy()
    copied.value = true
    window.setTimeout(() => { copied.value = false }, 1500)
  } catch { importMessage.value = 'Clipboard unavailable' }
}
function clearNotes() {
  if (window.confirm('Clear all notes?')) editor.clearNotes()
}
function leave() { emit('exit') }

watch(audioElement, element => { editor.audio.value = element }, { immediate: true })
onMounted(() => window.addEventListener('keydown', onKeyDown))
onBeforeUnmount(() => { window.removeEventListener('keydown', onKeyDown); editor.stopPlayback() })
</script>

<template>
  <main class="app-shell song-editor-page">
    <header class="topbar"><div><p class="eyebrow">RHYTHM TOOLS</p><h1>SONG EDITOR</h1></div><button type="button" class="back-button" @click="leave">← BACK TO GAME</button></header>
    <section class="editor-panel">
      <div class="editor-section-header"><h2>Audio</h2><label class="editor-file"><input type="file" accept="audio/mpeg,audio/wav,audio/ogg,audio/*" @change="onAudioFile" />Select audio</label></div>
      <audio ref="audioElement" :src="editor.audioUrl.value" preload="metadata" @loadedmetadata="editor.onLoadedMetadata" @timeupdate="editor.onTimeUpdate" />
      <p class="editor-meta">{{ editor.audioUrl.value ? editor.songName.value : 'No file selected' }} · {{ formatTime(editor.currentTime.value) }} / {{ formatTime(editor.duration.value) }}</p>
      <div class="editor-controls">
        <button type="button" :disabled="!editor.audioUrl.value" @click="editor.playPlayback">Play</button><button type="button" :disabled="!editor.audioUrl.value" @click="editor.pausePlayback">Pause</button><button type="button" :disabled="!editor.audioUrl.value" @click="editor.stopPlayback">Stop</button>
        <span>Speed</span><button v-for="value in [0.5, 0.75, 1]" :key="value" type="button" :class="{ active: editor.speed.value === value }" @click="editor.setSpeed(value)">{{ value }}x</button>
        <span>Offset</span><button type="button" @click="editor.offsetMs.value -= 10">−10</button><button type="button" @click="editor.offsetMs.value -= 1">−1</button><input v-model.number="editor.offsetMs.value" type="number" aria-label="Timing offset milliseconds" /><button type="button" @click="editor.offsetMs.value += 1">+1</button><button type="button" @click="editor.offsetMs.value += 10">+10</button>
      </div>
      <div class="editor-loop"><label><input v-model="editor.loopEnabled.value" type="checkbox" /> Enable loop</label><label>Start <input v-model.number="editor.loopStart.value" type="number" min="0" step="0.001" /></label><label>End <input v-model.number="editor.loopEnd.value" type="number" min="0" step="0.001" /></label></div>
    </section>

    <section class="editor-panel">
      <div class="editor-section-header"><h2>Timeline</h2><div class="editor-zoom"><button type="button" @click="zoom = Math.max(50, zoom - 50)">−</button><span>{{ zoom }} px/s</span><button type="button" @click="zoom = Math.min(300, zoom + 50)">+</button></div></div>
      <SongEditorTimeline :notes="editor.notes.value" :duration="editor.duration.value" :current-time="editor.currentTime.value" :pixels-per-second="zoom" :selected-id="editor.selectedId.value" @select="editor.selectedId.value = $event" @seek="editor.seek" />
      <p class="editor-meta">Notes: {{ editor.notes.value.length }} · A: {{ editor.noteCounts.value[0] }} · S: {{ editor.noteCounts.value[1] }} · D: {{ editor.noteCounts.value[2] }} · F: {{ editor.noteCounts.value[3] }} · G: {{ editor.noteCounts.value[4] }}</p>
      <div class="editor-actions"><button type="button" :disabled="!editor.canUndo.value" @click="editor.undo">Undo</button><button type="button" :disabled="!editor.canRedo.value" @click="editor.redo">Redo</button><button type="button" @click="clearNotes">Clear all notes</button><label class="editor-file"><input type="file" accept="application/json,.json" @change="onChartFile" />Load JSON</label><span>{{ importMessage }}</span></div>
    </section>

    <section v-if="editor.selectedNote.value" class="editor-panel inspector-panel"><div class="editor-section-header"><h2>Selected note</h2></div><label>Time (seconds)<input v-model.number="selectedTime" type="number" min="0" step="0.001" /></label><label>Lane<select v-model.number="selectedLane"><option v-for="lane in 5" :key="lane" :value="lane - 1">{{ lane }}</option></select></label><button type="button" @click="editor.deleteSelected">Delete note</button></section>

    <section class="editor-panel controls-help"><h3>Controls</h3><p>Space — Play / Pause · A / S / D / F / G — add note · Delete — delete selected · Ctrl+Z / Ctrl+Y — undo / redo · ← / → — move selected by 1 ms</p><button v-if="editor.hasDraft.value" type="button" @click="editor.restoreDraft">Restore saved draft</button></section>
    <SongEditorJsonPreview :json="editor.json.value" :copied="copied" @copy="copyJson" @download="editor.download" />
  </main>
</template>
