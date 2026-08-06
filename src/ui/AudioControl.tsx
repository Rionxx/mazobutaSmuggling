import { useState } from 'react';
import { useBgm } from '../audio/useBgm';

/** BGM のオン/オフと音量。どの画面からも触れるよう右上に固定する。 */
export function AudioControl() {
  const { settings, supported, waitingForGesture, toggle, setVolume } = useBgm();
  const [open, setOpen] = useState(false);

  if (!supported) return null;

  return (
    <div className="audio-control">
      <button
        type="button"
        className="audio-toggle"
        onClick={toggle}
        aria-pressed={settings.enabled}
        title={settings.enabled ? 'BGM を止める' : 'BGM を流す'}
      >
        <span aria-hidden="true">{settings.enabled ? '♪' : '♪̸'}</span>
        <span className="visually-hidden">
          {settings.enabled ? 'BGM を止める' : 'BGM を流す'}
        </span>
      </button>

      {settings.enabled && (
        <button
          type="button"
          className="audio-toggle"
          onClick={() => setOpen((v) => !v)}
          title="音量"
        >
          <span aria-hidden="true">…</span>
          <span className="visually-hidden">音量を調整する</span>
        </button>
      )}

      {settings.enabled && open && (
        <label className="audio-volume">
          <span className="visually-hidden">音量</span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(settings.volume * 100)}
            onChange={(e) => setVolume(Number(e.target.value) / 100)}
          />
        </label>
      )}

      {waitingForGesture && <span className="audio-hint">画面をタップすると鳴ります</span>}
    </div>
  );
}
