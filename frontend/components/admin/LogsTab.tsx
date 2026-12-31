'use client'

import { AdminList, useAdminList } from './AdminList'
import { listAdminLogs } from '@/lib/moderation'

const load = (page: number) => listAdminLogs({ page })

export function LogsTab() {
  const list = useAdminList(load)
  return (
    <AdminList list={list}>
      {(logs) => (
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-subtle text-ink-muted">
              <tr>
                <th className="px-4 py-3">Thời gian</th>
                <th className="px-4 py-3">Người thực hiện</th>
                <th className="px-4 py-3">Hành động</th>
                <th className="px-4 py-3">Đối tượng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="whitespace-nowrap px-4 py-3 text-ink-muted">
                    {new Date(log.created_at).toLocaleString('vi-VN')}
                  </td>
                  <td className="px-4 py-3 font-medium text-ink">{log.actor_email}</td>
                  <td className="px-4 py-3 font-mono text-ink">{log.action}</td>
                  <td className="px-4 py-3 text-ink-muted">
                    {log.target_repr || `${log.target_type}:${log.target_id}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminList>
  )
}
