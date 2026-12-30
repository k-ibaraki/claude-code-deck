import { readFile, stat } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";

export interface Project {
  name: string;
  branch?: string;
}

const readTrimmed = (path: string) => readFile(path, "utf8").then((s) => s.trim(), () => undefined);

/** フォルダからリポジトリ名とブランチを調べる。Git の外ではフォルダ名を返す。 */
export async function describeProject(cwd: string): Promise<Project> {
  for (let dir = cwd; ; dir = dirname(dir)) {
    const dotGit = join(dir, ".git");
    const found = await stat(dotGit).catch(() => undefined);
    if (found) return describeRepository(dir, found.isDirectory() ? dotGit : await linkedGitDir(dir, dotGit));
    if (dir === dirname(dir)) return { name: basename(cwd) || cwd };
  }
}

/** worktree とサブモジュールでは `.git` がファイルで、本体の場所が書いてある。 */
async function linkedGitDir(dir: string, dotGit: string): Promise<string> {
  const target = (await readTrimmed(dotGit))?.match(/^gitdir:\s*(.+)$/m)?.[1];
  return target ? resolve(dir, target) : dotGit;
}

async function describeRepository(root: string, gitDir: string): Promise<Project> {
  const [head, commonDir] = await Promise.all([readTrimmed(join(gitDir, "HEAD")), readTrimmed(join(gitDir, "commondir"))]);
  // worktree のフォルダ名は作業ごとに変わるので、元のリポジトリの名前を使う。
  const main = commonDir ? resolve(gitDir, commonDir) : undefined;
  const name = main ? basename(main) === ".git" ? basename(dirname(main)) : basename(main, ".git") : basename(root);
  return { name, branch: head?.match(/^ref: refs\/heads\/(.+)$/)?.[1] ?? head?.slice(0, 7) };
}
