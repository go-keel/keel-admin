import { type ReactNode, useRef } from 'react';

/**
 * After closing, the popup keeps drawing its last frame before closing until the exit animation ends and the popup is
 * removed (this unmounts with the popup, so the next open starts fresh). Clearing state on close is the right way for
 * a page (clear the id being edited, invalidate the fetched details), and the container's own busy state resets too,
 * but the popup still plays a 100-200 ms exit animation; without freezing, that window draws a jumping title, a
 * skeleton, an empty drawer, a reset button.
 */
export function KeepLastOpen({
  open,
  children,
}: {
  open: boolean;
  children: ReactNode;
}) {
  const last = useRef<ReactNode>(children);
  if (open) last.current = children;
  return open ? children : last.current;
}
