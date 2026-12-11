import type { BadgeProps, ProjectProps, RawProjectInfo } from '../types';
import {
  boxyIconProps,
  createProjects,
  iconBadgeProps,
  roundedIconProps,
} from '../utils';

const javaBadge: BadgeProps = iconBadgeProps('Java', roundedIconProps('java-icon.svg'));
const kotlinBadge: BadgeProps = iconBadgeProps('Kotlin', boxyIconProps('kotlin-logo.png'));
const scalaBadge: BadgeProps = iconBadgeProps('Scala', boxyIconProps('scala-logo.png'));
const reactBadge: BadgeProps = iconBadgeProps('React', roundedIconProps('react-logo.svg'));
const expoBadge: BadgeProps = iconBadgeProps('Expo', boxyIconProps('expo-logo.svg'));

const rawProjects: RawProjectInfo[] = [
  {
    title: 'aThousandCarets',
    synopsis: 'My software company',
    description: 'All my new projects are built through aThousandCarets.',
    badgeProps: [],
    actionText: 'Visit aThousandCarets',
    actionUrl: 'https://athousandcarets.com',
  },
  {
    title: 'DotTap',
    synopsis: 'Android high-score game',
    description:
      'My first Android app. Players scored points by tapping dots before they shrank away. I published it on Google Play and later retired it.',
    badgeProps: [javaBadge, kotlinBadge],
    actionText: undefined,
    actionUrl: undefined,
  },
  {
    title: 'NewsVis',
    synopsis: 'News article aggregator',
    description:
      'A Java desktop app our hackathon team built to collect and analyze news articles. I worked on data cleaning and relevance scoring with TF-IDF. We placed fourth overall.',
    badgeProps: [javaBadge],
    actionText: undefined,
    actionUrl: undefined,
  },
  {
    title: 'CORe',
    synopsis: 'Compute On Request engine',
    description:
      'A Scala prototype that used Akka actors to manage simulations and update the interface in real time. I built it to explore how to reduce UI lag and make better use of the CPU.',
    badgeProps: [scalaBadge],
    actionText: undefined,
    actionUrl: undefined,
  },
  {
    title: 'Hindsight is 2020',
    synopsis: 'Cross-platform, golf-style maze game',
    description:
      'A TypeScript game built with React and Expo. Players try to trace a hidden path with limited information.',
    badgeProps: [reactBadge, expoBadge],
    actionText: 'View Hindsight is 2020',
    actionUrl: 'https://hindsightis2020.maxldale.com',
  },
];

export const projectProps: ProjectProps = {
  projects: createProjects(rawProjects),
};
