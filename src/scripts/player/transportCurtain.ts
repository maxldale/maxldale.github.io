import type { PlayerElements, YTPlayer } from './types';

export type CurtainState = 'ready' | 'playing' | 'paused' | 'ended';

export interface CurtainController {
  getState: () => CurtainState;
  setState: (state: CurtainState) => void;
  destroy: () => void;
}

export interface CurtainControllerDeps {
  els: PlayerElements;
  getPlayer: () => YTPlayer | undefined;
  cancelLoopTransition: () => void;
  onLoopWrap: (startSec: number) => void;
}

export function createCurtainController(deps: CurtainControllerDeps): CurtainController {
  const { videoCurtain, curtainLabel, curtainIconPlay, curtainIconReplay } = deps.els;
  let state: CurtainState = 'ready';

  const setState = (next: CurtainState) => {
    state = next;
    if (!videoCurtain) return;
    videoCurtain.dataset.state = next;
    videoCurtain.setAttribute('aria-hidden', String(next === 'playing'));
    const isEnded = next === 'ended';
    curtainIconPlay?.classList.toggle('hidden', isEnded);
    curtainIconReplay?.classList.toggle('hidden', !isEnded);
    if (curtainLabel) {
      curtainLabel.textContent = isEnded ? 'Replay' : next === 'paused' ? 'Resume' : 'Play';
    }
  };

  const handleClick = (event?: MouseEvent) => {
    if (event?.target instanceof Element && event.target.closest('a')) return;
    const player = deps.getPlayer();
    if (!player) return;
    if (state === 'ended') {
      deps.cancelLoopTransition();
      player.seekTo?.(0, true);
      player.playVideo();
      deps.onLoopWrap(0);
      setState('playing');
      return;
    }
    player.playVideo();
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.target instanceof Element && event.target.closest('a')) return;
    if (event.key === 'Enter' || event.code === 'Space') {
      event.preventDefault();
      handleClick();
    }
  };

  videoCurtain?.addEventListener('click', handleClick);
  videoCurtain?.addEventListener('keydown', handleKeyDown);

  return {
    getState: () => state,
    setState,
    destroy: () => {
      videoCurtain?.removeEventListener('click', handleClick);
      videoCurtain?.removeEventListener('keydown', handleKeyDown);
    },
  };
}
