import React from 'react';
import { useChatStore } from '../../store/useChatStore';

interface PersonCardProps {
  person: any;
}

export const PersonCard: React.FC<PersonCardProps> = ({ person }) => {
  const { openPersonDetail } = useChatStore();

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
  const dept = person.dept_name || person.A0195A || person.dept || person.department || person.unit || person.单位 || person.dw || person.DW || '无部门';
  const personId = String(person.emp_id || person.A0000 || person.id || '');

  const getGradientAvatar = (str: string) => {
    const hash = str.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    const hues = [220, 260, 280, 320, 340];
    const baseHue = hues[hash % hues.length];
    return `linear-gradient(135deg, hsl(${baseHue}, 70%, 50%), hsl(${(baseHue + 40) % 360}, 80%, 40%))`;
  };

  const avatarSrc = person.PIC_BASE64
    ? `data:image/png;base64,${person.PIC_BASE64.replace(/\r\n/g, '')}`
    : null;

  return (
    <div
      onClick={() => openPersonDetail(personId)}
      className="glass-card flex flex-col p-4 rounded-xl cursor-pointer select-none"
    >
      <div className="flex items-center gap-3.5">
        <div className="shrink-0">
          {avatarSrc ? (
            <img
              src={avatarSrc}
              alt={name}
              className="w-14 h-14 rounded-lg object-cover border border-white/10 ring-2 ring-purple-500/10 shadow-md"
            />
          ) : (
            <div
              style={{ background: getGradientAvatar(name) }}
              className="w-14 h-14 rounded-lg flex items-center justify-center font-bold text-white shadow-md text-lg"
            >
              {name.slice(-2)}
            </div>
          )}
        </div>

        {/* 基础名字与职级 */}
        <div className="min-w-0 flex-1">
          <h4 className="font-bold text-[var(--text-primary)] truncate text-lg">{name}</h4>
          <p className="text-sm text-[var(--text-secondary)] font-medium truncate mt-1">{title}</p>
        </div>
      </div>

      {/* 底部详细指标 */}
      <div className="mt-4 pt-3.5 border-t border-[var(--border-color)] flex flex-wrap gap-2 text-sm">
        <span className="py-1.5 px-3 rounded-lg bg-[var(--input-bg)] text-[var(--text-secondary)] font-medium">{gender}</span>
        <span className="py-1.5 px-3 rounded-lg bg-[var(--input-bg)] text-[var(--text-secondary)] font-medium">{age}</span>
        <span className="py-1.5 px-3 rounded-lg bg-[#7952e9]/10 text-[#a855f7] font-semibold max-w-full truncate">
          {dept}
        </span>
      </div>
    </div>
  );
};
