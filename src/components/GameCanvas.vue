<script setup lang="ts">
import { Application, Container, Graphics, Text, TextStyle } from 'pixi.js'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

const props = withDefaults(defineProps<{
  score: number
  combo: number
  autoStart?: boolean
  chartUrl?: string
  playbackTime?: number
}>(), {
  autoStart: false,
  chartUrl: '',
  playbackTime: 0,
})
const emit = defineEmits<{
  'update:score': [value: number]
  'update:combo': [value: number]
  'pause-change': [paused: boolean]
}>()
const { t } = useI18n()

const host = ref<HTMLDivElement | null>(null)
const paused = ref(false)
const started = ref(false)

const WIDTH = 900
const HEIGHT = 560
const HIT_Y = 475
const NOTE_LEAD_TIME = 2
const NOTE_MISS_WINDOW = 0.25
const NOTE_START_Y = 15
const NOTE_PIXELS_PER_SECOND = (HIT_Y - NOTE_START_Y) / NOTE_LEAD_TIME
const PAD_PRESS_OFFSET = 90
const PAD_PRESS_SCALE_Y = 0.82
const LANE_COLORS = [0x38ef7d, 0xf7d046, 0xff455b, 0x38a7ff, 0xb45cff]
const KEYS = ['A', 'S', 'D', 'F', 'G']
const KEY_CODES = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG']

type ChartNote = { time: number; lane: number }
type Note = ChartNote & { y: number; hit: boolean; graphic: Graphics }
let app: Application | null = null
let world: Container | null = null
const lanePads: Graphics[] = []
let notes: Note[] = []
let active = new Set<number>()
let chartNotes: ChartNote[] = []
let nextChartNoteIndex = 0
let localScore = 0
let localCombo = 0

function drawScene() {
  if (!world) return
  const backdrop = new Graphics()
    .rect(0, 0, WIDTH, HEIGHT)
    .fill({ color: 0x070711 })
  world.addChild(backdrop)

  const glow = new Graphics().circle(WIDTH / 2, 180, 330).fill({ color: 0x51149e, alpha: 0.15 })
  world.addChild(glow)

  const road = new Graphics()
    .moveTo(270, 0).lineTo(630, 0).lineTo(795, HEIGHT).lineTo(105, HEIGHT).closePath()
    .fill({ color: 0x101022, alpha: 0.98 })
    .stroke({ color: 0x7652ff, width: 3, alpha: 0.35 })
  world.addChild(road)

  const topLeft = 270
  const topWidth = 360
  const bottomLeft = 105
  const bottomWidth = 690
  for (let i = 0; i <= 5; i++) {
    const line = new Graphics()
      .moveTo(topLeft + (topWidth / 5) * i, 0)
      .lineTo(bottomLeft + (bottomWidth / 5) * i, HEIGHT)
      .stroke({ color: 0xffffff, width: 2, alpha: 0.11 })
    world.addChild(line)
  }

  world.addChild(new Graphics()
    .moveTo(128, HIT_Y).lineTo(772, HIT_Y)
    .stroke({ color: 0xffffff, width: 5, alpha: 0.8 }))

  KEYS.forEach((key, lane) => {
    const x = laneX(lane, HIT_Y)
    const pad = new Graphics().roundRect(x - 43, HIT_Y - 13, 86, 27, 13)
      .fill({ color: LANE_COLORS[lane], alpha: 0.18 })
      .stroke({ color: LANE_COLORS[lane], width: 4 })
    // В Pixi v8 графика не получает события, пока это не задано явно.
    // Благодаря этому пэды на самом канвасе работают мышью и касанием.
    pad.eventMode = 'static'
    pad.cursor = 'pointer'
    pad.on('pointerdown', () => hitLane(lane))
    pad.on('pointerup', () => releaseLane(lane))
    pad.on('pointerupoutside', () => releaseLane(lane))
    lanePads[lane] = pad
    world!.addChild(pad)
    const label = new Text({ text: key, style: new TextStyle({ fill: 0xffffff, fontSize: 17, fontWeight: '700' }) })
    label.anchor.set(0.5)
    label.position.set(x, 526)
    world!.addChild(label)
  })
}

function laneX(lane: number, y: number) {
  const progress = y / HEIGHT
  const left = 270 + (105 - 270) * progress
  const width = 360 + (690 - 360) * progress
  return left + width * ((lane + 0.5) / 5)
}

function createNote(chartNote: ChartNote) {
  if (!world) return
  const { lane } = chartNote
  const graphic = new Graphics().roundRect(-27, -9, 54, 18, 9)
    .fill({ color: LANE_COLORS[lane] })
    .stroke({ color: 0xffffff, width: 3, alpha: 0.8 })
  graphic.position.set(laneX(lane, NOTE_START_Y), NOTE_START_Y)
  world.addChild(graphic)
  notes.push({ ...chartNote, y: NOTE_START_Y, hit: false, graphic })
}

function isChartNote(value: unknown): value is ChartNote {
  if (!value || typeof value !== 'object') return false
  const note = value as Record<string, unknown>
  return typeof note.time === 'number' && Number.isFinite(note.time)
    && typeof note.lane === 'number' && Number.isInteger(note.lane) && note.lane >= 0 && note.lane < KEYS.length
}

async function loadChart() {
  if (!props.chartUrl) return
  try {
    const response = await fetch(props.chartUrl)
    if (!response.ok) throw new Error(`Unable to load chart: ${response.status}`)
    const chart = await response.json() as { notes?: unknown }
    chartNotes = Array.isArray(chart.notes) ? chart.notes.filter(isChartNote).sort((a, b) => a.time - b.time) : []
  } catch (error) {
    console.warn('Unable to load song chart', error)
    chartNotes = []
  }
}

function hitLane(lane: number) {
  if (!started.value || paused.value || active.has(lane)) return
  active.add(lane)
  const pad = lanePads[lane]
  if (pad) {
    pad.alpha = 1
    pad.position.y = PAD_PRESS_OFFSET
    pad.scale.y = PAD_PRESS_SCALE_Y
  }

  const candidate = notes
    .filter(note => note.lane === lane && !note.hit && Math.abs(note.y - HIT_Y) < 55)
    .sort((a, b) => Math.abs(a.y - HIT_Y) - Math.abs(b.y - HIT_Y))[0]

  if (candidate) {
    candidate.hit = true
    candidate.graphic.visible = false
    localCombo += 1
    localScore += 100 + Math.min(localCombo, 20) * 10
    emit('update:combo', localCombo)
    emit('update:score', localScore)
  } else {
    localCombo = 0
    emit('update:combo', 0)
  }
}

function releaseLane(lane: number) {
  active.delete(lane)
  const pad = lanePads[lane]
  if (pad) {
    pad.alpha = 0.75
    pad.position.y = 0
    pad.scale.y = 1
  }
}

function onKeyDown(event: KeyboardEvent) {
  // event.code не зависит от активной раскладки клавиатуры.
  // Например, физическая A остаётся KeyA и при русской раскладке.
  const lane = KEY_CODES.indexOf(event.code)
  if (lane >= 0) {
    event.preventDefault()
    hitLane(lane)
  }
  if (event.code === 'Space' && started.value) {
    event.preventDefault()
    setPaused(!paused.value)
  }
}

function onKeyUp(event: KeyboardEvent) {
  const lane = KEY_CODES.indexOf(event.code)
  if (lane >= 0) {
    event.preventDefault()
    releaseLane(lane)
  }
}

function releaseAllLanes() {
  for (const lane of active) releaseLane(lane)
}

function setPaused(value: boolean) {
  paused.value = value
  emit('pause-change', value)
}

function startGame() {
  started.value = true
  setPaused(false)
  notes.forEach(note => note.graphic.destroy())
  notes = []
  nextChartNoteIndex = 0
  localScore = 0
  localCombo = 0
  emit('update:score', 0)
  emit('update:combo', 0)
}

onMounted(async () => {
  // Регистрируем сразу: не ждём инициализации WebGL/PixiJS,
  // иначе первые нажатия после загрузки страницы могли теряться.
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', releaseAllLanes)

  app = new Application()
  await app.init({ width: WIDTH, height: HEIGHT, antialias: true, backgroundAlpha: 0, resolution: Math.min(devicePixelRatio, 2) })
  host.value?.appendChild(app.canvas)
  world = new Container()
  app.stage.addChild(world)
  drawScene()
  await loadChart()
  if (props.autoStart) startGame()

  app.ticker.add(ticker => {
    if (!started.value || paused.value) return
    const currentTime = props.playbackTime
    while (nextChartNoteIndex < chartNotes.length && chartNotes[nextChartNoteIndex].time <= currentTime + NOTE_LEAD_TIME) {
      const chartNote = chartNotes[nextChartNoteIndex]
      nextChartNoteIndex += 1
      if (chartNote.time >= currentTime - NOTE_MISS_WINDOW) createNote(chartNote)
    }
    for (const note of notes) {
      note.y = HIT_Y - (note.time - currentTime) * NOTE_PIXELS_PER_SECOND
      note.graphic.position.set(laneX(note.lane, note.y), note.y)
      const scale = 0.55 + (note.y / HEIGHT) * 0.7
      note.graphic.scale.set(scale)
      if (!note.hit && currentTime > note.time + NOTE_MISS_WINDOW) {
        note.hit = true
        localCombo = 0
        emit('update:combo', 0)
      }
    }
    notes = notes.filter(note => {
      if (currentTime <= note.time + 0.8) return true
      note.graphic.destroy()
      return false
    })
  })
})

watch(() => props.score, value => { localScore = value })
watch(() => props.combo, value => { localCombo = value })

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
  window.removeEventListener('blur', releaseAllLanes)
  app?.destroy(true, { children: true })
})
</script>

<template>
  <section class="game-frame">
    <div ref="host" class="canvas-host" />
    <div v-if="!started" class="overlay">
      <p>{{ t('game.ready') }}</p>
      <button type="button" @click="startGame">{{ t('game.start') }}</button>
    </div>
    <div v-else-if="paused" class="overlay compact">
      <p>{{ t('game.paused') }}</p>
      <button type="button" @click="setPaused(false)">{{ t('game.resume') }}</button>
    </div>
    <button v-if="started && !paused" class="pause" type="button" :aria-label="t('game.pauseLabel')" @click="setPaused(true)">Ⅱ</button>
    <div class="touch-controls" :aria-label="t('game.laneControls')">
      <button
        v-for="(key, lane) in KEYS"
        :key="key"
        :style="{ '--lane-color': `#${LANE_COLORS[lane].toString(16).padStart(6, '0')}` }"
        @pointerdown.prevent="hitLane(lane)"
        @pointerup.prevent="releaseLane(lane)"
        @pointerleave="releaseLane(lane)"
      >{{ key }}</button>
    </div>
  </section>
</template>
