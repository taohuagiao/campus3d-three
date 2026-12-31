Codex，main 基线 656a59c，已完成。范围 src/storeys.js、宿舍与教学楼和食堂楼梯、专项测试（含一饭堂旧路线）及宿舍快照。保留 floor 和 blocked 接口，通过楼层剖切及上下楼测试验证。
补充范围为 assets/components/teaching/build_campus.py 及教学楼 1–4 号的 campus.json、campus.blend、网页 GLB，核对加载后楼梯。
13 项专项检查通过（其中一饭堂旧坐标用例改按 dining-plan 后单独复测），生产构建通过。Chromium 实走 5 号宿舍至二楼并进房，核对四栋教学楼正式 GLB 和代表性楼层剖面。独立手工食堂外壳和实景外墙保留。
