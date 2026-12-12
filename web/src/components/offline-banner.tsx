import { WifiOffIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Alert, AlertTitle } from '@/components/ui/alert';
import { useOnline } from '@/hooks/use-online';

/** Offline banner. If the browser says it is offline, it is; no probe request of our own to double-check. */
export function OfflineBanner() {
  const { t } = useTranslation();
  const online = useOnline();
  if (online) return null;
  return (
    <Alert
      role="status"
      className="-translate-x-1/2 fixed top-2 left-1/2 z-50 w-auto bg-popover text-popover-foreground shadow-lg"
    >
      <WifiOffIcon />
      <AlertTitle>{t('network.offline')}</AlertTitle>
    </Alert>
  );
}
