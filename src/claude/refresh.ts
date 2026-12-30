import { execFile } from "node:child_process";
import { access, constants, mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { promisify } from "node:util";
import type { UsageSnapshot } from "./usage.ts";

const run = promisify(execFile);

/** 自動で更新する間隔 */
export const AUTO_REFRESH_MS = 5 * 60_000;
/** Claude Code は取得から 60 秒ほどは使用量を取り直さない（2.1.358 で確認）。空振りしないよう少し長く待つ。 */
export const MIN_AGE_MS = 65_000;
const COMMAND_TIMEOUT_MS = 30_000;

/** updated = 新しい値になった / fresh = 今の値が最新 / failed = 取り直せなかった */
export type RefreshResult = "updated" | "fresh" | "failed";

export interface RefresherOptions {
  read: () => Promise<UsageSnapshot | undefined>;
  /** Claude Code に使用量を取り直させる */
  fetch: () => Promise<void>;
  onError: (message: string) => void;
  now?: () => number;
}

export class UsageRefresher {
  readonly #options: RefresherOptions;
  readonly #now: () => number;
  #running: Promise<RefreshResult> | undefined;
  #lastFetch = Number.NEGATIVE_INFINITY;
  #lastError = "";

  constructor(options: RefresherOptions) {
    this.#options = options;
    this.#now = options.now ?? Date.now;
  }

  get running(): boolean {
    return this.#running !== undefined;
  }

  /** 毎秒呼ばれる。失敗が続いても claude を起動し続けないよう、前回の取得からも間隔を空ける。 */
  async refreshIfDue(): Promise<void> {
    if (this.#now() - this.#lastFetch < AUTO_REFRESH_MS) return;
    const fetchedAt = (await this.#options.read())?.fetchedAt;
    if (fetchedAt === undefined || this.#now() - fetchedAt >= AUTO_REFRESH_MS) await this.refreshNow();
  }

  /** キーを押したとき。実行中なら、その結果を一緒に待つ。 */
  refreshNow(): Promise<RefreshResult> {
    this.#running ??= this.#refresh().finally(() => {
      this.#running = undefined;
    });
    return this.#running;
  }

  async #refresh(): Promise<RefreshResult> {
    const before = (await this.#options.read())?.fetchedAt;
    if (before !== undefined && this.#now() - before < MIN_AGE_MS) return "fresh";

    this.#lastFetch = this.#now();
    try {
      await this.#options.fetch();
      // claude は使用量を取れなくても正常終了することがある。取得時刻が進んだかどうかで判断する。
      const after = (await this.#options.read())?.fetchedAt;
      if (after === undefined || after === before) throw new Error("claude は正常終了したが、使用量が更新されていない");
      this.#lastError = "";
      return "updated";
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (message !== this.#lastError) this.#options.onError(message);
      this.#lastError = message;
      return "failed";
    }
  }
}

/**
 * claude の場所を探す。Stream Deck から起動されたプロセスの PATH にはシェルの設定が入っていないため、
 * よくある場所を見て、無ければログインシェルに聞く。
 */
async function locateClaude(): Promise<string> {
  for (const dir of [join(homedir(), ".local/bin"), "/opt/homebrew/bin", "/usr/local/bin"]) {
    const path = join(dir, "claude");
    if (await access(path, constants.X_OK).then(() => true, () => false)) return path;
  }
  // PATH は .zshrc に書かれていることが多く、-i が無いと読まれない。
  const lookup = run(process.env.SHELL ?? "/bin/zsh", ["-ilc", "command -v claude"], { timeout: COMMAND_TIMEOUT_MS });
  lookup.child.stdin?.end();
  const path = (await lookup.catch(() => undefined))?.stdout.trim().split("\n").at(-1);
  if (!path?.startsWith("/")) throw new Error("claude が見つからない");
  return path;
}

/** `claude -p "/usage"` を動かす。モデルは呼ばれず、使用量だけが `~/.claude.json` に書き直される。 */
export async function fetchUsage(workDir: string): Promise<void> {
  const claude = await locateClaude();
  await mkdir(workDir, { recursive: true });
  const command = run(claude, ["-p", "/usage", "--no-session-persistence"], {
    cwd: workDir,
    timeout: COMMAND_TIMEOUT_MS,
    // npm で入れた claude は node を必要とする。node は同じフォルダにあることが多い。
    env: { ...process.env, PATH: [dirname(claude), process.env.PATH].filter(Boolean).join(delimiter) },
  });
  // 標準入力を開けたままにすると、claude が入力を待つ。
  command.child.stdin?.end();
  await command;
}
