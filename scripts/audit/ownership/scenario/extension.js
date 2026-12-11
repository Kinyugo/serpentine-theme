// Audit helper (loaded by run.sh with HELPER=scenario): an editing session against the ownership script. FILES are
// <main> <hidden>: main is typed in and saved, hidden is shown once and then edited unseen. Writes OWNERSHIP_DONE with
// the language-server requests each phase cost (from the stats hook's .requests file) and main's paint times.
// It edits and saves real files: run it on a copy (project.sh).
const vscode = require("vscode");
const fs = require("fs");

const STATS = process.env.SERPENTINE_DARK_OWNERSHIP_STATS;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const read = (file) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {});
const delta = (before, after) =>
  Object.fromEntries(Object.keys(after).map((key) => [key.replace(/^vscode\./, ""), after[key] - (before[key] ?? 0)]));
// First line inside a method or function body: inserting a comment there changes no definition.
const bodyLine = (document) => document.getText().split("\n").findIndex((line) => /^\s+def /.test(line)) + 1;

async function measure(work) {
  const before = read(`${STATS}.requests`);
  await work();
  return delta(before, read(`${STATS}.requests`));
}

exports.activate = async () => {
  const [mainFile, hiddenFile] = JSON.parse(process.env.OWNERSHIP_FILES || "[]");
  if (!hiddenFile || !process.env.OWNERSHIP_DONE) return;
  const main = await vscode.workspace.openTextDocument(mainFile);
  let editor = await vscode.window.showTextDocument(main);
  for (let i = 0; i < 240 && !(mainFile in read(STATS)); i++) await sleep(500);
  await sleep(3000);
  const report = {};

  report.typeAndSaveX10 = await measure(async () => {
    for (let i = 0; i < 10; i++) {
      await editor.edit((edit) => edit.insert(new vscode.Position(bodyLine(main), 0), `# note ${i}\n`));
      await sleep(1500);
      await main.save();
      await sleep(1500);
    }
  });

  const hidden = await vscode.workspace.openTextDocument(hiddenFile);
  await vscode.window.showTextDocument(hidden);
  await sleep(4000);
  report.tabBack = await measure(async () => {
    editor = await vscode.window.showTextDocument(main);
    await sleep(2000);
  });

  report.hiddenBodyEditsX5 = await measure(async () => {
    for (let i = 0; i < 5; i++) {
      const edit = new vscode.WorkspaceEdit();
      edit.insert(hidden.uri, new vscode.Position(bodyLine(hidden), 0), `# hidden note ${i}\n`);
      await vscode.workspace.applyEdit(edit);
      await sleep(1500);
    }
  });

  report.mainPaintsMs = read(STATS)[mainFile]?.paints;
  fs.writeFileSync(process.env.OWNERSHIP_DONE, JSON.stringify(report, null, 1));
};
