import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { describeProject } from "../src/claude/project.ts";

const base = mkdtempSync(join(tmpdir(), "ccd-"));
const repo = join(base, "my-app");
const git = (...args: string[]) =>
  execFileSync("git", ["-C", repo, "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...args], { encoding: "utf8" });
mkdirSync(join(repo, "src/deep"), { recursive: true });
git("init", "-q", "-b", "feat/login");
git("commit", "-q", "--allow-empty", "-m", "x");

test("下の階層からでもリポジトリ名とブランチが分かる", async () => {
  assert.deepEqual(await describeProject(join(repo, "src/deep")), { name: "my-app", branch: "feat/login" });
});

test("worktree では元のリポジトリ名を使う", async () => {
  git("worktree", "add", "-q", "-b", "fix/typo", join(base, "brisk-gazelle"));
  assert.deepEqual(await describeProject(join(base, "brisk-gazelle")), { name: "my-app", branch: "fix/typo" });
});

test("ブランチに居ないときはコミットの先頭 7 文字を出す", async () => {
  git("checkout", "-q", "--detach");
  assert.deepEqual(await describeProject(repo), { name: "my-app", branch: git("rev-parse", "HEAD").slice(0, 7) });
});

test("Git の外ではフォルダ名を使う", async () => {
  assert.deepEqual(await describeProject(base), { name: base.split("/").at(-1) });
});
