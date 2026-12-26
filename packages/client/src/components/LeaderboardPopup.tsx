import { useEffect, useState } from 'react';
import { ClientEvents, ServerEvents, type LeaderboardEntry } from '@wizarden/shared';
import { Modal } from './ui/Modal.js';
import { Standings } from './Standings.js';
import { useT } from '../lib/i18n.js';
import { getSocket } from '../net/socket.js';

export function LeaderboardPopup({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const [entries, setEntries] = useState<LeaderboardEntry[] | null>(null);

  useEffect(() => {
    if (!open) return;
    setEntries(null);
    const socket = getSocket();
    const onData = (p: { entries: LeaderboardEntry[] }) => setEntries(p.entries);
    socket.on(ServerEvents.leaderboardData, onData);
    socket.emit(ClientEvents.leaderboardGet, {});
    return () => {
      socket.off(ServerEvents.leaderboardData, onData);
    };
  }, [open]);

  return (
    <Modal open={open} onClose={onClose} title={t('leaderboard')}>
      {entries === null ? (
        <p className="py-6 text-center text-muted">…</p>
      ) : entries.length === 0 ? (
        <p className="py-6 text-center text-muted">{t('noWinnersYet')}</p>
      ) : (
        <Standings
          rows={entries.map((e, i) => ({
            key: e.name + i,
            name: e.name,
            score: e.points,
            label: (
              <>
                {e.points} <span className="font-ui text-lg font-bold">{t('points')}</span>
              </>
            ),
          }))}
        />
      )}
    </Modal>
  );
}
