import type { FC } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { IconSpark, IconRefresh, IconPlus } from '../icons/icon';
import { showToast } from './Toast';
import { openAssistant } from '../../lib/assistantBus';
import { openNewCustomer } from '../../lib/newCustomerBus';

interface CommonActionsProps {
  onAssistant?: () => void;
  onRefresh?: () => void;
  onNewCustomer?: () => void;
}

export const CommonActions: FC<CommonActionsProps> = ({ onAssistant = openAssistant, onRefresh, onNewCustomer = () => openNewCustomer() }) => {
  const qc = useQueryClient();
  const refresh = onRefresh ?? (async () => { await qc.invalidateQueries(); showToast('Up to date'); });
  return (
    <>
      <button className="btn" title="Assistant — ⌘J" onClick={onAssistant}><IconSpark />Assistant</button>
      <button className="btn" title="Reload the latest from the server" onClick={refresh}><IconRefresh />Refresh</button>
      <button className="btn pri" onClick={onNewCustomer}><IconPlus />New customer</button>
    </>
  );
};
