import React, { useState, useEffect } from 'react';
import { useChatStore } from '../../store/useChatStore';
import { invokeApi } from '../../utils/api';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Users, ClipboardList } from 'lucide-react';

export const DetailDrawer: React.FC = () => {
  const { isDrawerOpen, selectedPersonId, closePersonDetail, fieldsDictionary } = useChatStore();
  const [activeTab, setActiveTab] = useState<'profile' | 'family'>('profile');
  const [person, setPerson] = useState<any>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [familyMembers, setFamilyMembers] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (isDrawerOpen && selectedPersonId) {
      loadPersonDetail();
    }
  }, [isDrawerOpen, selectedPersonId]);

  const loadPersonDetail = async () => {
    setIsLoading(true);
    try {
      const detail: {
        info: any;
        photo_base64?: string;
      } = await invokeApi('get_person_detail', { id: selectedPersonId });
      
      setPerson(detail.info);
      setPhoto(detail.photo_base64 || null);

      const family: any[] = await invokeApi('get_family_members', { id: selectedPersonId });
      setFamilyMembers(family || []);
    } catch (err) {
      console.error('Failed to load person detail:', err);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isDrawerOpen || !person) return null;

  const name = person.emp_name || person.A0101 || person.name || person.姓名 || person.xm || person.XM || '未知';
  const gender = person.gender || person.A0104A || person.sex || person.性别 || person.xb || person.XB || '未记载';
  
  let age = '未记载';
  const rawAge = person.AGE || person.age || person.年龄 || person.nl || person.NL;
  if (rawAge !== undefined && rawAge !== null) {
    age = `${rawAge}岁`;
  } else {
    const bdate = person.birth_date || person.BIRTH_DATE;
    if (bdate && typeof bdate === 'string') {
      const year = parseInt(bdate.split('-')[0], 10);
      if (!isNaN(year)) {
        age = `${new Date().getFullYear() - year}岁`;
      }
    }
  }

  const title = person.position || person.A0192A || person.title || person.职务 || person.zw || person.ZW || '无职务';
  const avatarSrc = photo ? `data:image/png;base64,${photo.replace(/\r\n/g, '')}` : null;

  // 过滤出要在网格中展示的其他附加详情字段
  const keysToExclude = ['emp_id', 'A0000', 'id', 'ID', 'emp_name', 'A0101', 'name', '姓名', 'xm', 'XM', 'gender', 'A0104A', 'sex', '性别', 'xb', 'XB', 'AGE', 'age', '年龄', 'nl', 'NL', 'PIC_BASE64', 'pic_base64'];
  const detailFields = Object.entries(person).filter(([key]) => !keysToExclude.includes(key));

  const getFriendlyFieldLabel = (key: string) => {
    if (fieldsDictionary && fieldsDictionary[key]) {
      return fieldsDictionary[key];
    }
    if (fieldsDictionary && fieldsDictionary[key.toLowerCase()]) {
      return fieldsDictionary[key.toLowerCase()];
    }

    const dictionary: Record<string, string> = {
      emp_code: '员工工号',
      email: '电子邮箱',
      phone: '联系电话',
      hire_date: '入职日期',
      dept_id: '部门ID',
      dept_name: '部门',
      A0195A: '部门',
      salary: '基本薪资',
      status: '在职状态',
      A0107: '出生年月',
      A0134: '参加工作时间',
      A0140: '入党时间',
      A0117A: '民族',
      A0111A: '籍贯',
      A0114A: '出生地',
      A0128B: '健康状况',
      QRZXL: '全日制学历',
      QRZXW: '全日制学位',
      QRZXLXX: '全日制学校',
      ZZXL: '在职学历',
      ZZXW: '在职学位',
      ZZXLXX: '在职学校',
      position: '职位岗位',
    };
    return dictionary[key] || key;
  };

  const formatFieldValue = (key: string, value: any) => {
    if (value === undefined || value === null) return '—';
    if (key === 'status') {
      if (value === 1) return '在职';
      if (value === 2) return '离职';
      if (value === 3) return '休假';
    }
    if (key === 'salary') {
      return `${value.toLocaleString()} 元/月`;
    }
    return String(value);
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-40 flex justify-end bg-black/40 backdrop-blur-xs">
        <div className="absolute inset-0 cursor-pointer" onClick={closePersonDetail} />

        <motion.div
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', damping: 25, stiffness: 200 }}
          className="relative w-[500px] h-full bg-[var(--bg-drawer)] border-l border-[var(--border-color)] shadow-2xl flex flex-col glass-panel"
        >
          {/* Header */}
          <div className="p-6 border-b border-[var(--border-color)] flex items-center justify-between">
            <h3 className="font-bold text-[var(--text-primary)] text-xl">人事档案详情</h3>
            <button
              onClick={closePersonDetail}
              className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--card-bg-hover)] cursor-pointer transition-colors"
            >
              <X size={24} />
            </button>
          </div>

          {isLoading ? (
            <div className="flex-1 flex items-center justify-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#7952e9]" />
            </div>
          ) : (
            <>
              {/* Header card with photo */}
              <div className="p-6 flex gap-6 items-center bg-[var(--bg-table-row)]">
                <div className="shrink-0">
                  {avatarSrc ? (
                    <img
                      src={avatarSrc}
                      alt={name}
                      className="w-24 h-32 rounded-lg object-cover border border-[var(--border-color)] ring-2 ring-purple-500/10 shadow-lg"
                    />
                  ) : (
                    <div className="w-24 h-32 rounded-lg bg-gradient-to-tr from-[#7952e9] to-[#b34bff] flex flex-col items-center justify-center font-bold text-white shadow-lg text-3xl gap-1">
                      <span className="text-xs font-semibold opacity-75 uppercase tracking-wider">无照片</span>
                      <span>{name.slice(-2)}</span>
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-3">
                    <h4 className="font-extrabold text-[var(--text-primary)] text-2xl">{name}</h4>
                    <span className="text-sm text-[var(--text-secondary)] font-semibold">
                      {gender} | {age}
                    </span>
                  </div>
                  <p className="text-base text-[#a855f7] font-bold truncate mt-1.5">{title}</p>
                </div>
              </div>

              {/* Tabs */}
              <div className="px-6 border-b border-[var(--border-color)] flex gap-6 text-sm md:text-base select-none">
                {[
                  { id: 'profile', label: '工作档案', icon: <ClipboardList size={18} /> },
                  { id: 'family', label: '家庭成员', icon: <Users size={18} /> }
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as any)}
                    className={`py-3.5 border-b-2 flex items-center gap-1.5 font-bold transition-all cursor-pointer ${
                      activeTab === tab.id
                        ? 'border-[#7952e9] text-[var(--text-primary)]'
                        : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                  </button>
                ))}
              </div>

              {/* Tab Contents */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {activeTab === 'profile' && (
                  <div className="space-y-4">
                    <div className="p-5 bg-[var(--card-bg)] border border-[var(--border-color)] rounded-xl space-y-4">
                      <div className="text-sm font-bold text-[#a855f7] flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-[#a855f7]" /> 基本与履历信息
                      </div>
                      <div className="grid grid-cols-2 gap-4 text-sm leading-relaxed">
                        {detailFields.length === 0 ? (
                          <div className="col-span-2 text-xs text-[var(--text-muted)] italic">没有找到更多特征字段。</div>
                        ) : (
                          detailFields.map(([key, val]) => (
                            <div key={key} className="flex flex-col gap-0.5">
                              <span className="text-[var(--text-muted)] font-medium text-xs">{getFriendlyFieldLabel(key)}</span>
                              <span className="text-[var(--text-primary)] font-bold">{formatFieldValue(key, val)}</span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'family' && (
                  <div className="space-y-4">
                    {familyMembers.length === 0 ? (
                      <p className="text-sm text-[var(--text-muted)] italic text-center py-6">未登记家庭成员</p>
                    ) : (
                      familyMembers.map((member, idx) => (
                        <div key={idx} className="p-5 bg-[var(--card-bg)] border border-[var(--border-color)] rounded-xl space-y-3.5 leading-relaxed text-sm">
                          <div className="flex items-center justify-between border-b border-[var(--border-color)] pb-2.5">
                            <span className="font-bold text-[var(--text-primary)] text-base">{member.name}</span>
                            <span className="py-0.5 px-2.5 rounded-md bg-[var(--input-bg)] text-[var(--text-secondary)] text-xs font-semibold">{member.relation}</span>
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-[var(--text-secondary)]">
                            {member.birth_date && <div>出生日期：<span className="text-[var(--text-primary)] font-bold">{member.birth_date}</span></div>}
                            {member.political_status && <div>政治面貌：<span className="text-[var(--text-primary)] font-bold">{member.political_status}</span></div>}
                            {member.work_unit_position && <div className="col-span-2">单位及职务：<span className="text-[var(--text-primary)] font-bold">{member.work_unit_position}</span></div>}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
