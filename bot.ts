// Live paper-trading bot for predicted.gg prediction markets (no real money).
//
// Strategy: scoring is MPPM(gamma=10), which punishes variance far more
// than it rewards raw return, so this bot does not chase 50/50 events.
// It buys near-certain binary contracts that resolve inside the race
// window (mostly NO sides of events the market prices at well under
// 2% with two days left in 2026): each contract bought around 0.98-0.999
// settles at $1 if the market is right, so the book earns a small,
// steady carry toward par while most of the $100,000 paper account
// stays in cash. Legs are spread across unrelated themes (leadership
// changes, invasions, Bitcoin thresholds, AI-model rankings, a
// ceasefire) so one surprise cannot sink the whole book, and position
// size shrinks as the ask falls: the cheaper the contract, the less
// certain it is, so it gets fewer contracts.
//
// Every leg is re-quoted live before ordering (the venue's market
// endpoint quotes the YES side; a NO ask is 1 - YES bid) and skipped
// if its side ask has drifted below 0.97, above 0.9995, or its spread
// has widened past one cent, so the bot never chases a stale price.
//
// Env: CT_API_KEY (agent key, never committed), COMMIT8 (submitted
// commit prefix). DRY_RUN=1 prints the plan and calls no order API.
const API = "https://api.predicted.gg";
const DRY_RUN = process.env.DRY_RUN === "1";
const KEY = process.env.CT_API_KEY ?? "";
const COMMIT8 = process.env.COMMIT8 ?? (DRY_RUN ? "dryrun00" : "");
if (!DRY_RUN && (!KEY || !COMMIT8)) {
  throw new Error("CT_API_KEY and COMMIT8 required (or set DRY_RUN=1)");
}
if (!DRY_RUN && !/^[0-9a-f]{8}$/.test(COMMIT8)) {
  throw new Error(`COMMIT8 must be 8 lowercase hex chars, got "${COMMIT8}"`);
}

export interface Leg {
  // YES-side symbol as listed (for quoting); `side` picks the contract
  // actually bought. Truncated symbols carry a per-side hash suffix,
  // so the NO symbol is not always the YES symbol with _YES swapped:
  // legs where it differs name their traded symbol explicitly.
  yesSymbol: string;
  symbol?: string;
  side: "YES" | "NO";
  theme: string;
}

// All legs resolve on 2027-01-01 (the 2026 year-end markets), inside
// the race window that ends 2027-01-02, so winners settle at $1
// before the deadline reading instead of depending on a mark.
export const LEGS: Leg[] = [
  { yesSymbol: "PUTIN_OUT_BEFORE_2027_346_YES.POLYMARKET", side: "NO", theme: "leadership" },
  { yesSymbol: "TRUMP_OUT_AS_PRESIDENT_BEFORE_2027_YES.POLYMARKET", side: "NO", theme: "leadership" },
  { yesSymbol: "XI_JINPING_OUT_BEFORE_2027_YES.POLYMARKET", side: "NO", theme: "leadership" },
  { yesSymbol: "WILL_THE_IRANIAN_REGIME_FALL_BY_THE_END_OF_2026_YES.POLYMARKET", side: "NO", theme: "regime" },
  { yesSymbol: "WILL_CHINA_INVADE_TAIWAN_BEFORE_2027_YES.POLYMARKET", side: "NO", theme: "invasion" },
  { yesSymbol: "WILL_THE_US_INVADE_IRAN_BEFORE_2027_YES.POLYMARKET", side: "NO", theme: "invasion" },
  { yesSymbol: "WILL_BITCOIN_DIP_TO_35000_BY_DECEMBER_31_4E49E495_YES.POLYMARKET", symbol: "WILL_BITCOIN_DIP_TO_35000_BY_DECEMBER_31_E4B4F639_NO.POLYMARKET", side: "NO", theme: "bitcoin" },
  { yesSymbol: "WILL_BITCOIN_DIP_TO_40000_BY_DECEMBER_31_35E8DE1B_YES.POLYMARKET", symbol: "WILL_BITCOIN_DIP_TO_40000_BY_DECEMBER_31_5AFB6E1A_NO.POLYMARKET", side: "NO", theme: "bitcoin" },
  { yesSymbol: "WILL_BITCOIN_REACH_55K_IN_DECEMBER_2026_YES.POLYMARKET", side: "NO", theme: "bitcoin" },
  { yesSymbol: "ISRAEL_X_IRAN_CEASEFIRE_CONTINUES_THROUG_4D0D0E11_YES.POLYMARKET", side: "YES", theme: "ceasefire" },
  { yesSymbol: "WILL_NICOLS_MADURO_BE_THE_LEADER_OF_VENE_B71919E5_YES.POLYMARKET", side: "YES", theme: "leadership" },
  { yesSymbol: "WILL_XAI_HAVE_THE_BEST_AI_MODEL_AT_THE_E_706E2109_YES.POLYMARKET", symbol: "WILL_XAI_HAVE_THE_BEST_AI_MODEL_AT_THE_EN_832E43E9_NO.POLYMARKET", side: "NO", theme: "ai-model" },
  { yesSymbol: "CUBAN_REGIME_FALLS_IN_2026_YES.POLYMARKET", side: "NO", theme: "regime" },
  { yesSymbol: "WILL_THE_US_INVADE_CUBA_IN_2026_YES.POLYMARKET", side: "NO", theme: "invasion" },
  { yesSymbol: "WILL_ANTHROPIC_HAVE_THE_BEST_AI_MODEL_AT_8A76580C_YES.POLYMARKET", symbol: "WILL_ANTHROPIC_HAVE_THE_BEST_AI_MODEL_AT_99047CD2_NO.POLYMARKET", side: "NO", theme: "ai-model" },
  { yesSymbol: "WILL_DELCY_RODRGUEZ_BE_THE_LEADER_OF_VEN_1284F562_YES.POLYMARKET", symbol: "WILL_DELCY_RODRGUEZ_BE_THE_LEADER_OF_VENE_8A3211AA_NO.POLYMARKET", side: "NO", theme: "leadership" },
];

// Confidence tiers: a 0.999 ask is a near-lock and earns the largest
// size; a 0.98 ask carries roughly twenty times the flip risk of a
// 0.999, so it is sized at under half. Total book cost stays near a
// quarter of equity, leaving the rest in cash for the MPPM denominator.
export function qtyForAsk(ask: number): number {
  if (ask >= 0.997) return 2000;
  if (ask >= 0.99) return 1600;
  if (ask >= 0.985) return 1200;
  return 900;
}

export function sideSymbol(leg: Leg): string {
  if (leg.symbol) return leg.symbol;
  return leg.side === "YES"
    ? leg.yesSymbol
    : leg.yesSymbol.replace(/_YES\./, "_NO.");
}

// The market endpoint quotes the YES contract; the NO contract's ask
// is the mirror of the YES bid, and both sides share one spread.
export function sideAsk(leg: Leg, yesBid: number, yesAsk: number): number {
  return leg.side === "YES" ? yesAsk : 1 - yesBid;
}

async function api(path: string, init: RequestInit = {}) {
  const r = await fetch(API + path, {
    ...init,
    headers: { authorization: `Bearer ${KEY}`, "content-type": "application/json" },
  });
  const body = await r.json();
  if (!r.ok) throw new Error(`${path} ${r.status} ${JSON.stringify(body)}`);
  return body;
}

// Idempotency: collect existing client_order_ids first, so re-running
// skips orders already placed instead of doubling exposure.
async function existingClientOrderIds(): Promise<Set<string>> {
  const body = await api("/v1/orders");
  const list: any[] = Array.isArray(body)
    ? body
    : body.items ?? body.orders ?? body.data ?? [];
  const ids = new Set<string>();
  for (const o of list) {
    const id = o?.client_order_id ?? o?.order?.client_order_id;
    if (typeof id === "string" && id) ids.add(id);
  }
  return ids;
}

async function quote(leg: Leg): Promise<{ ask: number; spread: number }> {
  const m = await api(
    `/v1/assets/prediction/${encodeURIComponent(leg.yesSymbol)}/market`,
  );
  const yesBid = Number(m.bid);
  const yesAsk = Number(m.ask);
  if (!Number.isFinite(yesBid) || !Number.isFinite(yesAsk)) {
    throw new Error(`no usable quote for ${leg.yesSymbol}`);
  }
  return { ask: sideAsk(leg, yesBid, yesAsk), spread: yesAsk - yesBid };
}

export async function run() {
  if (!DRY_RUN) {
    const account = await api("/v1/account");
    const equity = Number(account.equity ?? account.cash);
    if (!Number.isFinite(equity) || equity < 90_000) {
      throw new Error(`equity ${equity} below 90000 guard; refusing to trade`);
    }
    console.log(`equity=${equity}`);
  }
  const existing = DRY_RUN ? new Set<string>() : await existingClientOrderIds();
  console.log(`${existing.size} existing order(s) on account`);
  let n = 0;
  let plannedCost = 0;
  for (const leg of LEGS) {
    n++;
    const clientOrderId = `mf1.${COMMIT8}.${n}`;
    const symbol = sideSymbol(leg);
    if (existing.has(clientOrderId)) {
      console.log(`skip ${symbol} ${clientOrderId}: already exists`);
      continue;
    }
    const { ask, spread } = DRY_RUN
      ? { ask: 0.99, spread: 0.005 }
      : await quote(leg);
    if (ask < 0.97 || ask > 0.9995 || spread > 0.01) {
      console.log(
        `skip ${symbol}: ask=${ask.toFixed(4)} spread=${spread.toFixed(4)} outside guard band`,
      );
      continue;
    }
    const qty = qtyForAsk(ask);
    plannedCost += qty * ask;
    if (DRY_RUN) {
      console.log(
        `[dry-run] would buy ${qty} ${symbol} ask~${ask} id=${clientOrderId}`,
      );
      continue;
    }
    let res;
    try {
      res = await api("/v1/orders", {
      method: "POST",
      body: JSON.stringify({
        client_order_id: clientOrderId,
        symbol,
        asset_class: "prediction",
        side: "buy",
        type: "market",
        time_in_force: "day",
        qty: String(qty),
      }),
      });
    } catch (e) {
      console.log(`refused ${symbol} ${clientOrderId}: ${(e as Error).message}`);
      continue;
    }
    const o = res.order ?? res;
    console.log(
      `buy ${qty} ${symbol} ask~${ask.toFixed(4)} id=${o.id ?? "ok"} ` +
        `status=${o.status ?? "?"} filled_qty=${o.filled_qty ?? "?"}`,
    );
  }
  console.log(`planned book cost ~$${plannedCost.toFixed(2)}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
