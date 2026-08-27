<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import GameCanvas from './components/GameCanvas.vue'
import SongEditorPage from './pages/SongEditorPage.vue'
import songs from './data/songs.json'
import { useGameStore } from './stores/game'
import type { SupportedLocale } from './i18n'

type Screen = 'menu' | 'songs' | 'settings' | 'results' | 'game'
type Song = typeof songs[number]

const score = ref(0)
const combo = ref(0)
const screen = ref<Screen>('menu')
const selectedSong = ref<Song | null>(null)
const backgroundAudio = ref<HTMLAudioElement | null>(null)
const playbackTime = ref(0)
const store = useGameStore()
const { locale, t } = useI18n()
const isSongEditor = ref(location.hash === '#/song-editor')

const language = computed({
  get: () => store.language,
  set: (value: SupportedLocale) => store.setLanguage(value),
})
const volume = computed({
  get: () => store.volume,
  set: (value: number) => store.setVolume(value),
})

watch(() => store.language, value => { locale.value = value }, { immediate: true })
watch(() => store.volume, value => {
  if (backgroundAudio.value) backgroundAudio.value.volume = value / 100
}, { immediate: true })

let playbackFrame: number | null = null
function stopPlaybackClock() {
  if (playbackFrame !== null) cancelAnimationFrame(playbackFrame)
  playbackFrame = null
}
function syncPlaybackTime() {
  if (backgroundAudio.value) playbackTime.value = backgroundAudio.value.currentTime
  playbackFrame = requestAnimationFrame(syncPlaybackTime)
}
function startPlaybackClock() {
  stopPlaybackClock()
  syncPlaybackTime()
}
function resumeMusic() {
  if (!backgroundAudio.value) return
  backgroundAudio.value.volume = store.volume / 100
  void backgroundAudio.value.play().then(startPlaybackClock).catch(() => {})
}
function updatePlaybackTime(event: Event) {
  playbackTime.value = (event.currentTarget as HTMLAudioElement).currentTime
}
function durationToSeconds(duration: string) {
  const [minutes, seconds] = duration.split(':').map(Number)
  return Number.isFinite(minutes) && Number.isFinite(seconds) ? minutes * 60 + seconds : 0
}

function openSongs() { screen.value = 'songs' }
async function playSong(song: Song) {
  selectedSong.value = song
  score.value = 0
  combo.value = 0
  playbackTime.value = 0
  screen.value = 'game'
  await nextTick()
  resumeMusic()
}
function returnToMenu() {
  backgroundAudio.value?.pause()
  if (backgroundAudio.value) backgroundAudio.value.currentTime = 0
  stopPlaybackClock()
  playbackTime.value = 0
  screen.value = 'menu'
  selectedSong.value = null
}
function handlePauseChange(isPaused: boolean) {
  if (!backgroundAudio.value) return
  if (isPaused) {
    backgroundAudio.value.pause()
    stopPlaybackClock()
    return
  }
  resumeMusic()
}
function handleGameOver(result: { score: number; combo: number }) {
  backgroundAudio.value?.pause()
  if (backgroundAudio.value) backgroundAudio.value.currentTime = 0
  stopPlaybackClock()
  playbackTime.value = 0
  saveResult(result)
}
function handleGameFinished(result: { score: number; combo: number }) {
  backgroundAudio.value?.pause()
  stopPlaybackClock()
  saveResult(result)
}
function saveResult(result: { score: number; combo: number }) {
  if (!selectedSong.value) return
  store.addResult({
    songId: selectedSong.value.id,
    score: result.score,
    combo: result.combo,
    playedAt: new Date().toISOString(),
  })
}
function updateRoute() { isSongEditor.value = location.hash === '#/song-editor' }
function openSongEditor() { location.hash = '/song-editor' }
function closeSongEditor() { location.hash = '/' }
window.addEventListener('hashchange', updateRoute)
</script>

<template>
  <SongEditorPage v-if="isSongEditor" @exit="closeSongEditor" />
  <main v-else class="app-shell">
    <audio ref="backgroundAudio" :src="selectedSong?.audioUrl" preload="auto" @timeupdate="updatePlaybackTime" />
    <header class="topbar">
      <div>
        <p class="eyebrow">{{ t('game.eyebrow') }}</p>
        <h1>{{ t('game.title') }}</h1>
      </div>
      <div v-if="screen === 'game'" class="stats" aria-live="polite">
        <div><span>{{ t('game.score') }}</span><strong>{{ score.toString().padStart(6, '0') }}</strong></div>
        <div><span>{{ t('game.combo') }}</span><strong>×{{ combo }}</strong></div>
      </div>
    </header>

    <section v-if="screen === 'menu'" class="menu-panel">
      <p class="menu-intro">{{ t('menu.intro') }}</p>
      <nav class="menu-actions" :aria-label="t('menu.label')">
        <button type="button" class="primary-action" @click="openSongs">{{ t('menu.play') }}</button>
        <button type="button" @click="screen = 'settings'">{{ t('menu.settings') }}</button>
        <button type="button" @click="screen = 'results'">{{ t('menu.results') }}</button>
        <button type="button" @click="openSongEditor">SONG EDITOR</button>
      </nav>
    </section>

    <section v-else-if="screen === 'songs'" class="menu-panel list-panel">
      <div class="panel-heading">
        <button type="button" class="back-button" @click="returnToMenu">← {{ t('menu.back') }}</button>
        <h2>{{ t('songs.title') }}</h2>
      </div>
      <button v-for="song in songs" :key="song.id" type="button" class="song-card" @click="playSong(song)">
        <span class="song-main"><strong>{{ song.title }}</strong><small>{{ song.artist }}</small></span>
        <span class="song-meta"><span>{{ song.duration }}</span><span class="difficulty" :aria-label="t('songs.difficulty')">★{{ song.difficulty }}</span></span>
      </button>
    </section>

    <section v-else-if="screen === 'settings'" class="menu-panel settings-panel">
      <div class="panel-heading">
        <button type="button" class="back-button" @click="returnToMenu">← {{ t('menu.back') }}</button>
        <h2>{{ t('menu.settings') }}</h2>
      </div>
      <label class="setting-row">
        <span>{{ t('game.language') }}</span>
        <select v-model="language"><option value="ru">Русский</option><option value="en">English</option></select>
      </label>
      <label class="setting-row volume-row">
        <span>{{ t('settings.volume') }}</span>
        <input v-model.number="volume" type="range" min="0" max="100" step="1" />
        <output>{{ volume }}%</output>
      </label>
    </section>

    <section v-else-if="screen === 'results'" class="menu-panel results-panel">
      <div class="panel-heading">
        <button type="button" class="back-button" @click="returnToMenu">← {{ t('menu.back') }}</button>
        <h2>{{ t('menu.results') }}</h2>
      </div>
      <p v-if="store.results.length === 0" class="empty-state">{{ t('results.empty') }}</p>
      <ol v-else class="results-list"><li v-for="result in store.results" :key="`${result.songId}-${result.playedAt}`">{{ result.songId }} · {{ result.score }} · ×{{ result.combo }}</li></ol>
    </section>

    <section v-else class="game-screen">
      <div class="now-playing">
        <button type="button" class="back-button" @click="returnToMenu">← {{ t('menu.back') }}</button>
        <span>{{ t('game.nowPlaying') }}: <strong>{{ selectedSong?.title }}</strong> — {{ selectedSong?.artist }}</span>
      </div>
      <GameCanvas
        v-model:score="score"
        v-model:combo="combo"
        :auto-start="true"
        :chart-url="selectedSong?.chartUrl"
        :playback-time="playbackTime"
        :duration-seconds="selectedSong ? durationToSeconds(selectedSong.duration) : 0"
        @pause-change="handlePauseChange"
        @game-over="handleGameOver"
        @game-finished="handleGameFinished"
        @exit="returnToMenu"
      />
      <footer>{{ t('game.controls') }} <kbd>A</kbd><kbd>S</kbd><kbd>D</kbd><kbd>F</kbd><kbd>G</kbd></footer>
    </section>
  </main>
</template>
