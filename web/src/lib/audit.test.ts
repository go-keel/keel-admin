import { describe, expect, it } from 'vitest';
import { type AuditActionGroup, auditActionOptions } from './audit';

describe('auditActionOptions', () => {
  const groups: AuditActionGroup[] = [
    {
      target: 'dept',
      name: 'Department',
      actions: [
        { action: 'DeptService.CreateDept', name: 'New department' },
        { action: 'DeptService.DeleteDept', name: 'Delete department' },
      ],
    },
    {
      target: 'user',
      name: 'User',
      actions: [{ action: 'UserService.DisableUser', name: 'Disable user' }],
    },
  ];

  it('flattens all groups with target prefixes when targetType is empty', () => {
    expect(auditActionOptions(groups, '')).toEqual([
      { value: 'DeptService.CreateDept', label: 'Department · New department' },
      {
        value: 'DeptService.DeleteDept',
        label: 'Department · Delete department',
      },
      { value: 'UserService.DisableUser', label: 'User · Disable user' },
    ]);
  });

  it('narrows to the selected targetType without repeating the target prefix', () => {
    expect(auditActionOptions(groups, 'dept')).toEqual([
      { value: 'DeptService.CreateDept', label: 'New department' },
      { value: 'DeptService.DeleteDept', label: 'Delete department' },
    ]);
  });

  it('returns an empty array when targetType matches no group', () => {
    expect(auditActionOptions(groups, 'missing')).toEqual([]);
  });
});
