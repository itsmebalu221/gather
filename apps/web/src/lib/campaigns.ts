export type CampaignTheme =
  'evergreen' | 'new-year' | 'christmas' | 'diwali' | 'holi' | 'music' | 'tech' | 'college';
export type Campaign = {
  id: string;
  name: string;
  theme: CampaignTheme;
  title: string;
  description: string;
  ctaLabel: string;
  ctaHref: string;
  startsAt: string;
  endsAt: string;
  enabled: boolean;
  animation: boolean;
  priority: number;
};
export type ThemePreset = {
  name: string;
  accent: string;
  secondary: string;
  headerBackground: string;
  heroBackground: string;
  textColor: string;
  appearance: 'light' | 'dark';
  decoration: 'celebration' | 'snow' | 'diya' | 'color' | 'music' | 'circuit' | 'campus';
  illustration: string;
  promotionalBanners: { title: string; description: string; href: string; art: string }[];
};
export const themePresets: Record<CampaignTheme, ThemePreset> = {
  evergreen: {
    name: 'Golden Evening',
    accent: '#cf203a',
    secondary: '#7652cf',
    headerBackground: '#fff9ef',
    heroBackground: '#fbf3e3',
    textColor: '#493426',
    appearance: 'light',
    decoration: 'celebration',
    illustration: 'celebration',
    promotionalBanners: [],
  },
  'new-year': {
    name: 'New Year',
    accent: '#f3cf6b',
    secondary: '#ddbaa1',
    headerBackground: '#fff9ef',
    heroBackground: '#172c3d',
    textColor: '#fff8e9',
    appearance: 'dark',
    decoration: 'celebration',
    illustration: 'celebration',
    promotionalBanners: [
      {
        title: 'Start the year with a good plan.',
        description: 'Make time for a new experience.',
        href: '/events',
        art: 'celebration',
      },
    ],
  },
  christmas: {
    name: 'Christmas',
    accent: '#244e40',
    secondary: '#c75a45',
    headerBackground: '#fff9ef',
    heroBackground: '#e5ecdf',
    textColor: '#243b30',
    appearance: 'light',
    decoration: 'snow',
    illustration: 'family',
    promotionalBanners: [
      {
        title: 'Make a little room for togetherness.',
        description: 'Find a plan to share with your favourite people.',
        href: '/events',
        art: 'family',
      },
    ],
  },
  diwali: {
    name: 'Diwali',
    accent: '#f6ce80',
    secondary: '#e69b53',
    headerBackground: '#fff9ef',
    heroBackground: '#35294c',
    textColor: '#fff4dc',
    appearance: 'dark',
    decoration: 'diya',
    illustration: 'culture',
    promotionalBanners: [
      {
        title: 'Good company is always a bright idea.',
        description: 'Add an experience to your celebrations.',
        href: '/events',
        art: 'culture',
      },
    ],
  },
  holi: {
    name: 'Holi',
    accent: '#543348',
    secondary: '#c9dc81',
    headerBackground: '#fff9ef',
    heroBackground: '#f5dfdc',
    textColor: '#452e3e',
    appearance: 'light',
    decoration: 'color',
    illustration: 'art',
    promotionalBanners: [
      {
        title: 'A little more colour in your calendar.',
        description: 'Make an ordinary day feel different.',
        href: '/events',
        art: 'art',
      },
    ],
  },
  music: {
    name: 'Music festival',
    accent: '#dbe9a2',
    secondary: '#e2a391',
    headerBackground: '#fff9ef',
    heroBackground: '#252b32',
    textColor: '#fff',
    appearance: 'dark',
    decoration: 'music',
    illustration: 'music',
    promotionalBanners: [
      {
        title: 'Your next good memory has a soundtrack.',
        description: 'Discover what’s coming up on Gather.',
        href: '/events',
        art: 'music',
      },
    ],
  },
  tech: {
    name: 'Tech festival',
    accent: '#314567',
    secondary: '#c2d6f0',
    headerBackground: '#fff9ef',
    heroBackground: '#e4eaf5',
    textColor: '#223651',
    appearance: 'light',
    decoration: 'circuit',
    illustration: 'tech',
    promotionalBanners: [
      {
        title: 'Come curious. Leave inspired.',
        description: 'Find a new idea, connection or perspective.',
        href: '/events',
        art: 'tech',
      },
    ],
  },
  college: {
    name: 'Campus festival',
    accent: '#6334b5',
    secondary: '#f4b47b',
    headerBackground: '#fff9ef',
    heroBackground: '#eee0ff',
    textColor: '#45216e',
    appearance: 'light',
    decoration: 'campus',
    illustration: 'college',
    promotionalBanners: [
      {
        title: 'Make room for your next story.',
        description: 'Bring your curiosity and your favourite people.',
        href: '/events',
        art: 'college',
      },
    ],
  },
};
export const defaultCampaign: Pick<
  Campaign,
  'name' | 'title' | 'description' | 'ctaLabel' | 'ctaHref' | 'theme' | 'animation'
> = {
  name: 'A little more life, offline.',
  title: 'Big nights.\nBetter stories.',
  description: 'Good people, new perspectives, and plans worth leaving the house for.',
  ctaLabel: 'Find your next plan',
  ctaHref: '/events',
  theme: 'evergreen',
  animation: false,
};
