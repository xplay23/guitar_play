export const LANES = [0, 1, 2, 3, 4] as const
export type Lane = typeof LANES[number]

/** Current chart format used by the game JSON files in public/audio/songs. */
export type ChartNote = {
  time: number
  lane: Lane
}

export type SongChart = {
  notes: ChartNote[]
}
