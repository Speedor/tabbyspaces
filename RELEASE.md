# 发布流程

所有工作直接在 `main` 分支上进行。推送版本标签（`v*`）会触发 CI（`.github/workflows/release.yml`）自动构建插件并发布到 npm（需要配置 `NPM_TOKEN` secret）。

## 步骤

```bash
# 1. 在 package.json 中升级版本号（如 "0.3.0"）

# 2. 最终构建
npm run build

# 3. 提交
git add package.json
git commit -m "Bump version to 0.3.0"

# 4. 打标签
git tag v0.3.0

# 5. 推送（触发 npm 发布工作流）
git push origin main
git push --tags
```

## 手动发布（备用）

如果工作流被禁用，可以从构建好的 `dist/` 手动发布：

```bash
npm run build
cd dist
npm publish --access public
```
