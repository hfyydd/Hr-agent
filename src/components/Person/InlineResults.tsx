import React from 'react';
import { PersonCard } from './PersonCard';
import { PersonTable } from './PersonTable';

interface InlineResultsProps {
  results?: any[];
  isLoading?: boolean;
}

export const InlineResults: React.FC<InlineResultsProps> = ({ results, isLoading }) => {
  if (isLoading) {
    // 渲染骨架屏 Skeleton
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 w-full animate-pulse select-none">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="p-4 bg-white/3 border border-white/5 rounded-xl flex gap-3.5 items-center">
            <div className="w-14 h-14 rounded-lg bg-white/5" />
            <div className="space-y-2 flex-1">
              <div className="h-4 bg-white/5 rounded w-1/3" />
              <div className="h-3 bg-white/5 rounded w-2/3" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (!results || results.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center p-8 border border-dashed border-[var(--border-color)] bg-[var(--card-bg)] rounded-xl text-[var(--text-muted)] gap-2 select-none w-full max-w-md">
        <span className="text-3xl">🔍</span>
        <div className="text-sm font-bold text-[var(--text-primary)]">未查询到符合条件的人员</div>
        <div className="text-xs text-[var(--text-secondary)]">请尝试修改查询条件或换个方式提问</div>
      </div>
    );
  }

  // 判断是否为人员列表：检查首个元素是否包含姓名或人员主键
  const firstItem = results[0];
  const isPersonnel = !!(firstItem && (
    firstItem.hasOwnProperty('A0101') || 
    firstItem.hasOwnProperty('A0000') || 
    firstItem.hasOwnProperty('name') || 
    firstItem.hasOwnProperty('emp_name') || 
    firstItem.hasOwnProperty('emp_id') || 
    firstItem.hasOwnProperty('xm') || 
    firstItem.hasOwnProperty('XM')
  ));

  if (!isPersonnel) {
    // 渲染美观的统计数据看板
    return (
      <div className="flex flex-col gap-3.5 p-5 bg-[var(--card-bg)] border border-[var(--border-color)] rounded-xl w-fit min-w-[200px] shadow-lg select-text glass-panel">
        {results.map((row, idx) => (
          <div key={idx} className="flex flex-col gap-2">
            {Object.entries(row).map(([key, val]) => (
              <div key={key} className="flex items-baseline justify-between gap-6">
                <span className="text-[var(--text-secondary)] text-sm font-bold">{key}</span>
                <span className="text-2xl font-black text-[#a855f7] tracking-tight">
                  {typeof val === 'number' ? val.toLocaleString() : String(val)}
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>
    );
  }

  // 核心判断逻辑 (人员列表)
  if (results.length <= 6) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 w-full">
        {results.map((person, idx) => (
          <PersonCard key={person.emp_id || person.A0000 || person.id || idx} person={person} />
        ))}
      </div>
    );
  }

  return <PersonTable results={results} />;
};
