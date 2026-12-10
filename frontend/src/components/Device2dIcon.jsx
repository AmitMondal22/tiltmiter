import { resolveDevice2dMeta, getDevice2dSvgInner } from '../utils/device2dIcons';

export default function Device2dIcon({
  device,
  kind: kindProp,
  size = 20,
  statusColor = '#10b981',
  className = '',
  title,
}) {
  const meta = resolveDevice2dMeta(device);
  const resolvedKind = kindProp || meta.kind;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-label={title || meta.label}
      dangerouslySetInnerHTML={{ __html: getDevice2dSvgInner(resolvedKind, statusColor) }}
    />
  );
}
