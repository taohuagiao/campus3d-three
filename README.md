# 茂名职业技术学院 · 南校区

用 Three.js 和 Vite 构建的三维校园。下载工程包后，直接用支持 WebGL 2 的现代浏览器打开 `exports/MMPT.html`。地形、几何数据、程序和导览缩略图都包含在网页内。打开 720 云实景需要联网。

## 正门和校园路网

点击「智慧广场」或在地址后加 `#wisdom-plaza` 可查看下沉广场。「到这里」落在外圈高侧，从人行道沿弧形阶梯向内下行到场底，再上低舞台。弧线拟合自地图，11 级、每级约 16 厘米、舞台高约 18 厘米为照片估算，并非实测。

点击「北门」查看正门，或在地址后加 `#scene-11`。从校名石左右两侧进入，穿过门岗后沿中央校道向南走，到丁字路口向西通往智慧广场，向东通往宿舍区和运动场。正门俯视图见 `exports/MMPT-Gate.png`，全校鸟瞰见 `exports/MMPT.png`。

本版结合[星图地球卫星图](https://datacloud.geovisearth.com/map#x=12353406.618792431,y=2447965.136356847,g=17.833561049480792,l=2,t=2D,a=0,m=0,p=0,b=0,v=0)、正门航拍、校方正面照片及球场和校园航拍核对。以原项目的 18 级影像像素为坐标系，按地面可见的墙脚、路缘和球场边界校正。树下小径和被楼顶挡住的边线为推估。两处校门外只绘出临近路段，保留独立的校园边界。

建筑群及道路控制点见 `src/survey.js`，正门景墙、门卫室、雨棚和花坛见 `src/entrance.js`。地面数据包括 32 段校内车道、6 段校外道路和接驳段、66 段步道及 7 处山路与平台。平面图、行走碰撞和导出模型共用校正后的数据。

## 二饭堂旁的广场

丁字路口南侧有沿街人行道。广场比人行道中心高约 2.5 米。沿人行道向西到二饭堂旁的铺地，或向东走到球场方向的上坡路，从二食堂侧上 15 级台阶进入广场（估算高差 2.55 米），再上另一侧台阶到球场方向的校道。南端以红色宣传牌和花池收口，正面不通往山脚步道。面向宣传牌时，右侧保留通往二饭堂的步道。网页地址末尾加 `#square-end` 可查看。广场形状及楼梯位置见 `src/survey.js`，踏步、挡墙和步行高度见 `src/entry-square.js`。俯视和斜视图见 `exports/MMPT-Square.png`、`exports/MMPT-Square-Stairs.png`。

## 正门到东区宿舍的坡道

从正门进入，沿中央车道缓升至丁字路口。向东转入 3 号运动场西侧的校道，经过二饭堂旁的花园，继续上坡到球场和总配电房。沿配电房北侧山径向西可走到好心亭。山腰红砖主路经三角岔口、草地小平台旁接四教东侧步道，不直接进入智慧广场。沿挡墙背后的是另一条山脚路。亭旁另有林间小径通往图书馆后山步道。路线参照手绘航拍校正，树冠下的弯道及踏步尺寸为估算。参见 `exports/MMPT-Uphill.png` 和 `exports/MMPT-Terraces.png`。

`src/terraces.js` 用项目 FABDEM 数据估算高差，再按航拍划分平台。以正门为零点，模型中二饭堂约高 3 米，东区宿舍约高 6 米，3 号运动场两层分别约高 9.75 米和 10.6 米，总配电房地坪约高 11.6 米、屋面约高 16.6 米，好心亭亭基下的地面约高 17.5 米。标高用于表现相对位置，未做现场测量。

## 图书馆东北角

从图书馆东侧绕到楼后铺砖庭院，沿毛石挡墙上 18 级台阶，在平台左转再上 7 级，接到沿北立面向西延伸的林荫道。庭院和小道相差约 4 米，级数、平台尺寸和高差均按照片估算。楼梯、栏杆和挡墙见 `src/library-rear.js`。两处视角和斜俯视图见 `exports/MMPT-Library-Rear.png`、`exports/MMPT-Library-Walk.png` 和 `exports/MMPT-Library-Corner.png`。

## 3 号运动场

从北门朝南看，丁字路口过去约 5 米开始上坡。沿球场近端的路向左上坡，转过左下角出口沿宿舍一侧先走约 5.5 米平路，再向远端下坡。靠近北门的两场与远端四场之间设三处 10 级台阶，高差约 1.7 米，楼梯之间为红边草坡，坡脚设排水沟。绿色围网设两处出入口。宿舍侧保留角门，配电房侧仅在台阶下方的低层球场开门，配电房和篮球场之间的小路沿围网直行至球场南端，路旁设树列和红色挡墙。台阶下方的弯道与普通校道共用铺面。坡长、台阶和围网尺寸按截图和描述估算。

南端宿舍侧弯道与球场之间为连续毛石护坡，上下道路通过西南角配电房侧的红砖台阶相连。从下层路直上 17 级，经水平平台后向右偏转再上 10 级，接入配电房和球场之间的直路。高差约 4.6 米，位置、尺寸与级数按标注及照片估算。直接在网页地址末尾加 `#court-bend` 看弯道、`#power-lane` 看配电房侧直路、`#power-stairs` 看红砖台阶、`#power-downhill` 看下层弯道、`#court-gate` 看低层球场入口。楼梯和护坡分别见 `src/power-steps.js` 与 `src/court-bend.js`。

位置见 `src/survey.js`，坡度见 `src/terraces.js`，围网和平台台阶见 `src/courts.js`。渲染图为 `exports/MMPT-Courts.png` 和 `exports/MMPT-Courts-Gate.png`。

## 奶龙与奶蛙

选择「步行漫游」或地点卡片的「到这里」进入第三人称。拖动可自由环视，只有移动才改变角色朝向，停下后镜头不会自动回正。站定后按住 E 或右下角的「按住笑」，奶龙会保持当前朝向跃起，在薄荷色和淡金色光粒中变成奶蛙，约 0.35 秒后落地大笑。提前松开会从当前进度反向过渡，完整回变约 0.25 秒，移动或跳跃打断时最多 0.15 秒。松开、移动、跳跃或切换模式都会停止笑声并恢复原角色。按 V 可切换第一人称，第一人称下大笑会临时切回跟随视角。飞行模式仍使用 E 上升。

奶龙根据用户提供的参考图建模，变身使用用户提供的 `public/models/frog.glb`。大笑采用 [zh1z-campus 的动作代码](https://github.com/revalue-o/zh1z-campus/blob/41c26c72f776da0346d7846ecf9bc3a0d4cd0549/src/laugh-pose.js)（[MIT](public/licenses/zh1z-campus.txt)），用音频时钟驱动 7.75 秒捧腹、弯腰、换气循环，静音时按动画时间播放。笑声使用用户提供的 `public/audio/laugh.mp3`，点击「有声」可切换静音。旧版小青龙仍可通过 `node scripts/export-dragon.mjs` 单独导出。

## 浏览校园

- 选择北门、图书馆、西湖、好心亭、运动场或宿舍区的缩略图，也可以播放六站导览。
- 总览下左键拖动旋转，右键拖动或 WASD 平移，滚轮朝指针平滑缩放，双击拉近。触屏单指平移、双指缩放和旋转。总览中心和飞行分别允许越出校园约 30 米和 50 米，步行保留校门和公交站周边。点击楼体、标签或搜索结果定位，从地点卡片进入步行。可用 `#building-25`、`#scene-11` 等地址片段直达地点。
- 步行时用 WASD 移动（6 米/秒）、拖动环视、Shift 加速（13 米/秒）、空格跳跃。飞行时用 E 上升、Q 下降。按 Esc 返回总览。触屏设备使用摇杆和拖动手势。
- 点击小地图打开平面图，可载入本地卫星图并调节轮廓透明度。卫星图须与原项目的 1994 × 1523 像素裁图具有相同地理范围、方向及投影。单纯缩放其他截图会导致错位。

## 修改与验证

推荐使用 Node.js 22.12 或更高的 22.x 版本。先运行 `npm ci` 安装依赖。

```sh
npm run dev
npm test
npm run build
npm run offline
```

`npm run build` 生成静态网站 `dist/`，`npm run offline` 额外生成单文件网页。全景索引核对测试使用本地文件 `reference/pano-720yun/scenes.json`，工程包中不含此文件，该项会跳过。

- `public/data/campus.geojson` 保留旧 Cesium 工程的基础数据。修改卫星影像上的控制点、路网与水岸时编辑 `src/survey.js`。运行时和模型导出时各从基础数据独立校正一次。避免将导出结果再作为输入。
- `src/campus.js`、`architecture.js`、`landscape.js` 生成建筑、地面和景观。`src/terrain-field.js` 计算行走面和建筑地基。`src/visits.js` 设置机位、落点与实景链接。
- `exports/MMPT.geojson` 是校正后可用于 GIS 核对的图层。`exports/MMPT.glb` 是静态模型。`exports/MMPT.blend` 包含贴图、日光、总览和六个导览机位。Blender 内修改模型不会同步到网页生成脚本。

## 可选的模型导出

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

## 参考与适用范围

参考 [zh1z-campus](https://github.com/revalue-o/zh1z-campus) 和 [DUT-Modeling](https://github.com/ruihong1109-ctrl/DUT-Modeling) 的校园展示方式。空间定位依据原项目的 Web Mercator 影像裁图，结合[南校区 720 云全景](https://www.720yun.com/t/690jedektn3)核对地标。部分地点共用区域实景或南校区航拍。工程包不含卫星影像、实景照片或全景切片。

模型仅覆盖南校区室外。影像描线存在视差，楼高、立面细节、植被和部分道路为估算。北门到东区宿舍、好心亭一带分层建模，其余校内区域仍以平地为主。仅用于校园展示，不能作为测绘、施工或导航依据。

地形使用 [FABDEM V1-2](https://data.bris.ac.uk/data/dataset/s5hqmjcdj8yo2ibzi9b4ew3sn) 的局部裁剪，遵循 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)，须署名、非商业使用且相同方式共享。原始元数据见 `public/data/terrain.json`。

FABDEM is produced using Copernicus WorldDEM-30 (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA. All rights reserved. FABDEM V1-2, University of Bristol (Hawker et al., 2022).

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
