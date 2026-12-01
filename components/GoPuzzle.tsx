'use client'

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ArticlePuzzle } from '@/lib/articlePuzzles'
import { KnowledgeCheck } from './KnowledgeCheck'
import { StoneSoundToggle } from './StoneSoundToggle'
import { applyMove } from '@/lib/goBoard'
import { usePuzzleStoneSound } from '@/lib/stoneSound'
import {
  getPuzzleById,
  getAutoViewport,
  getPuzzlePosition,
  getPuzzleSteps,
  getPuzzleViewport,
  isPointInViewport,
  pointKey,
  validatePuzzleDefinition,
  type BoardPoint,
  type BoardViewport,
  type GoPuzzleData,
  type ParsedSgfNode,
  type ParsedSgfPuzzle,
  type PuzzleStone,
  type SgfMarkup,
  type StoneColor,
} from '@/lib/puzzles'

type GoPuzzleProps = {
  puzzleId: string
}

type PuzzleResult = 'correct' | 'incorrect' | 'complete' | null

const boardPadding = 28
const boardColor = '#d9c79f'
const gridSpacing = 34
const stoneRadius = 13
const lastMoveRingRadius = stoneRadius * 0.4875
const lastMoveRingStrokeWidth = '1.7'
const opponentDelayMs = 500
const triangleRadius = gridSpacing * 0.28
const markupStrokeWidth = gridSpacing * 0.075
const labelFontSize = gridSpacing * 0.49

function samePoint(a: BoardPoint, b: BoardPoint) {
  return a.x === b.x && a.y === b.y
}

function getStoneName(color: StoneColor) {
  return color === 'black' ? 'Black' : 'White'
}

function getOpponentColor(color: StoneColor): StoneColor {
  return color === 'black' ? 'white' : 'black'
}

function getViewportPoints(viewport: BoardViewport) {
  return Array.from({ length: viewport.width * viewport.height }, (_, index) => ({
    x: viewport.xStart + (index % viewport.width),
    y: viewport.yStart + Math.floor(index / viewport.width),
  }))
}

function getViewCoordinate(point: BoardPoint, viewport: BoardViewport) {
  return {
    cx: boardPadding + (point.x - viewport.xStart) * gridSpacing,
    cy: boardPadding + (point.y - viewport.yStart) * gridSpacing,
  }
}

function getSgfNodeAtPath(root: ParsedSgfNode, path: number[]) {
  return path.reduce((node, childIndex) => node.children[childIndex] ?? node, root)
}

function getOpeningPassPath(root: ParsedSgfNode) {
  const path: number[] = []
  let node = root
  while (node.children.length === 1 && node.children[0].pass) {
    path.push(0)
    node = node.children[0]
  }
  return path
}

function getSgfNodesAtPath(root: ParsedSgfNode, path: number[]) {
  const nodes: ParsedSgfNode[] = []
  let node = root

  for (const childIndex of path) {
    const child = node.children[childIndex]
    if (!child) break
    nodes.push(child)
    node = child
  }

  return nodes
}

function PuzzleStoneSvg({
  stone,
  viewport,
  shadowFilterId,
}: {
  stone: PuzzleStone
  viewport: BoardViewport
  shadowFilterId: string
}) {
  const { cx, cy } = getViewCoordinate(stone, viewport)

  return (
    <circle
      cx={cx}
      cy={cy}
      r={stoneRadius}
      fill={stone.color === 'black' ? '#1c1917' : '#fafaf8'}
      stroke={stone.color === 'black' ? '#1c1917' : '#a8a29e'}
      strokeWidth={stone.color === 'black' ? 0 : 1.3}
      filter={`url(#${shadowFilterId})`}
    />
  )
}

function PuzzleMarkupSvg({
  markup,
  viewport,
  stone,
}: {
  markup: SgfMarkup
  viewport: BoardViewport
  stone?: PuzzleStone
}) {
  const { cx, cy } = getViewCoordinate(markup, viewport)
  const color = stone?.color === 'black' ? '#fafaf8' : '#173f31'

  if (markup.type === 'triangle') {
    const points = [
      `${cx},${cy - triangleRadius}`,
      `${cx - triangleRadius * Math.sqrt(3) / 2},${cy + triangleRadius / 2}`,
      `${cx + triangleRadius * Math.sqrt(3) / 2},${cy + triangleRadius / 2}`,
    ].join(' ')

    return <polygon points={points} fill="none" stroke={color} strokeWidth={markupStrokeWidth} strokeLinejoin="round" pointerEvents="none" />
  }

  if (markup.type === 'square') {
    const size = gridSpacing * 0.42
    return (
      <rect x={cx - size / 2} y={cy - size / 2} width={size} height={size}
        fill="none" stroke={color} strokeWidth={markupStrokeWidth} strokeLinejoin="round" pointerEvents="none" />
    )
  }

  return (
    <text
      x={cx}
      y={cy}
      fill={color}
      fontSize={labelFontSize}
      fontWeight="700"
      textAnchor="middle"
      dominantBaseline="central"
      pointerEvents="none"
    >
      {markup.text}
    </text>
  )
}

function PuzzleBoard({ puzzle, displayPosition, displayViewport, showLastMove = false, showCropEdges = false, instructionAbove = false }: {
  puzzle: GoPuzzleData
  displayPosition?: ParsedSgfPuzzle
  displayViewport?: BoardViewport
  showLastMove?: boolean
  showCropEdges?: boolean
  instructionAbove?: boolean
}) {
  const isSgfPuzzle = Boolean(puzzle.sgf || puzzle.sgfPath)
  const [sgfSource, setSgfSource] = useState<string | null>(puzzle.sgf ?? null)
  const [sgfLoadError, setSgfLoadError] = useState<string | null>(null)
  const position = useMemo(() => displayPosition ?? getPuzzlePosition(puzzle, sgfSource), [displayPosition, puzzle, sgfSource])
  const stoneSound = usePuzzleStoneSound(position)
  const viewport = useMemo(
    () => displayViewport ?? (displayPosition ? getAutoViewport(displayPosition) : getPuzzleViewport(puzzle, position, sgfSource)),
    [displayViewport, displayPosition, position, puzzle, sgfSource],
  )
  const legacySteps = useMemo(() => getPuzzleSteps(puzzle, sgfSource), [puzzle, sgfSource])
  const validationErrors = useMemo(() => displayPosition ? [] : validatePuzzleDefinition(puzzle, sgfSource), [displayPosition, puzzle, sgfSource])
  const openingPath = useMemo(() => getOpeningPassPath(position.root), [position.root])
  const [selectedPoint, setSelectedPoint] = useState<BoardPoint | null>(null)
  const [hoveredPoint, setHoveredPoint] = useState<BoardPoint | null>(null)
  const [result, setResult] = useState<PuzzleResult>(null)
  const [currentStepIndex, setCurrentStepIndex] = useState(0)
  const [sgfNodePath, setSgfNodePath] = useState(openingPath)
  const [isCorrectBranch, setIsCorrectBranch] = useState(true)
  const [boardStones, setBoardStones] = useState<PuzzleStone[]>(position.stones)
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null)
  const [lastPlayedStone, setLastPlayedStone] = useState<PuzzleStone | null>(null)
  const [offTreeStone, setOffTreeStone] = useState<PuzzleStone | null>(null)
  const [waitingForReply, setWaitingForReply] = useState(false)
  const replyTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isComplete = result === 'complete'
  const isLoadingSgf = Boolean(puzzle.sgfPath && !sgfSource && !sgfLoadError)
  const currentLegacyStep = legacySteps[currentStepIndex]
  const currentSgfNode = useMemo(() => getSgfNodeAtPath(position.root, sgfNodePath), [position.root, sgfNodePath])
  const availableSgfMoves = useMemo(
    () => currentSgfNode.children.filter((child) => child.move?.color === position.toPlay),
    [currentSgfNode, position.toPlay],
  )
  const isLearnerTurn = !offTreeStone && !waitingForReply && !isComplete && !isLoadingSgf && (
    isSgfPuzzle ? availableSgfMoves.length > 0 : Boolean(currentLegacyStep)
  )
  const isMarkupPreview = isSgfPuzzle && !isLoadingSgf && position.allMoves.length === 0 && position.markup.length > 0
  const canPreview = !displayPosition && (isLearnerTurn || isMarkupPreview)
  const previewStone = useMemo(() => {
    if (!canPreview || !hoveredPoint || !isPointInViewport(hoveredPoint, viewport)) return null

    // Check Go legality on the full board independently of the puzzle answer.
    const move = { ...hoveredPoint, color: position.toPlay }
    return applyMove(boardStones, move, position.boardSize).ok ? move : null
  }, [boardStones, canPreview, hoveredPoint, position.boardSize, position.toPlay, viewport])
  const stonesInView = useMemo(() => {
    return (displayPosition?.stones ?? boardStones).filter((stone) => isPointInViewport(stone, viewport))
  }, [displayPosition, boardStones, viewport])
  const markupInView = useMemo(
    () => position.markup.filter((markup) => isPointInViewport(markup, viewport)),
    [position.markup, viewport],
  )
  const stoneMap = useMemo(() => {
    return new Map((displayPosition?.stones ?? boardStones).map((stone) => [pointKey(stone), stone]))
  }, [displayPosition, boardStones])
  const latestMove = displayPosition ? (showLastMove ? displayPosition.lastMove : undefined) : lastPlayedStone
  const markedStone = !offTreeStone && latestMove && isPointInViewport(latestMove, viewport) &&
    stoneMap.get(pointKey(latestMove))?.color === latestMove.color &&
    !markupInView.some(markup => samePoint(markup, latestMove)) ? latestMove : null
  const incorrectMoveCenter = offTreeStone ? getViewCoordinate(offTreeStone, viewport) : null
  const points = useMemo(() => getViewportPoints(viewport), [viewport])
  const boardWidth = boardPadding * 2 + (viewport.width - 1) * gridSpacing
  const boardHeight = boardPadding * 2 + (viewport.height - 1) * gridSpacing
  // Cropped grid lines continue into the padding. Real edges end at their last intersection.
  const cropExtension = showCropEdges ? gridSpacing / 2 : 0
  const gridLeft = boardPadding - (viewport.xStart > 0 ? cropExtension : 0)
  const gridRight = boardWidth - boardPadding + (viewport.xStart + viewport.width < position.boardSize ? cropExtension : 0)
  const gridTop = boardPadding - (viewport.yStart > 0 ? cropExtension : 0)
  const gridBottom = boardHeight - boardPadding + (viewport.yStart + viewport.height < position.boardSize ? cropExtension : 0)
  const shadowFilterId = useId()

  useLayoutEffect(() => {
    return () => {
      if (replyTimer.current !== null) clearTimeout(replyTimer.current)
      replyTimer.current = null
    }
  }, [puzzle.id, position, sgfSource])

  function scheduleOpponentReply(color: StoneColor, reply: () => void) {
    setWaitingForReply(true)
    setFeedbackMessage(`${getStoneName(color)} to play…`)
    replyTimer.current = setTimeout(() => {
      replyTimer.current = null
      setWaitingForReply(false)
      reply()
    }, opponentDelayMs)
  }

  function placeStone(stones: PuzzleStone[], stone: PuzzleStone, captured: PuzzleStone[]) {
    setBoardStones(stones)
    setLastPlayedStone(stone)
    stoneSound.play(captured.length > 0)
  }

  function applyLearnerMove(stone: PuzzleStone, isRecordedMove: boolean) {
    const moveResult = applyMove(boardStones, stone, position.boardSize)
    if (!moveResult.ok) {
      setFeedbackMessage(moveResult.reason)
      setResult('incorrect')
      return null
    }

    setSelectedPoint(null)
    placeStone(moveResult.stones, stone, moveResult.captured)
    if (!isRecordedMove) {
      setOffTreeStone(stone)
      setFeedbackMessage('Not quite. Select Try again to return to the starting position.')
      setResult('incorrect')
      return null
    }

    setResult('correct')
    return moveResult
  }

  useEffect(() => {
    if (!puzzle.sgfPath) {
      setSgfSource(puzzle.sgf ?? null)
      setSgfLoadError(null)
      return
    }

    let isActive = true

    setSgfSource(null)
    setSgfLoadError(null)

    fetch(puzzle.sgfPath)
      .then((response) => {
        if (!response.ok) throw new Error(`Could not load SGF file: ${puzzle.sgfPath}`)
        return response.text()
      })
      .then((source) => {
        if (isActive) setSgfSource(source)
      })
      .catch((error: unknown) => {
        if (isActive) setSgfLoadError(error instanceof Error ? error.message : 'Could not load SGF file.')
      })

    return () => {
      isActive = false
    }
  }, [puzzle.sgf, puzzle.sgfPath])

  useEffect(() => {
    setSelectedPoint(null)
    setHoveredPoint(null)
    setResult(null)
    setCurrentStepIndex(0)
    setSgfNodePath(openingPath)
    setIsCorrectBranch(true)
    setBoardStones(position.stones)
    setFeedbackMessage(null)
    setLastPlayedStone(null)
    setOffTreeStone(null)
    setWaitingForReply(false)
  }, [position.stones, openingPath, puzzle.id, sgfSource])

  function playSgfMove(point: BoardPoint) {
    const selectedChildIndex = currentSgfNode.children.findIndex(
      (child) => child.move?.color === position.toPlay && samePoint(child.move, point),
    )

    const selectedChild = selectedChildIndex >= 0 ? currentSgfNode.children[selectedChildIndex] : undefined
    const recordedMove = selectedChild?.move
    const learnerMoveResult = applyLearnerMove(recordedMove ?? { ...point, color: position.toPlay }, Boolean(recordedMove))
    if (!learnerMoveResult || !selectedChild) return

    const correctFirstMoves = sgfNodePath.length === openingPath.length ? puzzle.correctFirstMoves : undefined
    const nextBranchIsCorrect = isCorrectBranch && (
      correctFirstMoves ? correctFirstMoves.some(move => samePoint(move, point)) : selectedChildIndex === 0
    )

    const autoReplies: string[] = []
    const captures = learnerMoveResult.captured.length
    const captureText = captures > 0 ? ` You captured ${captures} stone${captures === 1 ? '' : 's'}.` : ''
    setIsCorrectBranch(nextBranchIsCorrect)

    function continueLine(node: ParsedSgfNode, path: number[], stones: PuzzleStone[]) {
      // Passes advance the recorded line without placing or marking a stone.
      let next = node.children[0]
      while (next?.pass) {
        autoReplies.push(`${getStoneName(next.pass)} passes.`)
        node = next
        path = [...path, 0]
        next = node.children[0]
      }
      setSgfNodePath(path)

      const replyNode = node.children[0]
      const reply = replyNode?.move
      if (reply && reply.color !== position.toPlay) {
        scheduleOpponentReply(reply.color, () => {
          const result = applyMove(stones, reply, position.boardSize)
          if (!result.ok) {
            setFeedbackMessage(result.reason)
            setResult('incorrect')
            return
          }
          placeStone(result.stones, reply, result.captured)
          const captures = result.captured.length
          autoReplies.push(captures > 0
            ? `${getStoneName(reply.color)} replies automatically and captures ${captures} stone${captures === 1 ? '' : 's'}.`
            : `${getStoneName(reply.color)} replies automatically.`)
          continueLine(replyNode, [...path, 0], result.stones)
        })
        return
      }

      if (node.children.length === 0) {
        if (nextBranchIsCorrect) {
          setFeedbackMessage(puzzle.successMessage)
          setResult('complete')
        } else {
          setFeedbackMessage('This recorded variation reaches an incorrect result. Reset the puzzle and try again.')
          setResult('incorrect')
        }
        return
      }

      const continuation = autoReplies.join(' ') || 'Continue the sequence.'
      setFeedbackMessage(`${nextBranchIsCorrect ? 'Correct.' : 'Recorded variation.'}${captureText} ${continuation}`)
    }

    continueLine(selectedChild, [...sgfNodePath, selectedChildIndex], learnerMoveResult.stones)
  }

  function playLegacyMove(point: BoardPoint) {
    if (!currentLegacyStep) return

    const isCorrect = currentLegacyStep.solutions.some((solution) => samePoint(solution, point))

    const moveResult = applyLearnerMove({ ...point, color: puzzle.toPlay }, isCorrect)
    if (!moveResult) return

    const reply = currentLegacyStep.opponentReply
    function finishStep() {
      if (!currentLegacyStep) return
      if (currentStepIndex >= legacySteps.length - 1) {
        setFeedbackMessage(puzzle.successMessage)
        setResult('complete')
        return
      }
      setFeedbackMessage(reply?.message
        ? `${currentLegacyStep.successMessage} ${reply.message}`
        : currentLegacyStep.successMessage)
      setCurrentStepIndex(index => index + 1)
    }

    if (!reply) {
      finishStep()
      return
    }

    const move = { x: reply.x, y: reply.y, color: reply.color ?? getOpponentColor(puzzle.toPlay) }
    scheduleOpponentReply(move.color, () => {
      const result = applyMove(moveResult.stones, move, position.boardSize)
      if (!result.ok) {
        setFeedbackMessage(result.reason)
        setResult('incorrect')
        return
      }
      placeStone(result.stones, move, result.captured)
      finishStep()
    })
  }

  function handlePointClick(point: BoardPoint) {
    if (displayPosition || replyTimer.current !== null || !isLearnerTurn ||
        stoneMap.has(pointKey(point)) || validationErrors.length > 0) return

    setHoveredPoint(null)
    setSelectedPoint(point)
    setFeedbackMessage(null)

    if (isSgfPuzzle) {
      playSgfMove(point)
    } else {
      playLegacyMove(point)
    }
  }

  function handlePointKeyDown(event: React.KeyboardEvent<SVGGElement>, point: BoardPoint) {
    if (event.key !== 'Enter' && event.key !== ' ') return

    event.preventDefault()
    handlePointClick(point)
  }

  function resetPuzzle() {
    stoneSound.cancel()
    if (replyTimer.current !== null) clearTimeout(replyTimer.current)
    replyTimer.current = null
    setWaitingForReply(false)
    setLastPlayedStone(null)
    setOffTreeStone(null)
    setSelectedPoint(null)
    setHoveredPoint(null)
    setResult(null)
    setCurrentStepIndex(0)
    setSgfNodePath(openingPath)
    setIsCorrectBranch(true)
    setBoardStones(position.stones)
    setFeedbackMessage(null)
  }

  if (sgfLoadError) {
    return (
      <div className="rounded-2xl border border-red-900/15 bg-red-950/[0.04] p-5 text-sm text-red-950">
        {sgfLoadError}
      </div>
    )
  }

  if (validationErrors.length > 0) {
    return (
      <div className="rounded-2xl border border-red-900/15 bg-red-950/[0.04] p-5 text-sm text-red-950">
        <p className="font-semibold">Puzzle definition error: {puzzle.id}</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {validationErrors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      </div>
    )
  }

  const currentPrompt = isLoadingSgf
    ? 'Loading puzzle…'
    : isSgfPuzzle
      ? availableSgfMoves.length > 0
        ? puzzle.objective
        : puzzle.lessonNote
      : currentLegacyStep?.prompt ?? puzzle.lessonNote
  const playedSgfNodes = getSgfNodesAtPath(position.root, sgfNodePath)
  const currentStepLabel = isSgfPuzzle
    ? position.moves.length > 0
      ? `Move ${Math.min(playedSgfNodes.filter((node) => node.move?.color === position.toPlay).length + 1, position.moves.filter((move) => move.color === position.toPlay).length)} of ${position.moves.filter((move) => move.color === position.toPlay).length}`
      : 'SGF markup preview'
    : `Step ${currentStepIndex + 1} of ${legacySteps.length}`

  return (
    <div>
      <div data-puzzle-board className="mx-auto w-full max-w-[26rem] rounded-[1.6rem] border border-stone-300 bg-[#d9c79f] p-3 shadow-[0_24px_70px_-50px_rgba(28,25,23,0.65)]">
        <svg
          viewBox={`0 0 ${boardWidth} ${boardHeight}`}
          className="block h-auto w-full"
          role={displayPosition ? 'img' : 'group'}
          aria-label={`${puzzle.title} puzzle board`}
          onPointerLeave={() => setHoveredPoint(null)}
        >
          <defs>
            <filter id={shadowFilterId} x="-40%" y="-40%" width="180%" height="180%">
              <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#1c1917" floodOpacity="0.24" />
            </filter>
          </defs>

          <rect width={boardWidth} height={boardHeight} rx="16" fill={boardColor} />

          {Array.from({ length: viewport.height }, (_, index) => {
            const y = boardPadding + index * gridSpacing
            return (
              <line
                key={`row-${index}`}
                x1={gridLeft}
                y1={y}
                x2={gridRight}
                y2={y}
                stroke="#6f5f42"
                strokeWidth="1.15"
                opacity="0.72"
              />
            )
          })}

          {Array.from({ length: viewport.width }, (_, index) => {
            const x = boardPadding + index * gridSpacing
            return (
              <line
                key={`column-${index}`}
                x1={x}
                y1={gridTop}
                x2={x}
                y2={gridBottom}
                stroke="#6f5f42"
                strokeWidth="1.15"
                opacity="0.72"
              />
            )
          })}

          {markupInView.map((markup, index) =>
            stoneMap.has(pointKey(markup)) ? null : (
              <circle
                key={`markup-mask-${pointKey(markup)}-${index}`}
                {...getViewCoordinate(markup, viewport)}
                r={gridSpacing * 0.34}
                fill={boardColor}
                pointerEvents="none"
              />
            ),
          )}

          {stonesInView.map((stone) => (
            <PuzzleStoneSvg
              key={`${stone.color}-${pointKey(stone)}`}
              stone={stone}
              viewport={viewport}
              shadowFilterId={shadowFilterId}
            />
          ))}

          {markedStone && (
            <circle
              data-last-move
              {...getViewCoordinate(markedStone, viewport)}
              r={lastMoveRingRadius}
              fill="none"
              stroke={markedStone.color === 'black' ? '#fff' : '#000'}
              strokeWidth={lastMoveRingStrokeWidth}
              aria-hidden="true"
              pointerEvents="none"
            />
          )}

          {previewStone ? (
            <g
              key={pointKey(previewStone)}
              aria-hidden="true"
              pointerEvents="none"
              className="opacity-[0.45] motion-safe:transition-opacity motion-safe:duration-100 motion-safe:starting:opacity-0"
            >
              <PuzzleStoneSvg stone={previewStone} viewport={viewport} shadowFilterId={shadowFilterId} />
            </g>
          ) : null}

          {markupInView.map((markup, index) => (
            <PuzzleMarkupSvg
              key={`${markup.type}-${pointKey(markup)}-${markup.type === 'label' ? markup.text : index}`}
              markup={markup}
              viewport={viewport}
              stone={stoneMap.get(pointKey(markup))}
            />
          ))}

          {incorrectMoveCenter && (
            <g
              data-incorrect-move
              transform={`translate(${incorrectMoveCenter.cx + stoneRadius * 0.72} ${incorrectMoveCenter.cy - stoneRadius * 0.72}) scale(${stoneRadius * 1.5})`}
              aria-hidden="true"
              pointerEvents="none"
            >
              <circle r="0.36" fill="#9a504a" stroke={boardColor} strokeWidth="0.08" />
              <path
                d="M-.11 -.11 L.11 .11 M.11 -.11 L-.11 .11"
                fill="none"
                stroke="white"
                strokeWidth="0.1"
                strokeLinecap="round"
              />
            </g>
          )}

          {selectedPoint && isPointInViewport(selectedPoint, viewport) ? (
            <circle
              {...getViewCoordinate(selectedPoint, viewport)}
              r={stoneRadius + 4}
              fill="none"
              stroke={result === 'incorrect' ? '#7f1d1d' : '#064e3b'}
              strokeWidth="2"
              opacity="0.8"
            />
          ) : null}

          {!displayPosition && points.map((point) => {
            const stone = stoneMap.get(pointKey(point))
            const canPlay = !stone && isLearnerTurn
            const expectedSolutions = isSgfPuzzle
              ? currentSgfNode.children[0]?.move
                ? [currentSgfNode.children[0].move]
                : []
              : currentLegacyStep?.solutions ?? []
            const isSolution = !offTreeStone && result === 'incorrect' && expectedSolutions.some((solution) => samePoint(solution, point))
            const { cx, cy } = getViewCoordinate(point, viewport)

            return (
              <g
                key={pointKey(point)}
                role="button"
                tabIndex={canPlay ? 0 : -1}
                aria-disabled={!canPlay}
                aria-label={
                  stone
                    ? `${getStoneName(stone.color)} stone at full-board column ${point.x + 1}, row ${point.y + 1}`
                    : `Play at full-board column ${point.x + 1}, row ${point.y + 1}`
                }
                onPointerEnter={(event) => {
                  if (event.pointerType === 'mouse' && !stone && canPreview) setHoveredPoint(point)
                }}
                onPointerLeave={() => setHoveredPoint(null)}
                onClick={() => handlePointClick(point)}
                onKeyDown={(event) => handlePointKeyDown(event, point)}
                className={canPlay ? 'cursor-pointer outline-none' : 'cursor-default outline-none'}
              >
                <circle cx={cx} cy={cy} r={gridSpacing / 2} fill="transparent" />
                {isSolution ? (
                  <circle cx={cx} cy={cy} r="5" fill="#064e3b" opacity="0.9" />
                ) : null}
              </g>
            )
          })}
        </svg>
      </div>

      {!displayPosition && (
        <>
      <div
        data-puzzle-feedback
        className={`mt-5 rounded-2xl border px-4 py-3 text-sm leading-6 ${
          result === 'correct' || result === 'complete'
            ? 'border-emerald-900/15 bg-emerald-950/[0.04] text-emerald-950'
            : result === 'incorrect'
              ? 'border-red-900/15 bg-red-950/[0.04] text-red-950'
              : 'border-stone-200 bg-stone-50 text-stone-600'
        }`}
        aria-live="polite"
      >
        {feedbackMessage ?? (instructionAbove && !isLoadingSgf ? null : currentPrompt)}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={resetPuzzle}
          className="rounded-full border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-700 transition hover:border-emerald-900/25 hover:text-emerald-950 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-800"
        >
          {offTreeStone ? 'Try again' : 'Reset puzzle'}
        </button>
        <p className="text-xs font-medium text-stone-500">
          {offTreeStone ? 'Attempt ended' : waitingForReply ? 'Waiting for opponent' : isComplete ? 'Puzzle complete' : `${getStoneName(position.toPlay)} to play · ${currentStepLabel}`}
        </p>
        {(!isSgfPuzzle || position.allMoves.length > 0) && (
          <span className="ml-auto"><StoneSoundToggle /></span>
        )}
      </div>
        </>
      )}
    </div>
  )
}

export function ArticleGoPuzzle({ example }: { example: ArticlePuzzle }) {
  if (example.kind === 'mcq') {
    return (
      <KnowledgeCheck example={example}>
        <PuzzleBoard puzzle={example.puzzle} displayPosition={example.position} />
      </KnowledgeCheck>
    )
  }
  if (example.kind === 'diagram') return <ArticleDiagram example={example} />

  return (
    <figure data-lesson-activity="move">
      <figcaption data-activity-instruction>{example.puzzle.objective}</figcaption>
      <PuzzleBoard puzzle={example.puzzle} showCropEdges instructionAbove />
    </figure>
  )
}

function ArticleDiagram({ example }: { example: Extract<ArticlePuzzle, { kind: 'diagram' }> }) {
  const [index, setIndex] = useState(0)
  const stoneSound = usePuzzleStoneSound(example)
  const { frames, position, puzzle } = example
  const viewport = useMemo(() => getAutoViewport({
    ...position,
    stones: frames.flatMap(frame => frame.stones),
    markup: frames.flatMap(frame => frame.markup),
  }), [frames, position])
  const lastIndex = frames.length - 1
  const controlClass = 'min-h-11 rounded-lg border border-stone-300 bg-white px-3 font-semibold enabled:hover:border-emerald-700 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800'

  function nextStep() {
    if (index >= lastIndex) return
    const previous = frames[index]
    const next = frames[index + 1]
    const move = next.lastMove
    if (move &&
        next.stones.some(stone => stone.color === move.color && samePoint(stone, move)) &&
        !previous.stones.some(stone => stone.color === move.color && samePoint(stone, move))) {
      stoneSound.play((next.capturedCount ?? 0) > 0)
    }
    setIndex(index + 1)
  }

  return (
    <figure data-lesson-activity={lastIndex > 0 ? 'demonstration' : 'diagram'}>
      <PuzzleBoard puzzle={puzzle} displayPosition={frames[index]} displayViewport={viewport} showLastMove={lastIndex > 0} />
      {lastIndex > 0 && (
        <div data-activity-controls className="flex flex-wrap items-center justify-between gap-2 text-sm text-stone-700">
          <button type="button" className={controlClass} disabled={index === 0} onClick={() => {
            stoneSound.cancel()
            setIndex(i => i - 1)
          }}>Back</button>
          <span role="status">Step {index + 1} of {frames.length}</span>
          <button type="button" className={controlClass} disabled={index === lastIndex} onClick={nextStep}>Next step</button>
          <StoneSoundToggle />
        </div>
      )}
      {puzzle.description && <figcaption>{puzzle.description}</figcaption>}
    </figure>
  )
}

export function GoPuzzle({ puzzleId }: GoPuzzleProps) {
  const puzzle = getPuzzleById(puzzleId)

  if (!puzzle) {
    return (
      <div className="rounded-2xl border border-red-900/15 bg-red-950/[0.04] p-5 text-sm text-red-950">
        Puzzle not found: {puzzleId}
      </div>
    )
  }

  return (
    <section className="rounded-[2rem] bg-white p-5 shadow-[0_18px_60px_-48px_rgba(28,25,23,0.55)] ring-1 ring-stone-900/[0.06] sm:p-6">
      <div className="mb-5">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-emerald-800">
          Interactive puzzle
        </p>
        <h3 className="text-2xl font-semibold tracking-[-0.035em] text-stone-950">{puzzle.title}</h3>
        <p className="mt-2 text-sm leading-6 text-stone-600">{puzzle.description}</p>
        <div className="mt-4 flex flex-wrap gap-2 text-[11px] font-semibold uppercase tracking-[0.12em]">
          <span className="rounded-full bg-[#f4f4ef] px-3 py-1.5 text-stone-600">{puzzle.difficulty}</span>
          {puzzle.category ? (
            <span className="rounded-full bg-[#f4f4ef] px-3 py-1.5 text-stone-600">{puzzle.category}</span>
          ) : null}
          {puzzle.sgf || puzzle.sgfPath ? (
            <span className="rounded-full bg-[#f4f4ef] px-3 py-1.5 text-stone-600">SGF source</span>
          ) : null}
          <span className="rounded-full bg-emerald-950 px-3 py-1.5 text-white">{getStoneName(puzzle.toPlay)} to play</span>
        </div>
      </div>

      <PuzzleBoard puzzle={puzzle} />

      <p className="mt-5 rounded-2xl bg-[#f8f8f5] px-4 py-3 text-sm leading-6 text-stone-600">
        <span className="font-semibold text-stone-900">Goal:</span> {puzzle.objective}
      </p>
    </section>
  )
}
