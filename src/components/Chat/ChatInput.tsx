import React, { useState, KeyboardEvent } from 'react';
import { useChatStore } from '../../store/useChatStore';
import { Send } from 'lucide-react';

export const ChatInput: React.FC = () => {
  const [text, setText] = useState('');
  const { sendMessage, stopGenerating, isLoading } = useChatStore();

  const handleSend = () => {
    if (text.trim() === '' || isLoading) return;
    sendMessage(text);
    setText('');
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="p-4 bg-gradient-to-t from-[var(--bg-app)] via-[var(--bg-app)]/90 to-transparent">
      <div className="max-w-3xl mx-auto relative flex items-end gap-2 p-1.5 rounded-2xl bg-[var(--card-bg)] border border-[var(--border-color)] shadow-2xl focus-within:border-[#7952e9]/40 focus-within:ring-1 focus-within:ring-[#7952e9]/30 transition-all glass-panel">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="请输入您的问题... 例如：查找研发部的女员工"
          rows={1}
          disabled={isLoading}
          className="flex-1 max-h-24 min-h-[40px] py-2 px-3 bg-transparent text-[var(--text-primary)] text-sm focus:outline-none resize-none disabled:opacity-50 placeholder-[var(--text-muted)] leading-relaxed font-medium"
          style={{ height: 'auto' }}
        />
        
        <button
          onClick={isLoading ? stopGenerating : handleSend}
          disabled={!isLoading && text.trim() === ''}
          className={`shrink-0 p-2.5 rounded-xl flex items-center justify-center transition-all duration-300 cursor-pointer ${
            isLoading
              ? 'bg-red-500 hover:bg-red-600 text-white shadow-md shadow-red-500/10'
              : text.trim() !== ''
                ? 'bg-gradient-to-r from-[#7952e9] to-[#b34bff] text-white shadow-md shadow-purple-500/10'
                : 'bg-[var(--input-bg)] text-[var(--text-muted)]'
          }`}
          title={isLoading ? '停止生成' : '发送消息'}
        >
          {isLoading ? (
            <div className="w-3.5 h-3.5 bg-white rounded-[4px] animate-pulse" />
          ) : (
            <Send size={15} />
          )}
        </button>
      </div>
      <p className="text-[10px] text-[var(--text-muted)] text-center mt-2.5">
        按 Enter 发送，Shift + Enter 换行。人事数据完全在本地 SQLite 执行，不涉及隐私泄露。
      </p>
    </div>
  );
};



