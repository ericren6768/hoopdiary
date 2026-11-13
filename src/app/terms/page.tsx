import Link from 'next/link'

export const metadata = { title: 'Terms of Service – HoopDiary' }

const UPDATED = 'April 30, 2026'
const CONTACT = 'support@hoopdiary.com'

export default function TermsPage() {
  return (
    <div style={{ background: '#0d0d0d', minHeight: '100vh' }}>
      <div className="max-w-2xl mx-auto px-5 py-12">
        <Link href="/" style={{ fontSize: 13, color: '#555', display: 'inline-block', marginBottom: 32 }}>← hoopdiary.com</Link>

        <h1 className="font-black text-white mb-1" style={{ fontSize: 28 }}>Terms of Service</h1>
        <p style={{ fontSize: 13, color: '#555', marginBottom: 40 }}>Last updated: {UPDATED}</p>

        <Section title="1. Acceptance">
          <p>By creating an account or using HoopDiary (&quot;the Service&quot;), you agree to these Terms. If you do not agree, do not use the Service.</p>
          <p>These hosted-service terms do not restrict rights granted under the separate AGPL-3.0 source-code license.</p>
        </Section>

        <Section title="2. Your Account">
          <p>You are responsible for maintaining the security of your account and password. You must provide accurate information when creating your account. You may not share your account with others.</p>
        </Section>

        <Section title="3. Access">
          <ul>
            <li>Current HoopDiary tools are available to registered users without plan-based feature limits.</li>
            <li>We may add optional services in the future, and we will clearly disclose any terms before you choose to use them.</li>
            <li>We may modify, add, or remove features as the Service evolves.</li>
          </ul>
        </Section>

        <Section title="4. Your Content">
          <p>You retain ownership of the data you enter (game stats, notes, training logs). By using the Service, you grant us a limited license to store and process your data solely to provide the Service.</p>
          <p>You are responsible for the accuracy of the data you enter. Do not upload content that is illegal or violates the rights of others.</p>
        </Section>

        <Section title="5. Coaching & Training Information">
          <p>HoopDiary may provide training, statistics, or performance information for general use. It does not constitute professional sports coaching or medical advice.</p>
        </Section>

        <Section title="6. Acceptable Use">
          <p>You agree not to:</p>
          <ul>
            <li>Use the Service for any unlawful purpose.</li>
            <li>Attempt unauthorized access to accounts, compromise security, or disrupt the Service.</li>
            <li>Create multiple accounts to abuse the Service or evade restrictions.</li>
            <li>Resell or sublicense access to the Service.</li>
          </ul>
        </Section>

        <Section title="7. Service Availability">
          <p>We strive for high availability but do not guarantee uninterrupted access. We may modify or discontinue features at any time. We will provide reasonable notice for significant changes.</p>
        </Section>

        <Section title="8. Limitation of Liability">
          <p>To the maximum extent permitted by law, HoopDiary is provided &quot;as is&quot; without warranties of any kind. We are not liable for any indirect, incidental, or consequential damages arising from your use of the Service.</p>
        </Section>

        <Section title="9. Termination">
          <p>We may suspend or terminate your account if you violate these Terms. You may close your account at any time by contacting us.</p>
        </Section>

        <Section title="10. Changes to These Terms">
          <p>We may update these Terms from time to time. Continued use of the Service after changes constitutes acceptance of the new Terms.</p>
        </Section>

        <Section title="11. Contact">
          <p>Questions? Email us at <a href={`mailto:${CONTACT}`} style={{ color: '#ff9159' }}>{CONTACT}</a>.</p>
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
