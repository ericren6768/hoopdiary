import Link from 'next/link'

export const metadata = { title: 'Privacy Policy – HoopDiary' }

const UPDATED = 'May 25, 2026'
const CONTACT = 'support@hoopdiary.com'

export default function PrivacyPage() {
  return (
    <div style={{ background: '#0d0d0d', minHeight: '100vh' }}>
      <div className="max-w-2xl mx-auto px-5 py-12">
        <Link href="/" style={{ fontSize: 13, color: '#555', display: 'inline-block', marginBottom: 32 }}>← hoopdiary.com</Link>

        <h1 className="font-black text-white mb-1" style={{ fontSize: 28 }}>Privacy Policy</h1>
        <p style={{ fontSize: 13, color: '#555', marginBottom: 40 }}>Last updated: {UPDATED}</p>

        <Section title="1. What We Collect">
          <p>When you use HoopDiary, we collect:</p>
          <ul>
            <li><b>Account info</b> — your email address and password (stored securely via Supabase Auth).</li>
            <li><b>Game & training data</b> — shot charts, scores, stats, notes, and training logs you enter.</li>
            <li><b>Profile info</b> — display name, position, and avatar photo you choose to upload.</li>
            <li><b>Usage data</b> — basic analytics such as page views (no personal identifiers).</li>
          </ul>
        </Section>

        <Section title="2. How We Use Your Data">
          <ul>
            <li>To provide and improve the HoopDiary service.</li>
            <li>To send transactional emails such as password reset messages. We do not send marketing emails without your consent.</li>
          </ul>
        </Section>

        <Section title="3. Third-Party Services">
          <p>We use the following third-party services, each with their own privacy policies:</p>
          <ul>
            <li><b>Supabase</b> — authentication, database storage, realtime updates, and file storage.</li>
            <li><b>Vercel</b> — hosting and infrastructure.</li>
          </ul>
        </Section>

        <Section title="4. Data Storage & Security">
          <p>Your data is stored in Supabase Postgres and Supabase Storage. We use industry-standard security practices including HTTPS encryption and row-level security policies that restrict access to your own data only.</p>
        </Section>

        <Section title="5. Data Retention">
          <p>We retain your data for as long as your account is active. You may delete your account and all associated data by contacting us at <a href={`mailto:${CONTACT}`} style={{ color: '#ff9159' }}>{CONTACT}</a>.</p>
        </Section>

        <Section title="6. Your Rights">
          <p>You have the right to access, correct, or delete your personal data. To exercise these rights, contact us at <a href={`mailto:${CONTACT}`} style={{ color: '#ff9159' }}>{CONTACT}</a>.</p>
        </Section>

        <Section title="7. Children's Privacy">
          <p>HoopDiary is not directed at children under 13. We do not knowingly collect personal information from children under 13.</p>
        </Section>

        <Section title="8. Changes to This Policy">
          <p>We may update this policy from time to time. We will notify you of significant changes by posting the new policy on this page with an updated date.</p>
        </Section>

        <Section title="9. Contact">
          <p>Questions about this policy? Email us at <a href={`mailto:${CONTACT}`} style={{ color: '#ff9159' }}>{CONTACT}</a>.</p>
        </Section>
      </div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 36 }}>
      <h2 className="font-black text-white" style={{ fontSize: 16, marginBottom: 12 }}>{title}</h2>
      <div style={{ fontSize: 14, color: '#888', lineHeight: 1.75, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {children}
      </div>
    </div>
  )
}
