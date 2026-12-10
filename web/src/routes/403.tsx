import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Forbidden } from '@/components/exception';
import { PreviewExit } from '@/components/preview-menu';
import { ColorModeToggle, LocaleMenu } from '@/components/shell-controls';
import { Button } from '@/components/ui/button';
import { getPreview } from '@/lib/preview';
import { logout } from '@/lib/session';

/**
 * 403 is its own page rather than rendered in place inside the shell: once the authenticated shell's beforeLoad decides
 * the page cannot be entered it throws a redirect here, so the leaf route's loader never sends requests that are bound
 * to get 403. "The page lets you in, then gets 403 while loading" is exactly the mismatch to avoid.
 */
export const Route = createFileRoute('/403')({
  component: ForbiddenPage,
});

/**
 * This page is outside the shell, so the header controls are mounted here: root previewing a role that cannot open the
 * page sees an exit-preview action, while regular users can switch accounts directly instead of being stranded.
 */
function ForbiddenPage() {
  const { t } = useTranslation();
  const preview = getPreview();
  const [signingOut, setSigningOut] = useState(false);

  return (
    <Forbidden
      topRight={
        <>
          <ColorModeToggle />
          <LocaleMenu />
        </>
      }
    >
      {preview ? (
        // Reloading /403 would show "forbidden" to root with all its permissions back: go home instead.
        <PreviewExit
          roles={preview.names}
          after={() => window.location.assign('/')}
        />
      ) : (
        <Button
          variant="outline"
          disabled={signingOut}
          onClick={async () => {
            setSigningOut(true);
            try {
              await logout();
            } catch {
              setSigningOut(false);
            }
          }}
        >
          {t('error.switchAccount')}
        </Button>
      )}
    </Forbidden>
  );
}
