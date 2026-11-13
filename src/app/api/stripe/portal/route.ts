import { NextResponse } from 'next/server'

export async function POST() {
  return NextResponse.json(
    { error: 'Account billing is currently disabled. All registered users have full access.' },
    { status: 410 }
  )
}
