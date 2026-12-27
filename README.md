# campus3d-three

茂名职业技术学院南校区 3D 校园漫游（Three.js + Vite），独立于旧的 Cesium 版本（`campus3d-cesium`）。

## 功能

- 基于 `public/data/campus.geojson` 生成 Three.js 校园场景：31 栋建筑、连廊/台阶、道路、步道、广场、西湖/东湖/智慧泉、田径场与球场、绿地
- 程序化立面窗户贴图、屋顶分区配色、建筑阴影、场内树木（`InstancedMesh`）
- 离线 FABDEM 高程生成周边起伏地形，校园范围整平
- 交互方式：
  - 校园总览：拖动旋转、滚轮缩放、右键平移，点击建筑或标签定位
  - 开始漫游：从北门进入第一人称视角，WASD 移动、拖动转向、Shift 奔跑、空格跳跃、Esc 返回总览
  - 自由飞行：WASD 平移、E 上升、Q 下降、Shift 加速
  - 移动端触屏：左侧摇杆移动、拖动转向
  - 搜索目录、标签开关、建筑信息卡、深链（如 `#building-25`、`#scene-11`）
- 不依赖在线底图、Cesium ion 或外部瓦片

## 运行

```sh
npm install
npm run dev       # http://127.0.0.1:5173
npm run build     # 产物在 dist/
npm run preview   # 预览构建产物
```

## 数据与许可

- 建筑轮廓、场景点位、路网等来自旧项目 `campus3d-cesium` 的 `public/data/campus.geojson`
- 地形来自 `public/data/terrain.bin` / `terrain.json`（FABDEM V1-2，CC BY-NC-SA 4.0；署名、非商用、相同方式共享）
- 建筑高度/层数与室内布局包含估算，仅用于校园展示，不能用于实际导航
