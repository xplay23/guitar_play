import { Assets, Rectangle, Texture } from 'pixi.js'
import rhythmSpritesUrl from '../../../assets/rhythm-sprites.png'

const SPRITES = {
  note_green: { x: 98, y: 113, w: 138, h: 54 },
  note_yellow: { x: 393, y: 113, w: 139, h: 54 },
  note_red: { x: 691, y: 113, w: 140, h: 54 },
  note_blue: { x: 985, y: 113, w: 139, h: 54 },
  note_purple: { x: 1286, y: 113, w: 140, h: 54 },
  button_green: { x: 43, y: 297, w: 247, h: 111 },
  button_yellow: { x: 337, y: 297, w: 256, h: 111 },
  button_red: { x: 633, y: 297, w: 251, h: 111 },
  button_blue: { x: 931, y: 297, w: 254, h: 111 },
  button_purple: { x: 1230, y: 297, w: 257, h: 111 },
  background: { x: 20, y: 454, w: 783, h: 538 },
  lane_background: { x: 805, y: 454, w: 712, h: 538 },
} as const

export type RhythmSpriteKey = keyof typeof SPRITES
export type RhythmTextures = Record<RhythmSpriteKey, Texture>

export const laneAssets = [
  { key: 'A', note: 'note_green', button: 'button_green' },
  { key: 'S', note: 'note_yellow', button: 'button_yellow' },
  { key: 'D', note: 'note_red', button: 'button_red' },
  { key: 'F', note: 'note_blue', button: 'button_blue' },
  { key: 'G', note: 'note_purple', button: 'button_purple' },
] as const

let texturesPromise: Promise<RhythmTextures> | null = null

/** Loads the atlas once and creates all reusable frame textures once. */
export function loadRhythmTextures(): Promise<RhythmTextures> {
  if (!texturesPromise) {
    texturesPromise = Assets.load<Texture>(rhythmSpritesUrl).then(spriteSheet => {
      const textures = {} as RhythmTextures
      for (const [key, frame] of Object.entries(SPRITES) as [RhythmSpriteKey, typeof SPRITES[RhythmSpriteKey]][]) {
        textures[key] = new Texture({
          source: spriteSheet.source,
          frame: new Rectangle(frame.x, frame.y, frame.w, frame.h),
        })
      }
      return textures
    })
  }
  return texturesPromise
}
