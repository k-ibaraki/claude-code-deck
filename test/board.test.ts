import assert from "node:assert/strict";
import { test } from "node:test";
import { Cursor, justFinished, rank } from "../src/board.ts";
import type { Phase, Session } from "../src/claude/sessions.ts";

const session = (pid: number, phase: Phase, since: number): Session => ({ pid, phase, since, cwd: "/" });
const pids = (sessions: Session[]) => sessions.map((s) => s.pid);

const finished = (pid: number, at: number): Session => ({ ...session(pid, "idle", at), finishedAt: at });

test("待ち、終えたばかり、作業中、待機中の順に並べ、同じ状態では新しい順にする", () => {
  const sessions = [session(1, "idle", 90), session(2, "waiting", 10), session(3, "working", 50), session(4, "waiting", 20), finished(5, 40), session(6, "working", 60)];
  assert.deepEqual(pids(rank(sessions, 100)), [4, 2, 5, 6, 3, 1]);
});

test("終えてから時間がたつと、作業中のものより後ろに下がる", () => {
  const sessions = [finished(1, 1000), session(2, "working", 500)];
  assert.deepEqual(pids(rank(sessions, 2000)), [1, 2]);
  assert.deepEqual(pids(rank(sessions, 200_000)), [2, 1]);
});

test("作業を終えてから 2 分間だけ、終えたばかりとみなす", () => {
  const done = finished(1, 1000);
  assert.ok(justFinished(done, 120_999));
  assert.ok(!justFinished(done, 121_000));
  assert.ok(!justFinished(session(1, "idle", 1000), 1001));
});

test("押すたびに次へ進み、最後の次は先頭に戻る", () => {
  const ranked = [session(1, "idle", 3), session(2, "idle", 2)];
  const cursor = new Cursor(100);
  assert.deepEqual(cursor.position(ranked, 0), { index: 0, browsing: false });
  cursor.advance(ranked, 0);
  assert.deepEqual(cursor.position(ranked, 50), { index: 1, browsing: true });
  cursor.advance(ranked, 50);
  assert.deepEqual(cursor.position(ranked, 60), { index: 0, browsing: true });
});

test("切り替えている間に並びが変わっても、同じセッションを指す", () => {
  const [a, b, c] = [session(1, "idle", 3), session(2, "idle", 2), session(3, "waiting", 9)];
  const cursor = new Cursor(100);
  cursor.advance([a, b], 0);
  assert.equal(cursor.position([c, a, b], 10).index, 2);
});

test("時間がたつか、そのセッションが終わると先頭に戻る", () => {
  const ranked = [session(1, "idle", 3), session(2, "idle", 2)];
  const cursor = new Cursor(100);
  cursor.advance(ranked, 0);
  assert.deepEqual(cursor.position(ranked, 100), { index: 0, browsing: false });
  cursor.advance(ranked, 200);
  assert.deepEqual(cursor.position(ranked.slice(0, 1), 210), { index: 0, browsing: false });
  cursor.advance([], 300);
});
