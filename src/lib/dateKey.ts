// YYYY-MM-DD in the user's own time zone. toISOString() would roll over to
// tomorrow during the evening anywhere west of UTC.
export function toDateKey(date: Date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}
