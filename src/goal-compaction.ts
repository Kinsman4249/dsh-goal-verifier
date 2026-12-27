// DeepSeek Harness portions: Copyright (c) 2026 DeepSeek, MIT.
// Original contributions: Copyright (c) 2026 iBobby, MITNC-1.0.
// See docs/THIRD_PARTY_NOTICES.md for scope and the upstream license.
import { estimateContent, estimateMessage, estimateToolsTokens, ROLE_OVERHEAD } from '@deepseek-ai/dsh-token-meter/estimate'
import { AsyncLocalStorage } from 'node:async_hooks'
import { createHash, randomUUID } from 'node:crypto'
import { compactCheckpointSource, CompactionId } from '@deepseek-ai/dsh-compaction'
import { GOAL_FAILURE, safeFailureReason } from './errors.js'
import { goalRequest } from './goal-request.js'
import type { RequestLog } from './adjustment-log.js'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import type { GoalVerificationRecord, WorkSummary } from './protocol.js'
import type { TokenUsage } from '@deepseek-ai/dsh-llm'
import { Session as DetachedSession } from '@deepseek-ai/dsh-session-store'
import { ArraySessionData } from '@deepseek-ai/dsh-session-data'
import { checkSessionLog } from '@deepseek-ai/dsh-session'
import type { SessionEvent, SessionEventInput, SessionSeq } from '@deepseek-ai/dsh-session'
import { GOAL_EXECUTION, escapeGoalPromptText } from './verifier.js'
import { agentService } from './host-contract.js'
import type { Agent, GenerateOptions, HostContext, Session } from './host-contract.js'

export const GOAL_STARTUP = __PROMPT_GOAL_STARTUP__
export const GOAL_CHECKPOINT = __PROMPT_GOAL_CHECKPOINT__
export const GOAL_WORK_SUMMARY = __PROMPT_GOAL_WORK_SUMMARY__

/** Only DSH Basic's final, unsourced user directive changes for pressure compaction. */
export function useGoalCheckpoint(request: GenerateOptions): void {
  const last = request.messages.at(-1)
  if (last?.role !== 'user' || 'source' in last || last.content.length !== 1) return
  const block = last.content[0]
  if (block?.type !== 'text' || !block.text.startsWith('You are performing a CONTEXT CHECKPOINT COMPACTION.')) return
  request.messages = [...request.messages.slice(0, -1), { role: 'user', content: [{ type: 'text', text: GOAL_CHECKPOINT }] }]
}

/** The startup request sees the intact previous surface, even if its only
 * remaining history is a checkpoint. Only the trailing user directive changes.
 */
export function summarizeGoalStartup(ctx: HostContext, agent: Agent, signal: AbortSignal, objective: string, log?: RequestLog) {
  const directive = [
    GOAL_STARTUP, '<execution_requirements>', GOAL_EXECUTION, '</execution_requirements>',
    '<untrusted_objective>', escapeGoalPromptText(objective), '</untrusted_objective>',
  ].join('\n')
  return summarize(ctx, agent, signal, directive, false, log)
}

function summaryUsage(usage?: TokenUsage) {
  if (!usage) return {}
  const { inputTokens, outputTokens, cacheReadTokens = 0, cacheWriteTokens = 0 } = usage
  const total = inputTokens + cacheReadTokens + cacheWriteTokens
  if (![inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, total]
    .every(value => Number.isSafeInteger(value) && value >= 0)) return {}
  return { inputTokens: total, outputTokens }
}

/** Mirror Basic's summarizeWithLlm envelope. Only the verifier receives
 * the completed answer separately from its private work summary.
 */
async function summarize(ctx: HostContext, agent: Agent, signal: AbortSignal, directive: string, separateAnswer: boolean, log?: RequestLog, session = agent.session) {
  const header = session.requestHeader()
  const messages = session.deriveMessages()
  const last = messages.at(-1)
  if (separateAnswer && last?.role === 'assistant' && !last.content.some(block => block.type === 'tool-call')) messages.pop()
  const target = last?.role === 'assistant' && last.source.kind === 'model' ? last.source : header?.config ?? agent.model.current()
  if (!target) throw new Error('Missing route for Goal summary')
  const config = agentService(ctx, agent, 'compaction')?.config
  const policy = config?.modelPolicies?.find(p => p.provider === target.provider && p.model === target.model)
  const provider = policy?.summarizationProvider ?? config?.summarizationProvider
  const model = policy?.summarizationModel ?? config?.summarizationModel
  const route = { provider: provider || target.provider, model: provider && model ? model : target.model }
  let maxTokens = policy?.maxTokens ?? config?.maxTokens ?? 65_536
  const instruction = { role: 'user', content: [{ type: 'text', text: directive }] } as const
  const toolHistory = session.toolHistory()
  const failure = separateAnswer ? GOAL_FAILURE.summary : GOAL_FAILURE.startup
  let info
  try {
    info = await ctx.llm.resolveModelInfo?.(route.provider, route.model, signal)
  } catch {
    throw new Error(failure)
  }
  if (info?.context) {
    // Match Basic's output-cap margin while pricing the actual Goal directive.
    const input = messages.reduce((sum, m) => sum + estimateMessage(m), estimateToolsTokens(header)) + estimateContent(instruction.content) + ROLE_OVERHEAD
    const room = info.context.contextWindow - input
    const minimum = policy?.minSummaryTokens ?? config?.minSummaryTokens ?? Math.min(16_384, maxTokens)
    maxTokens = Math.min(maxTokens, Math.floor(room - Math.min(32_768, room / 4)))
    if (maxTokens < minimum) throw new Error(GOAL_FAILURE.context)
  }
  return goalRequest(ctx, {
    ...route,
    messages: [...messages, instruction],
    toolHistory,
    ...header?.tools === undefined ? {} : { tools: [...header.tools] },
    maxTokens,
    purpose: 'compaction', sessionId: session.id, signal,
  }, signal, separateAnswer ? 'work-summary' : 'startup', assembler => {
    const blocks = assembler.blocks()
    const text = blocks.flatMap(b => b.type === 'text' ? [b.text] : []).join('\n').trim()
    // A provider-native opaque checkpoint cannot act as text evidence.
    if (text.startsWith('<dsh-openai-codex-compaction-')) {
      throw new Error(GOAL_FAILURE.opaque)
    }
    if (assembler.finish.kind !== 'stop' || !text || blocks.some(b => b.type !== 'text' && b.type !== 'reasoning')) {
      throw new Error('Invalid or incomplete Goal work summary (' + assembler.finish.kind + ')')
    }
    return { ...route, continuationPrompt: text, maxTokens, usage: assembler.usage }
  }, log).catch((error: unknown) => {
    throw new Error(safeFailureReason(error instanceof Error ? error.message : undefined, failure))
  })
}

/** Older reviews stored only the reason. Match the atomic handoff replacement
 * to the next turn's Goal notification, never a mid-turn or manual summary. */
export function recoverHandoffs(
  events: ReturnType<Session['snapshotEvents']>, records: readonly GoalVerificationRecord[],
) {
  const found = new Map<string, { continuationPrompt: string; handoffRows: { checkpoint: number; trigger: number } }>()
  const byTurn = new Map(records.filter(r => r.outcome === 'incomplete').map(r => [r.turn, r]))
  for (const [i, event] of events.entries()) {
    if (event.type !== 'turn/start') continue
    const turn = event.data.turn
    const record = byTurn.get(turn - 1)
    if (!record || record.handoffRows || record.nextAction) continue
    for (let j = i + 1; j < events.length; j++) {
      const start = events[j]
      if (start?.type === 'turn/end' || start?.type === 'assistant/message'
        || (start?.type === 'step/start' && start.data.step !== 1)) break
      if (start?.type !== 'compaction/start' || start.data.turn !== turn) continue
      const summary = events[j + 1], checkpoint = events[j + 2], end = events[j + 3]
      const id = start.data.compactionId
      if (summary?.type !== 'compaction/summary' || summary.data.compactionId !== id
        || summary.data.provider !== record.provider || summary.data.model !== record.model
        || checkpoint?.type !== 'user/message' || checkpoint.data.source.kind !== 'compact-checkpoint'
        || checkpoint.data.source.compactionId !== id || end?.type !== 'compaction/end'
        || end.data.compactionId !== id || end.data.turn !== turn) break
      const block = checkpoint.data.content[0]
      if (block?.type !== 'text' || !block.text.trim() || summary.data.summary[0]?.type !== 'text'
        || summary.data.summary[0].text !== block.text) break
      for (let k = j + 4; k < events.length; k++) {
        const next = events[k]
        if (next?.type === 'assistant/message' || next?.type === 'turn/end' || next?.type === 'compaction/start') break
        if (next?.type !== 'user/message' || next.data.source.kind !== 'goal') continue
        const source = next.data.source
        if (source.goalId === record.goalId && source.revision === record.revision && source.round > 0
          && (!record.continuationPrompt || record.continuationPrompt === block.text)) {
          found.set(record.id, { continuationPrompt: block.text, handoffRows: { checkpoint: checkpoint.seq, trigger: next.seq } })
        }
        break
      }
      break
    }
  }
  return found
}

export interface Handoff { recordId: string; provider: string; model: string; continuationPrompt: string }

/**
 * DSH 0.4 checks pressure and redelivers persistent instructions inside
 * pre-step, before it has decided whether to accept the step. There is no
 * rollback for an appended replacement. Preview the new request series only
 * for these reads, preserving Agent/Session identity for scoped services.
 * Other async chains (including clear, UI and persistence) see the live log.
 */
export async function previewGoalHandoff<T>(session: Session, next: () => Promise<T>): Promise<T> {
  const scope = new AsyncLocalStorage<boolean>()
  const surface = session.surface
  const first = surface.nodes[0]
  const keep = first !== undefined && session.eventAt(first)?.type === 'system/message' ? 1 : 0
  const preview = {
    nodes: surface.nodes.slice(0, keep), systemNodes: surface.systemNodes.slice(0, keep),
    contentGeneration: surface.contentGeneration, replaceGeneration: surface.replaceGeneration,
  }
  const originalHeader = session.requestHeader
  const originalMessages = session.deriveMessages
  const visible = keep ? session.deriveMessages().slice(0, 1) : []
  const restore: Array<() => void> = []
  function override(key: keyof Session, descriptor: PropertyDescriptor) {
    const own = Object.getOwnPropertyDescriptor(session, key)
    Object.defineProperty(session, key, { configurable: true, ...descriptor })
    restore.push(() => {
      if (own) Object.defineProperty(session, key, own)
      else Reflect.deleteProperty(session, key)
    })
  }
  try {
    override('surface', { get: () => scope.getStore() ? preview : surface })
    override('deriveMessages', { value: () => scope.getStore() ? [...visible] : originalMessages.call(session) })
    override('requestHeader', { value: () => scope.getStore() ? undefined : originalHeader.call(session) })
    return await scope.run(true, next)
  } finally {
    scope.disable()
    for (const reset of restore.reverse()) reset()
  }
}

/** Open only inside the active turn. The caller must close unsuccessful attempts. */
export function beginStartup(session: Session, turn: number) {
  return session.append('compaction/start', { compactionId: CompactionId(randomUUID()), turn })
}

/** Startup already owns a visible DSH transaction. Other replacements land
 * in one atomic batch. An idle completion keeps the original final answer. */
export function commitHandoff(
  ctx: HostContext, session: Session, turn: number | null,
  handoff: Omit<Handoff, 'recordId'> & { usage?: TokenUsage; maxTokens?: number },
  opening?: SessionEvent<'compaction/start'>,
): number | undefined {
  const nodes = session.surface.nodes
  const first = nodes[0] !== undefined && session.eventAt(nodes[0])?.type === 'system/message' ? 1 : 0
  const limit = turn === null ? nodes.length - 1 : nodes.length
  const shadowedSeqs = nodes.slice(first, limit)
  const start = shadowedSeqs[0]
  const end = shadowedSeqs.at(-1)
  if (start === undefined || end === undefined) throw new Error('No completed work to replace')
  const compactionId = opening?.data.compactionId ?? CompactionId(randomUUID())
  const lifecycle = { compactionId, turn }
  const checkpoint = createUserMessage({
    source: compactCheckpointSource(compactionId),
    content: [{ type: 'text', text: handoff.continuationPrompt }],
  })
  const shadowedTokenCount = ctx.get('tokenMeter')?.measure(session).nodes.slice(first, limit)
    .reduce((sum, node) => sum + node.tokens, 0) ?? 0
  const offset = Number(session.seq)
  const begin: SessionEventInput[] = opening ? [] : [['compaction/start', lifecycle]]
  const startSeq = opening?.seq ?? (offset as SessionSeq)
  const summarySeq = (offset + begin.length) as SessionSeq
  const committed = session.append([
    ...begin,
    ['compaction/summary', {
      compactionId, provider: handoff.provider, model: handoff.model,
      ...handoff.usage === undefined ? {} : { usage: handoff.usage },
      ...handoff.maxTokens === undefined ? {} : { maxTokens: handoff.maxTokens },
      summary: checkpoint.content, shadowedSeqs, shadowedRange: { start, end }, shadowedTokenCount,
    }],
    ['user/message', checkpoint, {
      surfaceOp: { op: 'replace', startSeq: start, endSeq: end },
      sourceEventSeqs: [startSeq, summarySeq, ...shadowedSeqs],
    }],
    ['compaction/end', lifecycle],
  ])
  return committed[begin.length + 1]?.seq
}

// Event identities are immutable. Check the entire ordered surface, since
// a manual compaction may replace a prefix while leaving the answer in place.
function surfaceDigest(session: Session): string {
  return createHash('sha256').update(JSON.stringify(session.surface.nodes)).digest('hex')
}

export function commitCompletedWork(ctx: HostContext, session: Session, record: GoalVerificationRecord) {
  const summary = record.workSummaries?.find(item => item.turn === record.turn)
  const last = session.surface.nodes.at(-1)
  const answer = last === undefined ? undefined : session.eventAt(last)
  if (record.outcome !== 'complete' || !summary?.checkpoint || !summary.items
    || answer?.type !== 'assistant/message' || answer.data.interrupted
    || answer.data.message.content.some(block => block.type === 'tool-call')
    || summary.checkpoint.surface !== surfaceDigest(session)) return
  return commitHandoff(ctx, session, null, {
    provider: summary.checkpoint.provider, model: summary.checkpoint.model, continuationPrompt: summary.text,
  })
}

/** A user follow-up or native wake-up can start another turn before the
 * verifier runs. Capture each completed prefix while it is still current.
 * Failures are observed even if the owner is cancelled before review.
 */
export class PendingSummaries {
  constructor(private readonly log?: RequestLog) {}
  private abort = new AbortController()
  private readonly work = new Map<number, Promise<WorkSummary | { error: unknown }>>()

  capture(ctx: HostContext, agent: Agent, turn: number): void {
    if (this.work.has(turn)) return
    const signal = this.abort.signal
    this.work.set(turn, this.summarizeTurn(ctx, agent, turn, agent.session, signal).catch(error => ({ error })))
  }

  /** Replay only failed prefixes. A later tool call, goal change, or manual
   * checkpoint must not become evidence for an earlier answer. */
  restore(ctx: HostContext, agent: Agent, retry: GoalVerificationRecord): void {
    for (const saved of retry.workSummaries ?? []) this.work.set(saved.turn, Promise.resolve(saved))
    const missing = retry.missingSummaryTurns ?? (retry.workSummaries?.length ? [] : [retry.turn])
    if (!missing.length) return
    const session = agent.session
    const signal = this.abort.signal
    const events = session.readEvents()
    for (const turn of missing) {
      if (this.work.has(turn)) continue
      const result = events.then(async log => {
        signal.throwIfAborted()
        const start = log.findLastIndex(e => e.type === 'goal/change' && e.data.operation === 'create'
          && e.data.goal.id === retry.goalId)
        const end = log.findLastIndex(e => e.type === 'turn/end' && e.data.turn === turn && e.data.reason.kind === 'completed')
        const data = ctx.get('sessionData')
        if (start < 0 || end <= start || !data) throw new Error(GOAL_FAILURE.history)
        let view: Session
        try {
          const prefix = checkSessionLog(session.id, session.header, log.slice(0, end + 1), session.inheritedEventCount, 'shared-frozen')
          view = DetachedSession.fromData(new ArraySessionData(prefix, data), {
            mode: 'restore', projections: ctx.sessions.messageProjections,
          })
        } catch { throw new Error(GOAL_FAILURE.history) }
        return this.summarizeTurn(ctx, agent, turn, view, signal)
      })
      this.work.set(turn, result.catch(error => ({ error })))
    }
  }

  private async summarizeTurn(ctx: HostContext, agent: Agent, turn: number, session: Session, signal: AbortSignal): Promise<WorkSummary> {
    const surface = surfaceDigest(session)
    const nodes = session.surface.nodes
    const first = nodes[0] !== undefined && session.eventAt(nodes[0])?.type === 'system/message' ? 1 : 0
    const last = nodes.at(-1)
    const end = last !== undefined && session.eventAt(last)?.type === 'assistant/message' ? nodes.length - 1 : nodes.length
    const items = Math.max(0, end - first)
    const tokens = ctx.get('tokenMeter')?.measure(session).nodes.slice(first, end).reduce((sum, node) => sum + node.tokens, 0)
    const { continuationPrompt: text, usage, provider, model } = await ctx.agents.withoutInitiator(() =>
      summarize(ctx, agent, signal, GOAL_WORK_SUMMARY, true, this.log, session))
    return { turn, text, items, tokens, ...summaryUsage(usage), checkpoint: { provider, model, surface } }
  }

  async collect() {
    const entries = [...this.work].sort(([a], [b]) => a - b)
    const results = await Promise.all(entries.map(([, result]) => result))
    const workSummaries: WorkSummary[] = []
    const missingSummaryTurns: number[] = []
    for (const [i, result] of results.entries()) {
      if ('error' in result) missingSummaryTurns.push(entries[i]![0])
      else workSummaries.push(result)
    }
    const failure = results.find(result => 'error' in result)
    return { workSummaries, missingSummaryTurns, failure }
  }

  clear(): void {
    this.abort.abort()
    this.abort = new AbortController()
    this.work.clear()
  }
}
