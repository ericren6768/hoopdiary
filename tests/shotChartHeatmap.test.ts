import assert from 'node:assert/strict'
import { test } from 'node:test'

import { buildShotDensityHeatmap } from '../src/lib/shotChartHeatmap'

test('builds no heatmap points when shots have no court position', () => {
  const points = buildShotDensityHeatmap([
    { x: null, y: null },
    { x: undefined, y: 120 },
  ])

  assert.deepEqual(points, [])
})

test('normalizes heatmap intensity and gives nearby shots stronger density than isolated shots', () => {
  const points = buildShotDensityHeatmap([
    { x: 100, y: 100 },
    { x: 108, y: 102 },
    { x: 420, y: 360 },
  ])

  const clusterPoint = points.find(point => point.x === 100)
  const isolatedPoint = points.find(point => point.x === 420)

  assert.ok(clusterPoint)
  assert.ok(isolatedPoint)
  assert.equal(clusterPoint.intensity, 1)
  assert.ok(isolatedPoint.intensity < clusterPoint.intensity)
  assert.ok(isolatedPoint.intensity > 0)
})

test('clamps heatmap points inside the court bounds', () => {
  const points = buildShotDensityHeatmap([
    { x: -20, y: 500 },
  ])

  assert.deepEqual(points, [{ x: 0, y: 425, intensity: 1 }])
})
