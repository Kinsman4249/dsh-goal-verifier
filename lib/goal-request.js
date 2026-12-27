import { BlockAssembler, LLM_FAILURE_CODES } from "@deepseek-ai/dsh-llm";
// src/goal-request.ts
/** Reuse the exact request, with a fresh assembler per attempt. Never log content. */
async function goalRequest(ctx, options, signal, phase, read, log) {
	for (let attempt = 1;; attempt++) {
		signal.throwIfAborted();
		const response = new BlockAssembler();
		const startedAt = Date.now();
		let streamed = false;
		try {
			for await (const chunk of ctx.llm.stream(options)) {
				signal.throwIfAborted();
				response.push(chunk);
			}
			signal.throwIfAborted();
			streamed = true;
			if (response.finish.kind === "aborted") throw new Error("Upstream request aborted");
			return read(response);
		} catch (error) {
			if (signal.aborted) throw error;
			const finish = streamed ? response.finish.kind : "stream-error";
			const failure = response.finish.kind === "error" ? response.finish.failure : void 0;
			const code = failure?.code;
			const status = failure?.status;
			const retry = attempt === 1;
			const usage = response.usage;
			const record = {
				sessionId: String(options.sessionId),
				startedAt,
				phase,
				attempt,
				retry,
				finish,
				provider: options.provider,
				model: options.model,
				reasoningEffort: options.reasoningEffort,
				code: typeof code === "string" && (Object.hasOwn(LLM_FAILURE_CODES, code) || /^HTTP_[1-5][0-9]{2}$/.test(code)) ? code : void 0,
				httpStatus: status !== void 0 && Number.isInteger(status) && status >= 100 && status <= 599 ? status : void 0,
				nonReasoningOutputTokens: usage?.reasoningTokens !== void 0 && usage.outputTokens >= usage.reasoningTokens ? usage.outputTokens - usage.reasoningTokens : void 0
			};
			log?.append(record, usage);
			ctx.logger.warn(`goal-verifier: ${phase} failed (${finish}), attempt ${attempt}, retry=${retry}`);
			if (!retry) throw error;
		}
	}
}
export { goalRequest };

//# sourceMappingURL=goal-request.js.map