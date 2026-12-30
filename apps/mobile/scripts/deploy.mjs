// Đăng apps/mobile/dist lên nhánh gh-pages (GitHub Pages). Chạy qua `npm run deploy:mobile` ở gốc repo.
// Commit dựng thẳng từ dist bằng index tạm, nên không chuyển nhánh hay đụng tới thư mục đang làm.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "../../..");
const DIST = join(import.meta.dirname, "../dist");
const tmp = mkdtempSync(join(tmpdir(), "nihongo-deploy-"));
const git = (args, options) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], ...options }).trim();

try {
  // Code chưa commit mà đăng lên thì không biết trang đang chạy bản nào.
  if (git(["status", "--porcelain", "--", "apps", "packages"])) throw new Error("Còn thay đổi chưa commit trong apps/ hoặc packages/. Commit rồi chạy lại.");
  for (const file of ["index.html", "seed.bin"]) if (!existsSync(join(DIST, file))) throw new Error(`Thiếu dist/${file}. Thiếu seed.bin thì chạy: npm run seed:mobile`);

  git(["fetch", "origin", "gh-pages"]);
  const live = git(["rev-parse", "FETCH_HEAD"]);
  const dist = { cwd: DIST, env: { ...process.env, GIT_DIR: git(["rev-parse", "--absolute-git-dir"]), GIT_WORK_TREE: DIST, GIT_INDEX_FILE: join(tmp, "index") } };
  git(["-c", "core.autocrlf=false", "add", "--all", "--force", "."], dist);
  const tree = git(["write-tree"], dist);
  if (tree === git(["rev-parse", `${live}^{tree}`])) console.log("Trang đã là bản này, không có gì để đăng.");
  else {
    const commit = git(["commit-tree", tree, "-p", live, "-m", `deploy(mobile): build from ${git(["rev-parse", "--short", "HEAD"])}`]);
    git(["push", "origin", `${commit}:refs/heads/gh-pages`]);
    console.log("Đã đăng. Trang cập nhật sau vài phút: https://hoasama.github.io/nihongo-app/");
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
