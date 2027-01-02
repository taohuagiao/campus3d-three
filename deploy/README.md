# 静态部署

Node 22 执行 npm ci 和 npm run build。发布 dist，先同步带指纹的资源，最后原子替换 index.html。保留上一版资源供已打开的页面使用。不要使用删除旧资源的同步选项。离线包需单独构建。

自建 Nginx 可按现有站点配置合并 campus-nginx.conf，避免重复定义 location 与 gzip。子目录部署需同步调整路径。沿用站点的 HTTPS、HTTP/2、mime.types 和 /ws 配置，nginx -t 通过后再重载。GitHub Pages 使用平台的缓存及压缩配置。

验收时检查 HTML 可重新验证，带指纹的资源返回长期缓存头，缺失的 GLB 返回 404。弱网下可先漫游，失败时点击“重试失败建筑”。首屏进度按处理阶段显示，建筑计数按完成数显示，MiB 统计各建筑 GLB 已读响应体，不计独立贴图。
