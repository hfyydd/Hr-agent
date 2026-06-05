import React, { useState, useEffect } from 'react';
import { invokeApi, isTauri } from '../../utils/api';
import { X, Save, Eye, EyeOff, Database, ShieldAlert, Plus, Trash2, Edit, RotateCcw } from 'lucide-react';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface FewShot {
  id: string;
  question: string;
  sql: string;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose }) => {
  // Tab State: 'basic' | 'prompt' | 'fewshots'
  const [activeTab, setActiveTab] = useState<'basic' | 'prompt' | 'fewshots'>('basic');

  // Basic Config State
  const [provider, setProvider] = useState('openai');
  const [apiKey, setApiKey] = useState('');
  const [apiBase, setApiBase] = useState('');
  const [model, setModel] = useState('');
  const [dbPath, setDbPath] = useState('');
  const [serverPort, setServerPort] = useState(8080);
  const [presetQ1, setPresetQ1] = useState('');
  const [presetQ2, setPresetQ2] = useState('');
  const [presetQ3, setPresetQ3] = useState('');
  const [presetQ4, setPresetQ4] = useState('');
  const [llmClient, setLlmClient] = useState('fetch');
  const [showKey, setShowKey] = useState(false);

  // Custom Prompt & Few Shots State
  const [systemPrompt, setSystemPrompt] = useState('');
  const [fewShots, setFewShots] = useState<FewShot[]>([]);
  
  // Edit Few-Shot Form State
  const [editingShotId, setEditingShotId] = useState<string | null>(null);
  const [newQuestion, setNewQuestion] = useState('');
  const [newSql, setNewSql] = useState('');

  // Loading & Action State
  const [isSaving, setIsSaving] = useState(false);
  const [isTestingDb, setIsTestingDb] = useState(false);
  const [dbTestResult, setDbTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [isRestarting, setIsRestarting] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadConfig();
      loadPromptAndFewShots();
      setDbTestResult(null);
    }
  }, [isOpen]);

  const loadConfig = async () => {
    try {
      const config: {
        api_provider?: string;
        api_key?: string;
        api_base?: string;
        model_name?: string;
        database_path?: string;
        server_port?: number;
        preset_q1?: string;
        preset_q2?: string;
        preset_q3?: string;
        preset_q4?: string;
        llm_client?: string;
      } = await invokeApi('get_config');
      
      setProvider(config.api_provider || 'openai');
      setApiKey(config.api_key || '');
      setApiBase(config.api_base || 'https://open.bigmodel.cn/api/coding/paas/v4');
      setModel(config.model_name || 'glm-5.1');
      setDbPath(config.database_path || 'hr_mock.db');
      setServerPort(config.server_port || 8080);
      setPresetQ1(config.preset_q1 || '查找研发部的所有员工');
      setPresetQ2(config.preset_q2 || '统计每个部门在职的人数和平均薪资');
      setPresetQ3(config.preset_q3 || '找一下李建国的个人履历与家庭成员');
      setPresetQ4(config.preset_q4 || '有哪些员工的薪资在20000元以上');
      setLlmClient(config.llm_client || 'fetch');
    } catch (err) {
      console.error('Failed to load config:', err);
    }
  };

  const loadPromptAndFewShots = async () => {
    try {
      const res: [string, FewShot[]] = await invokeApi('get_prompt_and_few_shots');
      setSystemPrompt(res[0]);
      setFewShots(res[1]);
    } catch (err) {
      console.error('Failed to load prompt and few shots:', err);
    }
  };

  const handleRestoreDefaultPrompt = async () => {
    if (window.confirm('您确定要将系统提示词恢复到内置的默认提示词吗？当前编辑的内容将被覆盖。')) {
      try {
        const defaultPrompt: string = await invokeApi('get_default_system_prompt_cmd');
        setSystemPrompt(defaultPrompt);
      } catch (err) {
        // Fallback if Tauri doesn't export get_default_system_prompt directly
        const defaultStr = `你是一个专用于“人事问数系统”的 SQLite SQL 生成器。你的任务是将用户的人事查询请求翻译成正确的、可执行之 SQLite SQL 语句。`;
        setSystemPrompt(defaultStr);
      }
    }
  };

  const handleTestConnection = async () => {
    setIsTestingDb(true);
    setDbTestResult(null);
    try {
      const res: { success: boolean; message: string } = await invokeApi('test_db_connection', { dbPath: dbPath });
      setDbTestResult(res);
    } catch (err: any) {
      setDbTestResult({ success: false, message: err.message || err.toString() });
    } finally {
      setIsTestingDb(false);
    }
  };

  const handleRestartService = async () => {
    setIsRestarting(true);
    setMessage(null);
    try {
      await invokeApi('restart_service');
      setMessage({ text: '服务重启指令已下发！系统正在切换端口重新加载，请稍候并修改浏览器地址进行连接。', type: 'success' });
    } catch (err: any) {
      setMessage({ text: `重启失败: ${err.toString()}`, type: 'error' });
    } finally {
      setIsRestarting(false);
    }
  };

  // Add or Edit Few Shot Item
  const handleSaveFewShot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuestion.trim() || !newSql.trim()) return;

    if (editingShotId) {
      // Edit existing
      setFewShots(prev => prev.map(shot => 
        shot.id === editingShotId ? { ...shot, question: newQuestion.trim(), sql: newSql.trim() } : shot
      ));
      setEditingShotId(null);
    } else {
      // Create new
      const newShot: FewShot = {
        id: Math.random().toString(36).substring(2, 9),
        question: newQuestion.trim(),
        sql: newSql.trim()
      };
      setFewShots(prev => [...prev, newShot]);
    }
    setNewQuestion('');
    setNewSql('');
  };

  const handleEditFewShot = (shot: FewShot) => {
    setEditingShotId(shot.id);
    setNewQuestion(shot.question);
    setNewSql(shot.sql);
  };

  const handleDeleteFewShot = (id: string) => {
    if (window.confirm('确定要删除这个 Few-Shot 示例吗？')) {
      setFewShots(prev => prev.filter(shot => shot.id !== id));
      if (editingShotId === id) {
        setEditingShotId(null);
        setNewQuestion('');
        setNewSql('');
      }
    }
  };

  const handleSaveAll = async () => {
    setIsSaving(true);
    setMessage(null);
    try {
      // 1. 保存常规配置
      await invokeApi('update_config', {
        newConfig: {
          api_provider: provider,
          api_key: apiKey,
          api_base: apiBase,
          model_name: model,
          database_path: dbPath,
          server_port: Number(serverPort),
          preset_q1: presetQ1,
          preset_q2: presetQ2,
          preset_q3: presetQ3,
          preset_q4: presetQ4,
          llm_client: llmClient
        }
      });

      // 2. 保存系统提示词与 few shots 配置
      await invokeApi('update_prompt_and_few_shots', {
        prompt: systemPrompt,
        fewShots: fewShots
      });

      setMessage({ text: '配置已成功保存！数据库、提示词及 Few-Shot 示例已实时生效。', type: 'success' });
      setTimeout(() => {
        onClose();
        setMessage(null);
      }, 1500);
    } catch (err: any) {
      setMessage({ text: `保存失败: ${err.toString()}`, type: 'error' });
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="w-[620px] h-[650px] rounded-2xl bg-[var(--modal-bg)] border border-[var(--border-color)] shadow-2xl overflow-hidden flex flex-col glass-panel">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-[var(--border-color)]">
          <div>
            <h3 className="font-semibold text-[var(--text-primary)] text-lg">系统参数与模型提示词配置</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--card-bg-hover)] cursor-pointer transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Tabs Bar */}
        <div className="flex border-b border-[var(--border-color)] px-6 bg-[var(--bg-sidebar-left)]">
          <button
            onClick={() => setActiveTab('basic')}
            className={`py-3 px-4 text-sm font-semibold border-b-2 transition-all cursor-pointer ${
              activeTab === 'basic' 
                ? 'border-[#7952e9] text-[#7952e9]' 
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            基础参数配置
          </button>
          <button
            onClick={() => setActiveTab('prompt')}
            className={`py-3 px-4 text-sm font-semibold border-b-2 transition-all cursor-pointer ${
              activeTab === 'prompt' 
                ? 'border-[#7952e9] text-[#7952e9]' 
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            系统提示词 (Prompt)
          </button>
          <button
            onClick={() => setActiveTab('fewshots')}
            className={`py-3 px-4 text-sm font-semibold border-b-2 transition-all cursor-pointer ${
              activeTab === 'fewshots' 
                ? 'border-[#7952e9] text-[#7952e9]' 
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Few-Shot 问答示例库
          </button>
        </div>

        {/* Tabs Body Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {message && (
            <div
              className={`p-3.5 rounded-xl border text-sm flex items-start gap-2.5 ${
                message.type === 'success'
                  ? 'bg-green-500/10 border-green-500/20 text-green-400'
                  : 'bg-red-500/10 border-red-500/20 text-red-400'
              }`}
            >
              <span>{message.text}</span>
            </div>
          )}

          {activeTab === 'basic' && (
            <div className="space-y-5">
              {/* API Provider */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">大模型通道</label>
                <select
                  value={provider}
                  onChange={(e) => setProvider(e.target.value)}
                  className="w-full py-2.5 px-3.5 rounded-xl bg-[var(--input-bg)] border border-[var(--border-color)] text-[var(--text-primary)] text-sm focus:outline-none focus:border-[#7952e9] focus:ring-1 focus:ring-[#7952e9]/50 transition-all cursor-pointer"
                >
                  <option value="openai" className="bg-[var(--modal-bg)] text-[var(--text-primary)]">OpenAI 兼容协议 (智谱 GLM / DeepSeek 等)</option>
                </select>
              </div>

              {/* API URL */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">API 接口地址 (Base URL)</label>
                <input
                  type="text"
                  value={apiBase}
                  onChange={(e) => setApiBase(e.target.value)}
                  placeholder="e.g. https://open.bigmodel.cn/api/paas/v4"
                  className="w-full py-2.5 px-3.5 rounded-xl bg-[var(--input-bg)] border border-[var(--border-color)] text-[var(--text-primary)] text-sm focus:outline-none focus:border-[#7952e9] focus:ring-1 focus:ring-[#7952e9]/50 transition-all"
                />
              </div>

              {/* API Key */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">API 密钥 (API Key)</label>
                <div className="relative">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="sk-xxxxxxxxxxxxxxxxxxxxxxxx"
                    className="w-full py-2.5 pl-3.5 pr-10 rounded-xl bg-[var(--input-bg)] border border-[var(--border-color)] text-[var(--text-primary)] text-sm focus:outline-none focus:border-[#7952e9] focus:ring-1 focus:ring-[#7952e9]/50 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey(!showKey)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {/* LLM Model Name */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">模型名称</label>
                <input
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="e.g. glm-5.1"
                  className="w-full py-2.5 px-3.5 rounded-xl bg-[var(--input-bg)] border border-[var(--border-color)] text-[var(--text-primary)] text-sm focus:outline-none focus:border-[#7952e9] focus:ring-1 focus:ring-[#7952e9]/50 transition-all"
                />
              </div>

              {/* LLM Client Type */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">大模型调用方式 (LLM Client)</label>
                <select
                  value={llmClient}
                  onChange={(e) => setLlmClient(e.target.value)}
                  className="w-full py-2.5 px-3.5 rounded-xl bg-[var(--input-bg)] border border-[var(--border-color)] text-[var(--text-primary)] text-sm focus:outline-none focus:border-[#7952e9] focus:ring-1 focus:ring-[#7952e9]/50 transition-all cursor-pointer"
                >
                  <option value="fetch" className="bg-[var(--modal-bg)] text-[var(--text-primary)]">直接 Fetch 请求 (更轻快/高并发)</option>
                  <option value="pi-ai" className="bg-[var(--modal-bg)] text-[var(--text-primary)]">Pi-AI SDK 兼容协议 (结构化状态管理)</option>
                </select>
              </div>

              {/* Database Path */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider flex items-center gap-1.5">
                  <Database size={13} />
                  <span>SQLite 数据库路径</span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={dbPath}
                    onChange={(e) => setDbPath(e.target.value)}
                    placeholder="e.g. db_test.db"
                    className="flex-1 py-2.5 px-3.5 rounded-xl bg-[var(--input-bg)] border border-[var(--border-color)] text-[var(--text-primary)] text-sm focus:outline-none focus:border-[#7952e9] focus:ring-1 focus:ring-[#7952e9]/50 transition-all"
                  />
                  <button
                    type="button"
                    onClick={handleTestConnection}
                    disabled={isTestingDb}
                    className="py-2.5 px-4 rounded-xl text-xs font-bold bg-[var(--card-bg-hover)] border border-[var(--border-color)] text-[var(--text-primary)] hover:bg-[#7952e9] hover:text-white transition-all disabled:opacity-50 cursor-pointer"
                  >
                    {isTestingDb ? '测试中...' : '测试连接'}
                  </button>
                </div>
                {dbTestResult && (
                  <div className={`p-2.5 rounded-lg border text-xs font-semibold leading-normal ${
                    dbTestResult.success 
                      ? 'bg-green-500/10 border-green-500/20 text-green-400' 
                      : 'bg-red-500/10 border-red-500/20 text-red-400'
                  }`}>
                    {dbTestResult.message}
                  </div>
                )}
              </div>

              {/* Web Server Port */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">Web 服务端运行端口 (Port)</label>
                <input
                  type="number"
                  value={serverPort}
                  onChange={(e) => setServerPort(Number(e.target.value))}
                  placeholder="8080"
                  className="w-full py-2.5 px-3.5 rounded-xl bg-[var(--input-bg)] border border-[var(--border-color)] text-[var(--text-primary)] text-sm focus:outline-none focus:border-[#7952e9] focus:ring-1 focus:ring-[#7952e9]/50 transition-all"
                />
              </div>

              {/* Preset Questions */}
              <div className="space-y-3.5 border-t border-[var(--border-color)] pt-5">
                <label className="text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider flex items-center gap-1.5">
                  <span>聊天界面预设问题 (最多4个)</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={presetQ1}
                    onChange={(e) => setPresetQ1(e.target.value)}
                    placeholder="预设问题 1"
                    className="py-2 px-3 rounded-xl bg-[var(--input-bg)] border border-[var(--border-color)] text-[var(--text-primary)] text-sm focus:outline-none focus:border-[#7952e9]"
                  />
                  <input
                    type="text"
                    value={presetQ2}
                    onChange={(e) => setPresetQ2(e.target.value)}
                    placeholder="预设问题 2"
                    className="py-2 px-3 rounded-xl bg-[var(--input-bg)] border border-[var(--border-color)] text-[var(--text-primary)] text-sm focus:outline-none focus:border-[#7952e9]"
                  />
                  <input
                    type="text"
                    value={presetQ3}
                    onChange={(e) => setPresetQ3(e.target.value)}
                    placeholder="预设问题 3"
                    className="py-2 px-3 rounded-xl bg-[var(--input-bg)] border border-[var(--border-color)] text-[var(--text-primary)] text-sm focus:outline-none focus:border-[#7952e9]"
                  />
                  <input
                    type="text"
                    value={presetQ4}
                    onChange={(e) => setPresetQ4(e.target.value)}
                    placeholder="预设问题 4"
                    className="py-2 px-3 rounded-xl bg-[var(--input-bg)] border border-[var(--border-color)] text-[var(--text-primary)] text-sm focus:outline-none focus:border-[#7952e9]"
                  />
                </div>
              </div>

              {/* Security Alert Badge */}
              <div className="p-3 bg-blue-500/5 border border-blue-500/10 rounded-xl flex gap-2.5 items-start">
                <ShieldAlert size={16} className="text-blue-400 shrink-0 mt-0.5" />
                <p className="text-xs text-[var(--text-secondary)] leading-normal">
                  <strong>隐私说明：</strong> 只有 SQL 结构编译指令发送至大模型，任何实际的员工个人基本信息与照片<b>绝不上云</b>，完全在您的本地机器执行。
                </p>
              </div>
            </div>
          )}

          {activeTab === 'prompt' && (
            <div className="space-y-4 flex flex-col h-full">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
                  系统提示词 (编辑后将实时在下一轮问答生效)
                </label>
                <button
                  type="button"
                  onClick={handleRestoreDefaultPrompt}
                  className="flex items-center gap-1 text-[11px] font-bold text-amber-500 hover:text-amber-400 transition-colors cursor-pointer"
                >
                  <RotateCcw size={12} />
                  <span>恢复内置提示词</span>
                </button>
              </div>
              
              <div className="flex-1 min-h-[300px]">
                <textarea
                  value={systemPrompt}
                  onChange={(e) => setSystemPrompt(e.target.value)}
                  className="w-full h-[360px] p-4 rounded-xl bg-[var(--input-bg)] border border-[var(--border-color)] text-[var(--text-primary)] text-xs font-mono leading-relaxed focus:outline-none focus:border-[#7952e9] resize-none"
                  placeholder="请输入系统提示词..."
                />
              </div>

              <div className="p-3 bg-neutral-500/5 border border-neutral-500/10 rounded-xl">
                <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                  提示：大模型会在对话时自动替换以下插值模板：<br />
                  - <code className="bg-[var(--card-bg-hover)] px-1 rounded text-pink-400 font-mono font-normal">{"{{fieldsText}}"}</code> : 字段字典描述数据。<br />
                  - <code className="bg-[var(--card-bg-hover)] px-1 rounded text-pink-400 font-mono font-normal">{"{{currentYear}}"}</code> : 动态生成当前年份值。<br />
                  - <code className="bg-[var(--card-bg-hover)] px-1 rounded text-pink-400 font-mono font-normal">{"{{historyText}}"}</code> : 多轮对话 SQL 历史记录。<br />
                  - <code className="bg-[var(--card-bg-hover)] px-1 rounded text-pink-400 font-mono font-normal">{"{{fewShotsText}}"}</code> : Few-Shot 示例问答对。
                </p>
              </div>
            </div>
          )}

          {activeTab === 'fewshots' && (
            <div className="space-y-5">
              {/* Add/Edit Form */}
              <form onSubmit={handleSaveFewShot} className="p-4 bg-[var(--card-bg-hover)] border border-[var(--border-color)] rounded-xl space-y-3.5">
                <div className="font-semibold text-xs text-[var(--text-primary)] flex items-center justify-between">
                  <span>{editingShotId ? '📝 编辑 Few-Shot 示例' : '➕ 新增 Few-Shot 问答对'}</span>
                  {editingShotId && (
                    <button 
                      type="button" 
                      onClick={() => { setEditingShotId(null); setNewQuestion(''); setNewSql(''); }}
                      className="text-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      取消编辑
                    </button>
                  )}
                </div>
                
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[var(--text-secondary)]">自然语言提问问题</label>
                  <input
                    type="text"
                    value={newQuestion}
                    onChange={(e) => setNewQuestion(e.target.value)}
                    placeholder="e.g. 研发部月薪在15000元以上的女员工有哪些？"
                    className="w-full py-2 px-3 rounded-lg bg-[var(--input-bg)] border border-[var(--border-color)] text-[var(--text-primary)] text-sm focus:outline-none focus:border-[#7952e9]"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[var(--text-secondary)]">对应的标准 SQLite SQL 语句</label>
                  <textarea
                    value={newSql}
                    onChange={(e) => setNewSql(e.target.value)}
                    placeholder="e.g. SELECT e.emp_id, e.emp_name, e.salary FROM employees e JOIN departments d ON e.dept_id = d.dept_id WHERE d.dept_name = '研发部' AND e.salary > 15000 AND e.gender = '女'"
                    className="w-full h-20 p-2.5 rounded-lg bg-[var(--input-bg)] border border-[var(--border-color)] text-[var(--text-primary)] text-xs font-mono resize-none focus:outline-none focus:border-[#7952e9]"
                    required
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2 px-4 bg-[#7952e9] hover:bg-[#633ec7] text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  {editingShotId ? <Save size={13} /> : <Plus size={13} />}
                  <span>{editingShotId ? '保存当前修改' : '确认新增到库'}</span>
                </button>
              </form>

              {/* Few Shot List */}
              <div className="space-y-3">
                <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider block">
                  已有示例列表 ({fewShots.length})
                </label>
                
                {fewShots.length === 0 ? (
                  <div className="text-center py-6 text-xs text-[var(--text-muted)] border border-dashed border-[var(--border-color)] rounded-xl">
                    暂未配置任何 Few-Shot 示例对，请在上方表单添加。
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-[220px] overflow-y-auto pr-1">
                    {fewShots.map((shot, idx) => (
                      <div 
                        key={shot.id} 
                        className="p-3 bg-[var(--input-bg)] border border-[var(--border-color)] rounded-xl flex gap-3 items-start hover:border-[var(--text-muted)] transition-all group"
                      >
                        <div className="flex-1 space-y-1">
                          <div className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                            <span className="text-neutral-500">{idx + 1}.</span>
                            <span>{shot.question}</span>
                          </div>
                          <div className="text-[10px] font-mono text-cyan-400 bg-black/35 p-2 rounded-lg leading-relaxed whitespace-pre-wrap select-all">
                            {shot.sql}
                          </div>
                        </div>
                        
                        <div className="flex gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleEditFewShot(shot)}
                            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-500/10 cursor-pointer transition-colors"
                            title="编辑"
                          >
                            <Edit size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteFewShot(shot.id)}
                            className="p-1.5 rounded-lg text-red-500 hover:text-red-400 hover:bg-red-500/10 cursor-pointer transition-colors"
                            title="删除"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-5 border-t border-[var(--border-color)] bg-[var(--bg-sidebar-left)] flex items-center justify-between gap-3">
          <div>
            {!isTauri && activeTab === 'basic' && (
              <button
                type="button"
                onClick={handleRestartService}
                disabled={isRestarting}
                className="py-2 px-3.5 rounded-xl border border-red-500/20 bg-red-500/5 text-red-400 hover:bg-red-500/10 text-xs font-semibold transition-all disabled:opacity-50 cursor-pointer"
              >
                {isRestarting ? '重启中...' : '重启 Web 服务'}
              </button>
            )}
          </div>
          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="py-2.5 px-4 rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--card-bg-hover)] cursor-pointer transition-colors"
            >
              取消
            </button>
            <button
              onClick={handleSaveAll}
              disabled={isSaving}
              className="flex items-center gap-1.5 py-2.5 px-5 rounded-xl bg-gradient-to-r from-[#7952e9] to-[#b34bff] hover:shadow-lg hover:shadow-purple-500/10 text-white font-semibold text-xs transition-all duration-300 disabled:opacity-50 cursor-pointer"
            >
              <Save size={14} />
              <span>{isSaving ? '正在保存...' : '保存配置'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
