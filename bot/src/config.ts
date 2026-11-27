import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env var: ${name}`);
  return value;
}

/**
 * All Vexel-specific endpoints live here. Vexel is Discord-API-compatible,
 * so the bot runs on discord.js with these three values overriding Discord's
 * defaults (confirmed working against Vexel's own docs). If Vexel ever
 * changes an address, or vexel.js becomes available on npm, this is the only
 * place that needs to change.
 */
export const vexel = {
  token: required("VEXEL_TOKEN"),
  apiBase: process.env.VEXEL_API_BASE ?? "https://vexel.pulsedmc.net/api",
  cdnBase: process.env.VEXEL_CDN_BASE ?? "https://vexel.pulsedmc.net/cdn",
  gatewayBase: process.env.VEXEL_GATEWAY_BASE ?? "wss://pulsedconnect.pulsedmc.net/gateway",
};

/**
 * Alts stock lookup only. Deliberately does not include a purchase endpoint
 * or API key handling — this bot only ever reads /alts/stock, which is
 * public and needs no auth, and never buys anything.
 */
export const alts = {
  apiBase: process.env.ALTS_API_BASE ?? "https://ravealts.com",
};

export const config = {
  vexel,
  alts,
  apiUrl: process.env.NEXUS_API_URL ?? "http://localhost:8000",
  apiToken: process.env.NEXUS_API_TOKEN ?? "dev-internal-token",
  nodeEnv: process.env.NODE_ENV ?? "development",
};
