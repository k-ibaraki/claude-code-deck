import type { Project } from "../claude/project.ts";
import type { Session } from "../claude/sessions.ts";
import { fitLine, MARGIN, mix, SIZE, text, tile, wrap } from "./svg.ts";
import { type Mood, SYMBOLS, wave } from "./symbols.ts";

interface Style {
  label: string;
  background: string;
  /** 指定すると、背景がこの色との間で点滅する。 */
  flash?: string;
  ink: string;
  accent: string;
  /** 件数の点の色 */
  waitingDot: string;
  workingDot: string;
}

const ON_DARK = { ink: "#ffffff", waitingDot: "#f2a71b", workingDot: "#6cb6ff" };
/** 待ちのキーだけ背景を明るくして点滅させ、離れていても気づけるようにする。 */
const WAITING = { background: "#f2a71b", flash: "#ffd76a", ink: "#1c1300", accent: "#1c1300", waitingDot: "#1c1300", workingDot: "#2563a8" };

const STYLES: Record<Mood, Style> = {
  permission: { ...WAITING, label: "許可待ち" },
  input: { ...WAITING, label: "入力待ち" },
  working: { ...ON_DARK, label: "作業中", background: "#0f2a47", accent: "#6cb6ff" },
  finished: { ...ON_DARK, label: "完了", background: "#0b3b24", accent: "#4cd98f" },
  idle: { ...ON_DARK, label: "待機中", background: "#1d1f23", ink: "#c3c7ce", accent: "#8b919b" },
};

export interface SessionView {
  session: Session;
  project: Project;
  /** 作業を終えたばかりか */
  finished: boolean;
  waiting: number;
  working: number;
  /** 押して切り替えている間だけ、何件目かを出す。 */
  place?: { index: number; total: number };
}

function moodOf({ session, finished }: SessionView): Mood {
  if (session.phase === "working") return "working";
  if (session.phase === "idle") return finished ? "finished" : "idle";
  return session.waitingFor?.includes("permission") ? "permission" : "input";
}

/** 待ちと作業中の件数を、点の数で表す。多いときは、幅に収まるように詰める。 */
function countDots({ waiting, working }: SessionView, style: Style): string {
  const colors = [...Array<string>(waiting).fill(style.waitingDot), ...Array<string>(working).fill(style.workingDot)];
  const gap = Math.min(13, (SIZE - MARGIN * 2) / colors.length);
  return colors
    .map((color, i) => {
      const x = SIZE / 2 + (i - (colors.length - 1) / 2) * gap;
      return `<circle cx="${x.toFixed(1)}" cy="133" r="${Math.min(4, gap * 0.4).toFixed(1)}" fill="${color}"/>`;
    })
    .join("");
}

/** turn は動きの 1 周のうちの位置（0〜1）。 */
export function drawSession(view: SessionView | undefined, turn: number): string {
  if (!view) {
    const { background, accent } = STYLES.idle;
    return tile(background, text("セッション", { y: 68, size: 18, color: accent }), text("なし", { y: 94, size: 18, color: accent }));
  }

  const { session, project, place } = view;
  const mood = moodOf(view);
  const style = STYLES[mood];
  const background = style.flash ? mix(style.background, style.flash, wave(turn * 2)) : style.background;
  const width = SIZE - MARGIN * 2;
  const name = fitLine(project.name, 17, 13, width);
  const detail = wrap(session.title ?? project.branch ?? "", 17, width, 2);
  return tile(
    background,
    text(name.line, { y: 26, size: name.size, color: style.ink }),
    ...detail.map((line, i) => text(line, { y: (detail.length === 1 ? 60 : 50) + i * 21, size: 17, color: style.ink })),
    `<g transform="translate(28 105) scale(0.6)">${SYMBOLS[mood](turn, style.accent, background)}</g>`,
    text(style.label, { x: 53, y: 112, size: 20, color: style.accent, anchor: "start", bold: true }),
    place ? text(`${place.index + 1} / ${place.total}`, { y: 137, size: 15, color: style.ink }) : countDots(view, style),
  );
}
