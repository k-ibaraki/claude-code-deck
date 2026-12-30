import type { Project } from "../claude/project.ts";
import type { Phase, Session } from "../claude/sessions.ts";
import { fitLine, MARGIN, SIZE, text, tile, wrap } from "./svg.ts";

/** 待ちのキーだけ背景を明るくして、離れていても気づけるようにする。 */
const STYLE: Record<Phase, { background: string; ink: string; sub: string; accent: string }> = {
  waiting: { background: "#f2a71b", ink: "#1c1300", sub: "#4a3500", accent: "#1c1300" },
  working: { background: "#0f2a47", ink: "#ffffff", sub: "#a9c3de", accent: "#6cb6ff" },
  idle: { background: "#1d1f23", ink: "#ffffff", sub: "#a5a9b0", accent: "#c3c7ce" },
};

function phaseLabel(session: Session): string {
  if (session.phase === "working") return "作業中";
  if (session.phase === "idle") return "待機中";
  return session.waitingFor?.includes("permission") ? "許可待ち" : "入力待ち";
}

export interface SessionView {
  session: Session;
  project: Project;
  waiting: number;
  working: number;
  /** 押して送っている間だけ、何件目かを出す。 */
  place?: { index: number; total: number };
}

export function drawSession(view: SessionView | undefined): string {
  const width = SIZE - MARGIN * 2;
  if (!view) {
    const { background, sub } = STYLE.idle;
    return tile(background, text("セッション", { y: 68, size: 18, color: sub }), text("なし", { y: 94, size: 18, color: sub }));
  }

  const { session, project, waiting, working, place } = view;
  const style = STYLE[session.phase];
  const name = fitLine(project.name, 17, 13, width);
  const detail = wrap(session.title ?? project.branch ?? "", 17, width, 2);
  const footer = place ? `${place.index + 1} / ${place.total}` : `待ち${waiting}・作業中${working}`;
  return tile(
    style.background,
    text(name.line, { y: 23, size: name.size, color: style.sub }),
    ...detail.map((line, i) => text(line, { y: (detail.length === 1 ? 57 : 47) + i * 21, size: 17, color: style.ink })),
    text(phaseLabel(session), { y: 105, size: 26, color: style.accent, bold: true }),
    text(footer, { y: 133, size: 15, color: style.sub }),
  );
}
