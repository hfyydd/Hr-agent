import React, { useState, useEffect } from 'react';
import { invokeApi } from '../../utils/api';
import { Settings, Cpu, ArrowRight, ShieldCheck, GraduationCap, Users, Sun, Moon } from 'lucide-react';
import ReactECharts from 'echarts-for-react';

interface PortalProps {
  onEnterChat: () => void;
  onOpenSettings: () => void;
  onOpenGuide: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}

interface StatsData {
  total_police: number;
  avg_age: number;
  party_count: number;
  high_edu_count: number;
  male_count: number;
  female_count: number;
  age_under_35: number;
  age_36_40: number;
  age_41_45: number;
  age_46_55: number;
  age_above_56: number;
  work_0_10: number;
  work_10_20: number;
  work_20_30: number;
  work_above_30: number;
  edu_postgraduate: number;
  edu_undergraduate: number;
  edu_college: number;
  edu_secondary_below: number;
  dept_distribution: Array<{ name: string; count: number }>;
}

export const Portal: React.FC<PortalProps> = ({ onEnterChat, onOpenSettings, onOpenGuide, theme, onToggleTheme }) => {
  const [stats, setStats] = useState<StatsData>({
    total_police: 0,
    avg_age: 0,
    party_count: 0,
    high_edu_count: 0,
    male_count: 0,
    female_count: 0,
    age_under_35: 0,
    age_36_40: 0,
    age_41_45: 0,
    age_46_55: 0,
    age_above_56: 0,
    work_0_10: 0,
    work_10_20: 0,
    work_20_30: 0,
    work_above_30: 0,
    edu_postgraduate: 0,
    edu_undergraduate: 0,
    edu_college: 0,
    edu_secondary_below: 0,
    dept_distribution: [],
  });

  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const loadStats = async () => {
      try {
        const res = await invokeApi<StatsData>('get_dashboard_stats');
        setStats(res);
      } catch (err) {
        console.error('Failed to load dashboard stats from database:', err);
      } finally {
        setIsLoading(false);
      }
    };
    loadStats();
  }, []);

  const total = stats.total_police;
  const hasData = total > 0;

  // ECharts Theme Configs
  const isDark = theme === 'dark';
  const textColor = isDark ? 'rgba(255, 255, 255, 0.9)' : '#1e293b';
  const subTextColor = isDark ? 'rgba(255, 255, 255, 0.5)' : '#64748b';
  const splitLineColor = isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.05)';

  // 1. Gender Donut Option
  const genderOption = {
    tooltip: {
      trigger: 'item',
      backgroundColor: isDark ? '#111422' : '#ffffff',
      borderColor: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.08)',
      textStyle: { color: textColor, fontSize: 13, fontWeight: 'bold' }
    },
    legend: {
      bottom: '2%',
      left: 'center',
      textStyle: { color: textColor, fontSize: 11, fontWeight: 'bold' },
      icon: 'circle',
      itemWidth: 8,
      itemHeight: 8
    },
    series: [
      {
        name: '性别比例',
        type: 'pie',
        radius: ['45%', '70%'],
        center: ['50%', '42%'],
        avoidLabelOverlap: false,
        itemStyle: {
          borderRadius: 6
        },
        label: {
          show: false,
          position: 'center'
        },
        emphasis: {
          label: {
            show: true,
            fontSize: 14,
            fontWeight: 'bold',
            color: textColor,
            formatter: `{b}\n{d}%`
          }
        },
        labelLine: {
          show: false
        },
        data: [
          { value: stats.male_count, name: '男性', itemStyle: { color: '#3b82f6' } },
          { value: stats.female_count, name: '女性', itemStyle: { color: '#ec4899' } }
        ]
      }
    ]
  };

  // 2. Years of Service Horizontal Bar Option
  const workOption = {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      backgroundColor: isDark ? '#111422' : '#ffffff',
      borderColor: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.08)',
      textStyle: { color: textColor, fontSize: 13, fontWeight: 'bold' }
    },
    grid: {
      left: '3%',
      right: '8%',
      bottom: '6%',
      top: '5%',
      containLabel: true
    },
    xAxis: {
      type: 'value',
      splitLine: { lineStyle: { color: splitLineColor } },
      axisLabel: { color: subTextColor, fontSize: 11 }
    },
    yAxis: {
      type: 'category',
      data: ['30年以上', '20-30年', '10-20年', '0-10年'],
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: textColor, fontSize: 12, fontWeight: 'bold' }
    },
    series: [
      {
        name: '人数',
        type: 'bar',
        barWidth: '40%',
        itemStyle: {
          borderRadius: [0, 4, 4, 0],
          color: (params: any) => {
            const colors = [
              ['#ef4444', '#f87171'], // 30年以上
              ['#a855f7', '#c084fc'], // 20-30年
              ['#6366f1', '#818cf8'], // 10-20年
              ['#06b6d4', '#22d3ee']  // 0-10年
            ];
            return {
              type: 'linear',
              x: 0, y: 0, x2: 1, y2: 0,
              colorStops: [
                { offset: 0, color: colors[params.dataIndex % colors.length][0] },
                { offset: 1, color: colors[params.dataIndex % colors.length][1] }
              ]
            };
          }
        },
        data: [stats.work_above_30, stats.work_20_30, stats.work_10_20, stats.work_0_10]
      }
    ]
  };

  // 3. Education Rose Option
  const eduOption = {
    tooltip: {
      trigger: 'item',
      formatter: '{b}: {c}人 ({d}%)',
      backgroundColor: isDark ? '#111422' : '#ffffff',
      borderColor: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.08)',
      textStyle: { color: textColor, fontSize: 13, fontWeight: 'bold' }
    },
    legend: {
      bottom: '2%',
      left: 'center',
      textStyle: { color: textColor, fontSize: 11, fontWeight: 'bold' },
      icon: 'circle',
      itemGap: 6,
      itemWidth: 8,
      itemHeight: 8
    },
    series: [
      {
        name: '学历结构',
        type: 'pie',
        radius: ['20%', '65%'],
        center: ['50%', '42%'],
        roseType: 'radius',
        itemStyle: {
          borderRadius: 4
        },
        label: {
          show: false
        },
        emphasis: {
          label: {
            show: true,
            fontSize: 12,
            fontWeight: 'bold',
            color: textColor
          }
        },
        data: [
          { value: stats.edu_postgraduate, name: '硕士及以上', itemStyle: { color: '#a855f7' } },
          { value: stats.edu_undergraduate, name: '大学本科', itemStyle: { color: '#3b82f6' } },
          { value: stats.edu_college, name: '大学专科', itemStyle: { color: '#10b981' } },
          { value: stats.edu_secondary_below, name: '其他', itemStyle: { color: '#f59e0b' } }
        ]
      }
    ]
  };

  // 4. Age Vertical Bar Option
  const ageOption = {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      backgroundColor: isDark ? '#111422' : '#ffffff',
      borderColor: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.08)',
      textStyle: { color: textColor, fontSize: 13, fontWeight: 'bold' }
    },
    grid: {
      left: '3%',
      right: '3%',
      bottom: '6%',
      top: '12%',
      containLabel: true
    },
    xAxis: {
      type: 'category',
      data: ['35岁↓', '36-40', '41-45', '46-55', '56岁↑'],
      axisTick: { alignWithLabel: true },
      axisLine: { show: false },
      axisLabel: { color: textColor, fontSize: 12, fontWeight: 'bold' }
    },
    yAxis: {
      type: 'value',
      splitLine: { lineStyle: { color: splitLineColor } },
      axisLabel: { color: subTextColor, fontSize: 11 }
    },
    series: [
      {
        name: '人数',
        type: 'bar',
        barWidth: '45%',
        itemStyle: {
          borderRadius: [4, 4, 0, 0],
          color: {
            type: 'linear',
            x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: '#a855f7' },
              { offset: 1, color: 'rgba(168, 85, 247, 0.2)' }
            ]
          }
        },
        data: [stats.age_under_35, stats.age_36_40, stats.age_41_45, stats.age_46_55, stats.age_above_56]
      }
    ]
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[var(--bg-app)] flex flex-col justify-between p-6 text-[var(--text-primary)] select-none">
      {/* Dynamic Glowing Backgrounds */}
      <div className="absolute top-[-10%] left-[-15%] w-[60%] h-[60%] rounded-full bg-blue-500/5 blur-[130px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full bg-purple-500/5 blur-[150px] pointer-events-none" />
      <div className="absolute top-[35%] left-[30%] w-[40%] h-[40%] rounded-full bg-indigo-500/3 blur-[120px] pointer-events-none" />

      {/* Top Header */}
      <header className="flex justify-between items-center z-10 w-full border-b border-[var(--border-color)] pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#7952e9] to-[#b34bff] flex items-center justify-center font-bold text-white shadow-lg text-lg">
            HR
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold tracking-widest uppercase py-0.5 px-2 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30">
                企业看板
              </span>
              <h2 className="text-xs font-bold text-[var(--text-muted)] tracking-widest uppercase">集团总部管理中心</h2>
            </div>
            <h1 className="text-xl md:text-2xl font-black text-[var(--text-primary)] tracking-wider mt-0.5">通用人事数据决策大屏</h1>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Guide Mode Button */}
          <button
            onClick={onOpenGuide}
            title="智能数据导入向导"
            className="flex items-center gap-2 py-2.5 px-4 rounded-xl bg-gradient-to-r from-purple-600/10 to-indigo-600/10 border border-purple-500/30 hover:border-purple-500 hover:bg-[#7952e9]/10 text-purple-400 hover:text-purple-300 transition-all cursor-pointer text-sm font-bold shadow-md shadow-purple-500/5 hover:scale-[1.02] active:scale-95 duration-200"
          >
            <span className="animate-pulse">⚡</span>
            <span>引导导入模式</span>
          </button>
          
          <button
            onClick={onToggleTheme}
            title={theme === 'dark' ? '切换至浅色主题' : '切换至深色主题'}
            className="flex items-center justify-center p-2.5 rounded-xl bg-[var(--input-bg)] border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--card-bg-hover)] transition-all cursor-pointer"
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <button
            onClick={onOpenSettings}
            title="系统设置"
            className="flex items-center gap-2 p-2.5 rounded-xl bg-[var(--input-bg)] border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--card-bg-hover)] transition-all cursor-pointer text-sm font-bold"
          >
            <Settings size={16} />
            <span>设置</span>
          </button>
        </div>
      </header>

      {/* Main Dashboard Layout */}
      <main className="flex-1 flex flex-col justify-between py-6 gap-6 z-10 overflow-hidden">
        
        {/* Row 1: Key Indicators */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 w-full">
          {/* Indicator 1 */}
          <div className="rounded-xl p-5 bg-[var(--card-bg)] border border-[var(--border-color)] backdrop-blur-md flex items-center justify-between shadow-lg">
            <div className="space-y-1">
              <span className="text-xs md:text-sm font-bold text-[var(--text-secondary)] tracking-wider">在职员工总数</span>
              <h2 className="text-3xl font-black text-[var(--text-primary)] tracking-tight">
                {isLoading ? '...' : (hasData ? stats.total_police : '0')} <span className="text-xs font-bold text-[var(--text-secondary)]">人</span>
              </h2>
              <p className="text-[11px] text-green-400 font-semibold">SQLite 动态数据载入</p>
            </div>
            <div className="p-3 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/10 flex items-center justify-center">
              <Users size={22} />
            </div>
          </div>

          {/* Indicator 2 */}
          <div className="rounded-xl p-5 bg-[var(--card-bg)] border border-[var(--border-color)] backdrop-blur-md flex items-center justify-between shadow-lg">
            <div className="space-y-1">
              <span className="text-xs md:text-sm font-bold text-[var(--text-secondary)] tracking-wider">平均年龄</span>
              <h2 className="text-3xl font-black text-[var(--text-primary)] tracking-tight">
                {isLoading ? '...' : (hasData ? stats.avg_age : '0.0')} <span className="text-xs font-bold text-[var(--text-secondary)]">岁</span>
              </h2>
              <p className="text-[11px] text-purple-400 font-semibold">组织人员阶层健康测算</p>
            </div>
            <div className="p-3 rounded-xl bg-purple-500/10 text-purple-400 border border-purple-500/10 flex items-center justify-center">
              <Cpu size={22} />
            </div>
          </div>

          {/* Indicator 3 */}
          <div className="rounded-xl p-5 bg-[var(--card-bg)] border border-[var(--border-color)] backdrop-blur-md flex items-center justify-between shadow-lg">
            <div className="space-y-1">
              <span className="text-xs md:text-sm font-bold text-[var(--text-secondary)] tracking-wider">中共党员数</span>
              <h2 className="text-3xl font-black text-[var(--text-primary)] tracking-tight">
                {isLoading ? '...' : (hasData ? stats.party_count : '0')} <span className="text-xs font-bold text-[var(--text-secondary)]">人</span>
              </h2>
              <p className="text-[11px] text-red-400 font-semibold">党员在职占比 {((stats.party_count / (total || 1)) * 100).toFixed(1)}%</p>
            </div>
            <div className="p-3 rounded-xl bg-red-500/10 text-red-400 border border-red-500/10 flex items-center justify-center">
              <ShieldCheck size={22} />
            </div>
          </div>

          {/* Indicator 4 */}
          <div className="rounded-xl p-5 bg-[var(--card-bg)] border border-[var(--border-color)] backdrop-blur-md flex items-center justify-between shadow-lg">
            <div className="space-y-1">
              <span className="text-xs md:text-sm font-bold text-[var(--text-secondary)] tracking-wider">硕士及以上人才</span>
              <h2 className="text-3xl font-black text-[var(--text-primary)] tracking-tight">
                {isLoading ? '...' : (hasData ? stats.high_edu_count : '0')} <span className="text-xs font-bold text-[var(--text-secondary)]">人</span>
              </h2>
              <p className="text-[11px] text-indigo-400 font-semibold">核心骨干高学历人才结构</p>
            </div>
            <div className="p-3 rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/10 flex items-center justify-center">
              <GraduationCap size={22} />
            </div>
          </div>
        </div>

        {/* Row 2: Charts Grid */}
        <div className="flex-1 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 min-h-0">
          
          {/* Chart 1: 男女比例 */}
          <div className="rounded-xl p-4.5 bg-[var(--card-bg)] border border-[var(--border-color)] backdrop-blur-md flex flex-col justify-between shadow-lg">
            <div className="border-b border-[var(--border-color)] pb-2 mb-2.5">
              <h3 className="text-sm md:text-base font-extrabold text-[var(--text-secondary)] tracking-wide">👫 男女比例统计</h3>
            </div>
            {hasData ? (
              <div className="flex-1 min-h-0">
                <ReactECharts
                  option={genderOption}
                  style={{ height: '100%', width: '100%' }}
                  opts={{ renderer: 'canvas' }}
                />
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center text-xs font-semibold text-[var(--text-muted)]">无有效分析数据</div>
            )}
          </div>

          {/* Chart 2: 工作年限 */}
          <div className="rounded-xl p-4.5 bg-[var(--card-bg)] border border-[var(--border-color)] backdrop-blur-md flex flex-col justify-between shadow-lg">
            <div className="border-b border-[var(--border-color)] pb-2 mb-2.5">
              <h3 className="text-sm md:text-base font-extrabold text-[var(--text-secondary)] tracking-wide">💼 司龄年限分布比例</h3>
            </div>
            {hasData ? (
              <div className="flex-1 min-h-0">
                <ReactECharts
                  option={workOption}
                  style={{ height: '100%', width: '100%' }}
                  opts={{ renderer: 'canvas' }}
                />
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center text-xs font-semibold text-[var(--text-muted)]">无有效分析数据</div>
            )}
          </div>

          {/* Chart 3: 学历统计 */}
          <div className="rounded-xl p-4.5 bg-[var(--card-bg)] border border-[var(--border-color)] backdrop-blur-md flex flex-col justify-between shadow-lg">
            <div className="border-b border-[var(--border-color)] pb-2 mb-2.5">
              <h3 className="text-sm md:text-base font-extrabold text-[var(--text-secondary)] tracking-wide">🎓 核心最高学历统计</h3>
            </div>
            {hasData ? (
              <div className="flex-1 min-h-0">
                <ReactECharts
                  option={eduOption}
                  style={{ height: '100%', width: '100%' }}
                  opts={{ renderer: 'canvas' }}
                />
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center text-xs font-semibold text-[var(--text-muted)]">无有效分析数据</div>
            )}
          </div>

          {/* Chart 4: 年龄分布 */}
          <div className="rounded-xl p-4.5 bg-[var(--card-bg)] border border-[var(--border-color)] backdrop-blur-md flex flex-col justify-between shadow-lg">
            <div className="border-b border-[var(--border-color)] pb-2 mb-2.5">
              <h3 className="text-sm md:text-base font-extrabold text-[var(--text-secondary)] tracking-wide">🎂 组织人员年龄分布</h3>
            </div>
            {hasData ? (
              <div className="flex-1 min-h-0">
                <ReactECharts
                  option={ageOption}
                  style={{ height: '100%', width: '100%' }}
                  opts={{ renderer: 'canvas' }}
                />
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center text-xs font-semibold text-[var(--text-muted)]">无有效分析数据</div>
            )}
          </div>
        </div>

        {/* Central Entrance Panel */}
        <div className="py-2.5 flex flex-col items-center justify-center text-center space-y-3">
          <div className="relative">
            {/* Pulsing ring behind the button */}
            <div className="absolute inset-0 rounded-2xl bg-[#7952e9]/20 blur-xl animate-pulse scale-110" />
            <button
              onClick={onEnterChat}
              className="relative group flex items-center justify-center gap-3 py-3.5 px-9 rounded-xl bg-gradient-to-r from-[#7952e9] via-[#9466ff] to-[#b34bff] hover:from-[#845ef7] hover:to-[#be4bdb] text-white font-extrabold text-base tracking-widest shadow-xl hover:scale-[1.03] active:scale-[0.98] transition-all duration-300 cursor-pointer border border-white/10"
            >
              <Cpu size={18} className="animate-spin-slow" />
              <span>人事查询智能体对话</span>
              <ArrowRight size={16} className="transform group-hover:translate-x-1.5 transition-transform" />
            </button>
          </div>
          <p className="text-sm font-medium text-[var(--text-muted)] max-w-xl mx-auto leading-relaxed">
            由本地大模型算力驱动，支持自然语言进行人事主表及学历/家属从表关联查询，保障内部敏感信息物理安全。
          </p>
        </div>

      </main>

      {/* Bottom Footer */}
      <footer className="z-10 flex flex-col sm:flex-row justify-between items-center border-t border-[var(--border-color)] pt-3 text-xs text-[var(--text-muted)] gap-3 font-semibold">
        <div className="flex items-center gap-2">
          <ShieldCheck size={14} className="text-[#a855f7] animate-pulse" />
          <span className="text-[var(--text-secondary)] font-bold">
            数据安全等级保护：数据完全离线驻留本地 SQLite，无任何公网外传链路。
          </span>
        </div>
        <div>
          <span>© 2026 企业管理中心技术支撑</span>
        </div>
      </footer>
    </div>
  );
};
