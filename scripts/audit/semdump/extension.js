// Throwaway: ask the active semantic-token provider (Pylance) for tokens of the listed files and write them to disk.
const vscode = require("vscode");
const fs = require("fs");
const path = require("path");

const CONFIG = path.join(__dirname, "config.json");

async function tokensFor(uri) {
  for (let attempt = 0; attempt < 90; attempt++) {
    const legend = await vscode.commands.executeCommand("vscode.provideDocumentSemanticTokensLegend", uri);
    const tokens = await vscode.commands.executeCommand("vscode.provideDocumentSemanticTokens", uri);
    if (legend && tokens && tokens.data && tokens.data.length) return { legend, data: Array.from(tokens.data) };
    await new Promise((r) => setTimeout(r, 1000));
  }
  return null;
}

exports.activate = async () => {
  if (!fs.existsSync(CONFIG)) return;
  const { files, out, delay = 0 } = JSON.parse(fs.readFileSync(CONFIG, "utf8"));
  // Servers that answer before their project has loaded (rust-analyzer) need `delay` seconds first.
  await new Promise((r) => setTimeout(r, delay * 1000));
  const result = {};
  const legends = {};
  for (const file of files) {
    const uri = vscode.Uri.file(file);
    const doc = await vscode.workspace.openTextDocument(uri);
    await vscode.window.showTextDocument(doc);
    const got = await tokensFor(uri);
    if (!got) { result[file] = null; continue; }
    legends[file] = got.legend;
    const tokens = [];
    let line = 0, char = 0;
    for (let i = 0; i < got.data.length; i += 5) {
      const [dLine, dChar, length, typeIdx, modBits] = got.data.slice(i, i + 5);
      line += dLine;
      char = dLine ? dChar : char + dChar;
      const modifiers = got.legend.tokenModifiers.filter((_, bit) => Math.floor(modBits / 2 ** bit) % 2); // >31 modifiers: no bit ops
      const text = doc.lineAt(line).text.slice(char, char + length);
      tokens.push({ line: line + 1, char, length, text, type: got.legend.tokenTypes[typeIdx], modifiers });
    }
    result[file] = tokens;
  }
  fs.writeFileSync(out, JSON.stringify(result, null, 1));
  fs.writeFileSync(out + ".legend.json", JSON.stringify(legends, null, 1));
};
