# 调试指南

## 常见问题排查

### 1. 确认插件已启用

1. 点击 Chrome 工具栏上的插件图标
2. 确认开关是打开状态（蓝色）
3. 确认有规则生效（显示"X 条规则生效中"）

### 2. 检查控制台日志

打开浏览器开发者工具（F12），在 **Console** 标签查看日志：

**应该能看到以下日志（按顺序）**：
```
[HTTP Modifier] Main world script loaded
[HTTP Modifier] Main world interception ready
[HTTP Modifier] Rules synced to main world: 3 rules
[HTTP Modifier] Rules updated: 3 rules
[HTTP Modifier] First 3 rules: [...]
[HTTP Modifier] Fetch no match for: https://...
 或
[HTTP Modifier] Fetch matched rule for: https://...
```

**⚠️ 重要**：如果只看到 `Rules synced to main world` 但没有 `Rules updated`，说明规则没有同步成功！

**如果没有看到这些日志**，说明脚本没有注入成功，请检查：
- 插件是否已启用
- 页面是否需要刷新
- Chrome 版本是否 111+

### 3. 运行诊断命令

在控制台执行：

```javascript
// 完整诊断
window.__httpModifierDiagnose()
```

这应该输出：
- 扩展启用状态
- 规则缓存内容
- 当前页面 URL

### 4. 测试 URL 匹配

**方法 A - 使用测试函数**：
```javascript
window.__httpModifierTest('https://uat-cap.gf.com.cn/api/yssProductcenter/pdcenter/ContractInput/getMuData?id=1003')
```

**方法 B - 手动测试子串匹配**：
```javascript
// 先查看你的规则模式
window.__httpModifierDiagnose().rules.map(r => r.urlPattern)

// 然后测试具体匹配
window.__httpModifierTestMatch(
  'https://uat-cap.gf.com.cn/api/yssProductcenter/pdcenter/ContractInput/getMuData?id=1003',
  'uat-cap.gf.com.cn/api/yssProductcenter'
)
```

### 5. 强制刷新规则

如果规则更新了但没有生效：
```javascript
window.__httpModifierRefresh()
```

然后再次检查日志。

### 6. 常见配置问题

#### 问题：URL 模式配置错误

URL 模式使用子串匹配，不需要转义特殊字符。

**正确配置示例**：
```
uat-cap.gf.com.cn/api/yssProductcenter/pdcenter/ContractInput/getMuData
```
只要 URL 中包含这个字符串，就会触发规则。

#### 问题：响应修改未启用

确保在规则编辑界面：
1. 勾选了"响应修改 (Response)"的开关
2. 选择了正确的修改方式
3. 填写了正确的修改内容

### 8. 检查网络请求

在开发者工具的 **Network** 标签：
1. 找到对应的请求
2. 查看 Response 内容
3. 确认插件是否修改了响应

**注意**：Network 面板显示的是原始网络响应，如果应用代码使用的是修改后的响应，你需要在控制台查看实际返回给应用的数据。

### 9. 强制刷新页面

修改规则后，需要刷新页面使新规则生效：
- Windows: `Ctrl + F5`
- Mac: `Cmd + Shift + R`

### 10. 检查是否为 Fetch 或 XHR

在 Console 执行：
```javascript
// 查看页面使用的是什么请求方式
const originalFetch = window.fetch;
window.fetch = function(...args) {
  console.log('[Debug] Fetch called:', args[0]);
  return originalFetch.apply(this, args);
};
```

刷新页面后查看请求是否被打印。

## 特定问题排查

### 问题：规则已同步但无拦截日志

**现象**：控制台显示 `Rules updated: 3 rules` 但没有 `Fetch matched` 或 `XHR matched` 日志。

**排查步骤**：

1. **确认规则已启用**
   ```javascript
   window.__httpModifierDiagnose().rules.filter(r => r.enabled)
   ```

2. **确认响应修改已启用**
   ```javascript
   window.__httpModifierDiagnose().rules.map(r => ({
     name: r.name,
     urlPattern: r.urlPattern,
     responseEnabled: r.responseModifier?.enabled,
     requestEnabled: r.requestModifier?.enabled
   }))
   ```

3. **手动触发一个请求测试**
   ```javascript
   // 发送测试请求
   fetch('https://uat-cap.gf.com.cn/api/yssProductcenter/pdcenter/ContractInput/getMuData?id=1003')
     .then(r => r.text())
     .then(t => console.log('Response:', t.substring(0, 200)))
   ```
   观察控制台是否有 `[HTTP Modifier] Fetch matched` 或 `[HTTP Modifier] Fetch no match` 日志。

4. **检查 URL 模式是否匹配**
   ```javascript
   // 测试你的规则是否匹配实际 URL（子串匹配）
   const url = 'https://uat-cap.gf.com.cn/api/yssProductcenter/pdcenter/ContractInput/getMuData?id=1003';
   const patterns = window.__httpModifierDiagnose().rules.map(r => r.urlPattern);

   patterns.forEach(pattern => {
     const matched = url.includes(pattern);
     console.log(`URL contains "${pattern}": ${matched}`);
   });
   ```

5. **确认请求是通过 XHR/Fetch 发起的**

   有些网站使用 jQuery.ajax、axios 或其他封装库。这些库最终还是会使用 XHR 或 Fetch，但可能存在特殊情况：
   - JSONP 请求（使用 script 标签）**无法拦截**
   - WebSocket **无法拦截**
   - Service Worker 缓存的请求可能需要额外处理

### 问题：匹配成功但响应未被修改

**现象**：控制台显示 `Fetch matched rule for: ...` 但返回的是原始响应。

**排查步骤**：

1. **检查响应修改是否启用**
   ```javascript
   window.__httpModifierDiagnose().rules.map(r => r.responseModifier)
   ```

2. **检查修改类型和内容**
   - 如果是"完全替换"：确认替换内容不为空
   - 如果是"正则替换"：确认搜索模式能匹配到内容
   - 如果是"JSON 修改"：确认 JSON Path 正确且响应是有效 JSON

3. **查看修改日志**
   应该能看到：
   ```
   [HTTP Modifier] Original response: {...}
   [HTTP Modifier] Modified response: {...}
   ```
   如果没有看到，说明修改逻辑执行失败。

## 快速测试步骤

1. **创建一条简单的测试规则**：
   - 规则名称：测试规则
   - URL 模式：`.*` （匹配所有 URL）
   - 响应修改 → 启用 → 完全替换 → 替换内容：`{"test": "modified", "timestamp": 123456}`

2. **刷新目标页面**（`Ctrl+F5` 强制刷新）

3. **等待 2-3 秒**，然后在控制台查看是否有：
   ```
   [HTTP Modifier] Rules updated: 1 rules
   ```

4. **在控制台执行测试**：
   ```javascript
   fetch('https://httpbin.org/get')
     .then(r => r.text())
     .then(t => console.log('Result:', t))
   ```

5. **检查日志**：
   - 应该看到 `[HTTP Modifier] Fetch matched rule for: ...`
   - 应该看到 `[HTTP Modifier] Fetch Response modified for: ...`

6. **确认修改成功**：
   控制台打印的应该是 `{"test": "modified", "timestamp": 123456}` 而不是原始响应。

7. **如果没有日志**，检查：
   - 插件是否启用
   - 控制台是否有错误信息
   - Chrome 版本是否 111+

## 如果仍然无法工作

请提供以下信息以便进一步排查：

1. 控制台的所有 `[HTTP Modifier]` 日志
2. 你的完整规则配置（导出后提供）
3. 目标网站使用的请求方式（XHR 或 Fetch）
4. Chrome 版本号（`chrome://version/`）
