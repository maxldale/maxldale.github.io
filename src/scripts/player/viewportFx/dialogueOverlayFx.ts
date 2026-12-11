import { createCueNodes, positionCueNodes, removeCueNodes } from './dialogue/dom';
import type { ActiveCueNodes, DialogueFxCue, DialogueOverlayFxLayer } from './dialogue/types';
import type { ViewportFxFrame, ViewportFxTargets } from './types';

export type { DialogueOverlayFxLayer } from './dialogue/types';

export function createDialogueOverlayFxLayer(
  targets: ViewportFxTargets,
): DialogueOverlayFxLayer {
  const container = targets.dialogueEl;
  let cues: readonly DialogueFxCue[] = [];
  const activeNodes = new Map<string, ActiveCueNodes>();
  const activeIdsScratch = new Set<string>();

  const clearAll = () => {
    if (activeNodes.size === 0) return;
    for (const nodes of activeNodes.values()) removeCueNodes(nodes);
    activeNodes.clear();
  };

  const update = (frame: ViewportFxFrame) => {
    // Zero DOM work when no dialogue cues exist
    if (cues.length === 0 || !container) return;

    const { currentTime, activeVideoRect, videoRect, qualityTier, reducedMotion } = frame;
    const targetRect = activeVideoRect ?? videoRect;
    if (
      qualityTier === 'lite' ||
      reducedMotion ||
      !targetRect ||
      targetRect.width <= 10 ||
      targetRect.height <= 10
    ) {
      clearAll();
      return;
    }

    activeIdsScratch.clear();
    for (let i = 0; i < cues.length; i++) {
      const cue = cues[i];
      if (currentTime < cue.start || currentTime > cue.end) continue;
      activeIdsScratch.add(cue.id);
      let nodes = activeNodes.get(cue.id);
      if (!nodes) {
        nodes = createCueNodes(container, cue);
        activeNodes.set(cue.id, nodes);
      }
      positionCueNodes(nodes, targetRect, currentTime);
    }

    if (activeNodes.size > activeIdsScratch.size) {
      for (const [id, nodes] of activeNodes) {
        if (!activeIdsScratch.has(id)) {
          removeCueNodes(nodes);
          activeNodes.delete(id);
        }
      }
    }
  };

  return {
    update,
    reset: clearAll,
    destroy: () => {
      clearAll();
      cues = [];
    },
    setCues: (nextCues: readonly DialogueFxCue[]) => {
      clearAll();
      cues = nextCues;
    },
  };
}
