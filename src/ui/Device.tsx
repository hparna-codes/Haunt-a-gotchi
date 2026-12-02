import { useEffect, type ReactNode } from 'react';

export interface DeviceControls {
  onLeft?: () => void;
  onConfirm?: () => void;
  onRight?: () => void;
  leftLabel?: string;
  confirmLabel?: string;
  rightLabel?: string;
}

/** The handheld shell: LCD screen + 3 working buttons (also ←/Enter/→ keys). */
export function Device({
  children,
  ghost,
  controls,
}: {
  children: ReactNode;
  ghost: boolean;
  controls: DeviceControls;
}) {
  const { onLeft, onConfirm, onRight } = controls;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'BUTTON')) return;
      if (e.key === 'ArrowLeft' && onLeft) (e.preventDefault(), onLeft());
      if (e.key === 'ArrowRight' && onRight) (e.preventDefault(), onRight());
      if (e.key === 'Enter' && onConfirm) (e.preventDefault(), onConfirm());
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onLeft, onConfirm, onRight]);

  return (
    <div className={`device ${ghost ? 'device--ghost' : ''}`}>
      <div className="device__glare" aria-hidden="true" />
      <div className="device__screws" aria-hidden="true">
        <span />
        <span />
      </div>
      <div className="device__brand" aria-hidden="true">
        HAUNT·A·GOTCHI <span className={`device__led ${ghost ? 'device__led--ghost' : ''}`} />
      </div>
      <div className="lcd" role="region" aria-label="Pet screen" aria-live="polite">
        <div className="lcd__inner">
          {children}
          <div className="lcd__glass" aria-hidden="true" />
        </div>
      </div>
      <div className="device__buttons">
        <button
          className="hw-btn"
          onClick={onLeft}
          disabled={!onLeft}
          aria-label={controls.leftLabel ?? 'Previous'}
          title={`${controls.leftLabel ?? 'Previous'} (←)`}
        />
        <button
          className="hw-btn hw-btn--main"
          onClick={onConfirm}
          disabled={!onConfirm}
          aria-label={controls.confirmLabel ?? 'Confirm'}
          title={`${controls.confirmLabel ?? 'Confirm'} (Enter)`}
        />
        <button
          className="hw-btn"
          onClick={onRight}
          disabled={!onRight}
          aria-label={controls.rightLabel ?? 'Next'}
          title={`${controls.rightLabel ?? 'Next'} (→)`}
        />
      </div>
      <div className="device__speaker" aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => (
          <span key={i} />
        ))}
      </div>
    </div>
  );
}
