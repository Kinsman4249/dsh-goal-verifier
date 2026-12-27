import { GOAL_FAILURE } from "./errors.js";
import { setTimeout } from "node:timers/promises";
// src/wait-sources.ts
/**
* Live tracker for asynchronous sources that can automatically wake a session:
* 1. Running subagents in the agent's subagent tree (subagent/start / subagent/end + live reconciliation)
* 2. Running or stopping background jobs owned by the session (ctx.jobs)
* 3. Active scheduled tasks targeting this session (ctx.schedule)
*
* Supplies both the driver's deferral gate and the structured hover details
* rendered on the Goal bar.
* @module dsh-goal-verifier/wait-sources
*/
/** First non-empty line, clipped cleanly for compact UI hover rows. */
function compactLabel(raw, maxChars = 96) {
	if (typeof raw !== "string") return "";
	const firstLine = raw.split(/\r?\n/).map((line) => line.trim()).find((line) => line.length > 0) ?? "";
	if (firstLine.length <= maxChars) return firstLine;
	return `${firstLine.slice(0, maxChars - 1)}…`;
}
/** Extract a human-readable descriptor label from a child session's events when present. */
function descriptorLabelOf(agent) {
	if (agent === void 0) return void 0;
	try {
		const events = agent.session.snapshotEvents();
		for (let i = events.length - 1; i >= 0; i -= 1) {
			const event = events[i];
			if (event === void 0) continue;
			if (event.type === "subagent/descriptor") {
				const data = event.data;
				if (typeof data?.label === "string" && data.label.trim().length > 0) return compactLabel(data.label);
			}
			if (event.type === "session/title") {
				const data = event.data;
				if (typeof data?.title === "string" && data.title.trim().length > 0) return compactLabel(data.title);
			}
		}
	} catch {}
}
function resolveRootSessionId(ctx, parentSessionId, trackedByChild) {
	const subagents = ctx.get("subagents");
	const parentAgent = ctx.agents.get(parentSessionId);
	if (parentAgent !== void 0 && subagents !== void 0) try {
		return subagents.rootOf(parentAgent).id;
	} catch {}
	let cursor = parentSessionId;
	const visited = /* @__PURE__ */ new Set();
	while (!visited.has(cursor)) {
		visited.add(cursor);
		const tracked = trackedByChild.get(cursor);
		if (tracked !== void 0) return tracked.rootId;
		const header = ctx.agents.get(cursor)?.session.header;
		if (header?.origin === "subagent" && header.parentSession !== void 0) {
			cursor = header.parentSession;
			continue;
		}
		break;
	}
	return cursor;
}
function resolveSubagentTitle(ctx, info) {
	const child = ctx.agents.get(info.id);
	const subagents = ctx.get("subagents");
	let memberName;
	if (child !== void 0 && subagents?.namesOf !== void 0) try {
		const names = subagents.namesOf(child);
		if (names.name && names.name !== info.id) memberName = names.name;
	} catch {}
	const desc = descriptorLabelOf(child);
	if (memberName !== void 0 && desc !== void 0 && desc !== memberName) return compactLabel(`${memberName} — ${desc}`);
	if (desc !== void 0) return desc;
	if (memberName !== void 0) return memberName;
	const shortId = String(info.id).slice(0, 8);
	return info.provider ? `${info.provider} (${shortId})` : shortId;
}
function createWaitSourcesTracker(ctx) {
	const runsByRunId = /* @__PURE__ */ new Map();
	const runsByChildId = /* @__PURE__ */ new Map();
	const listeners = /* @__PURE__ */ new Set();
	let activeSchedulesBySession = /* @__PURE__ */ new Map();
	let scheduleRefresh;
	let disposed = false;
	const emitChange = (sessionId) => {
		if (disposed) return;
		for (const listener of listeners) try {
			listener(sessionId);
		} catch (error) {
			ctx.logger.warn(`goal-verifier: wait-source listener failed: ${String(error)}`);
		}
	};
	let scheduleRevision = 0;
	const readSchedules = async () => {
		const schedule = ctx.get("schedule");
		const next = /* @__PURE__ */ new Map();
		if (!schedule) return next;
		const seen = /* @__PURE__ */ new Set();
		let total;
		do {
			const page = await schedule.list({
				active: true,
				limit: 500,
				offset: seen.size
			});
			if (!Number.isSafeInteger(page.total) || page.total < 0 || total !== void 0 && page.total !== total || !page.items.length && seen.size < page.total) throw new Error("Incomplete schedule page");
			total = page.total;
			if (seen.size + page.items.length > total) throw new Error("Invalid schedule total");
			for (const task of page.items) {
				if (seen.has(task.id)) throw new Error("Schedule page repeated");
				seen.add(task.id);
				if (task.status !== "active" || task.target.kind === "new") continue;
				const id = task.target.sessionId;
				const list = next.get(id) ?? [];
				list.push(task);
				next.set(id, list);
			}
		} while (seen.size < total);
		return next;
	};
	const refreshSchedules = async () => {
		for (let attempt = 0; attempt < 2 && !disposed; attempt++) {
			const revision = scheduleRevision;
			try {
				const next = await readSchedules();
				if (disposed) return;
				if (revision !== scheduleRevision) throw new Error("Schedule changed during read");
				activeSchedulesBySession = next;
				return;
			} catch {
				if (!attempt) await setTimeout(150);
				else throw new Error(GOAL_FAILURE.schedules);
			}
		}
	};
	function ensureSchedulesLoaded() {
		return scheduleRefresh ??= refreshSchedules().finally(() => {
			scheduleRefresh = void 0;
		});
	}
	const reconcileExistingSubagents = () => {
		for (const live of ctx.agents.list()) {
			const header = live.session.header;
			if (header.origin !== "subagent" || header.parentSession === void 0) continue;
			if (live.status === "idle") continue;
			const rootId = resolveRootSessionId(ctx, header.parentSession, runsByChildId);
			const syntheticRunId = `reconciled:${live.id}`;
			const entry = {
				runId: syntheticRunId,
				childId: live.id,
				rootId,
				parentSessionId: header.parentSession,
				provider: "subagent",
				local: true,
				startedAt: Date.now(),
				title: descriptorLabelOf(live) ?? String(live.id).slice(0, 8)
			};
			runsByRunId.set(syntheticRunId, entry);
			runsByChildId.set(live.id, entry);
		}
	};
	reconcileExistingSubagents();
	const offSubStart = ctx.on("subagent/start", (info) => {
		if (info === void 0 || typeof info.runId !== "string") return;
		const rootId = resolveRootSessionId(ctx, info.parentSessionId, runsByChildId);
		const entry = {
			runId: info.runId,
			childId: info.id,
			rootId,
			parentSessionId: info.parentSessionId,
			provider: info.provider,
			local: info.local,
			startedAt: Date.now(),
			title: resolveSubagentTitle(ctx, info)
		};
		runsByRunId.set(info.runId, entry);
		runsByChildId.set(info.id, entry);
		emitChange(rootId);
	});
	const offSubEnd = ctx.on("subagent/end", (info) => {
		if (info === void 0 || typeof info.runId !== "string") return;
		const existing = runsByRunId.get(info.runId);
		runsByRunId.delete(info.runId);
		if (existing !== void 0 && runsByChildId.get(existing.childId)?.runId === info.runId) runsByChildId.delete(existing.childId);
		const rootId = existing?.rootId ?? resolveRootSessionId(ctx, info.parentSessionId, runsByChildId);
		emitChange(rootId);
	});
	const offAgentStatus = ctx.on("agent/status", ({ agent, status }) => {
		const tracked = runsByChildId.get(agent.id);
		if (tracked === void 0) return;
		if (tracked.runId.startsWith("reconciled:") && status === "idle") {
			runsByRunId.delete(tracked.runId);
			runsByChildId.delete(agent.id);
			emitChange(tracked.rootId);
			return;
		}
		const updated = resolveSubagentTitle(ctx, {
			runId: tracked.runId,
			id: tracked.childId,
			parentSessionId: tracked.parentSessionId,
			provider: tracked.provider,
			local: tracked.local
		});
		if (updated !== tracked.title) {
			tracked.title = updated;
			emitChange(tracked.rootId);
		}
	});
	const offAgentDisposed = ctx.on("agent/disposed", ({ agent }) => {
		const tracked = runsByChildId.get(agent.id);
		if (tracked !== void 0 && tracked.runId.startsWith("reconciled:")) {
			runsByRunId.delete(tracked.runId);
			runsByChildId.delete(agent.id);
			emitChange(tracked.rootId);
		}
	});
	const onJobEvent = (event) => {
		if (event.type !== "registered" && event.type !== "detached" && event.type !== "settled" && event.type !== "removed") return;
		if (event.job.owner === void 0) return;
		if (event.type === "settled") queueMicrotask(() => {
			emitChange(event.job.owner);
		});
		else emitChange(event.job.owner);
	};
	let offJobs;
	const maybeInject = ctx.inject;
	if (typeof maybeInject === "function") {
		const fork = maybeInject.call(ctx, ["jobs"], (inner) => {
			const reg = inner.get("jobs");
			if (reg === void 0) return;
			inner.effect(() => reg.events.subscribe({}, onJobEvent), "goal-verifier: jobs events");
		});
		offJobs = () => {
			fork.dispose();
		};
	} else offJobs = ctx.get("jobs")?.events.subscribe({}, onJobEvent);
	const offSchedule = ctx.on("schedule/changed", () => {
		scheduleRevision++;
		const previousSessions = new Set(activeSchedulesBySession.keys());
		ensureSchedulesLoaded().then(() => {
			const affected = /* @__PURE__ */ new Set([...previousSessions, ...activeSchedulesBySession.keys()]);
			if (affected.size === 0) {
				emitChange(void 0);
				return;
			}
			for (const sessionId of affected) emitChange(sessionId);
		}, () => emitChange());
	});
	const collectFromState = (agent) => {
		const sessionId = agent.session.id;
		const items = [];
		for (const run of runsByRunId.values()) {
			if (run.rootId !== sessionId) continue;
			if (ctx.agents.get(run.childId) !== void 0) run.title = resolveSubagentTitle(ctx, {
				runId: run.runId,
				id: run.childId,
				parentSessionId: run.parentSessionId,
				provider: run.provider,
				local: run.local
			});
			items.push({
				kind: "subagent",
				id: run.runId,
				title: run.title,
				detail: run.provider,
				status: "running",
				startedAt: run.startedAt
			});
		}
		const jobRegistry = ctx.get("jobs");
		if (jobRegistry !== void 0) try {
			for (const job of jobRegistry.list(sessionId)) {
				if (job.attached || job.owner !== sessionId) continue;
				if (job.status !== "running" && job.status !== "stopping") continue;
				items.push({
					kind: "job",
					id: job.id,
					jobKind: job.kind,
					title: compactLabel(job.label) || job.id,
					detail: job.kind,
					status: job.status,
					startedAt: job.startedAt
				});
			}
		} catch (error) {
			ctx.logger.warn(`goal-verifier: failed to inspect jobs for "${sessionId}": ${String(error)}`);
		}
		const schedules = activeSchedulesBySession.get(sessionId) ?? [];
		for (const task of schedules) {
			if (task.status !== "active") continue;
			items.push({
				kind: "schedule",
				id: task.id,
				title: compactLabel(task.title) || task.id,
				detail: task.scheduledAtLocal || task.scheduledAt,
				status: "active",
				scheduledAt: task.scheduledAt,
				scheduledAtLocal: task.scheduledAtLocal
			});
		}
		return items;
	};
	return {
		async collect(agent) {
			await ensureSchedulesLoaded();
			return collectFromState(agent);
		},
		snapshotSync(agent) {
			return collectFromState(agent);
		},
		onChange(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		dispose() {
			disposed = true;
			offSubStart();
			offSubEnd();
			offAgentStatus();
			offAgentDisposed();
			offJobs?.();
			offSchedule();
			listeners.clear();
			runsByRunId.clear();
			runsByChildId.clear();
			activeSchedulesBySession.clear();
		}
	};
}
export { compactLabel, createWaitSourcesTracker };

//# sourceMappingURL=wait-sources.js.map