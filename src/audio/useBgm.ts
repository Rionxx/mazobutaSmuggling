/**
 * BGM を React へ繋ぐフック。
 *
 * ブラウザは自動再生を禁じているため、**最初のユーザー操作まで鳴らせない**。
 * ここで一度だけ操作を待ち受け、そこから再生を開始する。
 */

import { useEffect, useState } from 'react';
import { useGameStore } from '../store/gameStore';
import { bgm } from './bgm';
import {
  loadAudioSettings,
  saveAudioSettings,
  type AudioSettings,
} from './settings';
import { sceneIntensity } from './intensity';

export interface BgmControls {
  readonly settings: AudioSettings;
  readonly supported: boolean;
  /** 自動再生制限のため、まだ一度も操作されていない状態 */
  readonly waitingForGesture: boolean;
  toggle(): void;
  setVolume(volume: number): void;
}

export function useBgm(): BgmControls {
  const [settings, setSettings] = useState<AudioSettings>(loadAudioSettings);
  const [gestured, setGestured] = useState(false);

  const screen = useGameStore((s) => s.screen);
  const phase = useGameStore((s) => s.state?.phase ?? null);
  const supported = typeof window !== 'undefined' && 'AudioContext' in window;

  // 最初のユーザー操作を一度だけ待つ
  useEffect(() => {
    if (gestured) return;
    const unlock = () => setGestured(true);
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [gestured]);

  // 設定と操作の状態にあわせて再生 / 停止
  useEffect(() => {
    if (!supported) return;
    if (settings.enabled && gestured) {
      bgm.start();
      bgm.setVolume(settings.volume);
    } else {
      bgm.stop();
    }
  }, [settings.enabled, settings.volume, gestured, supported]);

  // 画面と局面に応じて緊張度を変える
  useEffect(() => {
    bgm.setIntensity(sceneIntensity(screen, phase));
  }, [screen, phase]);

  // 画面を離れたら止める
  useEffect(() => () => bgm.stop(), []);

  const update = (next: AudioSettings) => {
    setSettings(next);
    saveAudioSettings(next);
  };

  return {
    settings,
    supported,
    waitingForGesture: settings.enabled && !gestured,
    toggle: () => update({ ...settings, enabled: !settings.enabled }),
    setVolume: (volume) => update({ ...settings, volume }),
  };
}
