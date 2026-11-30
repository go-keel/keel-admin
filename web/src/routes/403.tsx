import { createFileRoute } from '@tanstack/react-router';
import { Forbidden } from '@/components/exception';
import { PreviewExit } from '@/components/preview-menu';
import { getPreview } from '@/lib/preview';

/**
 * 403 is its own page rather than rendered in place inside the shell: once the authenticated shell's beforeLoad decides
 * the page cannot be entered it throws a redirect here, so the leaf route's loader never sends requests that are bound
 * to get 403. "The page lets you in, then gets 403 while loading" is exactly the mismatch to avoid.
 */
export const Route = createFileRoute('/403')({
  component: ForbiddenPage,
});

/**
 * This page is outside the shell, so the header's preview badge is not here: root previewing a role that cannot open
 * the page would land here with no sign of the preview and no way out but going home first. Show the same badge and
 * exit beside "Back to home".
 */
function ForbiddenPage() {
  const preview = getPreview();
  return (
    <Forbidden>
      {preview ? (
        // Reloading /403 would show "forbidden" to root with all its permissions back: go home instead.
        <PreviewExit
          roles={preview.names}
          after={() => window.location.assign('/')}
        />
      ) : null}
    </Forbidden>
  );
}
