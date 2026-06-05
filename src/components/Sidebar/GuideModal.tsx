import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Upload, Database, CheckCircle2, Loader2, Sparkles } from 'lucide-react';
import { invokeApi } from '../../utils/api';

interface GuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const GuideModal: React.FC<GuideModalProps> = ({ isOpen, onClose }) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [importType, setImportType] = useState<'csv' | 'sqlite' | null>(null);
  
  // CSV State
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [csvData, setCsvData] = useState<any[]>([]);
  const [isParsing, setIsParsing] = useState(false);
  
  // SQLite State
  const [sqlitePath, setSqlitePath] = useState('');
  
  // Running States
  const [statusText, setStatusText] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  
  // Step 3 Result State
  const [analysisResult, setAnalysisResult] = useState<{
    personnel_table: string;
    id_column: string;
    fields_count: number;
    records_count: number;
    fields_dictionary: Record<string, string>;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  // 健壮的 CSV 解析算法
  const parseCSV = (text: string) => {
    const lines = text.split(/\r?\n/).filter(line => line.trim() !== '');
    if (lines.length === 0) return [];
    
    const splitLine = (line: string) => {
      const result = [];
      let current = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
          inQuotes = !inQuotes;
        } else if (char === ',' && !inQuotes) {
          result.push(current.trim().replace(/^"|"$/g, ''));
          current = '';
        } else {
          current += char;
        }
      }
      result.push(current.trim().replace(/^"|"$/g, ''));
      return result;
    };

    const headers = splitLine(lines[0]);
    const records = [];
    for (let i = 1; i < lines.length; i++) {
      const values = splitLine(lines[i]);
      const obj: Record<string, any> = {};
      headers.forEach((header, index) => {
        if (!header) return;
        let val = values[index] !== undefined ? values[index] : '';
        // 尝试转换为数字
        if (val !== '' && !isNaN(Number(val)) && !val.startsWith('0') && val.length < 10) {
          obj[header] = Number(val);
        } else {
          obj[header] = val;
        }
      });
      records.push(obj);
    }
    return records;
  };

  const handleFileDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) {
      handleCsvFile(file);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleCsvFile(file);
    }
  };

  const handleCsvFile = (file: File) => {
    if (!file.name.endsWith('.csv')) {
      setErrorText('⚠️ 引导模式目前主要支持 .csv 表格文件格式，请确保另存为 CSV 后上传。');
      return;
    }
    setErrorText(null);
    setCsvFile(file);
    setIsParsing(true);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const parsed = parseCSV(text);
        if (parsed.length === 0) {
          throw new Error('CSV 文件中没有有效的行列数据！');
        }
        setCsvData(parsed);
      } catch (err: any) {
        setErrorText(err.message || '解析 CSV 失败，请检查文件格式。');
        setCsvFile(null);
      } finally {
        setIsParsing(false);
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  // 开始导入与 AI 分析
  const handleStartImport = async () => {
    setIsProcessing(true);
    setErrorText(null);
    try {
      if (importType === 'csv') {
        setStatusText('📂 正在向本地传输并动态创建 SQLite 数据表...');
        await invokeApi('import_csv_data', { data: csvData });
        
        setStatusText('🤖 正在联动大模型进行 Schema 意图及字段对照字典分析...');
        const result: any = await invokeApi('ai_analyze_schema');
        setAnalysisResult(result);
      } else if (importType === 'sqlite') {
        if (!sqlitePath.trim()) {
          throw new Error('请输入 SQLite 数据库的本地绝对路径。');
        }
        setStatusText('📂 正在连接您指定的本地数据库，重组只读连接池...');
        // 先进行配置更新
        await invokeApi('update_config', {
          newConfig: {
            api_provider: 'openai', // 保持原有配置
            api_key: '', 
            api_base: '',
            model_name: '',
            database_path: sqlitePath,
            server_port: 8080
          }
        });
        
        setStatusText('🤖 正在扫描数据库并让大模型进行表主从角色及主键分析...');
        const result: any = await invokeApi('ai_analyze_schema');
        setAnalysisResult(result);
      }
      setStep(3);
    } catch (err: any) {
      console.error('Import process failed:', err);
      setErrorText(err.toString() || '导入或 AI 结构分析失败，请确认数据库连接或 LLM API 配置正确。');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFinish = () => {
    // 刷新浏览器以应用全新的数据库与字段翻译字典
    window.location.reload();
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
        <div className="absolute inset-0" onClick={onClose} />
        
        <motion.div
          initial={{ scale: 0.92, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.92, opacity: 0 }}
          className="relative w-full max-w-xl bg-[var(--modal-bg)] border border-[var(--border-color)] rounded-2xl shadow-2xl overflow-hidden flex flex-col glass-panel"
        >
          {/* Header */}
          <div className="flex justify-between items-center p-5 border-b border-[var(--border-color)]">
            <div className="flex items-center gap-2">
              <Sparkles size={20} className="text-[#a855f7]" />
              <h3 className="text-lg font-extrabold text-[var(--text-primary)]">⚡ 智能引导数据导入模式</h3>
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--card-bg-hover)] cursor-pointer transition-all"
            >
              <X size={18} />
            </button>
          </div>

          {/* Step Progress bar */}
          <div className="px-6 py-4 bg-[var(--bg-sidebar-left)] border-b border-[var(--border-color)] flex justify-between items-center select-none text-xs md:text-sm font-bold text-[var(--text-secondary)]">
            {[
              { num: 1, label: '选择数据源' },
              { num: 2, label: '加载配置' },
              { num: 3, label: 'AI 意图解析' }
            ].map((s) => (
              <div key={s.num} className="flex items-center gap-2">
                <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs border font-extrabold ${
                  step === s.num
                    ? 'bg-[#7952e9] text-white border-transparent'
                    : step > s.num
                      ? 'bg-green-500/20 text-green-400 border-green-500/30'
                      : 'bg-[var(--input-bg)] text-[var(--text-muted)] border-[var(--border-color)]'
                }`}>
                  {s.num}
                </span>
                <span className={step === s.num ? 'text-[var(--text-primary)]' : ''}>{s.label}</span>
              </div>
            ))}
          </div>

          {/* Modal Body */}
          <div className="p-6 flex-1 min-h-[300px] overflow-y-auto space-y-4">
            
            {errorText && (
              <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm leading-relaxed">
                {errorText}
              </div>
            )}

            {step === 1 && (
              <div className="space-y-6">
                <div className="text-sm font-bold text-[var(--text-secondary)]">
                  请选择您要导入或分析的数据源类型：
                </div>
                <div className="grid grid-cols-2 gap-4">
                  {/* Card 1: CSV */}
                  <button
                    onClick={() => {
                      setImportType('csv');
                      setStep(2);
                    }}
                    className="p-5 rounded-2xl border border-[var(--border-color)] bg-[var(--card-bg)] hover:border-[#7952e9] hover:bg-[#7952e9]/5 transition-all text-left flex flex-col gap-3 group cursor-pointer"
                  >
                    <div className="p-3.5 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/10 w-fit">
                      <Upload size={24} />
                    </div>
                    <div>
                      <h4 className="font-extrabold text-[var(--text-primary)] text-sm group-hover:text-[#a855f7]">Excel / CSV 表格</h4>
                      <p className="text-xs text-[var(--text-muted)] font-medium leading-relaxed mt-1">
                        将人事名册/明细表另存为 CSV 拖拽上传，系统将自动创建 SQLite 数据库。
                      </p>
                    </div>
                  </button>

                  {/* Card 2: SQLite */}
                  <button
                    onClick={() => {
                      setImportType('sqlite');
                      setStep(2);
                    }}
                    className="p-5 rounded-2xl border border-[var(--border-color)] bg-[var(--card-bg)] hover:border-[#7952e9] hover:bg-[#7952e9]/5 transition-all text-left flex flex-col gap-3 group cursor-pointer"
                  >
                    <div className="p-3.5 rounded-xl bg-purple-500/10 text-purple-400 border border-purple-500/10 w-fit">
                      <Database size={24} />
                    </div>
                    <div>
                      <h4 className="font-extrabold text-[var(--text-primary)] text-sm group-hover:text-[#a855f7]">SQLite 数据库</h4>
                      <p className="text-xs text-[var(--text-muted)] font-medium leading-relaxed mt-1">
                        指定您本地已有的 SQLite `.db` 或 `.sqlite` 数据库文件，AI 智能分析表结构。
                      </p>
                    </div>
                  </button>
                </div>
              </div>
            )}

            {step === 2 && importType === 'csv' && (
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-bold text-[var(--text-secondary)]">拖拽或选择您的 CSV 文件：</div>
                  <button onClick={() => setStep(1)} className="text-xs text-[#a855f7] font-semibold hover:underline">返回重选</button>
                </div>

                <div
                  onDragOver={handleDragOver}
                  onDrop={handleFileDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-[var(--border-color)] hover:border-[#7952e9] bg-[var(--input-bg)]/30 hover:bg-[#7952e9]/5 rounded-2xl p-8 text-center flex flex-col items-center justify-center gap-3 cursor-pointer transition-all min-h-[160px]"
                >
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileSelect}
                    accept=".csv"
                    className="hidden"
                  />
                  {isParsing ? (
                    <Loader2 size={32} className="text-[#a855f7] animate-spin" />
                  ) : csvFile ? (
                    <CheckCircle2 size={32} className="text-green-500 animate-bounce" />
                  ) : (
                    <Upload size={32} className="text-[var(--text-muted)]" />
                  )}
                  <div>
                    <h5 className="text-sm font-extrabold text-[var(--text-primary)]">
                      {csvFile ? csvFile.name : '将 CSV 文件拖拽至此，或点击选择'}
                    </h5>
                    <p className="text-xs text-[var(--text-muted)] mt-1 font-semibold">
                      {csvFile ? `已成功解析 ${csvData.length} 行记录` : '支持拖入由 Excel 另存出的标准 UTF-8 .csv 文件'}
                    </p>
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-4">
                  <button
                    onClick={() => setStep(1)}
                    className="py-2.5 px-5 rounded-xl border border-[var(--border-color)] bg-[var(--card-bg)] text-[var(--text-secondary)] font-bold text-sm cursor-pointer hover:bg-[var(--card-bg-hover)]"
                  >
                    上一步
                  </button>
                  <button
                    onClick={handleStartImport}
                    disabled={csvData.length === 0 || isProcessing}
                    className="py-2.5 px-6 rounded-xl bg-gradient-to-r from-[#7952e9] to-[#b34bff] text-white font-extrabold text-sm cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed hover:shadow-lg active:scale-95 transition-all flex items-center gap-2"
                  >
                    {isProcessing && <Loader2 size={16} className="animate-spin" />}
                    <span>开始智能导入与 AI 分析</span>
                  </button>
                </div>
              </div>
            )}

            {step === 2 && importType === 'sqlite' && (
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-bold text-[var(--text-secondary)]">请输入本地 SQLite 数据库绝对路径：</div>
                  <button onClick={() => setStep(1)} className="text-xs text-[#a855f7] font-semibold hover:underline">返回重选</button>
                </div>

                <div className="space-y-2">
                  <input
                    type="text"
                    value={sqlitePath}
                    onChange={(e) => setSqlitePath(e.target.value)}
                    placeholder="e.g. /Users/username/Desktop/my_database.db"
                    className="w-full py-3 px-4 rounded-xl bg-[var(--input-bg)] border border-[var(--border-color)] text-[var(--text-primary)] text-sm focus:outline-none focus:border-[#7952e9]"
                  />
                  <p className="text-[11px] text-[var(--text-muted)] leading-relaxed font-semibold pl-1">
                    系统在本地运行时，可以直接只读连接您的本地 SQLite 文件。请确保路径正确且文件未被锁死。
                  </p>
                </div>

                <div className="flex justify-end gap-3 pt-4">
                  <button
                    onClick={() => setStep(1)}
                    className="py-2.5 px-5 rounded-xl border border-[var(--border-color)] bg-[var(--card-bg)] text-[var(--text-secondary)] font-bold text-sm cursor-pointer hover:bg-[var(--card-bg-hover)]"
                  >
                    上一步
                  </button>
                  <button
                    onClick={handleStartImport}
                    disabled={!sqlitePath.trim() || isProcessing}
                    className="py-2.5 px-6 rounded-xl bg-gradient-to-r from-[#7952e9] to-[#b34bff] text-white font-extrabold text-sm cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed hover:shadow-lg active:scale-95 transition-all flex items-center gap-2"
                  >
                    {isProcessing && <Loader2 size={16} className="animate-spin" />}
                    <span>连接并进行 AI 结构分析</span>
                  </button>
                </div>
              </div>
            )}

            {step === 3 && analysisResult && (
              <div className="space-y-5 select-text">
                <div className="text-center py-2 space-y-1">
                  <CheckCircle2 size={44} className="text-green-500 mx-auto animate-bounce" />
                  <h4 className="font-black text-[var(--text-primary)] text-lg">AI 结构分析与映射匹配成功！</h4>
                  <p className="text-xs text-[var(--text-muted)] font-semibold">您的新数据源已配置成功，以下是 AI 解析出的元数据报告：</p>
                </div>

                <div className="p-4 bg-[var(--input-bg)]/40 border border-[var(--border-color)] rounded-xl space-y-3 text-xs leading-relaxed font-semibold">
                  <div className="flex justify-between border-b border-[var(--border-color)] pb-2">
                    <span className="text-[var(--text-muted)]">识别出人员主表</span>
                    <span className="text-[var(--text-primary)] font-bold font-mono">{analysisResult.personnel_table}</span>
                  </div>
                  <div className="flex justify-between border-b border-[var(--border-color)] pb-2">
                    <span className="text-[var(--text-muted)]">识别主键列</span>
                    <span className="text-[var(--text-primary)] font-bold font-mono">{analysisResult.id_column}</span>
                  </div>
                  <div className="flex justify-between border-b border-[var(--border-color)] pb-2">
                    <span className="text-[var(--text-muted)]">导入记录总数</span>
                    <span className="text-[var(--text-primary)] font-bold">{analysisResult.records_count} 条</span>
                  </div>
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[var(--text-muted)]">大模型解析出的中文友好列映射 (部分展示)：</div>
                    <div className="grid grid-cols-2 gap-2 bg-[var(--card-bg)] p-2.5 border border-[var(--border-color)] rounded-lg font-mono">
                      {Object.entries(analysisResult.fields_dictionary).slice(0, 6).map(([key, label]) => (
                        <div key={key} className="flex justify-between border-b border-dashed border-[var(--border-color)] pb-1 last:border-b-0">
                          <span className="text-[var(--text-muted)] text-[10px]">{key}</span>
                          <span className="text-[#a855f7] font-bold text-[11px]">{label}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex justify-center pt-2">
                  <button
                    onClick={handleFinish}
                    className="py-3 px-8 rounded-xl bg-green-600 hover:bg-green-500 text-white font-extrabold text-sm cursor-pointer shadow-lg hover:scale-105 active:scale-95 transition-all"
                  >
                    完成引导，开始体验
                  </button>
                </div>
              </div>
            )}

            {isProcessing && (
              <div className="absolute inset-0 bg-[var(--modal-bg)]/80 backdrop-blur-xs flex flex-col items-center justify-center space-y-4">
                <Loader2 size={40} className="text-[#a855f7] animate-spin" />
                <div className="text-sm font-bold text-[var(--text-primary)] animate-pulse">{statusText}</div>
              </div>
            )}

          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
