import fs from 'node:fs'
import path from 'node:path'
import { applyMove } from './goBoard'
import {
  getNodeMarkup, getNodeMove, getNodePass, isPointOnBoard, parseSgfCollection, parseSgfPuzzle,
  pointKey, sgfColorToStoneColor, sgfPointToBoardPoint, validatePuzzleDefinition,
  type GoPuzzleData, type ParsedSgfPuzzle, type PuzzleStone,
} from './puzzles'

export type ArticlePuzzle = {
  puzzle: GoPuzzleData
} & (
  | { kind: 'move' }
  | { kind: 'diagram'; position: ParsedSgfPuzzle; frames: ParsedSgfPuzzle[] }
  | { kind: 'mcq'; position: ParsedSgfPuzzle; question: string; options: string[]; answer: string; explanation?: string }
)

const puzzleReference = /^[\w -]+(?:\/[\w -]+)*(?:\.sgf)?$/

export function readArticlePuzzle(reference: string): ArticlePuzzle {
  if (!puzzleReference.test(reference)) throw new Error(`Invalid puzzle reference: ${reference}`)
  const filename = reference.endsWith('.sgf') ? reference : `${reference}.sgf`

  try {
    const sgf = fs.readFileSync(path.join(process.cwd(), 'public', 'puzzles', filename), 'utf8')
    return interpretArticlePuzzle(reference, sgf)
  } catch (error) {
    throw new Error(`Article puzzle ${filename}: ${error instanceof Error ? error.message : String(error)}`, { cause: error })
  }
}

export function interpretArticlePuzzle(id: string, sgf: string): ArticlePuzzle {
  const initial = parseSgfPuzzle(sgf)
  if (!Number.isInteger(initial.boardSize) || initial.boardSize < 2 || initial.boardSize > 26) {
    throw new Error('Expected a square board size between 2 and 26.')
  }

  const root = parseSgfCollection(sgf)
  type Node = typeof root
  const annotated: { nodes: Node[]; fields: Map<string, string> }[] = []
  function findAnnotations(node: Node, ancestors: Node[]) {
    const nodes = [...ancestors, node]
    for (const comment of node.properties.C ?? []) {
      if (!/^[ \t]*(?:TYPE|QUESTION|OPTIONS|ANSWER)[ \t]*:/im.test(comment)) continue
      const fields = new Map<string, string>()
      for (const match of comment.matchAll(/^[ \t]*(TYPE|DESCRIPTION|QUESTION|OPTIONS|ANSWER|EXPLANATION|AFTER SOLVING|CORRECT FIRST MOVES)[ \t]*:[ \t]*(.*)$/gim)) {
        const key = match[1].toUpperCase()
        if (fields.has(key)) throw new Error(`Duplicate ${key} field.`)
        fields.set(key, match[2].trim())
      }
      annotated.push({ nodes, fields })
    }
    for (const child of node.children) findAnnotations(child, nodes)
  }
  findAnnotations(root, [])
  if (annotated.length > 1) throw new Error('Expected at most one lesson comment with TYPE.')

  const annotation = annotated[0]
  const type = annotation?.fields.get('TYPE')?.toUpperCase()
  if (annotation && type !== 'MCQ' && type !== 'ILLUSTRATION' && type !== 'DIAGRAM' && type !== 'MOVE PUZZLE') {
    throw new Error('Expected TYPE: MCQ, ILLUSTRATION, DIAGRAM, or MOVE PUZZLE.')
  }
  const description = annotation?.fields.get('DESCRIPTION') ?? ''
  const puzzle: GoPuzzleData = {
    id, title: annotation ? 'Weiqi example' : 'Weiqi practice',
    description, boardSize: initial.boardSize, toPlay: initial.toPlay,
    objective: type === 'MOVE PUZZLE' && description ? description : 'Find the next move.',
    difficulty: 'Beginner', stones: [], solutions: [],
    successMessage: annotation?.fields.get('AFTER SOLVING') || 'Correct. You completed the sequence.',
    failureMessage: 'That move is not part of the sequence. Try again.',
    lessonNote: 'Read the board and choose a move.',
  }

  if (type === 'MOVE PUZZLE' || (!annotation && initial.allMoves.length)) {
    if (annotation && annotation.nodes.length !== 1) throw new Error('Put the move puzzle comment on the root node.')
    if (!initial.allMoves.length) throw new Error('A move puzzle needs a recorded solution.')
    const movePuzzle = { ...puzzle, sgf }
    const firstMoves = annotation?.fields.get('CORRECT FIRST MOVES')
    if (firstMoves !== undefined) {
      const values = firstMoves.split(',').map(value => value.trim())
      if (values.some(value => !/^[a-z]{2}$/.test(value)) || new Set(values).size !== values.length) {
        throw new Error('CORRECT FIRST MOVES needs distinct comma-separated SGF coordinates.')
      }
      const points = values.map(sgfPointToBoardPoint)
      if (points.some(point => !initial.root.children.some(({ move }) =>
        move?.color === initial.toPlay && pointKey(move) === pointKey(point),
      ))) {
        throw new Error('Each correct first move must match a recorded first move by the learner.')
      }
      movePuzzle.correctFirstMoves = points
    }
    const errors = validatePuzzleDefinition(movePuzzle, sgf)
    if (errors.length) throw new Error(errors.join(' '))
    return { kind: 'move', puzzle: movePuzzle }
  }

  const nodes = [...(annotation?.nodes ?? [root])]
  const displayIndex = nodes.length - 1
  if (type === 'ILLUSTRATION' || type === 'DIAGRAM') {
    let tail = nodes[displayIndex]
    while (tail.children.length === 1) {
      tail = tail.children[0]
      nodes.push(tail)
    }
  }
  const frames: ParsedSgfPuzzle[] = []
  let stones: PuzzleStone[] = []
  let toPlay = initial.toPlay
  let lastMove: ParsedSgfPuzzle['lastMove']
  for (const [index, node] of nodes.entries()) {
    const setup = new Map(stones.map(stone => [pointKey(stone), stone]))
    const edited = new Set<string>()
    for (const property of ['AB', 'AW', 'AE'] as const) {
      for (const value of node.properties[property] ?? []) {
        if (!/^[a-z]{2}$/.test(value)) throw new Error(`Unsupported setup point ${property}[${value}].`)
        const point = sgfPointToBoardPoint(value)
        const key = pointKey(point)
        if (!isPointOnBoard(point, initial.boardSize) || edited.has(key)) {
          throw new Error(`Invalid or conflicting setup point ${property}[${value}].`)
        }
        edited.add(key)
        if (property === 'AE') setup.delete(key)
        else setup.set(key, { ...point, color: property === 'AB' ? 'black' : 'white' })
      }
    }
    stones = [...setup.values()]

    const move = getNodeMove(node)
    const pass = getNodePass(node)
    let capturedCount = 0
    if (move) {
      const played = applyMove(stones, move, initial.boardSize)
      if (!played.ok) throw new Error(played.reason)
      stones = played.stones
      capturedCount = played.captured.length
      lastMove = move
      toPlay = move.color === 'black' ? 'white' : 'black'
    } else if (pass) {
      toPlay = pass === 'black' ? 'white' : 'black'
    } else if (node.properties.B || node.properties.W) {
      throw new Error('Unsupported move in the example position.')
    }
    const player = node.properties.PL?.[0]
    if (player === 'B' || player === 'W') toPlay = sgfColorToStoneColor(player)
    if (index < displayIndex || (pass && index > displayIndex)) continue

    const markup = getNodeMarkup(node)
    if (markup.some(point => !isPointOnBoard(point, initial.boardSize))) {
      throw new Error('Markup lies outside the board.')
    }
    frames.push({
      boardSize: initial.boardSize, toPlay, stones, markup, lastMove, capturedCount,
      root: { markup, children: [] }, allMoves: [], moves: [],
    })
  }
  const position = frames[0]
  if (type !== 'MCQ') return { kind: 'diagram', puzzle, position, frames }

  const question = annotation?.fields.get('QUESTION')
  const options = annotation?.fields.get('OPTIONS')?.split(',').map(option => option.trim()) ?? []
  const answer = annotation?.fields.get('ANSWER')
  if (!question || options.length < 2 || options.some(option => !option) || new Set(options).size !== options.length ||
      !answer || !options.includes(answer)) {
    throw new Error('MCQs need a question, distinct comma-separated options, and an answer matching one option exactly.')
  }
  return { kind: 'mcq', puzzle, position, question, options, answer, explanation: annotation?.fields.get('EXPLANATION') }
}
