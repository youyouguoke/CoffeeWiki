# CoffeeWiki 按仓库原样上线报告

## 结论

**仓库当前代码可按原样构建上线，无需任何文件改动。**

## 核对依据

### 1. 构建配置（astro.config.mjs）

- `site: 'https://coffeewiki.org'`、`output: 'static'`、`trailingSlash: 'always'`——纯静态输出配置完整，无需调整。
- 集成 `react()`、`tailwind()`、`sitemap()`（sitemap 过滤搜索页），均已在 package.json 依赖中声明。

### 2. 构建脚本（package.json）

- `build: astro build`、`preview: astro preview`、`prebuild: node scripts/validate-data.mjs`（构建前数据校验）齐全。
- 依赖 astro ^7.4.1、@astrojs/react、@astrojs/tailwind、@astrojs/sitemap、react/react-dom、tailwindcss 全部声明，无缺失环境依赖。
- tsconfig.json 继承 `astro/tsconfigs/strict`，React JSX 配置正确。

### 3. 页面结构一致性

- 现有 `dist/index.html` 与 `src/pages/index.astro` + `src/layouts/BaseLayout.astro`（含 Header/Footer）结构一一对应：标题「Coffee Calculator, Brew Recipes & Coffee Database — CoffeeWiki」、meta 描述、canonical、Organization/WebSite JSON-LD、导航（Home/Tools/Recipes/Coffee Database/Learn/About）、首页计算器 astro-island 预览、工具/食谱/数据库/学习区块及页脚链接均与源码一致。
- 路由覆盖完整：工具 4 个、recipes（含 [path] 动态路由）、coffee-database（[type]/[slug]）、learn（[slug] + brewing-guide）、search（noindex）、法律页与 404，另有 `/search-index.json` 端点。

### 4. 运行环境

- 站点为纯静态 Astro 输出，工具组件仅在浏览器端水合，无需服务器端运行时或环境变量。
- 图片为 `/images/` 下静态资源，字体经 `/fonts/fonts.css` 引用，均随构建产物发布。

## 后续

运行时可基于当前代码直接构建预览、执行发布检查，通过后上线；上线后首页内容与仓库一致。本次未修改任何源代码文件。