# HTTP 请求/响应修改器 - Chrome 插件

一个功能强大的 Chrome 浏览器扩展，用于拦截和修改指定 HTTP 请求和响应的 BODY 内容。

## 功能特性

1. **请求拦截与修改**
   - 拦截 XMLHttpRequest 和 Fetch API 请求
   - 支持子串匹配 URL
   - 支持修改请求 BODY 内容

2. **响应修改**
   - 修改 API 响应内容
   - 支持多种修改方式

3. **灵活的修改方式**
   - **完全替换**: 将 BODY 内容完全替换为指定内容
   - **正则替换**: 使用正则表达式查找并替换内容
   - **JSON 修改**: 通过 JSON Path 精确修改 JSON 对象的特定字段

4. **规则管理**
   - 可视化规则配置界面
   - 规则的增删改查
   - 启用/禁用单个或全部规则
   - 导入/导出规则配置

5. **用户界面**
   - Popup 快速控制面板
   - Options 规则配置页面
   - 实时状态显示
   - 拦截日志记录

## 安装方法

### 方法 1: 开发者模式加载

1. 打开 Chrome 浏览器，访问 `chrome://extensions/`
2. 开启右上角的"开发者模式"
3. 点击"加载已解压的扩展程序"
4. 选择本插件所在的文件夹
5. 插件图标将出现在浏览器工具栏

### 方法 2: 打包安装

1. 在 `chrome://extensions/` 页面点击"打包扩展程序"
2. 选择插件文件夹进行打包
3. 将生成的 `.crx` 文件拖拽到 Chrome 扩展页面安装

## 使用方法

### 1. 配置规则

1. 点击工具栏上的插件图标打开 Popup 面板
2. 点击"规则配置"按钮打开配置页面
3. 点击"添加规则"创建新规则

### 2. 规则设置

- **规则名称**: 给规则起一个描述性的名称
- **URL 匹配模式**: 使用子串匹配定义要拦截的 URL（只要 URL 包含此字符串，就会触发规则）
  - 示例: `api.example.com/users` 匹配包含该字符串的 URL
  - 示例: `yssProductcenter/pdcenter` 匹配包含该路径的 API
- **请求修改**: 启用后可修改发送的请求 BODY
- **响应修改**: 启用后可修改接收的响应 BODY

### 3. 修改方式

#### 完全替换
将整个请求/响应 BODY 替换为指定内容。

#### 正则替换
- **搜索模式**: 正则表达式模式
- **替换为**: 替换后的内容
- 示例:
  - 搜索: `"name":"[^"]+"`
  - 替换: `"name":"新名称"`

#### JSON 修改
- **JSON 路径**: 使用点号表示法指定要修改的字段
  - 示例: `user.name` 修改 user 对象的 name 字段
  - 示例: `items[0].value` 修改数组第一个元素的 value
- **新值**: JSON 格式的值，可以是字符串、数字、对象等

### 4. 快速创建规则

在 Popup 面板中点击"添加规则"按钮，插件会自动根据当前访问的域名创建一条基础规则。

### 5. 导入/导出规则

- **导出**: 将所有规则导出为 JSON 格式，便于备份
- **导入**: 从 JSON 文件导入规则配置

## 目录结构

```
chrome-http-modifier/
├── manifest.json          # 插件配置文件
├── background.js          # Service Worker 后台脚本
├── content.js            # 内容脚本，注入页面拦截请求
├── inject.js             # 注入脚本
├── options.html          # 选项页面
├── popup.html            # 弹出面板
├── modules/
│   ├── rule-manager.js   # 规则管理模块
│   ├── request-interceptor.js  # 请求拦截模块
│   └── response-modifier.js    # 响应修改模块
├── scripts/
│   ├── options.js        # 选项页面脚本
│   └── popup.js          # 弹出面板脚本
├── styles/
│   ├── options.css       # 选项页面样式
│   └── popup.css         # 弹出面板样式
├── icons/
│   ├── icon16.png        # 图标
│   ├── icon48.png
│   └── icon128.png
└── README.md             # 说明文档
```

## 技术说明

### 工作原理

1. **Content Script 注入**: 插件将 content script 注入到所有网页中
2. **XHR/Fetch 拦截**: 重写页面中的 XMLHttpRequest 和 fetch 函数
3. **规则匹配**: 根据配置的 URL 子串匹配请求
4. **内容修改**: 在请求发送前或响应接收后修改 BODY 内容

### 浏览器兼容性

- **Chrome 111+** (需要支持 `world: "MAIN"` 的 content script)
- **Edge 111+**
- 其他基于 Chromium 的浏览器（需支持相应特性）

**注意**：此插件使用了 Chrome 111+ 引入的 `world: "MAIN"` 功能，以便在页面主上下文中注入脚本拦截 XHR/fetch。请确保你的浏览器版本满足要求。

### 注意事项

1. 该插件需要 `declarativeNetRequest` 权限来拦截网络请求
2. 某些网站可能使用 CSP (Content Security Policy) 限制脚本注入
3. 修改请求/响应可能影响网站正常功能，请谨慎使用
4. 建议在开发调试环境中使用

## 示例规则

### 修改 API 响应状态

```json
{
  "name": "修改用户API状态",
  "urlPattern": "api.example.com/user",
  "responseModifier": {
    "enabled": true,
    "type": "json",
    "jsonPath": "data.status",
    "jsonValue": "premium"
  }
}
```

### 替换响应内容

```json
{
  "name": "替换错误消息",
  "urlPattern": "api.example.com",
  "responseModifier": {
    "enabled": true,
    "type": "regex",
    "searchPattern": "error",
    "replacePattern": "warning"
  }
}
```

## 开发计划

- [ ] 支持更多请求类型的拦截
- [ ] 添加请求/响应头部修改功能
- [ ] 支持脚本注入修改
- [ ] 添加请求重放功能
- [ ] 支持团队协作共享规则

## 许可证

MIT License

## 问题反馈

如有问题或建议，请通过以下方式反馈：
- 提交 GitHub Issue
- 发送邮件至开发者

---

**注意**: 本插件仅供开发调试使用，请勿用于非法用途。
