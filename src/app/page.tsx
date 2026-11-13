import type { Metadata } from 'next'
import LandingPage from '@/components/LandingPage'

export const metadata: Metadata = {
  title: 'HoopDiary - Record Your Basketball Growth',
  description: 'A basketball growth journal for serious hoopers. Record games, training sessions, shot charts, seasons, and progress milestones in one place.',
  alternates: {
    canonical: 'https://hoopdiary.com',
  },
  openGraph: {
    title: 'HoopDiary - Record Your Basketball Growth',
    description: 'Record games, training sessions, shot charts, seasons, and progress milestones in one place.',
    images: [{ url: '/api/og', width: 1200, height: 630 }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'HoopDiary - Record Your Basketball Growth',
    description: 'Record games, training sessions, shot charts, seasons, and progress milestones in one place.',
    images: ['/api/og'],
  },
}

const appSchema = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'HoopDiary',
  applicationCategory: 'SportsApplication',
  operatingSystem: 'iOS, Android, Web',
  description: 'Basketball growth journal. Record games, training, shot charts, seasons, and progress milestones.',
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
}

const faqSchema = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: [
    { '@type': 'Question', name: 'What is HoopDiary?', acceptedAnswer: { '@type': 'Answer', text: 'HoopDiary is a basketball growth journal for players who want their games, training, shots, and seasons recorded in one place.' } },
    { '@type': 'Question', name: 'Is HoopDiary free to use?', acceptedAnswer: { '@type': 'Answer', text: 'Yes. Create an account and use every current tool to start recording your basketball growth.' } },
    { '@type': 'Question', name: 'Who is it for?', acceptedAnswer: { '@type': 'Answer', text: 'Players, parents, and serious hoopers who want to see progress over time instead of losing every game and training session to memory.' } },
    { '@type': 'Question', name: 'What can I record?', acceptedAnswer: { '@type': 'Answer', text: 'Games, box score stats, shot charts, training sessions, seasons, opponents, and visual shot tracker sessions.' } },
    { '@type': 'Question', name: 'Why record everything?', acceptedAnswer: { '@type': 'Answer', text: 'Growth is easier to understand when you can see your habits, games, shooting, and training history build up week after week.' } },
  ],
}

export default function RootPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(appSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />
      <LandingPage />
    </>
  )
}
