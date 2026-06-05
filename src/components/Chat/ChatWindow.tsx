import React, { useRef, useEffect, useState } from 'react';
import { useChatStore } from '../../store/useChatStore';
import { InlineResults } from '../Person/InlineResults';
import { ChatInput } from './ChatInput';
import { Database, Code, ChevronDown, ChevronUp, Bot, User, ShieldAlert, Trash2 } from 'lucide-react';
import { invokeApi } from '../../utils/api';

export const ChatWindow: React.FC = () => {
  const { sessions, activeSessionId, isLoading, clearSession, sendMessage } = useChatStore();
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const [expandedSqls, setExpandedSqls] = useState<Record<string, boolean>>({});
  const [presets, setPresets] = useState<string[]>([
    '查找研发部的所有员工',
    '统计每个部门在职的人数和平均薪资',
    '找一下李建国的个人履历与家庭成员',
    '有哪些员工的薪资在20000元以上'
  ]);

  useEffect(() => {
    const fetchPresets = async () => {
      try {
        const config: {
          preset_q1?: string;
          preset_q2?: string;
          preset_q3?: string;
          preset_q4?: string;
        } = await invokeApi('get_config');
        
        const q1 = config.preset_q1 || '查找研发部的所有员工';
        const q2 = config.preset_q2 || '统计每个部门在职的人数和平均薪资';
        const q3 = config.preset_q3 || '找一下李建国的个人履历与家庭成员';
        const q4 = config.preset_q4 || '有哪些员工的薪资在20000元以上';
        setPresets([q1, q2, q3, q4]);
      } catch (err) {
        console.error('Failed to load presets:', err);
      }
    };
    fetchPresets();
  }, [activeSessionId]);

  const currentSession = sessions.find((s) => s.id === activeSessionId);
  const messages = currentSession ? currentSession.messages : [];

  // 滚动到底部
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const toggleSql = (msgId: string) => {
    setExpandedSqls((prev) => ({
      ...prev,
      [msgId]: !prev[msgId]
    }));
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-[var(--bg-app)] relative overflow-hidden">
      {/* Top Header */}
      <header className="h-16 border-b border-[var(--border-color)] flex items-center justify-between px-6 bg-[var(--bg-header)] backdrop-blur-md z-10 select-none">
        <div className="flex items-center gap-2.5">
          <Database size={20} className="text-[#a855f7]" />
          <h1 className="text-base font-bold text-[var(--text-primary)]">
            {currentSession ? currentSession.title : '通用人事问数智能系统'}
          </h1>
        </div>
        {currentSession && messages.length > 0 && (
          <button
            onClick={clearSession}
            title="清空当前会话的消息记录"
            className="flex items-center gap-2 py-2 px-4 rounded-xl text-[var(--text-secondary)] hover:text-red-400 hover:bg-red-500/5 transition-all text-sm font-semibold cursor-pointer border border-[var(--border-color)] hover:border-red-500/15"
          >
            <Trash2 size={15} />
            <span>清空对话</span>
          </button>
        )}
      </header>

      {/* Message Stream */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-5">
            <div className="w-20 h-20 rounded-2xl bg-gradient-to-tr from-[#7952e9]/10 to-[#b34bff]/10 flex items-center justify-center border border-[var(--border-color)]">
              <Bot size={40} className="text-[#a855f7]" />
            </div>
            <div className="space-y-2">
              <h3 className="font-bold text-[var(--text-primary)] text-lg">通用人事问数智能系统</h3>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                我可以直接帮您将自然语言查询转换为本站 SQLite 数据库上的只读查询，并将人选结果展示在下方。支持多轮增量追加筛选。
              </p>
            </div>
            <div className="w-full space-y-3.5 text-left bg-[var(--card-bg)] border border-[var(--border-color)] rounded-2xl p-5 shadow-lg">
              <div className="text-sm font-bold text-[var(--text-secondary)] pl-1">点击以下预设问题快速提问体验：</div>
              <div className="grid grid-cols-1 gap-2.5">
                {presets.map((q, idx) => (
                  <button
                    key={idx}
                    onClick={() => q.trim() && sendMessage(q)}
                    disabled={isLoading}
                    className="w-full text-left py-3 px-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-app)] hover:border-[#7952e9] text-sm text-[var(--text-primary)] hover:text-[#a855f7] hover:bg-[#7952e9]/5 transition-all duration-200 cursor-pointer flex items-center gap-2.5 group active:scale-[0.99] disabled:opacity-50 disabled:pointer-events-none"
                  >
                    <span className="w-5 h-5 rounded-md bg-[#7952e9]/10 text-[#a855f7] flex items-center justify-center text-xs font-bold shrink-0 group-hover:bg-[#7952e9] group-hover:text-white transition-colors duration-200">
                      {idx + 1}
                    </span>
                    <span className="truncate font-medium">{q}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            const isExpanded = !!expandedSqls[msg.id];

            return (
              <div
                key={msg.id}
                className={`flex gap-4.5 max-w-4xl ${isUser ? 'ml-auto flex-row-reverse' : 'mr-auto'}`}
              >
                {/* 头像 */}
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border border-[var(--border-color)] ${
                    isUser
                      ? 'bg-[var(--card-bg-hover)] text-[var(--text-primary)]'
                      : 'bg-gradient-to-tr from-[#7952e9]/20 to-[#b34bff]/20 text-[#a855f7]'
                  }`}
                >
                  {isUser ? <User size={20} /> : <Bot size={20} />}
                </div>

                {/* 气泡内容体 */}
                <div className={`space-y-4 min-w-0 flex-1 flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`py-3 px-4.5 rounded-2xl text-base leading-relaxed font-medium shadow-md w-fit max-w-full ${
                      isUser
                        ? 'bg-[#7952e9]/90 text-white rounded-tr-none'
                        : 'bg-[var(--card-bg)] text-[var(--text-primary)] border border-[var(--border-color)] rounded-tl-none glass-panel'
                    }`}
                  >
                    {msg.content}
                  </div>

                  {/* 报错卡片 */}
                  {msg.error && (
                    <div className="p-4 bg-red-500/10 border border-red-500/20 text-red-400 rounded-xl text-sm flex gap-2.5 items-start max-w-md">
                      <ShieldAlert size={18} className="shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-sm">查询执行失败</div>
                        <div className="mt-1 leading-relaxed text-slate-300 text-xs">{msg.error}</div>
                      </div>
                    </div>
                  )}

                  {/* SQL 折叠栏 */}
                  {!isUser && msg.sql && (
                    <div className="border border-[var(--border-color)] rounded-xl overflow-hidden bg-[var(--card-bg)] max-w-full">
                      <button
                        onClick={() => toggleSql(msg.id)}
                        className="w-full flex items-center justify-between px-4 py-2.5 text-xs md:text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--card-bg-hover)] cursor-pointer select-none"
                      >
                        <span className="flex items-center gap-2">
                          <Code size={16} className="text-[#a855f7]" />
                          <span>生成的本地 SQL 查询</span>
                          {msg.generator && (
                            <span className={`text-[10px] px-1.5 py-0.5 rounded-md font-extrabold tracking-wider ${
                              msg.generator === 'pi-ai'
                                ? 'bg-green-500/10 text-green-400 border border-green-500/15'
                                : 'bg-amber-500/10 text-amber-400 border border-amber-500/15'
                            }`}>
                              {msg.generator === 'pi-ai' ? 'PI-AI' : 'DIRECT FETCH'}
                            </span>
                          )}
                        </span>
                        {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      </button>
                      
                      {isExpanded && (
                        <div className="p-4 bg-[var(--bg-sidebar-left)] border-t border-[var(--border-color)] overflow-x-auto">
                          <pre className="text-xs md:text-sm font-mono text-[var(--text-secondary)] leading-relaxed select-text whitespace-pre-wrap">
                            {msg.sql}
                          </pre>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 检索结果展示 */}
                  {!isUser && msg.results && (
                    <div className="pt-1 w-full">
                      <InlineResults results={msg.results} />
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {/* 骨架屏 Loading 状态 */}
        {isLoading && (
          <div className="flex gap-4.5 max-w-4xl mr-auto w-full">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border border-[var(--border-color)] bg-gradient-to-tr from-[#7952e9]/20 to-[#b34bff]/20 text-[#a855f7]">
              <Bot size={20} />
            </div>
            <div className="space-y-3.5 flex-1 min-w-0">
              <div className="h-10 bg-[var(--card-bg)] rounded-2xl w-24 animate-pulse rounded-tl-none" />
              <div className="pt-2">
                <InlineResults isLoading={true} />
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Container */}
      <ChatInput />
    </div>
  );
};
