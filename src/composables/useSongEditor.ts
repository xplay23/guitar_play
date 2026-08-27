import { computed, ref, watch } from 'vue'
import type { ChartNote, Lane, SongChart } from '../game/songTypes'

export type EditorNote = ChartNote & { id: string }

type Draft = {
  songName: string
  notes: ChartNote[]
  offsetMs: number
  speed: number
}

const DRAFT_KEY = 'neon-strings-song-editor-draft'

const isChartNote = (value: unknown): value is ChartNote => {
  if (!value || typeof value !== 'object') return false
  const note = value as Record<string, unknown>
  return typeof note.time === 'number' && Number.isFinite(note.time) && note.time >= 0
    && typeof note.lane === 'number' && Number.isInteger(note.lane) && note.lane >= 0 && note.lane <= 4
}

const sortNotes = (notes: EditorNote[]) => notes.sort((a, b) => a.time - b.time || a.lane - b.lane)

export function useSongEditor() {
  const audio = ref<HTMLAudioElement | null>(null)
  const audioUrl = ref('')
  const songName = ref('untitled-song')
  const duration = ref(0)
  const currentTime = ref(0)
  const notes = ref<EditorNote[]>([])
  const selectedId = ref<string | null>(null)
  const offsetMs = ref(0)
  const speed = ref(1)
  const loopEnabled = ref(false)
  const loopStart = ref(0)
  const loopEnd = ref(5)
  const past = ref<EditorNote[][]>([])
  const future = ref<EditorNote[][]>([])
  const hasDraft = ref(localStorage.getItem(DRAFT_KEY) !== null)
  let objectUrl = ''

  const selectedNote = computed(() => notes.value.find(note => note.id === selectedId.value) ?? null)
  const chart = computed<SongChart>(() => ({ notes: notes.value.map(({ time, lane }) => ({ time, lane })).sort((a, b) => a.time - b.time || a.lane - b.lane) }))
  const json = computed(() => JSON.stringify(chart.value, null, 2))
  const noteCounts = computed(() => [0, 1, 2, 3, 4].map(lane => notes.value.filter(note => note.lane === lane).length))

  function makeId() { return `${crypto.randomUUID?.() ?? Math.random().toString(36).slice(2)}-${Date.now()}` }
  function snapshot() { return notes.value.map(note => ({ ...note })) }
  function commit(change: () => void) {
    past.value.push(snapshot())
    future.value = []
    change()
    sortNotes(notes.value)
  }
  function restore(rawNotes: ChartNote[]) {
    notes.value = sortNotes(rawNotes.map(note => ({ ...note, id: makeId() })))
    selectedId.value = null
  }
  function addNote(lane: Lane) {
    if (!audio.value || audio.value.paused) return
    commit(() => notes.value.push({ id: makeId(), lane, time: Math.max(0, audio.value!.currentTime + offsetMs.value / 1000) }))
  }
  function updateNote(id: string, patch: Partial<ChartNote>) {
    commit(() => {
      const note = notes.value.find(item => item.id === id)
      if (!note) return
      if (typeof patch.time === 'number' && Number.isFinite(patch.time)) note.time = Math.max(0, patch.time)
      if (typeof patch.lane === 'number' && patch.lane >= 0 && patch.lane <= 4) note.lane = patch.lane as Lane
    })
  }
  function deleteSelected() {
    if (!selectedId.value) return
    const id = selectedId.value
    commit(() => { notes.value = notes.value.filter(note => note.id !== id) })
    selectedId.value = null
  }
  function clearNotes() {
    commit(() => { notes.value = [] })
    selectedId.value = null
  }
  function undo() {
    const previous = past.value.pop()
    if (!previous) return
    future.value.push(snapshot())
    notes.value = previous
    selectedId.value = null
  }
  function redo() {
    const next = future.value.pop()
    if (!next) return
    past.value.push(snapshot())
    notes.value = next
    selectedId.value = null
  }
  function selectAudio(file: File) {
    if (objectUrl) URL.revokeObjectURL(objectUrl)
    objectUrl = URL.createObjectURL(file)
    audioUrl.value = objectUrl
    songName.value = file.name.replace(/\.[^.]+$/, '') || 'untitled-song'
    currentTime.value = 0
  }
  function onLoadedMetadata() {
    if (!audio.value) return
    duration.value = Number.isFinite(audio.value.duration) ? audio.value.duration : 0
    loopEnd.value = duration.value
    audio.value.playbackRate = speed.value
  }
  function togglePlayback() {
    if (!audio.value || !audioUrl.value) return
    if (audio.value.paused) playPlayback()
    else pausePlayback()
  }
  function playPlayback() { if (audio.value && audioUrl.value) void audio.value.play() }
  function pausePlayback() { audio.value?.pause() }
  function stopPlayback() {
    if (!audio.value) return
    audio.value.pause()
    audio.value.currentTime = 0
    currentTime.value = 0
  }
  function seek(time: number) {
    if (!audio.value) return
    audio.value.currentTime = Math.max(0, Math.min(duration.value, time))
    currentTime.value = audio.value.currentTime
  }
  function setSpeed(value: number) {
    speed.value = value
    if (audio.value) audio.value.playbackRate = value
  }
  function onTimeUpdate() {
    if (!audio.value) return
    if (loopEnabled.value && loopEnd.value > loopStart.value && audio.value.currentTime >= loopEnd.value) audio.value.currentTime = loopStart.value
    currentTime.value = audio.value.currentTime
  }
  function importChart(text: string): boolean {
    try {
      const data = JSON.parse(text) as { notes?: unknown }
      if (!Array.isArray(data.notes) || !data.notes.every(isChartNote)) return false
      commit(() => restore(data.notes as ChartNote[]))
      return true
    } catch { return false }
  }
  function download() {
    const blob = new Blob([json.value], { type: 'application/json' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `${songName.value || 'song'}-notes.json`
    link.click()
    URL.revokeObjectURL(link.href)
  }
  async function copy() { await navigator.clipboard.writeText(json.value) }
  function restoreDraft() {
    try {
      const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? '') as Draft
      if (!Array.isArray(draft.notes) || !draft.notes.every(isChartNote)) return false
      restore(draft.notes)
      songName.value = draft.songName || songName.value
      offsetMs.value = Number.isFinite(draft.offsetMs) ? draft.offsetMs : 0
      speed.value = [0.5, 0.75, 1].includes(draft.speed) ? draft.speed : 1
      return true
    } catch { return false }
  }

  watch([notes, offsetMs, speed, songName], () => {
    const draft: Draft = { songName: songName.value, notes: chart.value.notes, offsetMs: offsetMs.value, speed: speed.value }
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
    hasDraft.value = true
  }, { deep: true })

  return {
    audio, audioUrl, songName, duration, currentTime, notes, selectedId, selectedNote, offsetMs, speed,
    loopEnabled, loopStart, loopEnd, noteCounts, hasDraft, canUndo: computed(() => past.value.length > 0), canRedo: computed(() => future.value.length > 0),
    json, addNote, updateNote, deleteSelected, clearNotes, undo, redo, selectAudio, onLoadedMetadata,
    togglePlayback, playPlayback, pausePlayback, stopPlayback, seek, setSpeed, onTimeUpdate, importChart, download, copy, restoreDraft,
  }
}
