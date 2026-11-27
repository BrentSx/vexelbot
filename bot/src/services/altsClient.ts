import { alts } from "../config.js";

/**
 * Read-only client for the public Alts stock endpoint. Intentionally covers
 * ONLY /alts/stock. There is no purchase, key-info, history, or account-data
 * method here on purpose — this bot shows what's in stock and nothing else;
 * buying is left to the ravealts.com site itself.
 */

export type StockLevels = Record<string, number>;

interface RawStockResponse {
  status?: string;
  stock?: Record<string, number>;
  [key: string]: unknown;
}

export async function getStock(): Promise<StockLevels> {
  const res = await fetch(`${alts.apiBase}/alts/stock`);
  if (!res.ok) {
    throw new Error(`Alts stock lookup failed: ${res.status}`);
  }

  const body = (await res.json()) as RawStockResponse;

  // The docs don't pin down one exact shape, so accept either a nested
  // "stock" map or a flat object of account_type -> count at the top level.
  const source = body.stock ?? body;
  const levels: StockLevels = {};
  for (const [key, value] of Object.entries(source)) {
    if (key === "status") continue;
    if (typeof value === "number") levels[key] = value;
  }
  return levels;
}
