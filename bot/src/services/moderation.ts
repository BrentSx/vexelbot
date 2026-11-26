import { api, type ModerationAction, type ModerationCase } from "./apiClient.js";

export interface RecordCaseInput {
  guildId: string;
  userId: string;
  moderatorId: string;
  action: ModerationAction;
  reason?: string | null;
  durationSeconds?: number | null;
}

export async function recordCase(input: RecordCaseInput): Promise<ModerationCase> {
  return api.createModerationCase({
    guild_id: Number(input.guildId),
    user_id: Number(input.userId),
    moderator_id: Number(input.moderatorId),
    action: input.action,
    reason: input.reason ?? null,
    duration_seconds: input.durationSeconds ?? null,
  });
}

export function caseSummary(caseRecord: ModerationCase, label: string, target: string, reason?: string | null): string {
  const lines = [`**Case #${caseRecord.case_number}** — ${label}`, `Target: ${target}`];
  if (reason) lines.push(`Reason: ${reason}`);
  return lines.join("\n");
}
