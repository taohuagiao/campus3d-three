main 基线 ef62faa。六至九号实训楼分专业规划，沿用原外立面、门厅与交通。范围 src/storeys.js、实训模块、tests/campus.test.js。验证门洞、碰撞、浏览器与构建。

四栋沿用八号楼窗带、花架和砖色，src/architecture.js 跳过旧立面。src/training-rooms.js 中的 programs 按楼层和开间分配用途，内部 ID 5 至 8 对应楼号 6 至 9。根据用户全景缩略图推定布局，设备为示意模型。实训楼通过 trainingId 和 roomsAt(零起算层号) 查询房间。保留原门厅、天井、楼梯和导航，新增首层专业房间快捷入口。
已完成。逐层门洞、楼梯、入口、快捷位置及模型数据检查通过，生产构建通过，Chrome SwiftShader 核对外墙和六处室内视角。
