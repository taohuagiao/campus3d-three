# 模型导出

在项目根目录完成 `npm ci` 后执行以下命令。导出文件位于 `exports/`，不随仓库分发。修改 Blender 文件不会同步到网页。

## 校园模型

以下命令会覆盖同名导出文件。保留自行修改过的 Blender 文件时，请先另存。生成中文标牌建议安装 Noto Serif CJK SC 和 Noto Sans CJK SC。导出脚本还支持用 CANVAS_MODULE 指定已安装的画布模块入口。

```sh
npm install --no-save --package-lock=false @napi-rs/canvas
npm run model
blender --factory-startup -b -noaudio -t 6 --python-exit-code 1 --python scripts/blender.py
```

如需更新网页缩略图，用 ImageMagick 转换六张渲染图后重新打包。

```sh
for i in 1 2 3 4 5 6; do magick exports/view-$i.png -resize 320 -quality 86 public/views/$i.webp; done
npm run offline
```

本地具备原始裁图时可运行 `node scripts/compare.mjs ../campus3d-cesium/reference_clean.png` 生成卫星叠图，仅供本地校核。

## 建筑模型独立查看及导出

`exports/buildings/` 存放 19 栋建筑与两条连廊。直接打开 `Buildings.html` 可隔离查看楼栋及构件。`Buildings.blend` 按楼栋分组，`Buildings.glb` 保留组团相对位置，分栋 GLB 的原点移至该栋水平外包范围的中心。显示地面统一采用零标高。每栋采用外观模型，未建室内。

```sh
node scripts/view-buildings.mjs
node scripts/export-model.mjs --buildings
blender --factory-startup -b -noaudio -t 6 --python-exit-code 1 --python scripts/buildings.py
```

第二步与全校 GLB 导出共用画布模块。第三步生成可编辑工程和八张 PNG。设置环境变量 MMPT_DRAFT=1 时只在临时目录输出试渲染。楼体和连廊构件见 `src/buildings.js`，台阶与标牌见 `src/architecture.js`。

外观参考来自本地 `reference/mmpt/official/`、`reference/mmpt/scenery/`。临湖 4 号教学楼弧窗的楼号、遮挡立面、层高及细部尺寸为估算。

### 图书馆南入口

打开 `exports/library/Library.html`，选择「楼梯侧面」或「首层玻璃门」。单体工程、GLB 和四张渲染图收在 `exports/Library.zip`。楼梯与首层通道共用 `src/library-entry.js` 的几何参数，步行时由上一帧脚底高度区分上下两条路线。两跑暂各设 14 级，平台进深 2.8 米。门位、尺寸及圆柱间距按照片估算。

完成上方建筑模型导出后，运行以下命令生成单体预览、提取可编辑工程和整理模型文件。

```bash
node scripts/view-buildings.mjs --library
blender --factory-startup -b -noaudio exports/buildings/Buildings.blend --python-exit-code 1 --python scripts/library-only.py
cp exports/buildings/图书馆.glb exports/library/Library.glb
cp exports/buildings/{Library,Portal,Library-Stairs,Library-Doors}.png exports/library/
(cd exports/library && zip -q -4 ../Library.zip README.txt Library.html Library.blend Library.glb Library.png Portal.png Library-Stairs.png Library-Doors.png)
```
