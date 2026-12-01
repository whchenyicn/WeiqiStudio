'use client'

import { useSyncExternalStore } from 'react'
import { getStoneSoundEnabled, setStoneSoundEnabled, subscribeToStoneSound } from '@/lib/stoneSound'

const getServerSoundEnabled = () => true

export function StoneSoundToggle() {
  const enabled = useSyncExternalStore(subscribeToStoneSound, getStoneSoundEnabled, getServerSoundEnabled)
  const action = enabled ? 'Mute stone sounds' : 'Unmute stone sounds'

  return (
    <button
      type="button"
      aria-label={action}
      title={action}
      onClick={() => setStoneSoundEnabled(!getStoneSoundEnabled())}
      className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-stone-300 bg-white text-stone-600 transition-colors hover:border-emerald-700 hover:text-emerald-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M11 5 6 9H3v6h3l5 4V5Z" />
        {enabled
          ? <path d="M15 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12" />
          : <path d="m16 10 5 5m0-5-5 5" />}
      </svg>
    </button>
  )
}
