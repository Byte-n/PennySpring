---
name: git-workflow
description: 创建分支或 worktree、提交、rebase、合并、压缩与推送。只读检查不使用。
---

# Git Workflow

## 开始前

- 用 `git status --short`、`git branch --show-current`、`git worktree list`、`git rev-parse HEAD`
  确认当前 worktree、分支与基线。
- 不假设 `origin/main` 是基线；新分支从当前本地分支的 HEAD 创建。
- 推送前必须征询用户确认。

## 分支与 worktree

- 日常小改动可在当前分支提交；需要隔离的多步骤、实验性或跨包改动使用功能分支和 worktree。
- 本仓约定：worktree 目录 `.worktrees/*`，分支名称 `worktrees/{feature}`。
- 优先使用平台原生 worktree 工具；没有原生工具时按 `using-git-worktrees` skill 的流程创建，并把目录固定为
  `.worktrees/`。
- 完成合并后退出并移除 worktree；功能分支仅本地维护，除非协作需要。

## 提交

- 提交遵循 Conventional Commits：`type(scope?): 中文描述`；类型为
  `feat`、`fix`、`refactor`、`docs`、`chore`、`build`、`test`。
- 一个提交只表达一个独立主题；完成一个任务即提交，不批量补提交。
- 不对已推送的提交执行 amend；不强制推送。
- 署名尾注必须使用本次实际参与者的真实、可验证身份；不得照抄历史署名或猜测姓名、工具名与邮箱。无法确认时省略该尾注。

## 同步、合并与推送

- 合入目标分支前先 rebase，再 fast-forward；主干保持线性，不产生 merge commit。
- 提交模型采用双轨：
  - 普通任务：在分支内完成并提交，合并前按用户确认压缩为一条记录。
  - 经 `phase-workflow` 的多任务交付：收口时压缩为计划、实施、收尾三个提交，顺序固定，不保留任务级提交。
- 同步远程时不得用远程分支替换当前本地分支的基线。
- 推送前征询用户确认；永远不强推 `main` 或 `master`。

## 安全

- 不修改 git config。
- 不跳过 hook、不使用 `--no-verify` 或关闭签名。
- 不执行 `reset --hard`、`checkout --`、`clean -f`、`branch -D` 等破坏性操作，除非用户明确要求。
- 不提交密钥、令牌、`.env` 或凭据文件；发现时先提示用户。

## 汇报

报告当前分支、基线提交、本次提交、rebase/merge 结果与验证命令结果；说明是否已推送、是否还有未提交改动。
