/** Keep premature stop responses out of both the live stream and the next request. */
import type { AssistantStreamFrame, RequestFinishAction, RequestFinishPayload } from '@deepseek-ai/dsh-agent'
import { z } from 'zod'
import type { GoalRef, Session, SessionEvent, StreamChunk } from './host-contract.js'
import { GOAL_TODO_REMINDER } from './tool-mask.js'
import { escapeGoalPromptText } from './verifier.js'

export const GOAL_TODO_CONTINUATION = __PROMPT_GOAL_TODO_CONTINUATION__

// tool-todo is optional. Read its whole-list events rather than the session-wide
// projection, which can still contain a previous goal's last checklist.
const snapshot = z.object({
  todos: z.array(z.object({
    content: z.string(),
    status: z.enum(['pending', 'in_progress', 'completed']),
  })),
})
type Checklist = z.infer<typeof snapshot>['todos']
type Attempt = AssistantStreamFrame['attemptId']
const MAX_REDIRECTS_PER_TURN = 3

function isTodoWrite(event: { type: string }): boolean {
  return event.type === 'todo/write'
}

function unfinished(data: unknown): Checklist | undefined {
  const todos = snapshot.safeParse(data).data?.todos
  return todos?.some(item => item.status !== 'completed') ? todos : undefined
}

// Resume re-arms the same objective. Only reuse a list written while that
// objective was active. Never reach across a replacement, edit or clear.
function restore(session: Session, goal: GoalRef): Checklist | undefined {
  const events = session.snapshotEvents()
  let latest: SessionEvent | undefined
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i]!
    if (!latest && isTodoWrite(event)) latest = event
    if (event.type !== 'goal/change') continue
    const change = event.data
    if (change.operation === 'clear' || change.goal.id !== goal.id) return
    if (latest) return change.goal.phase === 'active' ? unfinished(latest.data) : undefined
    if (change.operation === 'create' || change.operation === 'edit') return
  }
}

function reminder(todos: Checklist): string {
  return [
    GOAL_TODO_REMINDER, GOAL_TODO_CONTINUATION,
    '<current_todos>', escapeGoalPromptText(JSON.stringify(todos)), '</current_todos>',
  ].join('\n')
}

/** One guard per main agent. A retry stays inside the current step, bypassing pre-step. */
export class GoalTodoGuard {
  private initialized = false
  private todos?: Checklist
  private attempt?: Attempt
  private discarded?: { id: Attempt; text: string }
  private redirected = false
  private redirects = 0
  private notice = ''

  observe(event: SessionEvent): void {
    if (event.type === 'goal/change') {
      this.initialized = event.data.operation !== 'resume'
      this.todos = undefined
      this.notice = ''
    } else if (isTodoWrite(event)) {
      this.initialized = true
      this.todos = unfinished(event.data)
    } else if (event.type === 'step/end') {
      this.notice = ''
      this.discarded = undefined
    } else if (event.type === 'turn/end') {
      this.redirected = false
      this.redirects = 0
    }
  }

  /** Rewriting the list or inspecting the goal alone cannot unlock another retry. */
  worked(): void {
    this.redirected = false
  }

  start(id: Attempt): void {
    this.attempt = id
    this.discarded = undefined
  }

  context(): string {
    return this.notice
  }

  wrap(session: Session, goal: GoalRef, source: AsyncIterable<StreamChunk>,
    canRedirect: () => Promise<boolean>): AsyncIterable<StreamChunk> {
    if (!this.initialized) {
      this.initialized = true
      this.todos = restore(session, goal)
    }
    // A repeated stop goes to the verifier. Bound cycles even for tools that
    // only poll state or conceal checklist writes inside a PTC dispatch.
    if (!this.todos || this.redirected || this.redirects >= MAX_REDIRECTS_PER_TURN) return source
    return this.filter(source, this.todos, canRedirect)
  }

  private async *filter(source: AsyncIterable<StreamChunk>, todos: Checklist,
    canRedirect: () => Promise<boolean>): AsyncIterable<StreamChunk> {
    // AgentLoop publishes start after opening the iterable, before pulling it.
    const id = this.attempt
    if (!id) { yield* source; return }
    const held: StreamChunk[] = []
    let text = false
    let passthrough = false
    for await (const chunk of source) {
      if (passthrough) { yield chunk; continue }
      if (chunk.type === 'tool-call-delta'
        || (chunk.type === 'block-start' && chunk.blockType === 'tool-call')
        || (chunk.type === 'block-end' && chunk.block.type === 'tool-call')) {
        passthrough = true
        yield* held
        held.length = 0
        yield chunk
        continue
      }
      if (chunk.type === 'text-delta' && chunk.text.trim()
        || chunk.type === 'block-end' && chunk.block.type === 'text' && chunk.block.text.trim()) text = true
      held.push(chunk)
    }
    if (passthrough) return
    const finish = held.at(-1)
    if (text && finish?.type === 'finish' && finish.reason.kind === 'stop'
      && await canRedirect() && this.attempt === id && this.todos === todos) {
      // DSH persists even discarded streams as assistant/attempt. Keep the billable
      // usage, never the candidate's body, reasoning, or adapter replay payload.
      this.discarded = { id, text: reminder(todos) }
      for (const chunk of held) if (chunk.type === 'usage') yield chunk
      const { replayState: _replay, ...receipt } = finish
      yield receipt
      return
    }
    yield* held
  }

  finish(payload: RequestFinishPayload): RequestFinishAction {
    const candidate = this.discarded
    if (!candidate || candidate.id !== payload.attemptId || payload.reason.kind !== 'stop') return
    this.discarded = undefined
    return { kind: 'retry', beforeResend: async () => {
      this.redirects++
      this.redirected = true
      this.notice = candidate.text
    } }
  }
}
