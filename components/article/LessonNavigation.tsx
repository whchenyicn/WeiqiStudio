'use client'

import { useEffect, useRef, useState } from 'react'
import styles from './ArticleContent.module.css'

export type LessonSection = { id: string; label: string }

export function LessonNavigation({ sections }: { sections: LessonSection[] }) {
  const [activeId, setActiveId] = useState<string>()
  const progress = useRef<HTMLDivElement>(null)
  const mobileMenu = useRef<HTMLDetailsElement>(null)

  useEffect(() => {
    const article = document.querySelector<HTMLElement>('[data-lesson-content]')
    if (!article) return
    const headings = sections.flatMap(({ id }) => {
      const element = document.getElementById(id)
      return element ? [element] : []
    })
    let frame = 0
    let layoutDirty = true
    let articleTop = 0
    let articleHeight = 0
    let sectionTops: number[] = []
    let lastPercent = -1
    let lastActiveId: string | undefined

    function update() {
      frame = 0
      if (!article) return
      if (layoutDirty) {
        const bounds = article.getBoundingClientRect()
        articleTop = bounds.top + window.scrollY
        articleHeight = bounds.height
        sectionTops = headings.map(heading => heading.getBoundingClientRect().top + window.scrollY)
        layoutDirty = false
      }

      const offset = window.scrollY - articleTop
      const distance = Math.max(1, articleHeight - window.innerHeight)
      const value = Math.min(1, Math.max(0, offset / distance))
      const percent = Math.round(value * 100)
      if (progress.current && percent !== lastPercent) {
        progress.current.style.setProperty('--lesson-progress', String(value))
        progress.current.setAttribute('aria-valuenow', String(percent))
        lastPercent = percent
      }

      const readingLine = window.scrollY + Math.min(128, window.innerHeight * 0.25)
      let current: string | undefined
      for (const [index, top] of sectionTops.entries()) {
        if (top > readingLine) break
        current = headings[index].id
      }
      if (current !== lastActiveId) {
        lastActiveId = current
        setActiveId(current)
      }
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(update)
    }
    function measure() {
      layoutDirty = true
      schedule()
    }

    const observer = new ResizeObserver(measure)
    observer.observe(article)
    observer.observe(document.body)
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', measure)
    measure()
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', measure)
    }
  }, [sections])

  function links(mobile: boolean) {
    return (
      <ol className={styles.sectionLinks}>
        {sections.map(({ id, label }) => (
          <li key={id}>
            <a
              href={`#${encodeURIComponent(id)}`}
              aria-current={activeId === id ? 'location' : undefined}
              onClick={mobile ? () => { if (mobileMenu.current) mobileMenu.current.open = false } : undefined}
            >
              {label}
            </a>
          </li>
        ))}
      </ol>
    )
  }

  return (
    <>
      <div ref={progress} role="progressbar" aria-label="Reading progress"
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={0} className={styles.progress} />
      {sections.length > 0 && (
        <>
          <details ref={mobileMenu} className={styles.mobileContents}>
            <summary>In this lesson</summary>
            <nav aria-label="In this lesson">{links(true)}</nav>
          </details>
          <nav aria-label="In this lesson" className={styles.desktopContents}>
            <div className={styles.contentsTitle}>In this lesson</div>
            {links(false)}
          </nav>
        </>
      )}
    </>
  )
}
