import { useState } from 'react';
import { BRAND_LOGO } from '@/lib/brand';

const FALLBACK_LOGO = '/logo.svg';

/**
 * Renders the runtime brand mark with a single automatic fallback to the bundled `/logo.svg` when `/v1/sys/brand/logo`
 * cannot be fetched (for instance while offline or during first-boot setup).
 */
export function BrandLogo({
  className = 'size-6 object-contain',
}: {
  className?: string;
}) {
  const [src, setSrc] = useState(BRAND_LOGO);

  return (
    <img
      src={src}
      alt=""
      aria-hidden="true"
      className={className}
      onError={() => {
        if (src !== FALLBACK_LOGO) {
          setSrc(FALLBACK_LOGO);
        }
      }}
    />
  );
}
