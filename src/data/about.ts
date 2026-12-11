import type { AboutProps } from '../types';
import { singleLine } from '../utils';

export const aboutConfig: AboutProps = {
  beats: [
    {
      label: 'Now',
      paragraphs: [
        [
          'After returning to Maryland in 2026, I started ',
          { text: 'aThousandCarets', href: 'https://athousandcarets.com' },
          singleLine`
            , a software company — you can see what we're building over on the company site. Along the way,
            I graduated from the MIC's HoCo Fast Track program. It was well run, and access to the mentors
            alone made it a steal; when you're getting a company off the ground on a tight budget, talking
            through decisions with people who've done it before goes a long way. I'm still putting what I
            learned to work, and I'd happily recommend it to anyone starting a business in Howard County.
          `,
        ],
      ],
    },
    {
      label: 'Roots',
      paragraphs: [
        [
          singleLine`
            Born in Monterey, California, I grew up moving through Pensacola, Florida, Misawa, Japan, and
            Pennsylvania before my family settled in Howard County, Maryland. After roughly twenty years
            there — and time abroad working in Germany — Howard County has come to feel like home, or at
            least a familiar waypoint.
          `,
        ],
      ],
    },
    {
      label: 'Engineering',
      paragraphs: [
        [
          singleLine`
            At the University of Maryland, College Park, I studied Computer Science (B.Sc.) and German
            (B.A.), including a semester at Munich University of Applied Sciences where I took five CS
            courses — three taught entirely in German. Through Maryland's First-Year Innovation & Research
            Experience program, I also built a simulation environment for testing how autonomous systems
            use simultaneous localization and mapping (SLAM) to navigate unfamiliar terrain.
          `,
        ],
        [
          singleLine`
            Along the way, I worked on large-scale data analysis at the Johns Hopkins Applied Physics
            Laboratory and built internal dashboards for a construction firm. After graduation, I moved to
            Germany to develop automotive software, helping take a product from prototype through
            deployment and certification for a new California emissions regulation — the first software
            certified under that regulation.
          `,
        ],
      ],
    },
    {
      label: 'Off-Script',
      paragraphs: [
        [
          singleLine`
            Outside of software, I started a landscaping business and ran it for more than a decade,
            including through college. While at Maryland, I drove and dispatched buses for Shuttle-UM —
            earning my commercial driver's license and helping maintain the same buses I drove — worked
            sound and lighting for school, community, and professional productions, and spent five seasons
            refereeing youth soccer.
          `,
        ],
      ],
    },
  ],
};
