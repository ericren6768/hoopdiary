export type GameFeelKey = 'energy' | 'feel' | 'focus'

export interface GameFeelRating {
  energy: number
  feel: number
  focus: number
}

export function nextGameFeelRating(
  current: GameFeelRating | null | undefined,
  key: GameFeelKey,
): GameFeelRating {
  const currentValue = current?.[key] ?? 0
  const nextValue = currentValue >= 5 ? 1 : currentValue + 1

  return {
    energy: current?.energy ?? 0,
    feel: current?.feel ?? 0,
    focus: current?.focus ?? 0,
    [key]: nextValue,
  }
}
