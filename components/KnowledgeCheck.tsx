'use client'

import { useId, useRef, useState, type ReactNode } from 'react'
import type { ArticlePuzzle } from '@/lib/articlePuzzles'

function AnswerIcon({ correct }: { correct: boolean }) {
  return (
    <svg aria-hidden="true" className="size-5 shrink-0" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={correct ? 'm5 12 4 4L19 6' : 'm7 7 10 10M17 7 7 17'} />
    </svg>
  )
}

export function KnowledgeCheck({ example, children }: {
  example: Extract<ArticlePuzzle, { kind: 'mcq' }>
  children: ReactNode
}) {
  const questionId = useId()
  const firstOption = useRef<HTMLButtonElement>(null)
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null)
  const solved = selectedAnswer === example.answer
  const numeric = example.options.every(option => /^-?\d+(?:\.\d+)?$/.test(option))

  return (
    <figure className="my-8 min-w-0 rounded-2xl border border-stone-200 bg-[#f8f8f5] p-4 sm:p-6">
      <figcaption id={questionId} className="mb-5">
        <span className="block text-xs font-semibold uppercase tracking-[0.15em] text-emerald-800">Quick Knowledge Check</span>
        <span className="mt-2 block text-xl leading-tight font-semibold tracking-tight text-stone-950 sm:text-2xl">
          {example.question}
        </span>
      </figcaption>
      {children}
      <div
        role="group"
        aria-labelledby={questionId}
        className={`mx-auto mt-5 grid max-w-[26rem] gap-2.5 ${numeric
          ? '[grid-template-columns:repeat(auto-fit,minmax(min(100%,4rem),1fr))]'
          : 'grid-cols-1'}`}
      >
        {example.options.map((option, index) => {
          const selected = selectedAnswer === option
          const appearance = selected
            ? solved
              ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
              : 'border-red-700/50 bg-red-50 text-red-950'
            : 'border-stone-300 bg-white text-stone-950 aria-disabled:opacity-70'

          return (
            <button
              key={option}
              ref={index === 0 ? firstOption : undefined}
              type="button"
              aria-pressed={selected}
              aria-disabled={solved}
              tabIndex={solved ? -1 : undefined}
              onClick={() => { if (!solved) setSelectedAnswer(option) }}
              className={`relative flex min-h-14 min-w-0 items-center gap-2 rounded-xl border px-3 py-2 font-semibold motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800 ${numeric ? 'justify-center' : 'justify-between'} ${appearance} ${solved ? '' : 'cursor-pointer hover:border-emerald-700 active:bg-stone-100'}`}
            >
              <span className={`min-w-0 [overflow-wrap:anywhere] ${numeric ? 'text-center text-lg tabular-nums' : 'text-left'}`}>{option}</span>
              {selected && (
                <span className={`shrink-0 motion-safe:transition-opacity motion-safe:starting:opacity-0 ${numeric ? 'absolute top-1 right-1 [&>svg]:size-3.5' : ''}`}>
                  <AnswerIcon correct={solved} />
                </span>
              )}
            </button>
          )
        })}
      </div>
      <div className={`mx-auto mt-4 flex min-h-24 max-w-[26rem] flex-wrap items-start justify-between gap-2 rounded-xl border px-3 py-3 text-sm sm:px-4 ${solved
        ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
        : selectedAnswer !== null
          ? 'border-red-200 bg-red-50 text-red-950'
          : 'border-stone-200 bg-white text-stone-600'}`}>
        <div role="status" aria-atomic="true" className="min-w-0 flex-1 basis-36">
          {solved ? (
            <>
              <div className="font-semibold">Well done!</div>
              <div className="[overflow-wrap:anywhere]">Correct answer: {example.answer}</div>
              {example.explanation && <div className="mt-2 [overflow-wrap:anywhere]">{example.explanation}</div>}
            </>
          ) : selectedAnswer !== null ? (
            <>
              <div className="font-semibold">Not quite!</div>
              <div>Take another look at the board and try a different answer.</div>
            </>
          ) : <div>Choose an answer to check your understanding.</div>}
        </div>
        {solved && (
          <button type="button" onClick={() => { setSelectedAnswer(null); firstOption.current?.focus({ preventScroll: true }) }}
            className="min-h-11 cursor-pointer rounded-lg border border-emerald-800/25 bg-white px-3 font-semibold hover:border-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800">
            Practise again
          </button>
        )}
      </div>
    </figure>
  )
}
