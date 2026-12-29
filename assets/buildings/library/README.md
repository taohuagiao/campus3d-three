# 南校区图书馆 · 外观资产

[可编辑工程](library.blend) / [Three.js 单体](library.glb) / [实景对照](reference-board.jpg)

在独立查看器选择「打开本地」，载入 library.glb。使用 GLTFLoader 时直接加入 gltf.scene，保持比例 1。Y 向上、+Z 朝南、+X 朝东。原点为主体占地基准中心地面。南门轴局部 XZ 为 (12, 21.279)，按原项目 libraryDoor 定位时根节点 XZ 为 (-62.28996, 19.475497)，Y 对齐现场地坪。不要另按包含台阶的包围盒居中。主校园使用下述外壳版本。

## 内容与限制

- 沿用四层立面、双天井、附楼、双后梯、雨棚和入口高框。按 facade-data.json 的 172 个预留单元布置框、横梃、玻璃及入口门组，补齐南侧高窗、拉手和部分窗后遮帘。钢管扶手、花池压边、塔顶管口与后墙外机按照片近似。外机集中在航拍左侧即东翼。排水走向、支架、遮帘状态及设备数量和规格缺少近照，属估算。未确认独立设备房，保留已有屋顶体块。
- 主体比例与坐标沿用 BLOCKOUT.md 和 FACADE.md。东西端窗扇数量、附楼连接、坡道长度、后门落差和馆名字体仍待核实。模型用于外观展示，未布置家具、植被或道路，未制作室内导航碰撞。
- 纹理由脚本生成。六组颜色和切线法线 PNG 内嵌于两个文件。外墙小方砖约 100 mm，红砖面约 200 × 100 mm。玻璃采用低粗糙度与 Alpha 混合，反射受宿主环境光影响，非光学折射模拟。若有环境贴图，建议设置 scene.environment。透明件不宜投射整块不透明阴影。
- Blender 中按原分组及 Frames、Glazing、Shades、Doors、Guardrails、Services、Trim 编辑。重复网格联动，独立改形前请设为单用户。GLB 只保留按材质合并的 19 个网格，104,976 个三角面，10,899,532 字节。外包宽、深、高约 137.044 × 61.515 × 29.385 米。
- previews/final 下的 front、rear、left、right、perspective、closeup 是原模型查看器实际加载导出件后的截图，隐藏了操作面板与网格。已检查六视角、嵌入贴图、几何范围、重复及退化三角面与法线方向。可见构件经目检，未做全体构件之间的实体干涉分析。

## 重新生成

在项目根目录使用 Blender 5.3.1，依赖同目录的 library-facade.blend 和 facade-data.json。脚本重写最终工程、GLB 和纹理，保留阶段文件。截图需通过查看器另行获取。

```sh
blender -b -t 10 --python-exit-code 1 -P assets/buildings/library/scripts/build_library.py
```

## 主校园接入

在项目根目录执行 `blender -b --python-exit-code 1 -P assets/buildings/library/scripts/export_campus.py`。脚本读取已保存的 library.blend，按构件名剔除与校园重复的楼板、隔墙和门组，补楼板端面，按材质合批并用顶点色保留玻璃和遮帘色差。仅写 public/models/buildings/library.glb。修改构件命名后需同步筛选规则。

新增建筑时将自包含 GLB 放在 public/models/buildings，在 src/building-registry.js 登记地点 ID、相对路径、米制坐标、相对地坪高度、弧度角、比例、入口和保留组。可选 collision 接入原有 interiors 接口，fallback.trim 指定保留组内需要隐藏的旧外观。离线单文件还需在 scripts/offline.mjs 登记路径。加载成功后切换外观和拾取列表，失败保留原建筑。campus.buildingsReady 返回各项卸载函数，卸载时恢复原建筑并释放 GLB 资源。

| 版本 | 字节 | 几何三角面 | 材质 | 绘制调用 |
|---|---:|---:|---:|---:|
| 独立精细版 | 10,899,532 | 104,976 | 19 | 24 |
| 校园外壳 | 10,015,260 | 90,096 | 14 | 14 |

Chromium 中使用校园 WebGLRenderer 分别将两份完整入镜的 GLB 单独绘制，读取 renderer.info.render.calls，不含阴影和校园其他对象。透明双面改为单遍绘制。两版均内嵌 12 张贴图。校园版检查未发现重复三角面、零面积面或顶点法线与面方向冲突。

[运行截图](previews/integrated/) 覆盖总览、四面、入口、第一人称及入馆。主门轴对齐测绘点，原大厅和楼层逻辑继续使用。四层外观与旧六层交互楼层未逐层重排，东西端与旧碰撞轮廓约有 1.4 米偏差。后梯按估计高度增加行走面，后门未开通。未逐房间验证。
