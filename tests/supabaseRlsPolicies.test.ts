import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const schema = readFileSync('scripts/schema.sql', 'utf8')

describe('Supabase RLS policies', () => {
  it('splits friendships policies by operation and prevents party rewrites', () => {
    assert.doesNotMatch(schema, /CREATE POLICY "friendships_own"/)
    assert.match(schema, /CREATE POLICY "friendships_select_own"/)
    assert.match(schema, /CREATE POLICY "friendships_insert_own"/)
    assert.match(schema, /CREATE POLICY "friendships_update_received_accept"/)
    assert.match(schema, /CREATE POLICY "friendships_delete_own"/)
    assert.match(schema, /prevent_friendship_party_changes/)
  })

  it('requires cheers inserts and updates to come from the sender', () => {
    assert.doesNotMatch(schema, /CREATE POLICY "cheers_own"/)
    assert.match(schema, /CREATE POLICY "cheers_select_own"/)
    assert.match(schema, /CREATE POLICY "cheers_insert_from_self"/)
    assert.match(schema, /WITH CHECK \(\(select auth\.uid\(\)\) = from_uid\)/)
    assert.match(schema, /CREATE POLICY "cheers_update_from_self"/)
  })

  it('protects shot tracker sessions by owner and constrains session summaries', () => {
    assert.match(schema, /CREATE TABLE IF NOT EXISTS public\.shot_tracker_sessions/)
    assert.match(schema, /CONSTRAINT shot_tracker_sessions_duration_nonnegative CHECK \(duration_seconds >= 0\)/)
    assert.match(schema, /CONSTRAINT shot_tracker_sessions_attempts_nonnegative CHECK \(attempts >= 0\)/)
    assert.match(schema, /CONSTRAINT shot_tracker_sessions_makes_nonnegative CHECK \(makes >= 0\)/)
    assert.match(schema, /CONSTRAINT shot_tracker_sessions_makes_lte_attempts CHECK \(makes <= attempts\)/)
    assert.match(schema, /CONSTRAINT shot_tracker_sessions_shot_pct_range CHECK \(shot_pct >= 0 AND shot_pct <= 1\)/)
    assert.match(schema, /CONSTRAINT shot_tracker_sessions_ended_after_started CHECK \(ended_at >= started_at\)/)
    assert.match(schema, /CONSTRAINT shot_tracker_sessions_source_known CHECK \(source IN \('vision'\)\)/)
    assert.match(schema, /CREATE POLICY "shot_tracker_sessions_select_own"/)
    assert.match(schema, /CREATE POLICY "shot_tracker_sessions_insert_own"/)
    assert.match(schema, /CREATE POLICY "shot_tracker_sessions_update_own"/)
    assert.match(schema, /CREATE POLICY "shot_tracker_sessions_delete_own"/)
    assert.match(schema, /WITH CHECK \(\(SELECT auth\.uid\(\)\) = user_id\)/)
  })
})
