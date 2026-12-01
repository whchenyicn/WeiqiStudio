import Link from 'next/link'
import { advertisingEnabled } from '@/lib/advertising'
import type { ArticleMeta } from '@/lib/articles'
import styles from './ArticleContent.module.css'

type LessonHeroProps = {
  title: string
  description: string
  category: string
  date: string
  difficulty: string
  readingTime: number
}

function LessonBoardMotif() {
  return (
    <svg className={styles.heroBoard} viewBox="0 0 288 224" aria-hidden="true" focusable="false">
      <rect x="12" y="12" width="264" height="200" rx="14" fill="#092319" stroke="#789484" />
      <rect x="26" y="26" width="236" height="172" rx="7" fill="#d6bf92" />
      <path d="M48 48h192v128H48z M48 80h192 M48 112h192 M48 144h192 M80 48v128 M112 48v128 M144 48v128 M176 48v128 M208 48v128"
        fill="none" stroke="#655640" strokeWidth="1.25" />
      <g fill="#655640">
        <circle cx="80" cy="80" r="2.5" />
        <circle cx="144" cy="112" r="2.5" />
        <circle cx="208" cy="144" r="2.5" />
      </g>
      <g fill="#20302a" stroke="#12241c">
        <circle cx="112" cy="80" r="12.5" />
        <circle cx="112" cy="112" r="12.5" />
        <circle cx="144" cy="144" r="12.5" />
        <circle cx="176" cy="144" r="12.5" />
      </g>
      <g fill="#fff8e9" stroke="#87795e">
        <circle cx="144" cy="80" r="12.5" />
        <circle cx="144" cy="112" r="12.5" />
        <circle cx="176" cy="112" r="12.5" />
      </g>
    </svg>
  )
}

export function LessonHero({ title, description, category, date, difficulty, readingTime }: LessonHeroProps) {
  const formattedDate = new Intl.DateTimeFormat('en', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(date))

  return (
    <header className={styles.hero}>
      <div className={styles.heroInner}>
        <nav aria-label="Breadcrumb" className={styles.breadcrumb}>
          <Link href="/">Home</Link>
          <span aria-hidden="true">/</span>
          <Link href="/articles">Learning Library</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page" className="min-w-0 truncate">{title}</span>
        </nav>

        <div className={styles.heroCopy}>
          <p className={styles.category}>{category}</p>
          <h1>{title}</h1>
          <p className={styles.dek}>{description}</p>
          <div className={styles.lessonMeta}>
            <span className={styles.difficulty}>{difficulty}</span>
            <span>{readingTime} min read</span>
            <span aria-hidden="true">&bull;</span>
            <span>Updated <time dateTime={date}>{formattedDate}</time></span>
          </div>
        </div>
        <LessonBoardMotif />
      </div>
    </header>
  )
}

export function AdPlaceholder({ compact = false }: { compact?: boolean }) {
  if (!advertisingEnabled) return null

  return (
    <div className={`rounded-2xl border border-dashed border-stone-300 bg-stone-50/70 text-center ${compact ? 'px-4 py-8' : 'px-5 py-7'}`}>
      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-stone-400">Advertisement</p>
      <p className="mt-1.5 text-xs text-stone-400">Reserved for future Google AdSense</p>
    </div>
  )
}

type LessonEndingProps = {
  related: ArticleMeta[]
  previousLesson?: ArticleMeta
  nextLesson?: ArticleMeta
}

export function LessonEnding({ related, previousLesson, nextLesson }: LessonEndingProps) {
  if (!related.length && !previousLesson && !nextLesson) return null

  return (
    <aside className={styles.ending} aria-label="Lesson resources">
      {(previousLesson || nextLesson) && (
        <nav aria-label="Beginner course navigation" className={styles.lessonSteps}>
          {previousLesson && (
            <Link href={`/articles/${previousLesson.slug}`} rel="prev" className={styles.previousLesson}>
              <span><span aria-hidden="true">&larr;</span> Previous lesson</span>
              <strong>{previousLesson.title}</strong>
            </Link>
          )}
          {nextLesson && (
            <Link href={`/articles/${nextLesson.slug}`} rel="next" className={styles.nextLesson}>
              <span>Next lesson <span aria-hidden="true">&rarr;</span></span>
              <strong>{nextLesson.title}</strong>
            </Link>
          )}
        </nav>
      )}

      {related.length > 0 && (
      <nav aria-label="Related lessons" className={styles.related}>
        <p>Related lessons</p>
        <ul>
          {related.map((item) => (
            <li key={item.slug}>
              <Link href={`/articles/${item.slug}`}>
                <span>{item.title}</span>
                <span aria-hidden="true">&rarr;</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      )}
    </aside>
  )
}
