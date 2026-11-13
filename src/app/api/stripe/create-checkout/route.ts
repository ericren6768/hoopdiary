import { NextResponse } from 'next/server'

export async function POST() {
  return NextResponse.json(
    { error: 'Checkout is currently disabled. All registered users have full access.' },
    { status: 410 }
  )
}
