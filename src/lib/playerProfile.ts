export function formatBasketballExperience(startedOn: string | null | undefined, today = new Date()): string | null {
  if (!startedOn) return null

  const start = parseDateOnly(startedOn)
  if (!start) return null

  const current = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  if (start.getTime() > current.getTime()) return null

  let months = (current.getFullYear() - start.getFullYear()) * 12 + current.getMonth() - start.getMonth()
  if (current.getDate() < start.getDate()) months -= 1
  if (months >= 12) {
    const years = Math.floor(months / 12)
    const remainingMonths = months % 12
    return remainingMonths > 0 ? `${years}Y ${remainingMonths}M PLAYING` : `${years}Y PLAYING`
  }
  if (months >= 1) return `${months}M PLAYING`

  return 'NEW PLAYER'
}

function parseDateOnly(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day)

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null
  }

  return date
}
