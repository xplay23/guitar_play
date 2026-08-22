import { defineStore } from 'pinia'
import type { SupportedLocale } from '../i18n'

export type GameResult = {
  songId: string
  score: number
  combo: number
  playedAt: string
}

type PersistedState = {
  language: SupportedLocale
  volume: number
  results: GameResult[]
}

const STORAGE_KEY = 'neon-strings-state'

function loadState(): PersistedState {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<PersistedState>
    return {
      language: saved.language === 'en' ? 'en' : 'ru',
      volume: typeof saved.volume === 'number' ? Math.max(0, Math.min(100, saved.volume)) : 70,
      results: Array.isArray(saved.results) ? saved.results : [],
    }
  } catch {
    return { language: 'ru', volume: 70, results: [] }
  }
}

export const useGameStore = defineStore('game', {
  state: () => loadState(),
  actions: {
    setLanguage(language: SupportedLocale) {
      this.language = language
      this.persist()
    },
    setVolume(volume: number) {
      this.volume = Math.max(0, Math.min(100, volume))
      this.persist()
    },
    addResult(result: GameResult) {
      this.results.unshift(result)
      this.persist()
    },
    persist() {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        language: this.language,
        volume: this.volume,
        results: this.results,
      }))
    },
  },
})
