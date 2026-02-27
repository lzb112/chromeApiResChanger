// 规则管理模块

export class RuleManager {
  constructor() {
    this.storageKey = 'http_modifier_rules';
  }

  // 初始化默认规则
  async initDefaultRules() {
    const { [this.storageKey]: existing } = await chrome.storage.local.get(this.storageKey);
    if (existing) return;

    const defaultRules = [
      {
        id: 'rule_1',
        name: '示例规则 - 修改 API 响应',
        urlPattern: 'api\\.example\\.com/data',
        enabled: false,
        description: '这是一个示例规则，展示如何修改 API 响应',
        requestModifier: {
          enabled: false,
          type: 'replace', // replace, regex, json
          replaceContent: '',
          searchPattern: '',
          replacePattern: '',
          jsonPath: '',
          jsonValue: null
        },
        responseModifier: {
          enabled: true,
          type: 'json',
          replaceContent: '',
          searchPattern: '',
          replacePattern: '',
          jsonPath: 'data.status',
          jsonValue: 'modified'
        },
        createdAt: Date.now()
      }
    ];

    await chrome.storage.local.set({ [this.storageKey]: defaultRules });
  }

  // 获取所有规则
  async getRules() {
    const { [this.storageKey]: rules } = await chrome.storage.local.get(this.storageKey);
    return rules || [];
  }

  // 获取启用的规则
  async getEnabledRules() {
    const rules = await this.getRules();
    return rules.filter(r => r.enabled);
  }

  // 保存规则（新增或更新）
  async saveRule(rule) {
    const rules = await this.getRules();
    const existingIndex = rules.findIndex(r => r.id === rule.id);

    if (existingIndex >= 0) {
      rules[existingIndex] = { ...rules[existingIndex], ...rule, updatedAt: Date.now() };
    } else {
      rule.id = rule.id || 'rule_' + Date.now();
      rule.createdAt = Date.now();
      rules.push(rule);
    }

    await chrome.storage.local.set({ [this.storageKey]: rules });
    return rule;
  }

  // 删除规则
  async deleteRule(id) {
    const rules = await this.getRules();
    const filtered = rules.filter(r => r.id !== id);
    await chrome.storage.local.set({ [this.storageKey]: filtered });
  }

  // 切换规则启用状态
  async toggleRule(id, enabled) {
    const rules = await this.getRules();
    const rule = rules.find(r => r.id === id);
    if (rule) {
      rule.enabled = enabled;
      rule.updatedAt = Date.now();
      await chrome.storage.local.set({ [this.storageKey]: rules });
    }
  }

  // 导入规则
  async importRules(rulesJson) {
    try {
      const rules = typeof rulesJson === 'string' ? JSON.parse(rulesJson) : rulesJson;
      if (!Array.isArray(rules)) {
        throw new Error('Invalid rules format');
      }
      await chrome.storage.local.set({ [this.storageKey]: rules });
      return true;
    } catch (e) {
      console.error('Import rules failed:', e);
      return false;
    }
  }

  // 导出规则
  async exportRules() {
    const rules = await this.getRules();
    return JSON.stringify(rules, null, 2);
  }
}
