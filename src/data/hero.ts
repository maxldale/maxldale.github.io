import type { HeroProps } from '../types';
import { singleLine } from '../utils';

export const heroConfig: HeroProps = {
  imageSource: '/avatar.png',
  imageAltText: 'Illustration of Maxl',
  primaryIntroduction: 'Hi, I’m Maxl (Mock-syl).',
  secondaryIntroduction: singleLine`
    I explore an ever-growing constellation of questions — not just for answers,
    but for the unexpected journeys they bring along the way.
  `,
  hook: 'Curiosity leads, wonder draws.',
};
