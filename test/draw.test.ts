import assert from "node:assert/strict";
import { test } from "node:test";
import type { Session } from "../src/claude/sessions.ts";
import type { UsageSnapshot } from "../src/claude/usage.ts";
import { drawSession, type SessionView } from "../src/draw/session.ts";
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
const view: SessionView = { session, project: { name: "app", branch: "main" }, finished: false, waiting: 2, working: 3 };

test("セッションキー", () => {
  const svg = drawSession(view, 0);
  assert.match(svg, /許可待ち/);
  assert.ok(!svg.includes("<b>"));
  assert.match(drawSession({ ...view, session: { ...session, waitingFor: "input needed" } }, 0), /入力待ち/);
  assert.match(drawSession({ ...view, session: { ...session, title: undefined } }, 0), />main</);
  assert.match(drawSession({ ...view, session: { ...session, phase: "idle" } }, 0), /待機中/);
  assert.match(drawSession({ ...view, session: { ...session, phase: "idle" }, finished: true }, 0), /完了/);
  assert.match(drawSession(undefined, 0), /なし/);
});

test("件数は点の数で表し、切り替えている間は何件目かの表示に替える", () => {
  const dots = (v: SessionView) => drawSession(v, 0).match(/cy="133"/g)?.length ?? 0;
  assert.equal(dots(view), 5);
  assert.equal(dots({ ...view, waiting: 0, working: 0 }), 0);
  assert.equal(dots({ ...view, working: 30 }), 32);
  const browsing = { ...view, place: { index: 1, total: 18 } };
  assert.equal(dots(browsing), 0);
  assert.match(drawSession(browsing, 0), /2 \/ 18/);
});

test("待機中だけは動かさない", () => {
  const moves = (v: SessionView) => drawSession(v, 0.1) !== drawSession(v, 0.3);
  assert.ok(moves(view));
  assert.ok(moves({ ...view, session: { ...session, waitingFor: "input needed" } }));
  assert.ok(moves({ ...view, session: { ...session, phase: "working" } }));
  const idle: SessionView = { ...view, session: { ...session, phase: "idle" } };
  assert.ok(moves({ ...idle, finished: true }));
  assert.ok(!moves(idle));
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
