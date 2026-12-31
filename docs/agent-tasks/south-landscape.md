Codex，main，基线 c19adfe，已完成。南校区登山道、绿化与水岸，范围 src/campus.js、landscape.js 与局部环境组件。复用测绘地形、植被、碰撞。以浏览器定点截图、道路通行测试和构建验证。
补充范围：src/west-lake.js 共享水面与 src/main.js 按视锥更新，好心亭地板与入口碰撞，tests/campus.test.js。

实景依据为[校园印象](https://www.mmpt.edu.cn/xyyx.htm)和[校园风光](https://w.mmpt.edu.cn/zsw/scenery.html)。src/south-garden.js 按照片估算牌坊、题名石位置及花带密度，牌坊题字待核实。未引入外部图片资产。
10 项相关测试和生产构建通过。Chrome 151 使用 SwiftShader 核对登山道、亭内入口和水岸，未测硬件帧率。
