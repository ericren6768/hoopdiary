import { NextRequest, NextResponse } from 'next/server'
import Stripe from 'stripe'
import { supabaseAdmin } from '@/lib/supabaseAdmin'

const validPrices = new Set([
  process.env.NEXT_PUBLIC_STRIPE_PRICE_MONTHLY,
  process.env.NEXT_PUBLIC_STRIPE_PRICE_YEARLY,
].filter(Boolean))

async function checkoutSessionHasAllowedPrice(stripe: Stripe, sessionId: string): Promise<boolean> {
  const lineItems = await stripe.checkout.sessions.listLineItems(sessionId, { limit: 10 })
  return lineItems.data.some(item => typeof item.price?.id === 'string' && validPrices.has(item.price.id))
}

export async function POST(req: NextRequest) {
  if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json({ error: 'Subscription webhook is not configured' }, { status: 503 })
  }
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY)
  const body = await req.text()
  const sig  = req.headers.get('stripe-signature')!

  let event: Stripe.Event
  try {
    event = stripe.webhooks.constructEvent(body, sig, process.env.STRIPE_WEBHOOK_SECRET!)
  } catch (e) {
    console.error('[webhook] signature verification failed', e)
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session
        const uid = session.client_reference_id
        if (
          !uid ||
          session.mode !== 'subscription' ||
          session.payment_status !== 'paid' ||
          typeof session.customer !== 'string' ||
          typeof session.subscription !== 'string' ||
          !await checkoutSessionHasAllowedPrice(stripe, session.id)
        ) break
        await supabaseAdmin.from('user_tiers').upsert({
          user_id:                uid,
          tier:                   2,
          stripe_customer_id:     session.customer as string,
          stripe_subscription_id: session.subscription as string,
          updated_at:             new Date().toISOString(),
        }, { onConflict: 'user_id' })
        break
      }
      case 'customer.subscription.deleted': {
        const sub = event.data.object as Stripe.Subscription
        const { data } = await supabaseAdmin
          .from('user_tiers')
          .select('user_id')
          .eq('stripe_customer_id', sub.customer as string)
          .single()
        if (data) {
          await supabaseAdmin.from('user_tiers')
            .update({ tier: 1, updated_at: new Date().toISOString() })
            .eq('user_id', data.user_id)
        }
        break
      }
      case 'customer.subscription.updated': {
        const sub = event.data.object as Stripe.Subscription
        if (sub.status === 'active') {
          const { data } = await supabaseAdmin
            .from('user_tiers')
            .select('user_id')
            .eq('stripe_customer_id', sub.customer as string)
            .single()
          if (data) {
            await supabaseAdmin.from('user_tiers')
              .update({ tier: 2, updated_at: new Date().toISOString() })
              .eq('user_id', data.user_id)
          }
        }
        break
      }
    }
  } catch (e) {
    console.error('[webhook] handler error', e)
    return NextResponse.json({ error: 'Handler failed' }, { status: 500 })
  }

  return NextResponse.json({ received: true })
}
