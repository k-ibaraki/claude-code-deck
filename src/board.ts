import type { Session } from "./claude/sessions.ts";

/** 自分の対応を待っているものを先に、その中では状態が変わったのが新しい順に並べる。 */
export function rank(sessions: readonly Session[]): Session[] {
  const waitingFirst = (s: Session) => (s.phase === "waiting" ? 0 : 1);
  return sessions.toSorted((a, b) => waitingFirst(a) - waitingFirst(b) || b.since - a.since || a.pid - b.pid);
}

/**
 * どのセッションを表示するか。ふだんは先頭を表示し、押すと次へ送る。
 * 最後に押してから一定時間たつと先頭に戻る。
 */
export class Cursor {
  readonly #holdMs: number;
  #pid: number | undefined;
  #until = 0;

  constructor(holdMs: number) {
    this.#holdMs = holdMs;
  }

  /** 表示する位置。送っている間に並びが変わっても、同じセッションを指し続ける。 */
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
