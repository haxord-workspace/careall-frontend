import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Icon } from '../components/icons';
import { Btn, Card, Empty, Loading, Modal, PageHead, Pager, Tabs, useEnter, useM, useQ } from '../components/ui';
import { del, post } from '../lib/api';
import { ago, dateTime } from '../lib/format';

type Notification = { id: string; kind: string; title: string; body: string | null; link: string | null; readAt: string | null; createdAt: string };

/** Every notification the signed-in user has received, for staff and client users alike. */
export function NotificationsPage() {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(25);
  const [confirm, setConfirm] = useState<'' | 'all' | 'read'>('');
  const nav = useNavigate();
  const q = useQ<{ total: number; all: number; unread: number; items: Notification[] }>(['notifications', 'page'], '/notifications/page', { filter, offset: page * size, limit: size });
  // Every change also refreshes the bell in the top bar (same ['notifications'] key).
  const inv = [['notifications'], ['badges']];
  const readAll = useM(() => post('/notifications/read-all'), { ok: 'All marked as read', invalidate: inv });
  const readOne = useM((id: string) => post(`/notifications/${id}/read`), { invalidate: inv });
  const remove = useM((id: string) => del(`/notifications/${id}`), { ok: 'Removed', invalidate: inv });
  const clear = useM((readOnly: boolean) => post<{ cleared: number }>('/notifications/clear', { readOnly }), {
    ok: (r) => `${r.cleared} notification${r.cleared === 1 ? '' : 's'} cleared`,
    invalidate: inv,
    onDone: () => (setConfirm(''), setPage(0)),
  });
  const ref = useEnter(q.data);
  const open = (n: Notification) => {
    if (!n.readAt) readOne.mutate(n.id);
    if (n.link) nav(n.link);
  };
  return (
    <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHead title="Notifications" sub="Everything you have been notified about. Open one to go to the page it is about.">
        {Boolean(q.data?.unread) && (
          <Btn icon="check" busy={readAll.isPending} onClick={() => readAll.mutate(undefined)}>
            Mark all read
          </Btn>
        )}
        {Boolean(q.data?.all) && (
          <>
            <Btn kind="ghost" onClick={() => setConfirm('read')}>
              Clear read
            </Btn>
            <Btn kind="d" icon="trash" onClick={() => setConfirm('all')}>
              Clear all
            </Btn>
          </>
        )}
      </PageHead>
      <div className="toolbar" data-a>
        <Tabs
          value={filter}
          onChange={(v) => (setFilter(v), setPage(0))}
          items={[
            ['all', `All${q.data ? ` (${q.data.all})` : ''}`],
            ['unread', `Unread${q.data ? ` (${q.data.unread})` : ''}`],
          ]}
        />
      </div>
      <Card>
        <Loading q={q}>
          {() =>
            q.data!.items.length === 0 ? (
              <Empty icon="bell" title={filter === 'unread' ? 'No unread notifications' : 'No notifications'} />
            ) : (
              <>
                {q.data!.items.map((n) => (
                  <div key={n.id} className={`line-it notif ${n.readAt ? '' : 'unread'}`} style={{ alignItems: 'flex-start', cursor: n.link ? 'pointer' : 'default' }} onClick={() => open(n)}>
                    <span className={`av sm ${n.readAt ? '' : 'bg-p'}`} style={n.readAt ? { background: 'var(--line2, #E2E8F0)', color: 'var(--mut, #64748B)' } : undefined}>
                      <Icon n="bell" size="sm" />
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <b>{n.title}</b>
                      {n.body && <div className="mut" style={{ fontSize: 13 }}>{n.body}</div>}
                      <div className="mut" style={{ fontSize: 12 }}>
                        {ago(n.createdAt)} · {dateTime(n.createdAt)}
                      </div>
                    </div>
                    <div className="acts" style={{ flexWrap: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                      {!n.readAt && (
                        <Btn small kind="ghost" icon="check" onClick={() => readOne.mutate(n.id)}>
                          Mark read
                        </Btn>
                      )}
                      <Btn small kind="ghost" icon="trash" aria-label="Remove notification" onClick={() => remove.mutate(n.id)} />
                    </div>
                  </div>
                ))}
                <Pager page={page} size={size} total={q.data!.total} onPage={setPage} onSize={(n) => (setSize(n), setPage(0))} />
              </>
            )
          }
        </Loading>
      </Card>
      {confirm && (
        <Modal
          title={confirm === 'all' ? 'Clear all notifications?' : 'Clear read notifications?'}
          onClose={() => setConfirm('')}
          footer={
            <>
              <Btn onClick={() => setConfirm('')}>Cancel</Btn>
              <Btn kind="d" busy={clear.isPending} onClick={() => clear.mutate(confirm === 'read')}>
                Clear
              </Btn>
            </>
          }
        >
          <p className="mut">{confirm === 'all' ? 'Every notification, read or not, is removed from your list.' : 'Notifications you have already read are removed; unread ones stay.'} This cannot be undone.</p>
        </Modal>
      )}
    </div>
  );
}
