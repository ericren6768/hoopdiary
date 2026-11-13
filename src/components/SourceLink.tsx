export default function SourceLink() {
  const sourceUrl = process.env.NEXT_PUBLIC_SOURCE_URL
  if (!sourceUrl) return null

  return (
    <p className="text-center text-sm py-3">
      <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="underline" style={{ color: 'var(--hd-muted)' }}>
        Source code · AGPL-3.0
      </a>
    </p>
  )
}
