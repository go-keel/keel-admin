import type { Translations } from '../types';
import type appEnUS from './en-US';

const zhCN: Translations<typeof appEnUS> = {
  login: {
    title: '登录',
    subtitle: '登录管理控制台',
  },
  // Example: delete after forking (display name of the sample time zone in web/src/timezones.ts)
  timezone: {
    beijing: '北京时间',
  },
  nav: {
    overview: '概览',
    overviewRail: '概览',
    // Example: delete after forking (ops, opsRail and notices)
    ops: '运营管理',
    opsRail: '运营',
    notices: '社区公告',
  },
  // Example: delete after forking (the whole notices object)
  notices: {
    title: '公告管理',
    categories: '栏目管理',
    notice: '标题',
    category: '栏目',
    content: '内容',
    keyword: '关键词',
    createdDate: '创建日期',
    owner: '创建人',
    ownerDept: '归属部门',
    create: '新建公告',
    pickCategory: '请选择栏目',
    ownerHint: '归属部门与创建人由服务端按你的账号自动填写。',
    delete: '删除公告',
    deleteHint: '确定删除「{{title}}」？',
    createCategory: '新建栏目',
    deleteCategory: '删除栏目',
    deleteCategoryHint: '确定删除「{{name}}」？还被公告占用的栏目删不掉。',
    export: '导出',
    exporting: '导出中…',
    viewNotices: '查看公告',
    batchDelete: '批量删除',
    batchDeleteN: '批量删除 ({{count}})',
    batchDeleteHint:
      '确定删除选中的 {{count}} 条公告？这些公告会一起删除：只要有一条删不掉，就都不会删除。',
  },
  workbench: {
    title: '工作台',
    shortcuts: '常用功能',
    account: '当前账号',
    access: '权限级别',
    businessTimeZone: '业务时区',
    authenticator: '认证器',
    permCount: '{{count}} 项权限',
    emptyShortcutsTitle: '暂无可用快捷入口',
    emptyShortcutsDesc:
      '当前账号尚未分配任何工作台快捷入口权限，如需访问请联系管理员。',
  },
};

export default zhCN;
