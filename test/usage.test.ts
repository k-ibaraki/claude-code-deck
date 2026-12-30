import assert from "node:assert/strict";
import { test } from "node:test";
import { AUTO_REFRESH_MS, MIN_AGE_MS, UsageRefresher } from "../src/claude/refresh.ts";
import { parseUsage, type UsageSnapshot } from "../src/claude/usage.ts";

test("使用量を取り出す", () => {
  const at = "2026-12-30T11:40:00+00:00";
  const usage = parseUsage({
    cachedUsageUtilization: {
      fetchedAtMs: 1,
      utilization: {
        five_hour: { utilization: 16, resets_at: at },
        seven_day: null,
        limits: [
          { percent: 20, resets_at: at, scope: null },
          { percent: 6, resets_at: at, scope: { model: { display_name: "Fable" } } },
          { percent: 9, resets_at: null, scope: { model: { display_name: "Opus" } } },
          { percent: 50, resets_at: at, scope: { model: null, surface: "x" } },
        ],
        meter: { warning: 70, critical: 95 },
      },
    },
  });
  assert.deepEqual(usage, {
    fetchedAt: 1,
    fiveHour: { percent: 16, resetsAt: Date.parse(at) },
    week: undefined,
    models: [
      { model: "Opus", percent: 9, resetsAt: undefined },
      { model: "Fable", percent: 6, resetsAt: Date.parse(at) },
    ],
    warnAt: 70,
    criticalAt: 95,
  });
});

test("使用量が無ければ undefined を返す", () => {
  for (const config of [null, {}, { cachedUsageUtilization: null }]) assert.equal(parseUsage(config), undefined);
});

const NOW = 100 * AUTO_REFRESH_MS;

/** 時計と claude を差し替えた UsageRefresher */
function setup(options: { fetchedAt?: number; fetch?: (s: { now: number; fetchedAt?: number }) => void }) {
  const state = { now: NOW, fetchedAt: options.fetchedAt, fetches: 0, errors: [] as string[] };
  const refresher = new UsageRefresher({
    now: () => state.now,
    read: async () => (state.fetchedAt === undefined ? undefined : ({ fetchedAt: state.fetchedAt } as UsageSnapshot)),
    fetch: async () => {
      state.fetches++;
      options.fetch?.(state);
    },
    onError: (message) => state.errors.push(message),
  });
  return { state, refresher };
}
const succeed = (s: { now: number; fetchedAt?: number }) => void (s.fetchedAt = s.now);

test("claude が取り直さないほど新しいうちは、押しても動かさない", async () => {
  const { state, refresher } = setup({ fetchedAt: NOW - MIN_AGE_MS + 1, fetch: succeed });
  assert.equal(await refresher.refreshNow(), "fresh");
  assert.equal(state.fetches, 0);
});

test("自動の更新は、押したときより長く待つ", async () => {
  const { state, refresher } = setup({ fetchedAt: NOW - MIN_AGE_MS, fetch: succeed });
  await refresher.refreshIfDue();
  assert.equal(state.fetches, 0);
  assert.equal(await refresher.refreshNow(), "updated");
  state.now += AUTO_REFRESH_MS;
  await refresher.refreshIfDue();
  assert.equal(state.fetches, 2);
});

test("正常終了しても取得時刻が進まなければ失敗とし、同じ警告は繰り返さない", async () => {
  const { state, refresher } = setup({ fetchedAt: 0 });
  assert.equal(await refresher.refreshNow(), "failed");
  assert.equal(await refresher.refreshNow(), "failed");
  assert.equal(state.errors.length, 1);
});

test("失敗が続いても、毎秒の確認では間隔を空ける。押したときはすぐ試す", async () => {
  const { state, refresher } = setup({});
  await refresher.refreshNow();
  for (let i = 0; i < 60; i++) {
    state.now += 1000;
    await refresher.refreshIfDue();
  }
  assert.equal(state.fetches, 1);
  await refresher.refreshNow();
  assert.equal(state.fetches, 2);
  state.now += AUTO_REFRESH_MS;
  await refresher.refreshIfDue();
  assert.equal(state.fetches, 3);
});

test("同時に呼ばれても claude は 1 つしか動かさない", async () => {
  const { state, refresher } = setup({ fetchedAt: 0, fetch: succeed });
  const results = Promise.all([refresher.refreshNow(), refresher.refreshNow()]);
  assert.equal(refresher.running, true);
  assert.deepEqual(await results, ["updated", "updated"]);
  assert.equal(refresher.running, false);
  assert.equal(state.fetches, 1);
});
