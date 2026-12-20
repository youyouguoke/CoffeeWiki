# CoffeeWiki 上线基线报告

- 基线提交（SHA）：b6c90512f8af81215581a68981c85f70528a96f6
- 分支状态：该提交为默认分支当前 head，本次上线直接以仓库主分支当前代码为准。

## 核对结论

- astro.config.mjs：静态站点（output: 'static'），站点为 https://coffeewiki.org，启用 React、Tailwind 与 sitemap 集成，trailingSlash: 'always'，与导入状态一致，无需改动。
- package.json：构建命令为 `npm run build`（prebuild 先执行 scripts/validate-data.mjs 数据校验，再执行 `astro build`），预览命令为 `npm run preview`，无需改动。
- 首页入口：src/pages/index.astro，基于 src/layouts/BaseLayout.astro，路由为文件式路由（src/pages），含 /tools/、/recipes/、/coffee-database/、/learn/ 等静态路由结构，可按原样构建。
- 静态资源：public/（robots.txt、_redirects、favicon.svg、字体、图片）保持原样。

## 结论

未修改任何源码、配置或构建产物文件；仓库可按原样以 `npm run build` 构建并通过发布检查后上线。
