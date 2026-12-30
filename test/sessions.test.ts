import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createSessionReader, parseSession } from "../src/claude/sessions.ts";

const raw = { pid: process.pid, cwd: "/work/app", name: "ログイン画面の修正", nameSource: "auto", status: "busy", statusUpdatedAt: 5, startedAt: 1 };

test("状態を読み替える", () => {
  assert.equal(parseSession(raw)?.phase, "working");
  assert.equal(parseSession({ ...raw, status: "idle" })?.phase, "idle");
  assert.equal(parseSession({ ...raw, status: undefined })?.phase, "idle");
  const waiting = parseSession({ ...raw, status: "waiting", waitingFor: "permission prompt" });
  assert.equal(waiting?.phase, "waiting");
  assert.equal(waiting?.waitingFor, "permission prompt");
});

test("指示を出したことがあり、今は指示待ちのものだけ、作業を終えた時刻を持つ", () => {
  assert.equal(parseSession({ ...raw, status: "idle", promptedAt: 3 })?.finishedAt, 5);
  assert.equal(parseSession({ ...raw, status: "busy", promptedAt: 3 })?.finishedAt, undefined);
  assert.equal(parseSession({ ...raw, status: "idle" })?.finishedAt, undefined);
});

test("フォルダ名から作られただけの名前は題名にしない", () => {
  assert.equal(parseSession(raw)?.title, "ログイン画面の修正");
  assert.equal(parseSession({ ...raw, name: "app-b9", nameSource: "derived" })?.title, undefined);
});

test("必要な項目が無いものは捨てる", () => {
  for (const bad of [null, "x", {}, { pid: 1 }, { ...raw, pid: 0 }]) assert.equal(parseSession(bad), undefined);
});

test("終了したものと更新用のものを除き、書き込み途中なら前回の内容を使う", async () => {
  const dir = await mkdtemp(join(tmpdir(), "ccd-"));
  const file = join(dir, `${process.pid}.json`);
  await writeFile(file, JSON.stringify(raw));
  await writeFile(join(dir, "99999999.json"), JSON.stringify({ ...raw, pid: 99999999 }));
  await writeFile(join(dir, "1.json"), JSON.stringify({ ...raw, pid: 1, cwd: "/refresh" }));
  await writeFile(join(dir, "memo.txt"), "");
  const read = createSessionReader(dir, "/refresh");
  assert.deepEqual((await read()).map((s) => s.pid), [process.pid]);
  await writeFile(file, '{"pid": 1');
  assert.deepEqual((await read()).map((s) => s.title), ["ログイン画面の修正"]);
});

test("フォルダが無くても失敗しない", async () => {
  assert.deepEqual(await createSessionReader("/no/such/dir", "")(), []);
});
