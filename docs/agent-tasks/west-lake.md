# 西湖精修与总览植被｜已完成（事后补录）

- 负责人：Cherry Studio 主代理；当前无文件占用。
- 分支：`agent/west-lake-bank`，基线 `c37a456`。已快进合入本地 `main`，未推送。
- 记录性质：根据本地提交与验收结果补写，不代表开工前已在共享任务或 PR 中认领。

## 范围与提交

| 提交 | 内容 | 涉及文件 |
| --- | --- | --- |
| `d3e116f` | 西湖低护岸、岸坡、植被与水面 | `assets/landscape/west-lake/`、`src/west-lake.js`、`src/campus.js`、`src/landscape.js`、`src/main.js` |
| `6a41bca` | 全校总览固定显示轻量植被，其他模式恢复分级 | `src/main.js`、`src/vegetation.js` |
| `f62c65c` | 对数深度修复、波纹、岸线与回归测试；本轮基线 `6a41bca` | `src/survey.js`、`src/west-lake.js`、`assets/landscape/west-lake/`、`tests/campus.test.js` |

## 共享接口

- 西湖水域 `ground-28`，导航 `scene-1`。`campus.westLake.height(x,z)` 提供岸坡高度，`animate(dt,camera)` 返回是否需要重绘。自定义水面着色器需支持渲染器的对数深度缓冲。
- 植被通过 `lod.userData.overviewLevel` 指定总览非空层级。该接口影响全校，不限于西湖。
- 改岸线时同步水面、碰撞与 Blender 岸坡。先保留手工编辑成果，再依次运行 `node assets/landscape/west-lake/shore.mjs`、`blender -b -P assets/landscape/west-lake/build.py`；后者覆盖 `.blend` 和 `bank.json`。

## 验证与遗留

- 验证方法：Node.js 22 运行 `npm test`、`npm run build`；浏览器检查总览、岸边、波纹、控制台、两段步道通行和湖岸碰撞。
- `f62c65c`：构建及西湖回归测试通过。浏览器确认水面可见，步道可走，人物不能走入湖心。截图在本地 `.local-only/交付/西湖-f62c65c/`，不随仓库分发。
- 全量测试 126 通过、3 失败、1 跳过。草坡 `1231,494` 与一饭堂连接门 `z=30.65` 在基线复现；网络背压测试超时，单独复测通过。未修改这些断言。
