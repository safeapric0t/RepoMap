const vscode = require("vscode");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const run = promisify(execFile);

exports.activate = (context) => {
  async function explore(compare) {
    const folders = vscode.workspace.workspaceFolders || [];
    const folder =
      folders.length === 1
        ? folders[0]
        : await vscode.window.showWorkspaceFolderPick();
    if (!folder || folder.uri.scheme !== "file") return;
    const base = compare
      ? await vscode.window.showInputBox({
          prompt: "Base branch or commit",
          value: "main",
        })
      : null;
    if (compare && !base) return;
    const config = vscode.workspace.getConfiguration("repomap");
    try {
      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: "Building RepoMap",
        },
        async () => {
          const dir = context.storageUri || context.globalStorageUri;
          await vscode.workspace.fs.createDirectory(dir);
          const output = vscode.Uri.joinPath(
            dir,
            "repomap-" + Date.now() + ".html",
          );
          const args = [
            folder.uri.fsPath,
            output.fsPath,
            "--history",
            String(Math.max(compare ? 1 : 0, config.get("history", 24))),
          ];
          if (base) args.push("--base", base);
          await run(config.get("executable", "repomap"), args, {
            windowsHide: true,
          });
          if (!(await vscode.env.openExternal(output)))
            throw Error("Cannot open " + output.fsPath);
        },
      );
    } catch (e) {
      vscode.window.showErrorMessage(
        "RepoMap: " + e.message + " Check repomap.executable in Settings.",
      );
    }
  }
  for (const [id, compare] of [
    ["repomap.explore", false],
    ["repomap.compare", true],
  ])
    context.subscriptions.push(
      vscode.commands.registerCommand(id, () => explore(compare)),
    );
};
