<script setup lang="ts">
import {
  Application,
  Container,
  Graphics,
  Sprite,
  Text,
  TextStyle,
} from "pixi.js";
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  laneAssets,
  loadRhythmTextures,
  type RhythmTextures,
} from "../game/assets/rhythmSprites";

const props = withDefaults(
  defineProps<{
    score: number;
    combo: number;
    autoStart?: boolean;
    chartUrl?: string;
    playbackTime?: number;
    durationSeconds?: number;
  }>(),
  {
    autoStart: false,
    chartUrl: "",
    playbackTime: 0,
    durationSeconds: 0,
  },
);
const emit = defineEmits<{
  "update:score": [value: number];
  "update:combo": [value: number];
  "pause-change": [paused: boolean];
  "game-over": [result: { score: number; combo: number }];
  "game-finished": [result: { score: number; combo: number }];
  exit: [];
}>();
const { t } = useI18n();

const host = ref<HTMLDivElement | null>(null);
const paused = ref(false);
const started = ref(false);
const health = ref(20);
const lost = ref(false);
const completed = ref(false);

const WIDTH = 900;
const HEIGHT = 560;
const HIT_Y = 475;
const NOTE_LEAD_TIME = 2;
const NOTE_MISS_WINDOW = 0.25;
const NOTE_START_Y = 15;
const NOTE_PIXELS_PER_SECOND = (HIT_Y - NOTE_START_Y) / NOTE_LEAD_TIME;
const MAX_HEALTH = 20;
const PAD_PRESS_OFFSET = 6;
const PAD_PRESS_SCALE_Y = 0.82;
const LANE_COLORS = [0x38ef7d, 0xf7d046, 0xff455b, 0x38a7ff, 0xb45cff];
const KEYS = ["A", "S", "D", "F", "G"];
const KEY_CODES = ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG"];
const NOTE_WIDTH = 70;
const NOTE_HEIGHT = 27;
const BUTTON_WIDTH = 110;
const BUTTON_HEIGHT = 48;

type ChartNote = { time: number; lane: number };
type Note = ChartNote & {
  y: number;
  hit: boolean;
  graphic: Sprite;
  baseScaleX: number;
  baseScaleY: number;
};
let app: Application | null = null;
let world: Container | null = null;
const lanePads: Sprite[] = [];
const lanePadScales: Array<{ x: number; y: number }> = [];
let rhythmTextures: RhythmTextures | null = null;
let notes: Note[] = [];
let active = new Set<number>();
let chartNotes: ChartNote[] = [];
let nextChartNoteIndex = 0;
let localScore = 0;
let localCombo = 0;
let maxCombo = 0;

function drawScene(textures: RhythmTextures) {
  if (!world) return;
  const backdrop = new Sprite(textures.background);
  const backgroundScale = Math.max(
    WIDTH / backdrop.texture.width,
    HEIGHT / backdrop.texture.height,
  );
  backdrop.scale.set(backgroundScale);
  backdrop.position.set(
    (WIDTH - backdrop.width) / 2,
    (HEIGHT - backdrop.height) / 2,
  );
  backdrop.eventMode = "none";
  world.addChild(backdrop);

  const laneBackground = new Sprite(textures.lane_background);
  laneBackground.position.set(105, 0);
  laneBackground.width = 690;
  laneBackground.height = HEIGHT;
  laneBackground.eventMode = "none";
  world.addChild(laneBackground);

  world.addChild(
    new Graphics()
      .moveTo(128, HIT_Y)
      .lineTo(772, HIT_Y)
      .stroke({ color: 0xffffff, width: 5, alpha: 0.8 }),
  );

  KEYS.forEach((key, lane) => {
    const x = laneX(lane, HIT_Y);
    const pad = new Sprite(textures[laneAssets[lane].button]);
    pad.anchor.set(0.5);
    pad.position.set(x, HIT_Y);
    pad.width = BUTTON_WIDTH;
    pad.height = BUTTON_HEIGHT;
    // В Pixi v8 графика не получает события, пока это не задано явно.
    // Благодаря этому пэды на самом канвасе работают мышью и касанием.
    pad.eventMode = "static";
    pad.cursor = "pointer";
    pad.on("pointerdown", () => hitLane(lane));
    pad.on("pointerup", () => releaseLane(lane));
    pad.on("pointerupoutside", () => releaseLane(lane));
    lanePads[lane] = pad;
    lanePadScales[lane] = { x: pad.scale.x, y: pad.scale.y };
    world!.addChild(pad);
    const label = new Text({
      text: key,
      style: new TextStyle({ fill: 0xffffff, fontSize: 17, fontWeight: "700" }),
    });
    label.anchor.set(0.5);
    label.position.set(x, 526);
    world!.addChild(label);
  });
}

function laneX(lane: number, y: number) {
  const progress = y / HEIGHT;
  const left = 270 + (105 - 270) * progress;
  const width = 360 + (690 - 360) * progress;
  return left + width * ((lane + 0.5) / 5);
}

function createNote(chartNote: ChartNote) {
  if (!world || !rhythmTextures) return;
  const { lane } = chartNote;
  const graphic = new Sprite(rhythmTextures[laneAssets[lane].note]);
  graphic.anchor.set(0.5);
  graphic.width = NOTE_WIDTH;
  graphic.height = NOTE_HEIGHT;
  graphic.position.set(laneX(lane, NOTE_START_Y), NOTE_START_Y);
  world.addChild(graphic);
  notes.push({
    ...chartNote,
    y: NOTE_START_Y,
    hit: false,
    graphic,
    baseScaleX: graphic.scale.x,
    baseScaleY: graphic.scale.y,
  });
}

function isChartNote(value: unknown): value is ChartNote {
  if (!value || typeof value !== "object") return false;
  const note = value as Record<string, unknown>;
  return (
    typeof note.time === "number" &&
    Number.isFinite(note.time) &&
    typeof note.lane === "number" &&
    Number.isInteger(note.lane) &&
    note.lane >= 0 &&
    note.lane < KEYS.length
  );
}

async function loadChart() {
  if (!props.chartUrl) return;
  try {
    const response = await fetch(props.chartUrl);
    if (!response.ok)
      throw new Error(`Unable to load chart: ${response.status}`);
    const chart = (await response.json()) as { notes?: unknown };
    chartNotes = Array.isArray(chart.notes)
      ? chart.notes.filter(isChartNote).sort((a, b) => a.time - b.time)
      : [];
  } catch (error) {
    console.warn("Unable to load song chart", error);
    chartNotes = [];
  }
}

function hitLane(lane: number) {
  if (!started.value || paused.value || lost.value || active.has(lane)) return;
  active.add(lane);
  const pad = lanePads[lane];
  const baseScale = lanePadScales[lane];
  if (pad) {
    pad.alpha = 1;
    pad.position.y = HIT_Y + PAD_PRESS_OFFSET;
    pad.scale.set(baseScale.x, baseScale.y * PAD_PRESS_SCALE_Y);
  }

  const candidate = notes
    .filter(
      (note) =>
        note.lane === lane && !note.hit && Math.abs(note.y - HIT_Y) < 55,
    )
    .sort((a, b) => Math.abs(a.y - HIT_Y) - Math.abs(b.y - HIT_Y))[0];

  if (candidate) {
    candidate.hit = true;
    candidate.graphic.visible = false;
    localCombo += 1;
    maxCombo = Math.max(maxCombo, localCombo);
    localScore += 100 + Math.min(localCombo, 20) * 10;
    changeHealth(0.5);
    emit("update:combo", localCombo);
    emit("update:score", localScore);
  } else {
    localCombo = 0;
    changeHealth(-1);
    emit("update:combo", 0);
  }
}

function releaseLane(lane: number) {
  active.delete(lane);
  const pad = lanePads[lane];
  const baseScale = lanePadScales[lane];
  if (pad) {
    pad.alpha = 0.75;
    pad.position.y = HIT_Y;
    pad.scale.set(baseScale.x, baseScale.y);
  }
}

function onKeyDown(event: KeyboardEvent) {
  // event.code не зависит от активной раскладки клавиатуры.
  // Например, физическая A остаётся KeyA и при русской раскладке.
  const lane = KEY_CODES.indexOf(event.code);
  if (lane >= 0) {
    event.preventDefault();
    hitLane(lane);
  }
  if (event.code === "Space" && started.value) {
    event.preventDefault();
    setPaused(!paused.value);
  }
}

function onKeyUp(event: KeyboardEvent) {
  const lane = KEY_CODES.indexOf(event.code);
  if (lane >= 0) {
    event.preventDefault();
    releaseLane(lane);
  }
}

function releaseAllLanes() {
  for (const lane of active) releaseLane(lane);
}

function changeHealth(amount: number) {
  if (lost.value) return;
  health.value = Math.max(0, Math.min(MAX_HEALTH, health.value + amount));
  if (health.value === 0) {
    lost.value = true;
    setPaused(true);
    emit("game-over", { score: localScore, combo: maxCombo });
  }
}

function finishGame() {
  if (completed.value || lost.value) return;
  completed.value = true;
  setPaused(true);
  emit("game-finished", { score: localScore, combo: maxCombo });
}

function setPaused(value: boolean) {
  paused.value = value;
  emit("pause-change", value);
}

function startGame() {
  started.value = true;
  setPaused(false);
  health.value = MAX_HEALTH;
  lost.value = false;
  completed.value = false;
  notes.forEach((note) => note.graphic.destroy());
  notes = [];
  nextChartNoteIndex = 0;
  localScore = 0;
  localCombo = 0;
  maxCombo = 0;
  emit("update:score", 0);
  emit("update:combo", 0);
}

onMounted(async () => {
  // Регистрируем сразу: не ждём инициализации WebGL/PixiJS,
  // иначе первые нажатия после загрузки страницы могли теряться.
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", releaseAllLanes);

  app = new Application();
  await app.init({
    width: WIDTH,
    height: HEIGHT,
    antialias: true,
    backgroundAlpha: 0,
    resolution: Math.min(devicePixelRatio, 2),
  });
  host.value?.appendChild(app.canvas);
  world = new Container();
  app.stage.addChild(world);
  rhythmTextures = await loadRhythmTextures();
  drawScene(rhythmTextures);
  await loadChart();
  if (props.autoStart) startGame();

  app.ticker.add((ticker) => {
    if (!started.value || paused.value || lost.value || completed.value) return;
    const currentTime = props.playbackTime;
    if (props.durationSeconds > 0 && currentTime >= props.durationSeconds) {
      finishGame();
      return;
    }
    while (
      nextChartNoteIndex < chartNotes.length &&
      chartNotes[nextChartNoteIndex].time <= currentTime + NOTE_LEAD_TIME
    ) {
      const chartNote = chartNotes[nextChartNoteIndex];
      nextChartNoteIndex += 1;
      if (chartNote.time >= currentTime - NOTE_MISS_WINDOW)
        createNote(chartNote);
    }
    for (const note of notes) {
      note.y = HIT_Y - (note.time - currentTime) * NOTE_PIXELS_PER_SECOND;
      note.graphic.position.set(laneX(note.lane, note.y), note.y);
      const scale = 0.55 + (note.y / HEIGHT) * 0.7;
      note.graphic.scale.set(note.baseScaleX * scale, note.baseScaleY * scale);
      if (!note.hit && currentTime > note.time + NOTE_MISS_WINDOW) {
        note.hit = true;
        localCombo = 0;
        changeHealth(-1);
        emit("update:combo", 0);
      }
    }
    notes = notes.filter((note) => {
      if (currentTime <= note.time + 0.8) return true;
      note.graphic.destroy();
      return false;
    });
  });
});

watch(
  () => props.score,
  (value) => {
    localScore = value;
  },
);
watch(
  () => props.combo,
  (value) => {
    localCombo = value;
  },
);

onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKeyDown);
  window.removeEventListener("keyup", onKeyUp);
  window.removeEventListener("blur", releaseAllLanes);
  app?.destroy(true, { children: true });
});
</script>

<template>
  <section class="game-frame">
    <div ref="host" class="canvas-host" />
    <div
      class="health-bar"
      role="progressbar"
      :aria-label="t('game.health')"
      aria-valuemin="0"
      :aria-valuemax="MAX_HEALTH"
      :aria-valuenow="health"
    >
      <span :style="{ width: `${(health / MAX_HEALTH) * 100}%` }" />
    </div>
    <div v-if="!started" class="overlay">
      <p>{{ t("game.ready") }}</p>
      <button type="button" @click="startGame">{{ t("game.start") }}</button>
    </div>
    <div v-else-if="lost" class="overlay compact">
      <p>{{ t("game.gameOver") }}</p>
      <button type="button" @click="emit('exit')">
        {{ t("game.toMenu") }}
      </button>
    </div>
    <div v-else-if="completed" class="overlay compact">
      <p>{{ t("game.songComplete") }}</p>
      <button type="button" @click="emit('exit')">
        {{ t("game.toMenu") }}
      </button>
    </div>
    <div v-else-if="paused" class="overlay compact">
      <p>{{ t("game.paused") }}</p>
      <button type="button" @click="setPaused(false)">
        {{ t("game.resume") }}
      </button>
    </div>
    <button
      v-if="started && !paused"
      class="pause"
      type="button"
      :aria-label="t('game.pauseLabel')"
      @click="setPaused(true)"
    >
      Ⅱ
    </button>
    <div class="touch-controls" :aria-label="t('game.laneControls')">
      <button
        v-for="(key, lane) in KEYS"
        :key="key"
        :style="{
          '--lane-color': `#${LANE_COLORS[lane].toString(16).padStart(6, '0')}`,
        }"
        @pointerdown.prevent="hitLane(lane)"
        @pointerup.prevent="releaseLane(lane)"
        @pointerleave="releaseLane(lane)"
      >
        {{ key }}
      </button>
    </div>
  </section>
</template>
