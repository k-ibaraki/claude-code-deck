import type { Session } from "./claude/sessions.ts";

/** 作業を終えたことを知らせる時間 */
const FINISHED_MS = 2 * 60_000;

export function justFinished(session: Session, now: number): boolean {
  return session.finishedAt !== undefined && now - session.finishedAt < FINISHED_MS;
}

/** 待ち、終えたばかり、作業中、待機中の順に並べる。同じ状態の中では、状態が変わったのが新しい順にする。 */
export function rank(sessions: readonly Session[], now: number): Session[] {
  const order = (s: Session) => {
    if (s.phase === "waiting") return 0;
    if (justFinished(s, now)) return 1;
    return s.phase === "working" ? 2 : 3;
  };
  return sessions.toSorted((a, b) => order(a) - order(b) || b.since - a.since || a.pid - b.pid);
}

/**
 * どのセッションを表示するか。ふだんは先頭を表示し、押すと次のセッションに切り替える。
 * 最後に押してから一定時間たつと先頭に戻る。
 */
export class Cursor {
  readonly #holdMs: number;
  #pid: number | undefined;
  #until = 0;

  constructor(holdMs: number) {
    this.#holdMs = holdMs;
  }

  /** 表示する位置。切り替えている間に並びが変わっても、同じセッションを指し続ける。 */
  position(ranked: readonly Session[], now: number): { index: number; browsing: boolean } {
    const index = now < this.#until ? ranked.findIndex((s) => s.pid === this.#pid) : -1;
    return { index: Math.max(index, 0), browsing: index >= 0 };
  }

  advance(ranked: readonly Session[], now: number): void {
    if (ranked.length === 0) return;
    const next = (this.position(ranked, now).index + 1) % ranked.length;
    this.#pid = ranked[next]?.pid;
    this.#until = now + this.#holdMs;
  }
}
