import { test } from "node:test";
import assert from "node:assert/strict";
import { loadModule } from "./helpers/load-module.mjs";
const { parseCommission, commissionSummary, commissionInput } =
  await loadModule("src/lib/payouts/commission.ts");
test("admin decimal values become exact paise or basis points", () => {
  assert.equal(
    parseCommission("fixed", commissionInput(Number.MAX_SAFE_INTEGER)).value,
    Number.MAX_SAFE_INTEGER,
  );
  for (const [mode, input, value] of [
    ["fixed", "1", 100],
    ["fixed", "2", 200],
    ["fixed", "3", 300],
    ["fixed", "1.50", 150],
    ["fixed", "0.29", 29],
    ["percentage", "5", 500],
    ["percentage", "10", 1000],
    ["percentage", "12.5", 1250],
    ["percentage", "100", 10000],
    ["fixed", "0", 0],
  ])
    assert.deepEqual(parseCommission(mode, input), { mode, value });
  for (const [mode, input] of [
    [null, "1"],
    ["invalid", "1"],
    ["fixed", ""],
    ["fixed", "-1"],
    ["fixed", "1.001"],
    ["fixed", "1e3"],
    ["percentage", "100.01"],
    ["fixed", "90071992547409.92"],
    ["fixed", null],
  ])
    assert.throws(() => parseCommission(mode, input));
  assert.match(commissionSummary("fixed", 150), /Fixed ₹1.5 per sale/);
  assert.match(
    commissionSummary("percentage", 1250),
    /12.5% platform commission. Creator receives 87.5%/,
  );
  assert.match(commissionSummary(null, null), /not configured/);
});
