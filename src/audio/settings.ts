/**
 * BGM の設定と永続化。
 * 純粋関数（検証・正規化）と I/O（localStorage）を分けている。
 */

const KEY = 'mazobuta.audio.v1';

export interface AudioSettings {
  readonly enabled: boolean;
  /** 0.0 〜 1.0 */
  readonly volume: number;
}

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = { enabled: true, volume: 0.45 };

export function clampVolume(v: number): number {
  if (!Number.isFinite(v)) return DEFAULT_AUDIO_SETTINGS.volume;
  return Math.min(1, Math.max(0, v));
}

/** 壊れた保存データでも例外を投げず既定値に戻す。 */
export function parseAudioSettings(raw: string | null): AudioSettings {
  if (raw === null) return DEFAULT_AUDIO_SETTINGS;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return DEFAULT_AUDIO_SETTINGS;
    const r = parsed as Record<string, unknown>;
    return {
      enabled: typeof r['enabled'] === 'boolean' ? r['enabled'] : DEFAULT_AUDIO_SETTINGS.enabled,
      volume:
        typeof r['volume'] === 'number'
          ? clampVolume(r['volume'])
          : DEFAULT_AUDIO_SETTINGS.volume,
    };
  } catch {
    return DEFAULT_AUDIO_SETTINGS;
  }
}

// --- I/O ---

export function loadAudioSettings(): AudioSettings {
  try {
    return parseAudioSettings(localStorage.getItem(KEY));
  } catch {
    return DEFAULT_AUDIO_SETTINGS;
  }
}

export function saveAudioSettings(settings: AudioSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // 保存できなくても遊べる
  }
}
