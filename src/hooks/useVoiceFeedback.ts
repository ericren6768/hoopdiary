'use client'

import { useCallback, useRef, useState } from 'react'

export type VoicePrompt =
  | 'Tracking started'
  | 'Shot tracked'
  | 'Made shot'
  | 'Attempt added'
  | 'Make added'
  | 'Last action undone'
  | 'Camera unavailable'
  | 'Ball not detected'
  | 'Please recalibrate'

export function useVoiceFeedback(defaultEnabled = true, cooldownMs = 900) {
  const [enabled, setEnabled] = useState(defaultEnabled)
  const lastSpokenAtRef = useRef<Partial<Record<VoicePrompt, number>>>({})

  const speak = useCallback(
    (prompt: VoicePrompt, force = false) => {
      if (!enabled || typeof window === 'undefined' || !window.speechSynthesis) {
        return
      }

      const now = Date.now()
      const lastSpokenAt = lastSpokenAtRef.current[prompt] ?? 0

      if (!force && now - lastSpokenAt < cooldownMs) {
        return
      }

      lastSpokenAtRef.current[prompt] = now
      window.speechSynthesis.cancel()

      const utterance = new window.SpeechSynthesisUtterance(prompt)
      utterance.lang = 'en-US'
      utterance.rate = 1
      utterance.pitch = 1
      window.speechSynthesis.speak(utterance)
    },
    [cooldownMs, enabled],
  )

  return {
    enabled,
    setEnabled,
    speak,
  }
}
