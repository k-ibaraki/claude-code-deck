import assert from "node:assert/strict";
import { test } from "node:test";
import { Cursor, rank } from "../src/board.ts";
import type { Phase, Session } from "../src/claude/sessions.ts";

const session = (pid: number, phase: Phase, since: number): Session => ({ pid, phase, since, cwd: "/" });
const pids = (sessions: Session[]) => sessions.map((s) => s.pid);

test("待ちを先に、次に新しい順に並べる", () => {
  const sessions = [session(1, "idle", 90), session(2, "waiting", 10), session(3, "working", 95), session(4, "waiting", 20)];
  assert.deepEqual(pids(rank(sessions)), [4, 2, 3, 1]);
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

test("送っている間に並びが変わっても、同じセッションを指す", () => {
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
