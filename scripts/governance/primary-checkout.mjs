import path from "node:path";
import { execFileSync } from "node:child_process";

export function primaryCheckout(root = process.cwd()) {
  try {
    const gitDir = execFileSync(
      "git",
      ["rev-parse", "--path-format=absolute", "--git-common-dir"],
      { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    ).trim();
    return path.dirname(gitDir);
  } catch {
    return path.resolve(root);
  }
}
