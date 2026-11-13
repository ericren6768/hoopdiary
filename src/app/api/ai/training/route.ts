import { NextResponse } from 'next/server'

export async function POST() {
  return NextResponse.json(
    { recommendation: 'AI analysis is currently disabled.' },
    { status: 410 }
  )
}
