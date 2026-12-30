import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

/** waiting = 自分の対応を待っている / working = 作業中 / idle = 指示待ち */
export type Phase = "waiting" | "working" | "idle";

export interface Session {
  pid: number;
  cwd: string;
  /** Claude Code が付けた題名、または自分で付けた名前。フォルダ名から作られただけの名前は含めない。 */
  title?: string;
  phase: Phase;
  /** 何を待っているか。例: "permission prompt"、"input needed" */
  waitingFor?: string;
  /** 今の状態になった時刻（ミリ秒） */
  since: number;
  /** 作業を終えて指示待ちに戻った時刻。作業中や、まだ何も頼んでいないセッションには無い。 */
  finishedAt?: number;
}

const PHASES: Record<string, Phase> = { waiting: "waiting", busy: "working", running: "working" };

export function parseSession(raw: unknown): Session | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const r = raw as Record<string, unknown>;
  if (typeof r.pid !== "number" || r.pid <= 0 || typeof r.cwd !== "string") return undefined;

  const named = typeof r.name === "string" && r.name.trim() !== "" && r.nameSource !== "derived";
  const since = [r.statusUpdatedAt, r.updatedAt, r.startedAt].find((t) => typeof t === "number") ?? 0;
  const phase = PHASES[String(r.status)] ?? "idle";
  return {
    pid: r.pid,
    cwd: r.cwd,
    title: named ? (r.name as string).trim() : undefined,
    phase,
    waitingFor: typeof r.waitingFor === "string" ? r.waitingFor : undefined,
    since,
    // promptedAt は、一度でも指示を出したセッションにだけある。
    finishedAt: phase === "idle" && typeof r.promptedAt === "number" ? since : undefined,
  };
}

/** 異常終了したセッションのファイルは残るので、プロセスがあるかを確かめる。 */
function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "EPERM";
  }
}

/**
 * Claude Code が書く `<pid>.json` を読む関数を作る。
 * `ignoredCwd` は使用量の更新用に自分で動かす claude の作業フォルダで、一覧から除く。
 */
export function createSessionReader(dir: string, ignoredCwd: string): () => Promise<Session[]> {
  // 書き込みの途中を読むと JSON が壊れて見える。そのときは前回の内容を使い、表示が一瞬消えるのを防ぐ。
  let previous = new Map<string, Session>();

  return async () => {
    const files = (await readdir(dir).catch(() => [])).filter((f) => /^\d+\.json$/.test(f));
    const current = new Map<string, Session>();
    await Promise.all(
      files.map(async (file) => {
        let session: Session | undefined;
        try {
          session = parseSession(JSON.parse(await readFile(join(dir, file), "utf8")));
        } catch {
          session = previous.get(file);
        }
        if (session && session.cwd !== ignoredCwd && isAlive(session.pid)) current.set(file, session);
      }),
    );
    previous = current;
    return [...current.values()];
  };
}
