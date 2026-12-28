# 协作与回滚流程

适用于人工和多子代理（worker）共同改这个仓库。

## 规则

1. **一个任务一个分支**。开工前从 `main` 拉分支：`git switch -c feat/<任务短名> main`。
2. **同一时间只允许一个写入者**改同一目录，避免互相覆盖。只读侦察（scout）不限。
3. **改代码前备份**需要覆盖的文件：`cp 文件 文件.bak.$(date +%Y%m%d-%H%M%S)`（`.bak.*` 已进 `.gitignore`）。
4. **提交粒度**：一个任务一次或几次提交，提交信息写清「改了什么 / 为什么 / 怎么验证」。
5. **完成后**：跑 `npm run build`，把结果写进 `docs/VERSIONS.md`，合并到 `main` 并打标签，然后**立即 push**（`git push origin main --tags`）；任务分支也随时 `git push -u origin <分支>`，保证远端与本地一致。
6. `reference/` 是本地参考照片，**不入库**（已在 `.gitignore`），不要删除。

## 子代理派单模板

派 worker 时在任务里写死：

- 分支名：`feat/<任务短名>`
- 允许改的文件白名单
- 验收命令（至少 `npm run build`）
- 完成后必须：提交到该分支、在 `docs/VERSIONS.md` 追加一条、汇报 diff 与构建结果
- 禁止：直接提交 `main`、改 `reference/`、动其他任务分支；**push 只由主会话在合并/验收后执行**（worker 不自行 push）

## 回滚

查看某个任务的改动：

```sh
git log --oneline main..feat/<任务短名>
git diff main...feat/<任务短名>
```

丢弃某个任务（尚未合并）：

```sh
git branch -D feat/<任务短名>
```

撤销已合并的任务（保留历史，安全）：

```sh
git switch main
git revert -m 1 <合并提交或该任务的提交>
```

回到某个已发布版本：

```sh
git switch main
git reset --hard v0.1.0        # 会丢工作区改动，先确认
# 或只回滚文件：
git restore --source=v0.1.0 -- src/ public/
```

恢复误删的文件：

```sh
git restore src/campus.js      # 从当前提交恢复
git checkout v0.1.0 -- src/terrain.js   # 从指定版本恢复单个文件
```

## 已知约定

- `docs/VERSIONS.md` 是唯一版本说明来源；每次合并前追加，不覆盖历史条目。
- 标签只打在 `main` 上，`v0.1.0` 为当前基线。
