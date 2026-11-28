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

export interface InviteStats {
  guild_id: number;
  user_id: number;
  regular: number;
  left: number;
  fake: number;
  active: number;
  bonus: number;
  total: number;
}

export interface InviteBonusRecord {
  id: number;
  guild_id: number;
  user_id: number;
  amount: number;
  reason: string | null;
  created_by: number;
  created_at: string;
}

export type InviteJoinType = "normal" | "vanity" | "unknown";

export interface InviteJoinRecord {
  id: number;
  guild_id: number;
  member_id: number;
  inviter_id: number | null;
  invite_code: string | null;
  join_type: InviteJoinType;
  joined_at: string;
  left_at: string | null;
  fake: boolean;
}

export interface InviteInfo {
  guild_id: number;
  code: string;
  inviter_id: number | null;
  uses: number;
  max_uses: number | null;
  created_at: string | null;
  expires_at: string | null;
  is_vanity: boolean;
}

export interface InviteUpsertInput {
  inviter_id?: number | null;
  uses?: number;
  max_uses?: number | null;
  created_at?: string | null;
  expires_at?: string | null;
  is_vanity?: boolean;
}

export type GiveawayStatus = "active" | "ended" | "cancelled";

export interface Giveaway {
  id: number;
  guild_id: number;
  status: GiveawayStatus;
  prize: string;
  channel_id: number | null;
  created_by: number;
  started_at: string;
  ends_at: string;
  ended_at: string | null;
  winner_id: number | null;
  winner_invite_count: number | null;
}

export interface GiveawayLeaderboardEntry {
  user_id: number;
  invite_count: number;
}

export interface GiveawayEndResult {
  giveaway: Giveaway;
  leaderboard: GiveawayLeaderboardEntry[];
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

  getInviteStats: (guildId: string, userId: string) => request<InviteStats>(`/invites/stats/${guildId}/${userId}`),

  getInviteLeaderboard: (guildId: string, opts: { limit?: number; offset?: number } = {}) => {
    const params = new URLSearchParams();
    if (opts.limit) params.set("limit", String(opts.limit));
    if (opts.offset) params.set("offset", String(opts.offset));
    const query = params.toString();
    return request<InviteStats[]>(`/invites/leaderboard/${guildId}${query ? `?${query}` : ""}`);
  },

  addInviteBonus: (guildId: string, userId: string, amount: number, createdBy: string, reason?: string) =>
    request<InviteBonusRecord>("/invites/bonus", {
      method: "POST",
      body: JSON.stringify({ guild_id: Number(guildId), user_id: Number(userId), amount, created_by: Number(createdBy), reason }),
    }),

  resetInviteStats: (guildId: string, userId: string, resetBy: string) =>
    request<{ guild_id: number; user_id: number; reset_at: string; reset_by: number }>("/invites/reset", {
      method: "POST",
      body: JSON.stringify({ guild_id: Number(guildId), user_id: Number(userId), reset_by: Number(resetBy) }),
    }),

  getInviter: (guildId: string, memberId: string) => request<InviteJoinRecord>(`/invites/inviter/${guildId}/${memberId}`),

  getInviteInfo: (guildId: string, code: string) => request<InviteInfo>(`/invites/info/${guildId}/${code}`),

  upsertInvite: (guildId: string, code: string, body: InviteUpsertInput) =>
    request<InviteInfo>(`/invites/${guildId}/${code}`, { method: "PUT", body: JSON.stringify(body) }),

  deleteInvite: (guildId: string, code: string) => request<void>(`/invites/${guildId}/${code}`, { method: "DELETE" }),

  createInviteJoin: (body: {
    guild_id: number;
    member_id: number;
    inviter_id?: number | null;
    invite_code?: string | null;
    join_type: InviteJoinType;
  }) => request<InviteJoinRecord>("/invites/joins", { method: "POST", body: JSON.stringify(body) }),

  markInviteJoinLeft: (guildId: string, memberId: string) =>
    request<InviteJoinRecord>(`/invites/joins/${guildId}/${memberId}/leave`, { method: "PATCH" }),

  getPersonalInvite: (guildId: string, userId: string) => request<InviteInfo>(`/invites/personal/${guildId}/${userId}`),

  listInvitedBy: (guildId: string, userId: string, opts: { limit?: number; offset?: number } = {}) => {
    const params = new URLSearchParams();
    if (opts.limit) params.set("limit", String(opts.limit));
    if (opts.offset) params.set("offset", String(opts.offset));
    const query = params.toString();
    return request<InviteJoinRecord[]>(`/invites/invited-by/${guildId}/${userId}${query ? `?${query}` : ""}`);
  },

  createGiveaway: (body: { guild_id: number; prize: string; ends_at: string; channel_id?: number | null; created_by: number }) =>
    request<Giveaway>("/giveaways", { method: "POST", body: JSON.stringify(body) }),

  getActiveGiveaway: (guildId: string) => request<Giveaway>(`/giveaways/active/${guildId}`),

  getGiveaway: (giveawayId: number) => request<Giveaway>(`/giveaways/${giveawayId}`),

  getGiveawayLeaderboard: (giveawayId: number, opts: { limit?: number; offset?: number } = {}) => {
    const params = new URLSearchParams();
    if (opts.limit) params.set("limit", String(opts.limit));
    if (opts.offset) params.set("offset", String(opts.offset));
    const query = params.toString();
    return request<GiveawayLeaderboardEntry[]>(`/giveaways/${giveawayId}/leaderboard${query ? `?${query}` : ""}`);
  },

  endGiveaway: (giveawayId: number) => request<GiveawayEndResult>(`/giveaways/${giveawayId}/end`, { method: "POST" }),

  cancelGiveaway: (giveawayId: number) => request<Giveaway>(`/giveaways/${giveawayId}/cancel`, { method: "POST" }),

  getExpiringGiveaway: (guildId: string) => request<Giveaway | null>(`/giveaways/expiring/${guildId}`),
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
