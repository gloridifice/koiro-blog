# 独立静态网站

每个子目录放一个已构建好的网站，入口为非空的 `index.html`。例如：

```text
sites/
└── demo/
    ├── index.html
    └── assets/
        ├── main.js
        └── style.css
```

在 `index.html` 中用 `./assets/main.js` 等相对路径，避免 `/assets/` 指向博客根目录。Vite 项目可设置 `base: './'`，然后将构建产物目录里的内容复制到 `sites/demo/`。

- 本地：运行 `npm run build`，再运行 `npm run dev`，在终端打印的地址后加 `/sites/demo/`。修改文件后重新构建。
- 发布：提交到仓库并合入 `master`，CI 和 Pages 部署成功后访问 `https://blog.koiro.xyz/sites/demo/`。删除子目录并重新发布即可下线。

博客不会生成网站列表或导航入口。链接是公开的，不提供访问控制。网站与博客同源，只放可信的可公开文件，不要放密钥、`.env` 或依赖目录。`sites/` 根目录下的文件（包括本说明）不会发布。
