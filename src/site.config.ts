export const siteConfig = {
  siteOrigin: 'https://maxldale.com',
  brandMark: 'maxldale',
  ownerName: 'Maxl Dale',
  fullName: 'Maximilian Dale',
  titleSuffix: 'Maxl Dale',
  defaultTitle: 'Home',
  homeDescription:
    'Personal site of Maxl Dale (Maximilian Dale) in Howard County, Maryland — founder of aThousandCarets, LLC.',
  copyrightTail: 'All rights reserved.',
  studio: {
    name: 'aThousandCarets, LLC',
    displayHost: 'athousandcarets.com',
    url: 'https://athousandcarets.com',
    privacyLabel: 'Privacy Notice',
    privacyUrl: 'https://athousandcarets.com/legal/privacy',
  },
  contact: {
    location: 'Howard County, Maryland',
    studioUrl: 'https://athousandcarets.com',
    publicEmail: 'inquiries@athousandcarets.com',
    linkedInLink: 'https://www.linkedin.com/in/maximiliandale/',
    gitHubLink: 'https://github.com/maxldale',
    instagramLink: 'https://www.instagram.com/maxl.dale/',
  },
  nav: {
    home: { label: 'Home', path: '/' },
    pieces: { label: 'Pieces', path: '/pieces/' },
    about: { label: 'About', path: '/#about', sectionId: 'about' },
    projects: { label: 'Projects', path: '/#projects', sectionId: 'projects' },
    contact: { label: 'Contact', path: '/#contact', sectionId: 'contact' },
  },
  variantLabel: 'Maxl Dale Variant',
  companion: {
    label: 'Earned Truths',
    origin: 'https://earnedtruths.com',
  },
  theme: {
    storageKey: 'maxldale_theme_v1',
    defaultLabel: 'Obsidian Charcoal',
    defaultColor: '#101012',
    defaultInkSecondary: '#c8c2b9',
    defaultAccent: '#d99b4e',
    blackLabelLabel: 'Black Label',
    blackLabelColor: '#050506',
  },
} as const;

export type SiteConfig = typeof siteConfig;
