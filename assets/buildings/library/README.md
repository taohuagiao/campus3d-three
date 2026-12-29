# 南校区图书馆 · 外观资产

[可编辑工程](library.blend) / [Three.js 单体](library.glb) / [实景对照](reference-board.jpg)

在独立查看器选择「打开本地」，载入 library.glb。使用 GLTFLoader 时直接加入 gltf.scene，保持比例 1。Y 向上、+Z 朝南、+X 朝东。原点为主体占地基准中心地面。南门轴局部 XZ 为 (12, 21.279)，按原项目 libraryDoor 定位时根节点 XZ 为 (-62.28996, 19.475497)，Y 对齐现场地坪。不要另按包含台阶的包围盒居中。未接入主校园。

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
