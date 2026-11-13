import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { withTimeout } from '../src/lib/asyncTimeout'

describe('withTimeout', () => {
  it('resolves when the operation finishes before the timeout', async () => {
    const value = await withTimeout(Promise.resolve('ok'), 'fast', 100)
    assert.equal(value, 'ok')
  })

  it('rejects with the label when the operation takes too long', async () => {
    await assert.rejects(
      withTimeout(new Promise(() => {}), 'slow', 1),
      /slow timed out/
    )
  })
})
