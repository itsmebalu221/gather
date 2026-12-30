import type { CampaignTheme } from './campaigns';
export type VibeId =
  'festival-of-lights' | 'live-concert' | 'color-carnival' | 'winter-celebration';
export type CanvasTheme = {
  id: VibeId;
  name: string;
  title: string;
  canvas: string;
  paper: string;
  ink: string;
  muted: string;
  accent: string;
  hero: string;
  mobile: string;
  width: number;
  height: number;
  mobileWidth: number;
  mobileHeight: number;
  eyebrow?: string;
  description: string;
  suggestions: string[];
};
const shared = {
  paper: 'var(--surface-warm)',
  ink: 'var(--text-primary)',
  muted: 'var(--text-secondary)',
  accent: 'var(--brand)',
  width: 1200,
  mobileWidth: 640,
};
const art = (scene: string, format: string) =>
  `/assets/campaigns/discovery/${scene}/${format}.webp`;
export const canvasThemes: Record<VibeId, CanvasTheme> = {
  'color-carnival': {
    ...shared,
    id: 'color-carnival',
    name: 'Weekend',
    title: 'Your weekend,\nsorted.',
    canvas: '#FFF0B5',
    hero: art('weekend', 'wide'),
    mobile: art('weekend', 'mobile'),
    height: 463,
    mobileHeight: 528,
    eyebrow: 'GO OUT. FIND YOUR PEOPLE.',
    description: 'New experiences. Good company.',
    suggestions: [
      'Find events this weekend',
      'Explore workshops near you',
      'Find your next good plan',
    ],
  },
  'live-concert': {
    ...shared,
    id: 'live-concert',
    name: 'Live music',
    title: 'Make a\nnight of it.',
    canvas: 'var(--editorial-canvas)',
    hero: art('music', 'stage-wide'),
    mobile: art('music', 'stage-mobile'),
    width: 1440,
    height: 634,
    mobileHeight: 487,
    description: 'Find live shows, local events and good reasons to go out.',
    suggestions: ['Find live music', 'Discover a great night out', 'Explore events near you'],
  },
  'festival-of-lights': {
    ...shared,
    id: 'festival-of-lights',
    name: 'Arts & culture',
    title: 'Go out.\nFind your people.',
    canvas: '#FFE4C7',
    hero: art('culture', 'wide'),
    mobile: art('culture', 'mobile'),
    height: 502,
    mobileHeight: 515,
    eyebrow: 'CULTURE, UP CLOSE.',
    description: 'Live performances. Shared moments.',
    suggestions: [
      'Discover cultural celebrations',
      'Explore art and music',
      'Find something nearby',
    ],
  },
  'winter-celebration': {
    ...shared,
    id: 'winter-celebration',
    name: 'Winter nights',
    title: 'Warm lights.\nGood company.',
    canvas: '#F4EBDC',
    hero: art('winter', 'wide'),
    mobile: art('winter', 'mobile'),
    height: 459,
    mobileHeight: 512,
    eyebrow: 'A LITTLE WARMTH. A GOOD PLAN.',
    description: 'Cozy evenings worth stepping out for.',
    suggestions: [
      'Find a festive evening',
      'Discover seasonal experiences',
      'Explore this weekend',
    ],
  },
};
export const campaignVibes: Record<CampaignTheme, VibeId> = {
  evergreen: 'live-concert',
  'new-year': 'color-carnival',
  christmas: 'winter-celebration',
  diwali: 'festival-of-lights',
  holi: 'color-carnival',
  music: 'live-concert',
  tech: 'color-carnival',
  college: 'color-carnival',
};
