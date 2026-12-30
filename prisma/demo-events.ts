import type { Prisma, PrismaClient } from '@prisma/client';

type DemoEvent = {
  title: string;
  slug: string;
  image: string;
  category: string;
  tags: string[];
  days: number;
  time: string;
  city: string;
  venue: string;
  address: string;
  price: number;
  capacity: number;
  pass: string;
  includes: string;
  summary: string;
  description: string;
  sessions: [minutes: number, title: string, speaker?: string][];
  theme?: string;
};

// Fictional programming for the local Forma Collective demo. Times are local to India.
export const demoEvents: DemoEvent[] = [
  {
    title: 'Indie on the Rooftop',
    slug: 'indie-on-the-rooftop',
    image: 'indie',
    category: 'Arts & Culture',
    tags: ['Indie music', 'Live concert', 'Telugu', 'Hindi'],
    days: 0,
    time: '19:30',
    city: 'Hyderabad',
    venue: 'Skyline Terrace',
    address: 'Road No. 36, Jubilee Hills, Hyderabad',
    price: 699,
    capacity: 160,
    pass: 'Rooftop pass',
    includes: 'Both live sets and a welcome drink.',
    summary:
      'Two indie acts, a rooftop in Jubilee Hills and a skyline that lights up just as the first guitar kicks in.',
    description:
      'Mira Sen opens with a stripped-back acoustic set before The Paper Moons plug in for a mix of Telugu and Hindi originals. Stay for the last song when both acts share the stage.\n\nDoors open at 7 pm. This is a standing show with a small seated section by the lift. Show your QR ticket at the ground-floor desk.',
    sessions: [
      [35, 'Acoustic opening set', 'Mira Sen'],
      [15, 'Terrace break'],
      [70, 'The Paper Moons live', 'The Paper Moons'],
    ],
  },
  {
    title: 'Clay & Chai',
    slug: 'clay-and-chai',
    image: 'clay',
    category: 'Workshops',
    tags: ['Pottery', 'Ceramics', 'Beginners'],
    days: 1,
    time: '10:30',
    city: 'Bengaluru',
    venue: 'Earthroom Studio',
    address: '12th Main, Indiranagar, Bengaluru',
    price: 1250,
    capacity: 12,
    pass: 'Studio seat',
    includes: 'Clay, shared tools, studio firing, one glazed bowl and chai.',
    summary:
      'Throw your first bowl on the wheel in a sunlit studio, then choose a glaze over masala chai.',
    description:
      'Ceramicist Leela Rao will show you how to centre a ball of clay, open the base and pull up the walls. Work in pairs at the wheels and try hand-building between turns. Beginners are welcome.\n\nWear clothes you can get muddy. The studio will fire one piece for you and arrange collection in two to three weeks.',
    sessions: [
      [25, 'Meet the clay and prepare the wheel', 'Leela Rao'],
      [90, 'Guided throwing and hand-building'],
      [35, 'Glaze selection, chai and clean-up'],
    ],
  },
  {
    title: 'The Bandra Laugh Club',
    slug: 'bandra-laugh-club',
    image: 'comedy',
    category: 'Arts & Culture',
    tags: ['Stand-up comedy', 'Hindi', 'English'],
    days: 2,
    time: '20:00',
    city: 'Mumbai',
    venue: 'The Side Room',
    address: 'Hill Road, Bandra West, Mumbai',
    price: 499,
    capacity: 84,
    pass: 'Club seat',
    includes: 'Entry to the full show with open seating.',
    summary:
      'Three Mumbai comics try out new bits about flatmates, family WhatsApp groups and the last local home.',
    description:
      'Host Nisha Kale brings together two guest comics for a close-up set in Hindi and English. The second half opens with audience suggestions drawn from a bowl at the door.\n\nFor ages 18 and up. Seating starts at 7:30 pm. Please keep phones silent and leave the recording to the crew.',
    sessions: [
      [15, 'Welcome and crowd warm-up', 'Nisha Kale'],
      [40, 'Two short sets', 'Dev Mehta and Ria Joseph'],
      [35, 'Notes from the audience', 'Nisha Kale'],
    ],
  },
  {
    title: 'Old Delhi Chaat Walk',
    slug: 'old-delhi-chaat-walk',
    image: 'food',
    category: 'Community',
    tags: ['Street food', 'Walking tour', 'Vegetarian'],
    days: 3,
    time: '17:00',
    city: 'Delhi',
    venue: 'Chawri Bazar Metro',
    address: 'Meet outside Gate 3, Chawri Bazar, Old Delhi',
    price: 850,
    capacity: 14,
    pass: 'Tasting pass',
    includes: 'A guided walk, four vegetarian tastings and a glass of shikanji.',
    summary:
      'Follow the crunch of papdi, the sizzle of aloo tikki and the smell of hot jalebi through Old Delhi.',
    description:
      'Food writer Kabir Anand leads a small group along a 1.5 km route. Sample golgappe and papdi chaat, compare two kinds of chutney and finish with jalebi near Chandni Chowk.\n\nBring water and wear walking shoes. The tastings include dairy and wheat. Vendors use shared kitchens, so we cannot guarantee allergen-free servings.',
    sessions: [
      [15, 'Meet at Gate 3 and plan the route', 'Kabir Anand'],
      [75, 'Three savoury stops in the market lanes'],
      [30, 'Jalebi and shikanji near Chandni Chowk'],
    ],
  },
  {
    title: 'Pour Over, Chennai',
    slug: 'pour-over-chennai',
    image: 'coffee',
    category: 'Workshops',
    tags: ['Coffee', 'Home brewing', 'Tasting'],
    days: 4,
    time: '09:00',
    city: 'Chennai',
    venue: 'Third Window Coffee',
    address: '2nd Avenue, Besant Nagar, Chennai',
    price: 950,
    capacity: 10,
    pass: 'Brewing station',
    includes: 'Two estate coffees, equipment and a 100 g bag of beans.',
    summary:
      'Brew the same beans two ways and learn how grind size, water temperature and timing change the cup.',
    description:
      'Barista Arun Iyer starts with a side-by-side tasting of coffees from Chikkamagaluru and the Nilgiris. You will then dial in a pour-over recipe at your own station and compare it with a partner’s brew.\n\nAll equipment is provided. Bring a small notebook if you want to record your favourite ratios.',
    sessions: [
      [20, 'Taste two estate coffees', 'Arun Iyer'],
      [50, 'Weigh, grind and brew with a V60'],
      [20, 'Compare cups and write your recipe'],
    ],
  },
  {
    title: 'Sketching Charminar',
    slug: 'sketching-charminar',
    image: 'sketch',
    category: 'Community',
    tags: ['Urban sketching', 'Heritage walk', 'Watercolour'],
    days: 6,
    time: '07:30',
    city: 'Hyderabad',
    venue: 'Charminar North Arch',
    address: 'Pedestrian plaza facing Laad Bazaar, Hyderabad',
    price: 0,
    capacity: 24,
    pass: 'Sketch walk RSVP',
    includes: 'A guided drawing session and a group critique.',
    summary:
      'Sketch the arches of Charminar in morning light, then add the colours of the bazaar in watercolour.',
    description:
      'Illustrator Sana Mir will show you how to map a complex skyline with five simple lines. Choose a spot on the plaza, draw at your own pace and meet the group again for a sketchbook exchange.\n\nBring a sketchbook, a pen and a small watercolour kit if you have one. The group stays outdoors and does not enter the monument.',
    sessions: [
      [20, 'Framing the arches', 'Sana Mir'],
      [75, 'Street sketching and colour washes'],
      [25, 'Sketchbook exchange'],
    ],
  },
  {
    title: 'Jazz on the Lawn',
    slug: 'jazz-on-the-lawn',
    image: 'jazz',
    category: 'Arts & Culture',
    tags: ['Jazz', 'Live music', 'Outdoor'],
    days: 7,
    time: '16:30',
    city: 'Pune',
    venue: 'The Mango Grove',
    address: 'Lane 6, Koregaon Park, Pune',
    price: 0,
    capacity: 180,
    pass: 'Lawn entry',
    includes: 'Both performances and the closing jam.',
    summary:
      'Pack a picnic blanket for an open-air set of jazz standards and original compositions by the Riverbend Trio.',
    description:
      'Find a patch of grass under the trees and settle in for saxophone, double bass and brushed drums. In the second set, the trio takes a familiar melody apart and rebuilds it with requests from the crowd.\n\nGates open at 4 pm. Bring a mat and a water bottle. A limited number of chairs are available beside the paved path.',
    sessions: [
      [45, 'Standards in the sunshine', 'Riverbend Trio'],
      [15, 'Picnic break'],
      [60, 'Originals and an open jam', 'Riverbend Trio'],
    ],
  },
  {
    title: 'Product Photos at Home',
    slug: 'product-photos-at-home',
    image: 'photo',
    category: 'Webinars',
    tags: ['Photography', 'Small business', 'tech'],
    days: 9,
    time: '18:30',
    city: '',
    venue: 'Live online workshop',
    address: 'Online',
    price: 0,
    capacity: 100,
    pass: 'Live webinar',
    includes: 'The live demo, group feedback and a printable lighting guide.',
    summary:
      'Turn a window, two sheets of card and a phone into a tabletop studio for your small business.',
    description:
      'Photographer Diya Paul builds a product shot from scratch, then walks through white balance, framing and a quick mobile edit. Follow along with a favourite mug or a small product from your shop.\n\nUse a second screen for the live session if you plan to shoot on your phone. The final 20 minutes are reserved for questions and photo reviews.',
    sessions: [
      [20, 'Build a one-light set', 'Diya Paul'],
      [35, 'Shoot and edit a product photo'],
      [20, 'Live reviews and questions'],
    ],
  },
  {
    title: 'The Design Assembly',
    slug: 'the-design-assembly',
    image: 'design',
    theme: 'violet',
    category: 'Conferences',
    tags: ['Product design', 'Accessibility', 'Typography'],
    days: 8,
    time: '10:00',
    city: 'Bengaluru',
    venue: 'Bangalore International Centre',
    address: '7th Main Road, Domlur, Bengaluru',
    price: 1499,
    capacity: 240,
    pass: 'General admission',
    includes: 'All talks, critique tables, lunch and refreshments.',
    summary:
      'A day of design talks and live critiques about building products for India’s many languages.',
    description:
      'Watch a team rebuild a checkout flow in three scripts, then bring a screen from your own project to the critique tables. The afternoon closes with a panel on where design systems break down on low-cost phones.\n\nCheck-in opens at 9:30 am. Bring a printed screen or a screenshot with private details removed if you want feedback.',
    sessions: [
      [75, 'Designing for three scripts', 'Anika Menon'],
      [90, 'A checkout redesign, live'],
      [60, 'Lunch and studio introductions'],
      [135, 'Critique tables and closing panel'],
    ],
  },
  {
    title: 'A Little More Human',
    slug: 'a-little-more-human',
    image: 'courtyard',
    theme: 'sage',
    category: 'Networking',
    tags: ['Creative community', 'Brunch', 'Networking'],
    days: 12,
    time: '10:00',
    city: 'Bengaluru',
    venue: 'The Courtyard',
    address: 'Shanti Nagar, Bengaluru',
    price: 0,
    capacity: 80,
    pass: 'Community pass',
    includes: 'Hosted introductions, all discussion tables and refreshments.',
    summary: 'Meet writers, designers and independent makers over coffee in a shaded courtyard.',
    description:
      'Start at a table of six with a question about a project you nearly gave up on. Hosts rotate the groups twice, giving everyone time to trade stories and practical advice.\n\nCome solo or with a friend. The afternoon is open for informal conversations and a board where you can post a project looking for collaborators.',
    sessions: [
      [60, 'Coffee and introductions'],
      [120, 'Small-group conversations', 'Aria Bose'],
      [180, 'Lunch break and open collaboration tables'],
    ],
  },
  {
    title: 'Make Something Matter',
    slug: 'make-something-matter',
    image: 'brand',
    theme: 'peach',
    category: 'Workshops',
    tags: ['Brand strategy', 'Packaging', 'Design'],
    days: 16,
    time: '10:00',
    city: 'Mumbai',
    venue: 'The Ministry of New',
    address: 'Fort, Mumbai',
    price: 2499,
    capacity: 40,
    pass: 'General admission',
    includes: 'A materials kit, workshop workbook and refreshments.',
    summary:
      'Work through a brand brief and turn a customer insight into a paper packaging prototype.',
    description:
      'Start with a short interview about how people choose everyday products. Turn your notes into a positioning statement, select a colour palette and build a rough package that someone else can test.\n\nBring an example of packaging you love. The studio provides card, swatches and mock-up tools. You can take your prototype home.',
    sessions: [
      [60, 'Interviews and the creative brief', 'Meera Jain'],
      [120, 'Positioning and visual language'],
      [60, 'Lunch break'],
      [120, 'Packaging sprint and peer review'],
    ],
  },
  {
    title: 'Ideas After Hours',
    slug: 'ideas-after-hours',
    image: 'ideas',
    theme: 'ink',
    category: 'Community',
    tags: ['Architecture', 'Creative meet-up', 'Prototypes'],
    days: 22,
    time: '16:00',
    city: 'Chennai',
    venue: 'The Backyard',
    address: 'Adyar, Chennai',
    price: 0,
    capacity: 120,
    pass: 'Community pass',
    includes: 'Studio demos, discussion circles and refreshments.',
    summary:
      'A show-and-tell for unfinished ideas, from paper models of pocket parks to small neighbourhood projects.',
    description:
      'Three Chennai makers unpack their first prototypes and the decisions they are still wrestling with. Move between the model tables and help each team test one assumption.\n\nBring a sketch or prototype if you want to join the open table. Visitors who just want to listen are equally welcome.',
    sessions: [
      [60, 'Open studio and model tables'],
      [120, 'Three works in progress', 'Kavya Raman and guests'],
      [180, 'Project circles and open table'],
    ],
  },
  {
    title: 'Future, In Progress',
    slug: 'future-in-progress',
    image: 'future',
    theme: 'blue',
    category: 'Conferences',
    tags: ['technology', 'Robotics', 'Product development'],
    days: 28,
    time: '10:00',
    city: 'Hyderabad',
    venue: 'T-Hub',
    address: 'Raidurg, Hyderabad',
    price: 1999,
    capacity: 300,
    pass: 'General admission',
    includes: 'Conference talks, prototype floor and refreshments.',
    summary:
      'Meet the engineers and designers taking Indian hardware prototypes from the lab into everyday use.',
    description:
      'See a desktop robot learn to sort objects, then hear what changed when the team took it out of the lab. Afternoon talks cover field testing, repairability and accessible controls.\n\nThe prototype floor stays open through lunch. Bring questions for the engineers at the demo tables.',
    sessions: [
      [75, 'Hardware beyond the lab', 'Neil Thomas'],
      [105, 'Robotics demonstrations'],
      [60, 'Lunch on the prototype floor'],
      [120, 'Field testing and founder questions'],
    ],
  },
  {
    title: 'Culture in the Making',
    slug: 'culture-in-the-making',
    image: 'craft',
    theme: 'peach',
    category: 'Arts & Culture',
    tags: ['Textiles', 'Block printing', 'Craft market'],
    days: 35,
    time: '10:00',
    city: 'Pune',
    venue: 'The Monalisa Kalagram',
    address: 'Koregaon Park, Pune',
    price: 499,
    capacity: 150,
    pass: 'General admission',
    includes: 'Maker demonstrations, a cotton swatch and refreshments.',
    summary:
      'Meet independent textile makers and print your own cotton swatch at a day-long craft market.',
    description:
      'Follow a pattern from the first pencil mark to a finished repeat. Watch a printer line up two colours by hand, try the blocks on cotton and browse the makers’ stalls.\n\nChoose a printing slot at the welcome desk when you arrive. Wear something you are comfortable getting ink on.',
    sessions: [
      [60, 'Meet the textile makers'],
      [120, 'Block carving and colour registration', 'Reva Shah'],
      [180, 'Print a swatch and explore the market'],
    ],
  },
];

export function demoDetails(event: DemoEvent, startAt: Date) {
  let cursor = startAt;
  const schedules = event.sessions.map(([minutes, title, speaker]) => {
    const start = cursor;
    cursor = new Date(start.getTime() + minutes * 60000);
    return { title, speaker, startAt: start, endAt: cursor };
  });
  return {
    summary: event.summary,
    description: event.description,
    tags: event.tags,
    coverImage: '/assets/demo-events/' + event.image + '.webp',
    endAt: cursor,
    schedules: { create: schedules },
  };
}

export async function seedDemoEvents(db: PrismaClient, org: { id: string; isDemo: boolean }) {
  if (!org.isDemo) throw new Error('Demo events require a demo workspace.');
  const now = Date.now();
  const localDay = new Date(now + 330 * 60000).toISOString().slice(0, 10);
  const firstShow = new Date(localDay + 'T19:30:00+05:30');
  const shift = firstShow.getTime() < now + 3 * 3600000 ? 1 : 0;
  const categories = await db.eventCategory.findMany();
  for (const e of demoEvents) {
    const category = categories.find((c) => c.name === e.category);
    if (!category) throw new Error('Missing demo category ' + e.category);
    const startAt = new Date(localDay + 'T' + e.time + ':00+05:30');
    startAt.setUTCDate(startAt.getUTCDate() + e.days + shift);
    const create: Prisma.EventCreateInput = {
      organization: { connect: { id: org.id } },
      title: e.title,
      slug: e.slug,
      category: { connect: { id: category.id } },
      theme: e.theme ?? 'sage',
      status: 'REGISTRATION_OPEN',
      visibility: 'PUBLIC',
      startAt,
      ...demoDetails(e, startAt),
      capacity: e.capacity,
      venue: {
        create: {
          name: e.venue,
          city: e.city,
          address: e.address,
          mode: e.city ? 'PHYSICAL' : 'ONLINE',
        },
      },
      ticketTypes: {
        create: {
          name: e.pass,
          price: e.price,
          quantity: e.capacity,
          description: e.includes,
          maxPurchase: Math.min(6, e.capacity),
        },
      },
      policy:
        e.price === 0
          ? 'If you cannot attend, please cancel your registration so another guest can take the spot.'
          : 'For cancellations or refund requests, contact Forma Collective with your booking reference before the event.',
    };
    await db.event.upsert({ where: { slug: e.slug }, update: {}, create });
  }
}
