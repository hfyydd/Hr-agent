import { useState, useEffect } from 'react';
import { Sidebar } from './components/Sidebar/Sidebar';
import { ChatWindow } from './components/Chat/ChatWindow';
import { DetailDrawer } from './components/Person/DetailDrawer';
import { SettingsModal } from './components/Sidebar/SettingsModal';
import { Portal } from './components/Portal/Portal';
import { GuideModal } from './components/Sidebar/GuideModal';
import { useChatStore } from './store/useChatStore';

function App() {
  const [view, setView] = useState<'portal' | 'chat'>('portal');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const { sessions, createSession, loadFieldsDictionary } = useChatStore();

  useEffect(() => {
    loadFieldsDictionary();
  }, [loadFieldsDictionary]);

  // 当会话列表为空时，自动创建默认会话，防止输入框无响应
  useEffect(() => {
    if (sessions.length === 0) {
      createSession();
    }
  }, [sessions, createSession]);

  useEffect(() => {
    const root = window.document.documentElement;
    if (theme === 'light') {
      root.classList.add('light');
    } else {
      root.classList.remove('light');
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)] antialiased font-sans transition-colors duration-300">
      {view === 'portal' ? (
        <Portal 
          onEnterChat={() => setView('chat')} 
          onOpenSettings={() => setIsSettingsOpen(true)}
          onOpenGuide={() => setIsGuideOpen(true)}
          theme={theme}
          onToggleTheme={toggleTheme}
        />
      ) : (
        <>
          {/* 侧边会话栏 */}
          <Sidebar 
            onOpenSettings={() => setIsSettingsOpen(true)} 
            theme={theme}
            onToggleTheme={toggleTheme}
            onBackToPortal={() => setView('portal')}
          />

          {/* 聊天窗口主区域 */}
          <ChatWindow />
        </>
      )}

      {/* 侧滑详情面板 */}
      <DetailDrawer />

      {/* 系统配置窗口 */}
      <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />

      {/* 智能引导导入弹窗 */}
      <GuideModal isOpen={isGuideOpen} onClose={() => setIsGuideOpen(false)} />
    </div>
  );
}

export default App;
