/** キーに表示する状態。待ちは、何を待っているかで分ける。 */
export type Mood = "permission" | "input" | "working" | "finished" | "idle";

const TAU = Math.PI * 2;

/** 0〜1 の間をなめらかに往復する。turn が 1 進むと元の値に戻る。 */
export const wave = (turn: number): number => (Math.sin(TAU * turn) + 1) / 2;

/**
 * 状態を表す絵。原点を中心に、上下左右 30 ほどの大きさで描く。
 * turn は動きの 1 周のうちの位置（0〜1）。繰り返したときに動きが飛ばないよう、0 と 1 で同じ見た目にする。
 */
export const SYMBOLS: Record<Mood, (turn: number, color: string, background: string) => string> = {
  permission: bell,
  input: speechBubble,
  working: spark,
  finished: check,
  idle: moon,
};

/** 1 周に 4 往復する。中の玉は逆に振れ、大きく傾いたときに音の線が出る。 */
function bell(turn: number, color: string): string {
  const swing = Math.sin(TAU * turn * 4);
  const sound = [1, -1].map(
    (side) =>
      `<path d="M${side * 25} -22 Q${side * 33} -14 ${side * 33} -4" fill="none" stroke="${color}" stroke-width="4.5" stroke-linecap="round" stroke-opacity="${Math.abs(swing).toFixed(2)}"/>`,
  );
  return (
    `${sound.join("")}<g transform="rotate(${(24 * swing).toFixed(1)} 0 -24)">` +
    `<path d="M0 -24 C13 -24 17 -14 17 -3 C17 8 20 11 24 15 L-24 15 C-20 11 -17 8 -17 -3 C-17 -14 -13 -24 0 -24 Z" fill="${color}"/>` +
    `<circle cx="${(-8 * swing).toFixed(1)}" cy="21" r="5.5" fill="${color}"/><circle cx="0" cy="-25" r="4" fill="${color}"/></g>`
  );
}

/** 吹き出しごと 1 周に 2 回跳ね、着地で少しつぶれる。中の点は、左から順に弾む。 */
function speechBubble(turn: number, color: string, background: string): string {
  const height = Math.abs(Math.sin(TAU * turn));
  const squash = Math.max(0.25 - height, 0) * 0.6;
  const dots = [0, 1, 2].map((i) => {
    const lift = 8 * Math.max(Math.sin(TAU * (turn * 2 - i / 6)), 0);
    return `<circle cx="${(i - 1) * 14}" cy="${(-3 - lift).toFixed(1)}" r="5" fill="${background}"/>`;
  });
  return (
    `<g transform="translate(0 ${(5 - 15 * height).toFixed(1)}) scale(${(1 + squash).toFixed(2)} ${(1 - squash).toFixed(2)})">` +
    `<path d="M-20 -22 H20 Q28 -22 28 -14 V8 Q28 16 20 16 H-4 L-14 26 V16 H-20 Q-28 16 -28 8 V-14 Q-28 -22 -20 -22 Z" fill="${color}"/>${dots.join("")}</g>`
  );
}

/** 6 本の線が、長さを交互に変えながら回る。1 周で 120 度進み、長短の並びも元に重なる。 */
function spark(turn: number, color: string): string {
  return [0, 1, 2, 3, 4, 5]
    .map((i) => {
      const angle = TAU * (i / 6 + turn / 3);
      const length = 17 + 10 * wave(turn * 2 + i / 2);
      const point = (radius: number) => [Math.cos(angle) * radius, Math.sin(angle) * radius].map((v) => v.toFixed(1));
      const [[x1, y1], [x2, y2]] = [point(5), point(length)];
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="8" stroke-linecap="round"/>`;
    })
    .join("");
}

/** チェックの外側で、輪が広がりながら消える。 */
function check(turn: number, color: string, background: string): string {
  return (
    `<circle cx="0" cy="0" r="${(22 + 10 * turn).toFixed(1)}" fill="none" stroke="${color}" stroke-width="3" stroke-opacity="${(1 - turn).toFixed(2)}"/>` +
    `<circle cx="0" cy="0" r="22" fill="${color}"/>` +
    `<path d="M-10 1 L-3 9 L11 -8" fill="none" stroke="${background}" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>`
  );
}

/** 待機中は目を引く必要が無いので、動かさない。 */
function moon(_turn: number, color: string): string {
  return `<path d="M8 -20 A21 21 0 1 0 20 12 A17 17 0 0 1 8 -20 Z" fill="${color}"/>`;
}
