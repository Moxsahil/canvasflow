import { useEffect, useMemo, useState } from 'react';
import { Link2, QrCode, User, UserPlus } from 'lucide-react';
import type { PresenceTheme } from '@canvasflow/canvas-engine';
import { cn } from '@/lib/utils';
import { GlassDockItem } from '@/components/ui/glass-dock';
import { menuSurfaceClasses } from '@/components/ui/menu-look';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { PeerAvatar } from '../collab';
import { useT } from '../i18n';
import { useAvatarUrls } from '../profile';
import { SCROLLBAR } from '../settings/settings-ui';
import { QRCode } from '../share';
import { TOP_ACTION_BUTTON } from '../toolbar/top-actions';
import type { Follower } from './useFollowers';

/** How long the copy button says it copied. */
const COPIED_MS = 2000;

/**
 * Bringing people into the presentation, from the presenting bar: the link
 * that joins it, as a QR code for a phone across the room too, and who is
 * following now. The link is the board's own address, so it lets in only
 * those who can open the board.
 */
export function PresentInvite({
  link,
  followers,
  boardId,
  authToken,
  theme,
  open,
  onOpenChange,
  onCopyFailed,
  container,
}: {
  link: string;
  followers: readonly Follower[];
  /** The board and the token that let a follower's photo be shown. */
  boardId: string;
  authToken: string | null;
  theme: PresenceTheme;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCopyFailed: () => void;
  /** The editor root, which the popup portals into for its theme. */
  container: HTMLElement | null;
}) {
  const t = useT();
  const label = t('present.invite');
  const [copied, setCopied] = useState(false);
  const [qrShown, setQrShown] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), COPIED_MS);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copy = () => {
    navigator.clipboard.writeText(link).then(
      () => setCopied(true),
      () => onCopyFailed(),
    );
  };

  const photos = useAvatarUrls({
    boardId,
    token: authToken,
    subjects: useMemo(
      () =>
        followers
          .filter((follower) => follower.avatarVersion !== null)
          .map((follower) => ({ id: follower.userId, version: follower.avatarVersion })),
      [followers],
    ),
  });

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <GlassDockItem id="invite" label={label}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className={TOP_ACTION_BUTTON}
            aria-label={label}
            data-testid="present-invite-button"
          >
            <UserPlus aria-hidden="true" />
          </button>
        </PopoverTrigger>
      </GlassDockItem>
      <PopoverContent
        side="top"
        sideOffset={10}
        collisionPadding={8}
        container={container}
        aria-label={label}
        className={cn(menuSurfaceClasses, 'w-80 p-2 shadow-lg')}
        data-testid="present-invite"
      >
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={copy}
            data-testid="present-invite-copy"
            className="flex h-9 min-w-0 flex-1 items-center justify-center gap-2 rounded-md bg-(--color-primary) px-3 text-xs font-semibold text-white outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--focus-highlight-color)"
          >
            <Link2 className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate">
              {copied ? t('links.copied') : t('present.invite.copy')}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setQrShown((shown) => !shown)}
            aria-pressed={qrShown}
            aria-label={t('present.invite.qr')}
            title={t('present.invite.qr')}
            data-testid="present-invite-qr"
            className="grid size-9 shrink-0 place-items-center rounded-md border border-neutral-300 outline-none hover:bg-neutral-950/5 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--focus-highlight-color) aria-pressed:bg-neutral-950/10 dark:border-neutral-700 dark:hover:bg-neutral-50/7 dark:aria-pressed:bg-neutral-50/10"
          >
            <QrCode className="size-4" aria-hidden="true" />
          </button>
        </div>
        {qrShown && (
          <div className="mt-2 grid place-items-center" data-testid="present-invite-qr-code">
            <QRCode value={link} size={176} />
          </div>
        )}
        <p className="px-1 pt-2 text-[11px] text-neutral-500 dark:text-neutral-400">
          {t('present.invite.access')}
        </p>

        <div
          className="mt-2 rounded-lg bg-neutral-950/5 p-2 dark:bg-neutral-50/5"
          data-testid="present-followers"
        >
          {followers.length === 0 ? (
            <div className="flex flex-col items-center gap-1 py-4 text-center">
              <User
                className="mb-1 size-6 text-neutral-500 dark:text-neutral-400"
                aria-hidden="true"
              />
              <p className="text-xs font-medium">{t('present.invite.empty')}</p>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                {t('present.invite.emptyHint')}
              </p>
            </div>
          ) : (
            <>
              <p className="px-1 pb-1.5 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                {t('present.invite.following', { count: followers.length })}
              </p>
              <ul className={cn('flex max-h-48 flex-col gap-1 overflow-auto', SCROLLBAR)}>
                {followers.map((follower) => (
                  <li key={follower.userId} className="flex items-center gap-2 px-1 py-0.5">
                    <span className="size-6 shrink-0 [&>span]:size-6">
                      <PeerAvatar
                        entry={{
                          userId: follower.userId,
                          name: follower.name,
                          activity: 'active',
                          isSelf: false,
                          color: follower.color,
                          avatarVersion: follower.avatarVersion,
                          username: null,
                        }}
                        photo={photos[follower.userId] ?? null}
                        theme={theme}
                      />
                    </span>
                    <span className="min-w-0 truncate text-xs" data-testid="present-follower">
                      {follower.name}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
