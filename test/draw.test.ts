import assert from "node:assert/strict";
import { test } from "node:test";
import type { Session } from "../src/claude/sessions.ts";
import type { UsageSnapshot } from "../src/claude/usage.ts";
import { drawSession } from "../src/draw/session.ts";
import { fitLine, wrap } from "../src/draw/svg.ts";
import { drawUsage, formatDuration } from "../src/draw/usage.ts";

const MINUTE = 60_000;

test("幅に合わせて折り返し、あふれたら省略する", () => {
  assert.deepEqual(wrap("#8 のレビュー", 10, 100, 2), ["#8 のレビュー"]);
  assert.deepEqual(wrap("あいうえおかきくけこ", 10, 50, 2), ["あいうえお", "かきくけこ"]);
  assert.deepEqual(wrap("あいうえおかきくけこさ", 10, 50, 2), ["あいうえお", "かきくけ…"]);
  assert.deepEqual(wrap("feat/two-line-label", 10, 60, 2), ["feat/two-", "line-label"]);
  assert.deepEqual(wrap("", 10, 50, 2), []);
});

test("1 行に入らなければ縮め、それでも入らなければ省略する", () => {
  assert.deepEqual(fitLine("あいう", 10, 8, 30), { line: "あいう", size: 10 });
  assert.deepEqual(fitLine("あいう", 10, 8, 27), { line: "あいう", size: 9 });
  assert.deepEqual(fitLine("あいうえお", 10, 8, 24), { line: "あい…", size: 8 });
});

test("長音や小さい文字を行頭に置かない", () => {
  assert.deepEqual(wrap("あいうえレビュー", 10, 70, 2), ["あいうえレ", "ビュー"]);
});

test("残り時間を読みやすくする", () => {
  assert.equal(formatDuration(30_000), "1分");
  assert.equal(formatDuration(95 * MINUTE), "1時間35分");
  assert.equal(formatDuration((2 * 24 + 3) * 60 * MINUTE), "2日3時間");
});

const session: Session = { pid: 1, cwd: "/", phase: "waiting", waitingFor: "permission prompt", title: "<b>&題名", since: 0 };

test("セッションキー", () => {
  const view = { session, project: { name: "app", branch: "main" }, waiting: 2, working: 3 };
  const svg = drawSession(view);
  assert.match(svg, /許可待ち/);
  assert.match(svg, /待ち2・作業中3/);
  assert.ok(!svg.includes("<b>"));
  assert.match(drawSession({ ...view, session: { ...session, waitingFor: "input needed" } }), /入力待ち/);
  assert.match(drawSession({ ...view, session: { ...session, title: undefined } }), />main</);
  assert.match(drawSession({ ...view, place: { index: 1, total: 18 } }), /2 \/ 18/);
  assert.match(drawSession(undefined), /なし/);
});

test("使用量キー", () => {
  const now = 100 * MINUTE;
  const usage: UsageSnapshot = { fetchedAt: now, fiveHour: { percent: 16, resetsAt: now + 95 * MINUTE }, models: [], warnAt: 75, criticalAt: 90 };
  assert.match(drawUsage("fiveHour", usage, now, false), /16%.*あと1時間35分/);
  assert.match(drawUsage("fiveHour", usage, now, true), /更新中/);
  assert.doesNotMatch(drawUsage("fiveHour", usage, now, false), /前</);
  assert.match(drawUsage("fiveHour", usage, now + 40 * MINUTE, false), /40分前/);
  assert.match(drawUsage("fiveHour", usage, now + 96 * MINUTE, false), /更新待ち/);
  assert.match(drawUsage("week", usage, now, false), /データなし/);
  assert.match(drawUsage("models", undefined, now, false), /押して取得/);
});
