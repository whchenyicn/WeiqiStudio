import fs from 'fs'
import path from 'path'
import matter from 'gray-matter'
import { remark } from 'remark'
import remarkGfm from 'remark-gfm'
import html from 'remark-html'
import type { Root } from 'mdast'
import { readArticlePuzzle } from './articlePuzzles'

const articlesDirectory = path.join(process.cwd(), 'content/articles')

export type ArticleMeta = {
  slug: string
  title: string
  description: string
  category: string
  date: string
  updated: string
  difficulty: string
  readingTime: string
}

export async function getAllArticles(): Promise<ArticleMeta[]> {
  const fileNames = fs.readdirSync(articlesDirectory)
  return fileNames
    .filter((fileName) => fileName.endsWith('.md'))
    .map((fileName) => {
      const slug = fileName.replace(/\.md$/, '')
      const fullPath = path.join(articlesDirectory, fileName)
      const fileContents = fs.readFileSync(fullPath, 'utf8')
      const { data } = matter(fileContents)
      return {
        slug,
        title: data.title,
        description: data.description,
        category: data.category,
        date: data.date,
        updated: data.updated ?? data.date,
        difficulty: data.difficulty ?? 'Beginner',
        readingTime: data.readingTime ?? '',
      }
    })
    .sort((a, b) => (a.date < b.date ? 1 : -1))
}

export async function getArticleBySlug(slug: string) {
  const fullPath = path.join(articlesDirectory, `${slug}.md`)
  const fileContents = fs.readFileSync(fullPath, 'utf8')
  const { data, content } = matter(fileContents)
  const references: string[] = []
  let marker = 'ARTICLE_PUZZLE_EMBED_'
  while (content.includes(marker)) marker += '_'

  const processedContent = await remark().use(remarkGfm).use(function articlePuzzleMarkers() {
    return (tree: Root) => {
      for (const node of tree.children) {
        if (node.type !== 'paragraph' || node.children.length !== 1 || node.children[0].type !== 'text') continue
        const text = node.children[0]
        const match = text.value.match(/^\{\{puzzle:([^{}\n]+)\}\}$/)
        if (!match) continue
        text.value = `${marker}${references.length}`
        references.push(match[1].trim())
      }
    }
  }).use(html).process(content)
  const sections = processedContent.toString().split(new RegExp(`<p>${marker}(\\d+)</p>`, 'g'))
  const contentBlocks = sections.map((section, index) => index % 2 === 0
    ? { kind: 'html' as const, html: section }
    : { kind: 'puzzle' as const, example: readArticlePuzzle(references[Number(section)]) })

  return {
    slug,
    title: data.title,
    description: data.description,
    category: data.category,
    date: data.date,
    updated: data.updated ?? data.date,
    difficulty: data.difficulty ?? 'Beginner',
    readingTime: data.readingTime ?? '',
    contentHtml: contentBlocks.flatMap(block => block.kind === 'html' ? [block.html] : []).join(''),
    contentBlocks,
  }
}
