// Audit helper: asks the active semantic-token provider for tokens of the listed files and writes them to disk.
// When `shots` is also present in config.json (used by capture-ports.sh), steps through each file in a single warm
// VS Code session, waits for its ownership paint (if applicable), captures its screenshot via `import`, and dumps
// semantic tokens for the files in `files` before writing `done`.
const vscode = require("vscode");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const CONFIG = path.join(__dirname, "config.json");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function painted(file) {
  const stats = process.env.SERPENTINE_DARK_OWNERSHIP_STATS;
  if (!stats || !fs.existsSync(stats)) return false;
  try {
    return file in JSON.parse(fs.readFileSync(stats, "utf8"));
  } catch {
    return false;
  }
}

async function tokensFor(uri, maxAttempts = 90) {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const legend = await vscode.commands.executeCommand("vscode.provideDocumentSemanticTokensLegend", uri);
    const tokens = await vscode.commands.executeCommand("vscode.provideDocumentSemanticTokens", uri);
    if (legend && tokens && tokens.data && tokens.data.length) return { legend, data: Array.from(tokens.data) };
    await sleep(1000);
  }
  return null;
}

function decodeTokens(doc, got) {
  const tokens = [];
  let line = 0;
  let char = 0;
  for (let i = 0; i < got.data.length; i += 5) {
    const [dLine, dChar, length, typeIdx, modBits] = got.data.slice(i, i + 5);
    line += dLine;
    char = dLine ? dChar : char + dChar;
    const modifiers = got.legend.tokenModifiers.filter((_, bit) => Math.floor(modBits / 2 ** bit) % 2);
    const text = doc.lineAt(line).text.slice(char, char + length);
    tokens.push({ line: line + 1, char, length, text, type: got.legend.tokenTypes[typeIdx], modifiers });
  }
  return tokens;
}

exports.activate = async () => {
  if (!fs.existsSync(CONFIG)) return;
  const { files = [], out, delay = 0, shots, display, done } = JSON.parse(fs.readFileSync(CONFIG, "utf8"));
  // Servers that answer before their project has loaded (rust-analyzer) need `delay` seconds first.
  if (delay) await sleep(delay * 1000);

  const result = {};
  const legends = {};

  if (shots?.length) {
    const wantTokens = new Set(files);
    const disp = display || process.env.DISPLAY || ":9";
    for (let idx = 0; idx < shots.length; idx++) {
      const shot = shots[idx];
      const uri = vscode.Uri.file(shot.file);
      const doc = await vscode.workspace.openTextDocument(uri);
      await vscode.window.showTextDocument(doc);
      if (shot.waitForPaint) {
        const limitMs = (shot.wait ?? 60) * 1000;
        const start = Date.now();
        while (Date.now() - start < limitMs && !painted(shot.file)) await sleep(200);
      }
      if (wantTokens.has(shot.file)) {
        const got = await tokensFor(uri, idx === 0 ? 90 : 20);
        if (got) {
          legends[shot.file] = got.legend;
          result[shot.file] = decodeTokens(doc, got);
        } else {
          result[shot.file] = null;
        }
      }
      // Give VS Code a moment to paint decorations and settle layout before capturing.
      await sleep(1500);
      fs.mkdirSync(path.dirname(shot.out), { recursive: true });
      const args = ["-display", disp, "-window", "root"];
      if (shot.resize) args.push("-resize", shot.resize);
      args.push(shot.out);
      execFileSync("import", args);
    }
  } else {
    for (const file of files) {
      const uri = vscode.Uri.file(file);
      const doc = await vscode.workspace.openTextDocument(uri);
      await vscode.window.showTextDocument(doc);
      const got = await tokensFor(uri);
      if (!got) {
        result[file] = null;
        continue;
      }
      legends[file] = got.legend;
      result[file] = decodeTokens(doc, got);
    }
  }

  if (out && files.length) {
    fs.writeFileSync(out, JSON.stringify(result, null, 1));
    fs.writeFileSync(out + ".legend.json", JSON.stringify(legends, null, 1));
  }
  if (done) fs.writeFileSync(done, "ok\n");
};
