/** キー画像の一辺。Stream Deck が機種に合わせて縮小する。 */
export const SIZE = 144;
export const MARGIN = 9;
const FONT = "Helvetica Neue, Hiragino Sans, sans-serif";

const WIDE = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff01-\uff60\uffe0-\uffe6]|\p{Extended_Pictographic}/u;
/** 行頭に置かない文字 */
const NOT_AT_START = /^[、。，．・：；？！ー…）」』】〕ぁぃぅぇぉっゃゅょァィゥェォッャュョ)\]!?,.:;]/u;
const graphemes = new Intl.Segmenter("ja", { granularity: "grapheme" });

/** 文字幅の見積もり（全角を 1 とする）。Helvetica の幅を、はみ出さないよう少し広めに取っている。 */
function widthOf(char: string): number {
  if (WIDE.test(char) || char === "…") return 1;
  if (/[ijlI|!'.,:;/\s]/.test(char)) return 0.3;
  if (/[ftr()[\]-]/.test(char)) return 0.36;
  if (/[ckmsvxyzJ]/.test(char)) return char === "m" ? 0.88 : 0.53;
  return /[MW@%]/.test(char) ? 1 : /[A-Zw#&]/.test(char) ? 0.77 : 0.58;
}

/** 先頭から何文字入るか */
function fitting(chars: readonly string[], em: number): number {
  let used = 0;
  const overflow = chars.findIndex((c) => (used += widthOf(c)) > em);
  return overflow < 0 ? chars.length : overflow;
}

function canBreak(chars: readonly string[], at: number): boolean {
  const [left, right] = [chars[at - 1], chars[at]];
  if (left === undefined || right === undefined || NOT_AT_START.test(right)) return false;
  return WIDE.test(left) || WIDE.test(right) || /[\s\-/_.]/.test(left);
}

/** 幅に収まるように折り返す。最後の行からあふれた分は「…」にする。 */
export function wrap(text: string, fontSize: number, width: number, maxLines: number): string[] {
  const em = width / fontSize;
  let rest = [...graphemes.segment(text.replace(/\s+/g, " ").trim())].map((s) => s.segment);
  const lines: string[] = [];
  while (rest.length > 0) {
    let end = fitting(rest, em);
    if (end < rest.length && lines.length === maxLines - 1) {
      lines.push(`${rest.slice(0, fitting(rest, em - 1)).join("").trimEnd()}…`);
      break;
    }
    if (end < rest.length) {
      // 区切りの良い位置まで戻す。戻りすぎて行の半分も使えないときは、文字の途中で切る。
      let at = end;
      while (at > end / 2 && !canBreak(rest, at)) at--;
      if (at > end / 2) end = at;
    }
    end = Math.max(end, 1);
    lines.push(rest.slice(0, end).join("").trim());
    rest = rest.slice(end);
    if (rest[0] === " ") rest = rest.slice(1);
  }
  return lines;
}

/** 1 行に収める。文字を minSize まで縮めても入らなければ「…」にする。 */
export function fitLine(content: string, maxSize: number, minSize: number, width: number): { line: string; size: number } {
  for (let size = maxSize; ; size--) {
    const [line = "", ...rest] = wrap(content, size, width, 2);
    if (rest.length === 0) return { line, size };
    if (size <= minSize) return { line: wrap(content, size, width, 1)[0] ?? "", size };
  }
}

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export interface TextOptions {
  y: number;
  size: number;
  color: string;
  x?: number;
  anchor?: "start" | "middle" | "end";
  bold?: boolean;
}

export function text(content: string, { y, size, color, x = SIZE / 2, anchor = "middle", bold = false }: TextOptions): string {
  const weight = bold ? 700 : 400;
  return `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" fill="${color}">${escape(content)}</text>`;
}

export function bar(percent: number, y: number, height: number, color: string, track: string): string {
  const full = SIZE - MARGIN * 2;
  const filled = (full * Math.min(Math.max(percent, 0), 100)) / 100;
  const rect = (w: number, fill: string) =>
    `<rect x="${MARGIN}" y="${y}" width="${w.toFixed(1)}" height="${height}" rx="${height / 2}" fill="${fill}"/>`;
  return rect(full, track) + (filled > 0 ? rect(Math.max(filled, height), color) : "");
}

/** 2 つの色（#rrggbb）を混ぜる。ratio が 0 なら from、1 なら to になる。 */
export function mix(from: string, to: string, ratio: number): string {
  const channel = (color: string, at: number) => Number.parseInt(color.slice(at, at + 2), 16);
  const mixed = [1, 3, 5].map((at) => Math.round(channel(from, at) + (channel(to, at) - channel(from, at)) * ratio));
  return `#${mixed.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

export function tile(background: string, ...body: string[]): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}"><rect width="${SIZE}" height="${SIZE}" fill="${background}"/>${body.join("")}</svg>`;
}
