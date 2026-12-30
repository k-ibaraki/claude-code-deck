import type { UsageSnapshot, UsageWindow } from "../claude/usage.ts";
import { bar, fitLine, MARGIN, SIZE, text, tile } from "./svg.ts";

export type UsageKind = "fiveHour" | "week" | "models";

const TITLES: Record<UsageKind, string> = { fiveHour: "5時間", week: "週", models: "モデル別" };
const BACKGROUND = "#1d1f23";
const TRACK = "#3a3e45";
const SUB = "#a5a9b0";
const WARNING = "#f2a71b";
/** 取得からこれ以上たった値には、いつの値かを添える。 */
const STALE_AFTER_MS = 15 * 60_000;

function levelColor(percent: number, { warnAt, criticalAt }: UsageSnapshot): string {
  if (percent >= criticalAt) return "#ff6b5e";
  return percent >= warnAt ? WARNING : "#4cc38a";
}

export function formatDuration(ms: number): string {
  const minutes = Math.max(Math.ceil(ms / 60_000), 1);
  const [days, hours] = [Math.floor(minutes / 1440), Math.floor(minutes / 60) % 24];
  if (days > 0) return `${days}日${hours}時間`;
  return hours > 0 ? `${hours}時間${minutes % 60}分` : `${minutes}分`;
}

/** リセット時刻を過ぎていれば、手元の使用率は前の期間のものになる。 */
function resetText(window: UsageWindow, now: number): string {
  if (window.resetsAt === undefined) return "";
  return window.resetsAt > now ? `あと${formatDuration(window.resetsAt - now)}` : "更新待ち";
}

export function drawUsage(kind: UsageKind, snapshot: UsageSnapshot | undefined, now: number, refreshing: boolean): string {
  const age = snapshot ? now - snapshot.fetchedAt : 0;
  const header = [
    text(TITLES[kind], { x: MARGIN, y: 25, size: 17, color: SUB, anchor: "start", bold: true }),
    age > STALE_AFTER_MS ? text(`${formatDuration(age)}前`, { x: SIZE - MARGIN, y: 25, size: 12, color: WARNING, anchor: "end" }) : "",
  ];
  const footer = (content: string) => text(refreshing ? "更新中…" : content, { y: 131, size: 15, color: SUB });

  const models = snapshot?.models.slice(0, 2) ?? [];
  const main = kind === "models" ? models[0] : snapshot?.[kind];
  if (!snapshot || !main) {
    return tile(BACKGROUND, ...header, text("データなし", { y: 82, size: 18, color: SUB }), footer(snapshot ? "" : "押して取得"));
  }

  const color = (w: UsageWindow) => levelColor(w.percent, snapshot);
  const body =
    kind === "models"
      ? models.flatMap((m, i) => {
          const y = (models.length === 1 ? 74 : 56) + i * 36;
          const label = fitLine(m.model, 17, 13, 78);
          return [
            text(label.line, { x: MARGIN, y, size: label.size, color: "#ffffff", anchor: "start" }),
            text(`${Math.round(m.percent)}%`, { x: SIZE - MARGIN, y, size: 19, color: color(m), anchor: "end", bold: true }),
            bar(m.percent, y + 7, 7, color(m), TRACK),
          ];
        })
      : [
          text(`${Math.round(main.percent)}%`, { y: 81, size: 46, color: color(main), bold: true }),
          bar(main.percent, 95, 10, color(main), TRACK),
        ];
  return tile(BACKGROUND, ...header, ...body, footer(resetText(main, now)));
}
