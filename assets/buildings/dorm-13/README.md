# 13 号宿舍楼样板

项目测绘 building-23，双翼围合，主体包络 78.422 × 55.822 m，6 层，女儿墙顶 24.6 m。以占地外包框中心地坪为原点，Blender +Y 向北，GLB +Z 向南，校园 XZ 为 (-217.84, 233.628)。屋面附属物最高 26.19 m，楼梯底板最低 -0.151 m。放置时按地坪对齐。

外观参考南校区宿舍建筑群宣传照、校园宿舍区照片及用户提供的球场、湖岸和航拍视图。照片不能单独确认楼号。按同型楼估算首层架空，层高 4.22 m，二至六层 3.83 m。每翼 18 开间（约 4.36 m），扣除各一处楼梯，每层 34 间，共 170 间。阳台深 1.88 m，内廊宽 2.32 m。房号、楼梯、东入口、设备及水箱布置为推定。未细化首层管理用房、屋面管线和室内家具，未套用其他楼的商铺。

从仓库根目录运行，需 Blender 5.3、ImageMagick、Noto 字体和仓库内共用纹理。

```sh
blender -b -t 8 --python-exit-code 1 -P assets/buildings/dorm-13/scripts/build_dorm.py
```

修改 dorm-config.json。两翼均从阳台面向内院，开间下标从本翼左端 0 开始，北翼旋转 180°。connections 为两侧连廊的 X 区间，单位米，从西边界起算。楼梯开间应避开退台。meshFloors 按实际楼层编号，acBays 按开间下标，两项默认空。晾晒变化由 seed 控制。构件在 assets/components/dorm，复用 teaching 的 Kit、楼梯、栏墙、外机和女儿墙。

BLEND 保留链接网格和内嵌纹理。GLB 合并门牌并用 EXT_mesh_gpu_instancing，需支持该扩展的 GLTFLoader。独立查看器实测 278008 三角面、26 材质，12 张内嵌图片。网格对象由 19363 降至 196，其中 178 组实例。previews 为项目 model-viewer.html 加载 GLB 后的截图，front 朝南立面，court 为内院。本样板未接入主场景。
