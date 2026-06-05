-- 部门表
CREATE TABLE IF NOT EXISTS departments (
    dept_id INTEGER PRIMARY KEY AUTOINCREMENT,
    dept_name TEXT NOT NULL,
    parent_id INTEGER
);

-- 员工档案主表
CREATE TABLE IF NOT EXISTS employees (
    emp_id INTEGER PRIMARY KEY AUTOINCREMENT,
    emp_code TEXT NOT NULL UNIQUE,
    emp_name TEXT NOT NULL,
    gender TEXT NOT NULL,
    birth_date TEXT,
    email TEXT,
    phone TEXT,
    hire_date TEXT NOT NULL,
    dept_id INTEGER,
    position TEXT,
    salary REAL,
    status INTEGER DEFAULT 1 -- 1-在职, 2-离职, 3-休假
);

-- 学历背景表
CREATE TABLE IF NOT EXISTS employee_education (
    edu_id INTEGER PRIMARY KEY AUTOINCREMENT,
    emp_id INTEGER NOT NULL,
    school TEXT NOT NULL,
    major TEXT NOT NULL,
    degree TEXT NOT NULL,
    graduation_date TEXT
);

-- 家庭成员表
CREATE TABLE IF NOT EXISTS employee_family (
    family_id INTEGER PRIMARY KEY AUTOINCREMENT,
    emp_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    relation TEXT NOT NULL,
    phone TEXT
);

-- 插入部门数据
INSERT INTO departments (dept_id, dept_name, parent_id) VALUES (1, '总经理办公室', NULL);
INSERT INTO departments (dept_id, dept_name, parent_id) VALUES (2, '研发部', 1);
INSERT INTO departments (dept_id, dept_name, parent_id) VALUES (3, '市场部', 1);
INSERT INTO departments (dept_id, dept_name, parent_id) VALUES (4, '人事部', 1);
INSERT INTO departments (dept_id, dept_name, parent_id) VALUES (5, '财务部', 1);

-- 插入员工数据
-- 赵天成 (总经理)
INSERT INTO employees (emp_id, emp_code, emp_name, gender, birth_date, email, phone, hire_date, dept_id, position, salary, status) 
VALUES (1, 'E0001', '赵天成', '男', '1975-08-20', 'tc.zhao@company.com', '13900010001', '2018-05-12', 1, '总经理', 35000.00, 1);

-- 李建国 (研发部经理)
INSERT INTO employees (emp_id, emp_code, emp_name, gender, birth_date, email, phone, hire_date, dept_id, position, salary, status) 
VALUES (2, 'E0002', '李建国', '男', '1982-11-04', 'jg.li@company.com', '13811112222', '2019-03-15', 2, '研发总监', 28000.00, 1);

-- 张子秋 (高级软件工程师)
INSERT INTO employees (emp_id, emp_code, emp_name, gender, birth_date, email, phone, hire_date, dept_id, position, salary, status) 
VALUES (3, 'E0003', '张子秋', '男', '1990-04-12', 'zq.zhang@company.com', '18622223333', '2021-07-01', 2, '高级软件工程师', 22000.00, 1);

-- 郭美玲 (软件工程师)
INSERT INTO employees (emp_id, emp_code, emp_name, gender, birth_date, email, phone, hire_date, dept_id, position, salary, status) 
VALUES (4, 'E0004', '郭美玲', '女', '1995-03-24', 'ml.guo@company.com', '15533334444', '2022-09-10', 2, '软件工程师', 15000.00, 1);

-- 王大为 (测试工程师)
INSERT INTO employees (emp_id, emp_code, emp_name, gender, birth_date, email, phone, hire_date, dept_id, position, salary, status) 
VALUES (5, 'E0005', '王大为', '男', '1996-07-15', 'dw.wang@company.com', '13044445555', '2023-04-01', 2, '测试工程师', 12000.00, 1);

-- 孙梦蝶 (前端工程师)
INSERT INTO employees (emp_id, emp_code, emp_name, gender, birth_date, email, phone, hire_date, dept_id, position, salary, status) 
VALUES (6, 'E0006', '孙梦蝶', '女', '1997-09-08', 'md.sun@company.com', '18955556666', '2023-07-10', 2, '前端工程师', 14000.00, 1);

-- 周小川 (市场部经理)
INSERT INTO employees (emp_id, emp_code, emp_name, gender, birth_date, email, phone, hire_date, dept_id, position, salary, status) 
VALUES (7, 'E0007', '周小川', '男', '1985-05-30', 'xc.zhou@company.com', '13366667777', '2020-02-18', 3, '市场总监', 24000.00, 1);

-- 陈娜 (大客户经理)
INSERT INTO employees (emp_id, emp_code, emp_name, gender, birth_date, email, phone, hire_date, dept_id, position, salary, status) 
VALUES (8, 'E0008', '陈娜', '女', '1992-12-14', 'na.chen@company.com', '17777778888', '2021-11-05', 3, '大客户经理', 18000.00, 1);

-- 刘强 (销售代表)
INSERT INTO employees (emp_id, emp_code, emp_name, gender, birth_date, email, phone, hire_date, dept_id, position, salary, status) 
VALUES (9, 'E0009', '刘强', '男', '1998-01-20', 'qiang.liu@company.com', '13188889999', '2023-10-15', 3, '销售代表', 9500.00, 1);

-- 林静 (人事部经理)
INSERT INTO employees (emp_id, emp_code, emp_name, gender, birth_date, email, phone, hire_date, dept_id, position, salary, status) 
VALUES (10, 'E0010', '林静', '女', '1988-06-16', 'jing.lin@company.com', '13599990000', '2019-08-01', 4, '人事总监', 20000.00, 1);

-- 吴欣欣 (招聘专员)
INSERT INTO employees (emp_id, emp_code, emp_name, gender, birth_date, email, phone, hire_date, dept_id, position, salary, status) 
VALUES (11, 'E0011', '吴欣欣', '女', '1994-10-22', 'xx.wu@company.com', '13600001111', '2022-03-10', 4, '招聘专员', 10000.00, 1);

-- 郑涛 (培训专员)
INSERT INTO employees (emp_id, emp_code, emp_name, gender, birth_date, email, phone, hire_date, dept_id, position, salary, status) 
VALUES (12, 'E0012', '郑涛', '男', '1993-02-11', 'tao.zheng@company.com', '13711110000', '2022-06-20', 4, '培训专员', 11000.00, 1);

-- 钱多多 (财务部经理)
INSERT INTO employees (emp_id, emp_code, emp_name, gender, birth_date, email, phone, hire_date, dept_id, position, salary, status) 
VALUES (13, 'E0013', '钱多多', '女', '1980-03-22', 'dd.qian@company.com', '13222221111', '2018-09-01', 5, '财务总监', 22000.00, 1);

-- 孙超 (会计)
INSERT INTO employees (emp_id, emp_code, emp_name, gender, birth_date, email, phone, hire_date, dept_id, position, salary, status) 
VALUES (14, 'E0014', '孙超', '男', '1991-08-05', 'chao.sun@company.com', '13433332222', '2021-04-15', 5, '会计', 12000.00, 1);

-- 郑小红 (出纳)
INSERT INTO employees (emp_id, emp_code, emp_name, gender, birth_date, email, phone, hire_date, dept_id, position, salary, status) 
VALUES (15, 'E0015', '郑小红', '女', '1999-05-19', 'xh.zheng@company.com', '13944443333', '2023-01-10', 5, '出纳', 8500.00, 1);

-- 黄大年 (离职高级系统架构师)
INSERT INTO employees (emp_id, emp_code, emp_name, gender, birth_date, email, phone, hire_date, dept_id, position, salary, status) 
VALUES (16, 'E0016', '黄大年', '男', '1981-02-28', 'dn.huang@company.com', '13899998888', '2020-01-15', 2, '高级系统架构师', 30000.00, 2);


-- 插入学历数据
-- 赵天成 (总经理 - 清华大学 硕士)
INSERT INTO employee_education (emp_id, school, major, degree, graduation_date) 
VALUES (1, '清华大学', '工商管理', '硕士', '2005-07-01');
INSERT INTO employee_education (emp_id, school, major, degree, graduation_date) 
VALUES (1, '北京大学', '经济学', '学士', '1998-07-01');

-- 李建国 (研发总监 - 浙江大学 硕士)
INSERT INTO employee_education (emp_id, school, major, degree, graduation_date) 
VALUES (2, '浙江大学', '计算机科学与技术', '硕士', '2008-07-01');

-- 张子秋 (高级工程师 - 北京航空航天大学 学士)
INSERT INTO employee_education (emp_id, school, major, degree, graduation_date) 
VALUES (3, '北京航空航天大学', '软件工程', '学士', '2012-07-01');

-- 郭美玲 (软件工程师 - 东北大学 硕士)
INSERT INTO employee_education (emp_id, school, major, degree, graduation_date) 
VALUES (4, '东北大学', '计算机技术', '硕士', '2020-07-01');

-- 王大为 (测试工程师 - 辽宁大学 学士)
INSERT INTO employee_education (emp_id, school, major, degree, graduation_date) 
VALUES (5, '辽宁大学', '信息安全', '学士', '2019-07-01');

-- 孙梦蝶 (前端工程师 - 大连理工大学 学士)
INSERT INTO employee_education (emp_id, school, major, degree, graduation_date) 
VALUES (6, '大连理工大学', '数字媒体技术', '学士', '2020-07-01');

-- 周小川 (市场总监 - 上海交通大学 学士)
INSERT INTO employee_education (emp_id, school, major, degree, graduation_date) 
VALUES (7, '上海交通大学', '市场营销', '学士', '2007-07-01');

-- 陈娜 (大客户经理 - 辽宁大学 学士)
INSERT INTO employee_education (emp_id, school, major, degree, graduation_date) 
VALUES (8, '辽宁大学', '国际贸易', '学士', '2015-07-01');

-- 林静 (人事总监 - 武汉大学 硕士)
INSERT INTO employee_education (emp_id, school, major, degree, graduation_date) 
VALUES (10, '武汉大学', '人力资源管理', '硕士', '2013-07-01');

-- 钱多多 (财务总监 - 中南财经政法大学 硕士)
INSERT INTO employee_education (emp_id, school, major, degree, graduation_date) 
VALUES (13, '中南财经政法大学', '会计学', '硕士', '2004-07-01');


-- 插入家庭成员数据
-- 赵天成
INSERT INTO employee_family (emp_id, name, relation, phone) VALUES (1, '李雅琪', '配偶', '13900010002');
INSERT INTO employee_family (emp_id, name, relation, phone) VALUES (1, '赵子涵', '子女', '—');

-- 李建国
INSERT INTO employee_family (emp_id, name, relation, phone) VALUES (2, '王秀英', '配偶', '13811113333');

-- 张子秋
INSERT INTO employee_family (emp_id, name, relation, phone) VALUES (3, '张大明', '父亲', '—');

-- 林静
INSERT INTO employee_family (emp_id, name, relation, phone) VALUES (10, '刘伟', '配偶', '13599991111');
