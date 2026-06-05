import React, { useState, useEffect } from 'react';
import { useChatStore } from '../../store/useChatStore';

interface PersonTableProps {
  results: any[];
}

export const PersonTable: React.FC<PersonTableProps> = ({ results }) => {
  const { openPersonDetail, fieldsDictionary } = useChatStore();
  const [sortField, setSortField] = useState<string | null>(null);
  const [sortAsc, setSortAsc] = useState<boolean>(true);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const pageSize = 10;

  useEffect(() => {
    setCurrentPage(1);
  }, [results]);

  // 动态提取表头 Key（排除主键和 Base64 图片等元数据）
  const keysToExclude = ['A0000', 'id', 'ID', 'emp_id', 'EMP_ID', 'PIC_BASE64', 'pic_base64'];
  const columns = results.length > 0
    ? Object.keys(results[0]).filter(key => !keysToExclude.includes(key))
    : [];

  const getFriendlyHeader = (key: string) => {
    if (fieldsDictionary && fieldsDictionary[key]) {
      return fieldsDictionary[key];
    }
    if (fieldsDictionary && fieldsDictionary[key.toLowerCase()]) {
      return fieldsDictionary[key.toLowerCase()];
    }

    const dictionary: Record<string, string> = {
      // 传统警务库与现代标准库映射词典
      A0101: '姓名', name: '姓名', xm: '姓名', XM: '姓名', emp_name: '姓名', EMP_NAME: '姓名',
      A0104A: '性别', gender: '性别', sex: '性别', xb: '性别', XB: '性别',
      AGE: '年龄', age: '年龄', nl: '年龄', NL: '年龄',
      A0195A: '所在单位', dept: '单位', department: '单位', unit: '单位', dw: '单位', DW: '单位', dept_name: '部门', DEPT_NAME: '部门',
      A0192A: '现任职务', title: '职务', position: '职位/岗位', job: '职务', zw: '职务', ZW: '职务',
      A0107: '出生年月', csny: '出生年月', CSNY: '出生年月', birth_date: '出生日期', BIRTH_DATE: '出生日期',
      A0134: '参加工作时间', cjgz: '参加工作时间', CJGZ: '参加工作时间', hire_date: '入职日期', HIRE_DATE: '入职日期',
      A0140: '入党时间', rdsj: '入党时间', RDSJ: '入党时间',
      salary: '基本薪资', SALARY: '基本薪资', salary_amount: '薪水',
      email: '电子邮箱', EMAIL: '电子邮箱',
      phone: '联系电话', PHONE: '联系电话',
      status: '员工状态', STATUS: '员工状态',
      emp_code: '员工工号', EMP_CODE: '员工工号',
    };
    return dictionary[key] || key;
  };

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  const sortedResults = [...results].sort((a, b) => {
    if (!sortField) return 0;
    
    let valA = a[sortField];
    let valB = b[sortField];

    if (valA === undefined || valA === null) return 1;
    if (valB === undefined || valB === null) return -1;

    if (typeof valA === 'number' && typeof valB === 'number') {
      return sortAsc ? valA - valB : valB - valA;
    }

    const strA = valA.toString();
    const strB = valB.toString();
    return sortAsc ? strA.localeCompare(strB, 'zh-CN') : strB.localeCompare(strA, 'zh-CN');
  });

  const totalPages = Math.ceil(sortedResults.length / pageSize);
  const paginatedResults = sortedResults.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return (
    <div className="w-full border border-[var(--border-color)] bg-[var(--card-bg)] rounded-xl overflow-hidden backdrop-blur-md">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm select-none">
          <thead>
            <tr className="border-b border-[var(--border-color)] text-[var(--text-secondary)] font-bold uppercase tracking-wider">
              {columns.map((col) => (
                <th
                  key={col}
                  onClick={() => handleSort(col)}
                  className="bg-[var(--bg-table-header)] p-3.5 cursor-pointer hover:bg-[var(--card-bg-hover)] transition-colors"
                >
                  {getFriendlyHeader(col)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-color)] text-[var(--text-primary)]">
            {paginatedResults.map((person, idx) => {
              const personId = String(person.emp_id || person.A0000 || person.id || idx);
              return (
                <tr
                  key={personId}
                  onClick={() => openPersonDetail(personId)}
                  className="hover:bg-[var(--card-bg-hover)] transition-colors cursor-pointer"
                >
                  {columns.map((col) => {
                    const value = person[col];
                    let displayValue = value === undefined || value === null ? '—' : String(value);
                    if (col === 'status') {
                      if (value === 1) displayValue = '在职';
                      else if (value === 2) displayValue = '离职';
                      else if (value === 3) displayValue = '休假';
                    }
                    return (
                      <td key={col} className="p-3.5 text-[var(--text-secondary)] truncate max-w-[200px]">
                        {displayValue}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      
      <div className="p-3.5 bg-[var(--bg-table-row)] border-t border-[var(--border-color)] flex flex-wrap gap-3 items-center justify-between text-xs md:text-sm text-[var(--text-muted)] select-none">
        <div className="flex items-center gap-3">
          <span>共召回 {results.length} 条数据</span>
          <span>•</span>
          <span>提示：点击任意行查看档案详情</span>
        </div>
        
        {totalPages > 1 && (
          <div className="flex items-center gap-3">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="py-1 px-3 rounded-lg border border-[var(--border-color)] bg-[var(--input-bg)] text-[var(--text-primary)] hover:bg-[var(--card-bg-hover)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-all text-xs font-semibold"
            >
              上一页
            </button>
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              {currentPage} / {totalPages} 页
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="py-1 px-3 rounded-lg border border-[var(--border-color)] bg-[var(--input-bg)] text-[var(--text-primary)] hover:bg-[var(--card-bg-hover)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-all text-xs font-semibold"
            >
              下一页
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
