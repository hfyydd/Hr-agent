import React from 'react';
import { useChatStore } from '../../store/useChatStore';
import { Plus, MessageSquare, Trash2, Settings, Sun, Moon, LayoutDashboard } from 'lucide-react';

interface SidebarProps {
  onOpenSettings: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onBackToPortal?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ onOpenSettings, theme, onToggleTheme, onBackToPortal }) => {
  const { sessions, activeSessionId, createSession, deleteSession, selectSession } = useChatStore();

  const menuIcons = [
    { icon: <MessageSquare size={20} />, label: '智能问数', active: true },
  ];

  return (
    <aside className="w-80 flex flex-row h-full bg-[var(--bg-sidebar-left)] border-r border-[var(--border-color)] select-none">
      {/* 极左侧窄条功能导航 */}
      <div className="w-16 flex flex-col items-center py-6 justify-between border-r border-[var(--border-color)] bg-[var(--bg-sidebar-left)]">
        <div className="flex flex-col gap-6 items-center w-full">
          <div
            title="HR-Agent 人事问数系统"
            className="w-10 h-10 rounded-xl border border-[var(--border-color)] overflow-hidden"
          >
            <img src="/logo.png" alt="Logo" className="w-full h-full object-cover" />
          </div>
          <div className="flex flex-col gap-4 w-full px-2 mt-4">
            {onBackToPortal && (
              <button
                onClick={onBackToPortal}
                title="返回决策大屏"
                className="p-2.5 rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/5 transition-all duration-200 cursor-pointer"
              >
                <LayoutDashboard size={20} />
              </button>
            )}
            {menuIcons.map((item, index) => (
              <button
                key={index}
                title={item.label}
                className={`p-2.5 rounded-xl flex items-center justify-center transition-all duration-200 cursor-pointer ${
                  item.active
                    ? 'bg-[#7952e9]/10 text-[#a855f7]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/5'
                }`}
              >
                {item.icon}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-4 items-center">
          <button
            onClick={onToggleTheme}
            title={theme === 'dark' ? '切换至浅色主题' : '切换至深色主题'}
            className="p-2.5 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/5 transition-all duration-200 cursor-pointer"
          >
            {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
          </button>
          <button
            onClick={onOpenSettings}
            title="系统配置"
            className="p-2.5 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/5 transition-all duration-200 cursor-pointer"
          >
            <Settings size={20} />
          </button>
        </div>
      </div>

      {/* 右侧会话列表栏 */}
      <div className="flex-1 flex flex-col h-full bg-[var(--bg-sidebar-right)] backdrop-blur-md">
        <div className="p-4 border-b border-[var(--border-color)] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--text-primary)] tracking-wider">人事问数智能体</h2>
        </div>

        <div className="p-3">
          <button
            onClick={createSession}
            className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-gradient-to-r from-[#7952e9]/90 to-[#b34bff]/90 hover:from-[#7952e9] hover:to-[#b34bff] text-white font-medium text-sm transition-all duration-300 hover:shadow-lg hover:shadow-purple-500/10 cursor-pointer border border-white/10"
          >
            <Plus size={16} />
            <span>新建会话</span>
          </button>
        </div>

        {/* 会话流 */}
        <div className="flex-1 overflow-y-auto px-3 pb-4 space-y-1">
          {sessions.length === 0 ? (
            <div className="text-center py-8 text-xs text-[var(--text-muted)]">无历史会话</div>
          ) : (
            sessions.map((session) => {
              const isActive = session.id === activeSessionId;
              return (
                <div
                  key={session.id}
                  onClick={() => selectSession(session.id)}
                  title={session.title}
                  className={`group flex items-start justify-between py-3 px-3 rounded-xl cursor-pointer transition-all duration-300 border border-transparent ${
                    isActive
                      ? 'bg-[var(--card-bg-hover)] border-[var(--border-color)] text-[var(--text-primary)]'
                      : 'hover:bg-[var(--card-bg)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <div className="flex items-start gap-2 min-w-0 flex-1">
                    <MessageSquare size={14} className={`shrink-0 mt-0.5 ${isActive ? 'text-[#a855f7]' : 'text-[var(--text-muted)]'}`} />
                    <span className="text-xs md:text-sm font-medium break-all whitespace-normal select-none leading-snug text-left">{session.title}</span>
                  </div>

                  {/* 删除按钮 */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteSession(session.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 hover:text-red-400 transition-all duration-200 hover:bg-white/5 rounded-md cursor-pointer text-[var(--text-muted)] shrink-0 ml-1.5 self-start mt-0.5"
                    title="删除会话"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </aside>
  );
};
