import { config } from "../config.js";
import { logger } from "../utils/logger.js";

export type ModerationAction =
  | "ban"
  | "unban"
  | "kick"
  | "timeout"
  | "untimeout"
  | "warn"
  | "purge"
  | "slowmode"
  | "lock"
  | "unlock";

export interface ModerationCaseCreate {
  guild_id: number;
  user_id: number;
  moderator_id: number;
  action: ModerationAction;
  reason?: string | null;
  duration_seconds?: number | null;
}

export interface ModerationCase extends ModerationCaseCreate {
  id: number;
  case_number: number;
  active: boolean;
  created_at: string;
}

export interface ModuleSetting {
  guild_id: number;
  module: string;
  enabled: boolean;
  config: Record<string, unknown>;
}

export interface GuildConfig {
  id: number;
  name: string;
  settings: Record<string, unknown>;
}

class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${config.apiUrl}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bot ${config.apiToken}`,
      ...options.headers,
    },
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new ApiError(res.status, `NEXUS API ${options.method ?? "GET"} ${path} failed: ${res.status} ${body}`);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  upsertGuild: (id: string, name: string) =>
    request<GuildConfig>(`/guilds/${id}`, { method: "PUT", body: JSON.stringify({ id: Number(id), name }) }),

  getGuildConfig: (guildId: string) => request<GuildConfig>(`/guilds/${guildId}`),

  patchGuildConfig: (guildId: string, settings: Record<string, unknown>) =>
    request<GuildConfig>(`/guilds/${guildId}/settings`, { method: "PATCH", body: JSON.stringify({ settings }) }),

  getModule: (guildId: string, module: string) => request<ModuleSetting>(`/guilds/${guildId}/modules/${module}`),

  patchModule: (guildId: string, module: string, body: { enabled?: boolean; config?: Record<string, unknown> }) =>
    request<ModuleSetting>(`/guilds/${guildId}/modules/${module}`, { method: "PATCH", body: JSON.stringify(body) }),

  createModerationCase: (payload: ModerationCaseCreate) =>
    request<ModerationCase>("/moderation/cases", { method: "POST", body: JSON.stringify(payload) }),

  listModerationCases: (guildId: string, opts: { userId?: string; action?: string; limit?: number; offset?: number } = {}) => {
    const params = new URLSearchParams();
    if (opts.userId) params.set("user_id", opts.userId);
    if (opts.action) params.set("action", opts.action);
    if (opts.limit) params.set("limit", String(opts.limit));
    if (opts.offset) params.set("offset", String(opts.offset));
    const query = params.toString();
    return request<ModerationCase[]>(`/moderation/cases/${guildId}${query ? `?${query}` : ""}`);
  },

  getCase: (guildId: string, caseNumber: number) =>
    request<ModerationCase>(`/moderation/cases/${guildId}/${caseNumber}`),

  clearWarnings: (guildId: string, userId: string) =>
    request<{ cleared: number }>(`/moderation/cases/${guildId}/warnings/${userId}`, { method: "DELETE" }),
};

export { ApiError };

export async function withApiErrorLogging<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    logger.error({ err }, "NEXUS API call failed");
    throw err;
  }
}
