# 茂名职业技术学院 · 南校区三维漫游

基于 Three.js 和 Vite 的校园导览。可搜索建筑、查看校园总览，也可步行或自由飞行。支持桌面和触屏浏览器，需要 WebGL 2。

## 快速开始

推荐使用 Node.js 22.12 或更新的 22.x 版本。在项目根目录运行：

```sh
npm ci
npm run dev
```

打开终端显示的本地地址。已有离线包时，直接打开 `exports/MMPT.html`，无需安装 Node.js。查看 [720 云实景](https://www.720yun.com/t/690jedektn3) 需要联网。

## 操作

| 模式 | 操作 |
| --- | --- |
| 校园总览 | 左键拖动旋转，右键拖动或 WASD 平移，滚轮缩放。点击建筑或搜索地点定位。 |
| 步行漫游 | WASD 移动，拖动环视，Shift 加速，空格跳跃，V 切换视角。右下角可选奶蛙、奶粉、奶龙。按住 E 或「按住笑」时，奶龙切换为搞怪奶龙，可继续跑跳，松开恢复。奶蛙和奶粉站定大笑，松开恢复移动。 |
| 自由飞行 | WASD 移动，E 上升，Q 下降，Shift 加速。 |

「卡点起势」由奶蛙或奶粉表演。选用其他角色时会临时切换为奶蛙，停止或结束后恢复原角色。

按 Esc 返回总览。触屏总览用单指平移、双指缩放和旋转；漫游时用摇杆移动、滑动转向。

## 测试与构建

- `npm test`：运行自动化测试。缺少本地全景索引时，对应检查会跳过。
- `npm run build`：生成可部署的静态网站 `dist/`。
- `npm run offline`：构建网站并生成单文件离线版 `exports/MMPT.html`。仓库不包含构建产物。

推送 `main` 或发起 PR 时，GitHub Actions（`.github/workflows/pages.yml`）会自动执行测试与构建；`main` 构建成功后发布到 GitHub Pages：<https://taohuagiao.github.io/campus3d-three/>。每次运行的 `dist/` 也会作为 artifact 保留 7 天，可在 Actions 页面下载。

[模型导出指南](docs/EXPORT.md)

## 联机与语音

打开页面即加入当前房间（默认 `main`，可用 `?room=xxx` 切换）。同一房间的玩家互相可见：显示对方的真实角色模型、名牌、位置与动作，角色大笑或卡点起势时会播放对应音效（随距离衰减）。

点击「联机」修改昵称、建房或加入房间。创建时可填 6 至 64 位密码。私人房间链接不带密码，需另行告知。最后一人离开 90 秒后或服务重启后，私人房间失效。切换房间会结束语音。步行玩家在校园平面图上可见，前往和跟随需目标主动开启，手动移动可退出跟随。

默认使用同源 `/ws`。静态站点可在构建时指定 `VITE_CAMPUS_WS=wss://你的服务域名/ws`，服务端先部署支持 `lobby=1` 的版本，并配置允许的页面来源。仅本机测试可设 `WS_HOST=127.0.0.1`。

左上角「语音」按钮开启房间内真人语音通话：基于 WebRTC P2P，信令复用 `/ws` 连接，麦克风需授权；再次点击可静音或取消静音，点击独立挂断按钮退出通话。语音按镜头距离做空间衰减，建议每房间不超过 8 人。

联机服务端在 `server/ws-server.mjs`，零依赖 Node 22+，提供 `/health` 与 `/ws?room=&name=`。本地联调：

```sh
node server/ws-server.mjs
npm run dev
```

生产环境由 Nginx Proxy Manager 把 `/ws` 反代到 `campus3d-ws` 容器，静态页面仍由 Nginx 提供。

## 数据与许可

模型仅供校园展示。道路、地形和建筑细节部分依据影像估算，不作为测绘、施工或导航依据。仓库不含原始卫星影像和全景切片。

奶蛙大笑动作改编自 [zh1z-campus](https://github.com/revalue-o/zh1z-campus)，见 [MIT 许可声明](public/licenses/zh1z-campus.txt)。

地形使用 [FABDEM V1-2](https://data.bris.ac.uk/data/dataset/s5hqmjcdj8yo2ibzi9b4ew3sn) 的局部裁剪，遵循 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)，须署名、非商业使用且相同方式共享。原始元数据见 `public/data/terrain.json`。

FABDEM is produced using Copernicus WorldDEM-30 (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA. All rights reserved. FABDEM V1-2, University of Bristol (Hawker et al., 2022).

### 联机调优与验证

- 本地使用 Node 22 启动 `node server/ws-server.mjs`，另开终端 `npm run dev`。用两个浏览器进入同一个 `?room=demo`，对照站立、起步、急停、跑跳、切换角色与回到前台。`/ws` 必须代理 WebSocket 升级；只有静态托管的站点不提供联机服务。
- 先更新服务端，再发布前端。新版使用 `/ws?v=2`，接收单条 `state` 和批量 `tick.players`；老页面仍使用单条状态。角色动作与普通位移分开调度。延迟数字是 WebSocket 往返时间（RTT），不是从按键到对方屏幕显示的时间，也不代表 WebRTC 音频延迟。
- 可用 `ALLOW_ORIGINS` 限制允许连接的页面来源，例如 `ALLOW_ORIGINS=https://campus.example.org node server/ws-server.mjs`。保留 `/health` 用于服务检查。
- 语音每房间最多 8 人（含自己）。需要 HTTPS 或 localhost 和麦克风权限。跨网直连困难时，可在应用启动前配置 `window.CAMPUS3D_ICE` 为 `RTCIceServer[]`（含 STUN 与 TURN）；TURN 使用短期凭据，不要把固定密码写入静态文件。测试时分别检查静音、取消静音、挂断、网络切换及第 9 人加入提示。
