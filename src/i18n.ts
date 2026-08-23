import { createI18n } from 'vue-i18n'

export const messages = {
  ru: {
    game: {
      eyebrow: 'РИТМ-ПРОТОТИП', title: 'NEON STRINGS', score: 'СЧЁТ', combo: 'СЕРИЯ',
      controls: 'Попадай по нотам на линии · клавиши', ready: 'ГОТОВ К ВЫСТУПЛЕНИЮ?',
      start: 'НАЧАТЬ ИГРУ', paused: 'ПАУЗА', resume: 'ПРОДОЛЖИТЬ',
      pauseLabel: 'Пауза', laneControls: 'Игровые клавиши', language: 'Язык', nowPlaying: 'Сейчас играет',
      health: 'Энергия', gameOver: 'ВЫ ПРОИГРАЛИ', toMenu: 'В МЕНЮ',
      songComplete: 'ПЕСНЯ ЗАВЕРШЕНА',
    },
    menu: { intro: 'Выбери режим и выходи на сцену.', label: 'Главное меню', play: 'ИГРАТЬ', settings: 'НАСТРОЙКИ', results: 'РЕЗУЛЬТАТЫ', back: 'НАЗАД' },
    songs: { title: 'ВЫБОР ПЕСНИ', difficulty: 'Сложность' },
    settings: { volume: 'ГРОМКОСТЬ' },
    results: { empty: 'Сыгранных песен пока нет.' },
  },
  en: {
    game: {
      eyebrow: 'RHYTHM PROTOTYPE', title: 'NEON STRINGS', score: 'SCORE', combo: 'COMBO',
      controls: 'Hit the notes on the line · keys', ready: 'READY TO ROCK?',
      start: 'START GAME', paused: 'PAUSED', resume: 'RESUME',
      pauseLabel: 'Pause', laneControls: 'Game controls', language: 'Language', nowPlaying: 'Now playing',
      health: 'Energy', gameOver: 'GAME OVER', toMenu: 'TO MENU',
      songComplete: 'SONG COMPLETE',
    },
    menu: { intro: 'Choose a mode and take the stage.', label: 'Main menu', play: 'PLAY', settings: 'SETTINGS', results: 'RESULTS', back: 'BACK' },
    songs: { title: 'SONG SELECT', difficulty: 'Difficulty' },
    settings: { volume: 'VOLUME' },
    results: { empty: 'No songs played yet.' },
  },
} as const

export type SupportedLocale = keyof typeof messages

const savedLocale = localStorage.getItem('neon-strings-locale')
const locale: SupportedLocale = savedLocale === 'en' ? 'en' : 'ru'

export const i18n = createI18n({ legacy: false, locale, fallbackLocale: 'ru', messages })
