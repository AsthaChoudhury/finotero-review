import type { CSSProperties, FC } from 'react';
import { IconRefresh } from '../icons/icon';
import { useDriveStatus } from '../../lib/queries';
import { useSyncDrive } from '../../lib/mutations';

export const ReadNewFiles: FC<{ className?: string; style?: CSSProperties; iconOnly?: boolean }> = ({
  className = 'btn', style, iconOnly,
}) => {
  const enabled = !!useDriveStatus().data?.enabled;
  const sync = useSyncDrive();
  const title = enabled ? 'Read new files from the customers’ Drive folders' : 'Connect Google Drive to read files automatically';
  return (
    <button
      className={className} style={style} title={title} aria-label={title}
      disabled={!enabled || sync.isPending}
      onClick={(e) => { e.stopPropagation(); sync.mutate(); }}
    >
      <IconRefresh />{!iconOnly && (sync.isPending ? 'Reading…' : 'Read new files')}
    </button>
  );
};
