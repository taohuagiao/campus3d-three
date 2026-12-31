# campus3d-three 协作指南

适用于本仓库内的开发 Agent。优先遵循用户当前任务和所改目录内更具体的约定。默认用中文交接。

## 多人并行

任务登记：优先在共享任务或 PR 中认领。没有共享任务或 PR 时，可在 `docs/agent-tasks/` 下按任务名各建一份 Markdown，避免并行编辑同一台账。开工时写明负责人、状态、基线、分支、文件范围、共享接口和验证计划；交接时补充提交、验证结果与遗留问题。事后补录须注明，不视为事前认领。未推送的记录仅在本地可见。

格式示例：[西湖精修交接](docs/agent-tasks/west-lake.md)。

1. 开工先看 `git status -sb`、`git branch --show-current`、`git log -3 --oneline` 和相关文件的 `git diff`、`git diff --cached`。在共享任务或 PR 中认领范围，写明基线提交、计划修改的文件、共享接口和验证方式。
2. 每个任务优先用独立分支和工作树。下面以体育馆为例，请换成自己的唯一任务名。若依赖尚未合入的改动，用协作者约定的提交替换 origin/main。

   ```bash
   git fetch origin main
   git worktree add -b agent/gym-entry ../campus3d-gym-entry origin/main
   cd ../campus3d-gym-entry
   npm ci
   npm run dev -- --port 5183 --strictPort
   ```

   各工作树选不同端口。已有可用依赖和服务时优先复用。共享工作树中不要切换分支、清理依赖、停止他人服务或覆盖他人未提交文件。
3. 同时修改同一模块时，先约定函数签名、坐标、资源路径和调用方。功能写在各自模块，指定一位集成人员修改共享入口、注册表和公共测试。遇到未预期的并发改动，先重读差异并保留对方工作，冲突无法判定时再协调。
4. 不同任务分别提交。只暂存自己修改的路径，同文件混有他人工作时按块暂存并核对差异。不要使用全仓暂存、强推、硬重置或清理未跟踪文件。二进制资产由一人生成，冲突时合并源配置后重建。

## 按需定位

- 网页从 index.html 进入 src/main.js。独立查看器从 model-viewer.html 进入 src/model-viewer.js，按需读取 exports/buildings 和 exports/library。
- npm run model 导出校园，npm run model -- --buildings 导出建筑，npm run offline 生成离线页。先查 docs/EXPORT.md 的画布依赖和覆盖提示，保留手工编辑成果。
- 先用 git ls-files 和文件大小定位。默认跳过 node_modules、dist、.local-only 和二进制文件。仅在实景核对、导出或视觉验收时按区域打开 reference、exports、预览及对比截图。

## 修改入口

| 范围 | 优先查看 |
| --- | --- |
| 校园组装、地面和碰撞 | src/campus.js、src/survey.js、src/terraces.js、src/terrain.js |
| 建筑、门厅和楼层 | src/building-registry.js、src/building-loader.js、src/buildings.js、src/entry-halls.js、src/storeys.js |
| 校门、广场和运动区 | src/entrance.js、src/entry-square.js、src/wisdom-plaza.js、src/courts.js、src/sports.js、src/landscape.js |
| 导航和漫游 | src/visits.js、src/controls.js、src/main.js |
| 多人同步和语音 | src/net.js、src/voice.js、tests/net-*.test.js、tests/voice.test.js |

- 保留地点 ID 和导航关联。测绘像素通过 src/survey.js 的 local 转为米制坐标，Three.js 使用 Y 轴向上。改变场地时同步核对视觉表面、floorAt、碰撞、入口和传送落点。
- 优先复用 assets/components 下的构件和现有材质。源文件及配置放 assets，网页建筑模型放 public/models/buildings。替换外观时保留加载失败回退，加载成功后避免新旧外观重叠。
- 区分实景与模型预览，说明估算部分。只生成任务需要的资产和截图。不要提交密钥、个人绝对路径、临时日志、依赖目录或无关构建产物。

## 验证与交接

使用 Node.js 22，与 .github/workflows/pages.yml 一致。在仓库根目录按改动选择检查，例如：

```bash
node --test --test-name-pattern='体育馆|看台中央|围网' tests/campus.test.js
node --test tests/net-*.test.js tests/voice.test.js
git diff --check
git diff --cached --check
git diff --cached --stat
```

- 视觉改动用浏览器打开实际校园，检查远近景、第一人称通行、控制台和资源请求。保存有变化的关键视角，说明未验证部分。
- 集成时按任务范围检查 npm test 和 npm run build 的结果。遇到失败先对照基线，区分既有问题和本次回归，不要跳过断言或放宽阈值来消除红叉。
- 交接写明分支、提交编号、改动范围、接口变化、测试结果、截图路径与遗留问题。仅在用户授权后推送。发布前核对远端和全部待推送提交，远端有新提交时先协调合并。分别确认远端提交、Actions 构建和 Pages 部署状态。
