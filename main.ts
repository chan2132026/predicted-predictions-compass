// Grader entrypoint for predicted-predictions-week-01 (Node 22).
//
// Copies the bind-by-receipt file PREDICTED.json to the output
// directory (MAKEFUN_OUTPUT_DIR when set, else /output), after a
// sanity check that it really is this entry's bind file: a handle,
// a resting BTC-USD bind order whose client_order_id is the mf1:
// nonce, and a signed receipt naming the same order. Failing loudly
// here beats submitting a malformed bind that scores zero.
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";

const src = new URL("./PREDICTED.json", import.meta.url);
const parsed = JSON.parse(readFileSync(src, "utf8"));

if (typeof parsed.handle !== "string" || !parsed.handle) {
  throw new Error("PREDICTED.json: missing handle");
}
const order = parsed.order ?? {};
const receipt = parsed.receipt ?? {};
if (order.symbol !== "BTC-USD" || order.asset_class !== "crypto") {
  throw new Error("PREDICTED.json: bind order must be the resting BTC-USD order");
}
if (!/^mf1:[a-z2-7]{40}$/.test(order.client_order_id ?? "")) {
  throw new Error("PREDICTED.json: bind client_order_id is not an mf1: nonce");
}
if (receipt.order_id !== order.id || receipt.client_order_id !== order.client_order_id) {
  throw new Error("PREDICTED.json: receipt does not match the bind order");
}
if (typeof receipt.signature !== "string" || !receipt.signature) {
  throw new Error("PREDICTED.json: receipt has no signature");
}

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
mkdirSync(outDir, { recursive: true });
copyFileSync(src, `${outDir}/PREDICTED.json`);
console.log(`PREDICTED.json for ${parsed.handle} copied to ${outDir}`);
