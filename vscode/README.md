# RepoMap Explorer

Install the [RepoMap CLI](https://github.com/safeapric0t/RepoMap/releases) on PATH or set the absolute path in **repomap.executable**. This extension requires a trusted local workspace and a local browser.

Run **RepoMap: Explore Workspace** or **RepoMap: Compare With Branch** in the command palette. The CLI writes a new standalone HTML report inside VS Code workspace storage. These files include source code and Git history. Remove old reports when no longer needed. Set **repomap.history** to 0 for current files only.

For navigation back from a report, click VS Code in the file panel and enter the absolute project root once.
