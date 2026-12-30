import streamDeck from "@elgato/streamdeck";
import { homedir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { Cursor, justFinished, rank } from "./board.ts";
import { describeProject } from "./claude/project.ts";
import { fetchUsage, UsageRefresher } from "./claude/refresh.ts";
import { createSessionReader } from "./claude/sessions.ts";
import { createUsageReader } from "./claude/usage.ts";
import { drawSession, type SessionView } from "./draw/session.ts";
import { drawUsage, type UsageKind } from "./draw/usage.ts";
import { ImageKey } from "./keys.ts";

const PLUGIN = "com.k-ibaraki.claude-code-deck";
const POLL_MS = 1000;
const BROWSE_HOLD_MS = 10_000;
/** セッションキーの絵を動かす間隔と、動きの 1 周の長さ。静止画を続けて送り、動いて見せる。 */
const FRAME_MS = 125;
const LOOP_MS = 2000;

const CLAUDE_DIR = join(homedir(), ".claude");
const REFRESH_DIR = join(CLAUDE_DIR, ".streamdeck-usage");

const readSessions = createSessionReader(join(CLAUDE_DIR, "sessions"), REFRESH_DIR);
const readUsage = createUsageReader(join(homedir(), ".claude.json"));
const cursor = new Cursor(BROWSE_HOLD_MS);
const refresher = new UsageRefresher({
  read: readUsage,
  fetch: () => fetchUsage(REFRESH_DIR),
  onError: (message) => streamDeck.logger.warn(`使用量を更新できませんでした: ${message}`),
});

const sessionKey = new ImageKey(`${PLUGIN}.session`, {
  onAppear: updateSession,
  onPress: async () => {
    const now = Date.now();
    cursor.advance(rank(await readSessions(), now), now);
    await updateSession();
  },
});

const usageKeys = (["fiveHour", "week", "models"] satisfies UsageKind[]).map((kind) => ({
  kind,
  key: new ImageKey(`${PLUGIN}.usage-${kind === "fiveHour" ? "five-hour" : kind}`, {
    onAppear: showUsage,
    onPress: async ({ action }) => {
      const result = refresher.refreshNow();
      await showUsage();
      await ((await result) === "failed" ? action.showAlert() : action.showOk());
      await showUsage();
    },
  }),
}));

let sessionView: SessionView | undefined;

async function updateSession(): Promise<void> {
  if (!sessionKey.visible) return;
  const now = Date.now();
  const sessions = rank(await readSessions(), now);
  const { index, browsing } = cursor.position(sessions, now);
  const session = sessions[index];
  sessionView = session && {
    session,
    project: await describeProject(session.cwd),
    finished: justFinished(session, now),
    waiting: sessions.filter((s) => s.phase === "waiting").length,
    working: sessions.filter((s) => s.phase === "working").length,
    place: browsing ? { index, total: sessions.length } : undefined,
  };
  await showSession();
}

/** 動かない状態では毎回同じ絵になり、ImageKey が送らずに済ませる。 */
async function showSession(): Promise<void> {
  if (sessionKey.visible) await sessionKey.show(drawSession(sessionView, (Date.now() % LOOP_MS) / LOOP_MS));
}

async function showUsage(): Promise<void> {
  if (!usageKeys.some(({ key }) => key.visible)) return;
  const snapshot = await readUsage();
  await Promise.all(usageKeys.map(({ kind, key }) => key.show(drawUsage(kind, snapshot, Date.now(), refresher.running))));
}

for (const key of [sessionKey, ...usageKeys.map(({ key }) => key)]) streamDeck.actions.registerAction(key);
await streamDeck.connect();

// 送れなかったときは下の毎秒の処理でも失敗し、そちらで記録するので、ここでは何もしない。
setInterval(() => void showSession().catch(() => {}), FRAME_MS);

for (;;) {
  // 使用量キーが見えていないときは、claude を起動しない。
  if (usageKeys.some(({ key }) => key.visible)) void refresher.refreshIfDue();
  for (const result of await Promise.allSettled([updateSession(), showUsage()])) {
    if (result.status === "rejected") streamDeck.logger.error("表示を更新できませんでした", result.reason);
  }
  await sleep(POLL_MS);
}
