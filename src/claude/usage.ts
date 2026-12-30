import { readFile, stat } from "node:fs/promises";

export interface UsageWindow {
  percent: number;
  resetsAt?: number;
}

export interface ModelUsage extends UsageWindow {
  model: string;
}

export interface UsageSnapshot {
  fetchedAt: number;
  fiveHour?: UsageWindow;
  week?: UsageWindow;
  /** 使用率の高い順 */
  models: ModelUsage[];
  /** 色を変える境目（%） */
  warnAt: number;
  criticalAt: number;
}

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (typeof v === "object" && v !== null ? (v as Json) : {});
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

function toWindow(percent: unknown, resetsAt: unknown): UsageWindow | undefined {
  const p = num(percent);
  if (p === undefined) return undefined;
  return { percent: p, resetsAt: typeof resetsAt === "string" ? num(Date.parse(resetsAt)) : undefined };
}

/** `~/.claude.json` の中身から使用量を取り出す。契約にない枠は null で入っているので、無いものとして扱う。 */
export function parseUsage(config: unknown): UsageSnapshot | undefined {
  const cache = obj(obj(config).cachedUsageUtilization);
  const fetchedAt = num(cache.fetchedAtMs);
  if (fetchedAt === undefined) return undefined;

  const u = obj(cache.utilization);
  const models: ModelUsage[] = [];
  for (const limit of Array.isArray(u.limits) ? u.limits.map(obj) : []) {
    const model = obj(obj(limit.scope).model).display_name;
    const window = toWindow(limit.percent, limit.resets_at);
    if (typeof model === "string" && model !== "" && window) models.push({ model, ...window });
  }

  const [fiveHour, week, meter] = [obj(u.five_hour), obj(u.seven_day), obj(u.meter)];
  return {
    fetchedAt,
    fiveHour: toWindow(fiveHour.utilization, fiveHour.resets_at),
    week: toWindow(week.utilization, week.resets_at),
    models: models.sort((a, b) => b.percent - a.percent),
    warnAt: num(meter.warning) ?? 75,
    criticalAt: num(meter.critical) ?? 90,
  };
}

/** 設定ファイルは数百 KB あるので、更新されたときだけ読み直す。 */
export function createUsageReader(path: string): () => Promise<UsageSnapshot | undefined> {
  let readMtime = -1;
  let snapshot: UsageSnapshot | undefined;

  return async () => {
    try {
      const { mtimeMs } = await stat(path);
      if (mtimeMs !== readMtime) {
        snapshot = parseUsage(JSON.parse(await readFile(path, "utf8")));
        readMtime = mtimeMs;
      }
    } catch {
      // 書き込みの途中など。前回の値を返し、次の周期で読み直す。
    }
    return snapshot;
  };
}
