// Audit helper (loaded by run.sh only): opens each file in OWNERSHIP_FILES in turn and waits for the ownership
// script's first paint of it (its entry in the stats file), then writes OWNERSHIP_DONE: per file, the ms from showing
// it to that paint (null if none came within 90 s).
const vscode = require("vscode");
const fs = require("fs");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function painted(file) {
  const stats = process.env.SERPENTINE_DARK_OWNERSHIP_STATS;
  if (!stats || !fs.existsSync(stats)) return false;
  try {
    return file in JSON.parse(fs.readFileSync(stats, "utf8"));
  } catch {
    return false;
  }
}

exports.activate = async () => {
  const files = JSON.parse(process.env.OWNERSHIP_FILES || "[]");
  if (!files.length || !process.env.OWNERSHIP_DONE) return;
  const report = {};
  for (const file of files) {
    const shown = Date.now();
    await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(file));
    while (Date.now() - shown < 90000 && !painted(file)) await sleep(100);
    report[file] = painted(file) ? Date.now() - shown : null;
  }
  await sleep(1000);
  fs.writeFileSync(process.env.OWNERSHIP_DONE, JSON.stringify(report, null, 1));
};
