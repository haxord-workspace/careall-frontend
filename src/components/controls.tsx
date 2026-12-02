import { useState } from 'react';
import { post } from '../lib/api';
import { dateTime } from '../lib/format';
import { Icon } from './icons';
import { Btn, Card, Field, Modal, useM, useQ } from './ui';

export type LockType = 'voucher' | 'invoice' | 'bill' | 'cost';
export interface LockState {
  locked: boolean;
  lockDays: number | null;
  locksAt: string | null;
  unlock: null | { id: string; expiresAt: string; grantedBy: string | null; reason: string | null };
  canUnlock: boolean;
}
export interface HistoryEvent { at: string; action: string; actionName: string; by: string | null; detail: string | null }
export interface Controls { lock: LockState; history: HistoryEvent[] }

/** Lock state and history of an accounting item. Fails quietly for roles that cannot read accounting. */
export function useControls(type: LockType, id: string | undefined) {
  return useQ<Controls>(['controls', type, id], id ? `/accounting/controls/${type}/${id}` : null);
}

const NAMES: Record<LockType, string> = { voucher: 'voucher', invoice: 'invoice', bill: 'bill', cost: 'cost' };

/**
 * Shows when an item locks, or that it is locked. The admin can allow editing for some hours, or lock it again.
 * Render it above the item's actions; pass `locked` from the same query to disable edit buttons.
 */
export function LockNotice({ type, id, c }: { type: LockType; id: string; c?: Controls }) {
  const [open, setOpen] = useState(false);
  const relock = useM(() => post(`/accounting/unlocks/${c!.lock.unlock!.id}/revoke`, {}), { ok: 'Locked again', invalidate: [['controls', type, id]] });
  if (!c) return null;
  const l = c.lock;
  if (l.lockDays === null) return null;
  const past = l.locksAt !== null && new Date(l.locksAt).getTime() <= Date.now();
  let tone = 'info';
  let msg: React.ReactNode;
  if (l.unlock) {
    tone = 'ok';
    msg = <>Editing allowed until <b>{dateTime(l.unlock.expiresAt)}</b>{l.unlock.reason ? ` (${l.unlock.reason})` : ''}.</>;
  } else if (l.locked) {
    tone = 'warn';
    msg = <>This {NAMES[type]} is locked. Staff could change it for {l.lockDays} day{l.lockDays === 1 ? '' : 's'} after it was created. Ask an admin to allow editing.</>;
  } else if (past) {
    tone = 'warn';
    msg = <>Locked for staff since {dateTime(l.locksAt!)}. You can still change it as admin.</>;
  } else {
    msg = <>Staff can change this until <b>{dateTime(l.locksAt!)}</b>, then it locks.</>;
  }
  return (
    <div className={`lock-note ${tone} noprint`} data-a>
      <Icon n={l.locked || (past && !l.unlock) ? 'lock' : 'unlock'} size="sm" />
      <span>{msg}</span>
      {l.canUnlock && past && !l.unlock && <Btn small kind="p" icon="unlock" onClick={() => setOpen(true)}>Allow editing</Btn>}
      {l.canUnlock && l.unlock && <Btn small icon="lock" busy={relock.isPending} onClick={() => relock.mutate(undefined)}>Lock again</Btn>}
      {open && <UnlockModal type={type} id={id} onClose={() => setOpen(false)} />}
    </div>
  );
}

function UnlockModal({ type, id, onClose }: { type: LockType; id: string; onClose: () => void }) {
  const [hours, setHours] = useState('24');
  const [reason, setReason] = useState('');
  const m = useM(() => post(`/accounting/controls/${type}/${id}/unlock`, { hours: Number(hours), reason: reason || null }), { ok: 'Editing allowed', invalidate: [['controls', type, id]], onDone: onClose });
  return (
    <Modal
      title={`Allow editing this ${NAMES[type]}`}
      onClose={onClose}
      footer={
        <>
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn kind="p" icon="unlock" busy={m.isPending} disabled={!(Number(hours) >= 1)} onClick={() => m.mutate(undefined)}>Allow editing</Btn>
        </>
      }
    >
      <p className="mut" style={{ marginTop: 0 }}>Staff can edit or delete it until the time runs out. It then locks again by itself.</p>
      <div className="fg">
        <Field label="For how long">
          <select value={hours} onChange={(e) => setHours(e.target.value)}>
            <option value="1">1 hour</option>
            <option value="4">4 hours</option>
            <option value="24">1 day</option>
            <option value="72">3 days</option>
            <option value="168">7 days</option>
          </select>
        </Field>
        <Field label="Reason (optional)">
          <input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="e.g. wrong amount" />
        </Field>
      </div>
    </Modal>
  );
}

const DOT: Record<string, string> = { created: 'p', edited: 'a', revised: 'a', posted: 'g', paid: 'g', reversed: 'r', altered: 'a', voided: 'r', deleted: 'r', unlocked: 'v', relocked: 'v', sent: 'g' };

/** Who did what, and when, to one accounting item. */
export function HistoryCard({ c, title = 'History' }: { c?: Controls; title?: string }) {
  if (!c) return null;
  return (
    <Card title={title} className="noprint">
      {c.history.length === 0 ? (
        <p className="mut">No changes recorded.</p>
      ) : (
        <ol className="hist">
          {c.history.map((h, i) => (
            <li key={i}>
              <i className={`bg-${DOT[h.action] ?? 'p'}`} />
              <div>
                <b>{h.actionName}</b>
                {h.by && <span className="mut"> by {h.by}</span>}
                <div className="mut" style={{ fontSize: 12 }}>{dateTime(h.at)}</div>
                {h.detail && <div style={{ fontSize: 13 }}>{h.detail}</div>}
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

/** History and lock state of one item in a modal, for lists (bills, costs) that have no detail page. */
export function ItemHistoryModal({ type, id, title, onClose }: { type: LockType; id: string; title: string; onClose: () => void }) {
  const c = useControls(type, id);
  return (
    <Modal title={title} onClose={onClose}>
      <LockNotice type={type} id={id} c={c.data} />
      {c.isLoading ? <p className="mut">Loading…</p> : c.error ? <p className="mut">{(c.error as Error).message}</p> : <HistoryCard c={c.data} title="" />}
    </Modal>
  );
}
