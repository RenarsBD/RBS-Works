import type {
  BuildCollection,
  BuildProject,
  LogEntryPhoto,
  PhotoFrame,
  RidingRoute,
  SpecRow,
} from '../types';

export const HERO_IMAGE_URL = '/src/assets/images/hero_cb1000r_night_1798119262367.jpg';
export const ENGINE_DETAIL_IMAGE_URL = '/src/assets/images/gallery_detail_engine_1798119263042.jpg';

export const INITIAL_PHOTOS: PhotoFrame[] = [
  {
    id: 'urban-overpass',
    title: 'Blue Hour Under Concrete',
    category: 'Urban',
    location: 'Dockyard Overpass',
    region: 'Port District',
    date: 'October 2026',
    imageUrl: '/src/assets/images/hero_cb1000r_night_1798119262367.jpg',
    alt: 'Matte black Honda CB1000R parked on wet asphalt under a concrete overpass at blue hour with its round LED headlight glowing.',
    featuredSpan: true,
    aspectClass: 'aspect-[16/10]',
    caption:
      'Twenty minutes after rain passed through the port, the asphalt turned into a dark mirror. The halo LED ring cut cleanly against the cool sodium glow of the viaduct columns.',
    exif: {
      camera: 'Leica Q3',
      lens: '28mm Summilux',
      aperture: 'f/2.0',
      shutter: '1/60s',
      iso: '800',
    },
    coordinates: '56.9584° N, 24.0936° E',
  },
  {
    id: 'alpine-duo',
    title: 'Summit Duo at Golden Hour',
    category: 'Alpine',
    location: 'High Hairpin Overlook',
    region: 'Eastern Alps',
    date: 'September 2026',
    imageUrl: '/src/assets/images/gallery_alpine_pass_1798119263289.jpg',
    alt: 'Two black Honda CB1000R motorcycles parked overlooking sweeping misty alpine hairpin roads at sunset.',
    aspectClass: 'aspect-[4/3]',
    caption:
      'Climbed the last switchback just before sunset and shared the ridge with another CB1000R rider heading north. Low amber light flattened the mist across five valley layers.',
    exif: {
      camera: 'Sony A7 IV',
      lens: '35mm f/1.8',
      aperture: 'f/5.6',
      shutter: '1/250s',
      iso: '200',
    },
    coordinates: '46.5405° N, 11.7975° E',
  },
  {
    id: 'coastal-basalt',
    title: 'Basalt Shelf & Slate Tide',
    category: 'Coast',
    location: 'North Headland Road',
    region: 'Atlantic Coast',
    date: 'August 2026',
    imageUrl: '/src/assets/images/gallery_coastal_road_1798119264431.jpg',
    alt: 'Dark graphite Honda CB1000R parked along a wet coastal cliff road overlooking slate-grey ocean water.',
    aspectClass: 'aspect-[4/3]',
    caption:
      'No harsh shadows, only heavy low cloud and salt spray over basalt cliffs. Overcast sky acts like an endless softbox for dark satin paint and brushed radiator trim.',
    exif: {
      camera: 'Sony A7 IV',
      lens: '35mm f/1.8',
      aperture: 'f/4.0',
      shutter: '1/320s',
      iso: '160',
    },
    coordinates: '62.0872° N, 6.9125° W',
  },
  {
    id: 'brutalist-deck',
    title: 'Level Four, Single Strip',
    category: 'Urban',
    location: 'Brutalist Parking Deck',
    region: 'Old Industrial Yard',
    date: 'July 2026',
    imageUrl: '/src/assets/images/gallery_urban_garage_1798119264209.jpg',
    alt: 'Black Honda CB1000R parked beneath a single warm linear overhead light inside a brutalist concrete parking deck.',
    aspectClass: 'aspect-[4/3]',
    caption:
      'Empty top-minus-one concrete bay at 23:40. Parked dead center beneath one buzzing linear fixture to let the raw concrete geometry frame the single-sided swingarm.',
    exif: {
      camera: 'Leica Q3',
      lens: '28mm Summilux',
      aperture: 'f/2.8',
      shutter: '1/30s',
      iso: '1250',
    },
    coordinates: '56.9462° N, 24.1059° E',
  },
  {
    id: 'forest-dawn',
    title: 'First Light Through Pines',
    category: 'Forest',
    location: 'Timber Ridge Sweep',
    region: 'Northern Highlands',
    date: 'June 2026',
    imageUrl: '/src/assets/images/gallery_forest_dawn_1798119264956.jpg',
    alt: 'Matte black Honda CB1000R parked beside a quiet winding pine forest road as golden dawn light breaks through morning fog.',
    featuredSpan: true,
    aspectClass: 'aspect-[16/10]',
    caption:
      'Left town at 04:30 before traffic woke up. Cool pine air held a thin layer of valley mist right over the bend while the first rays caught the gold fork tubes.',
    exif: {
      camera: 'Sony A7 IV',
      lens: '50mm f/1.4 GM',
      aperture: 'f/2.2',
      shutter: '1/400s',
      iso: '100',
    },
    coordinates: '57.1526° N, 24.8558° E',
  },
  {
    id: 'engine-study',
    title: 'Titanium Welds & Swingarm',
    category: 'Detail',
    location: 'Home Workshop',
    region: 'Studio Set',
    date: 'May 2026',
    imageUrl: '/src/assets/images/gallery_detail_engine_1798119263042.jpg',
    alt: 'Macro studio detail shot of a Honda CB1000R inline-four engine, brushed aluminum shroud, heat-blued titanium exhaust welds, and single-sided swingarm.',
    aspectClass: 'aspect-[3/4]',
    caption:
      'After the first 500 km heat cycle on the fabricated header, the titanium welds shifted into deep violet and bronze. Shot on a single side softbox against matte charcoal backdrop.',
    exif: {
      camera: 'Sony A7 IV',
      lens: '85mm f/1.8',
      aperture: 'f/8.0',
      shutter: '1/125s',
      iso: '100',
    },
  },
];

export const DEFAULT_BUILD_PROJECT_ID = 'default_cb1000r';

export const INITIAL_BUILD_PROJECTS: Array<
  Pick<BuildCollection, 'id' | 'name' | 'description' | 'status' | 'coverImageUrl' | 'order'>
> = [
  {
    id: DEFAULT_BUILD_PROJECT_ID,
    name: 'Honda CB1000R',
    description:
      'Garage work completed around riding seasons—clean lines, weight reduction, and responsive backroad damping.',
    status: 'Active Build',
    coverImageUrl: ENGINE_DETAIL_IMAGE_URL,
    order: 0,
  },
];

export const INITIAL_LOG_PHOTOS: LogEntryPhoto[] = [
  {
    id: 'logphoto_seed_titanium',
    logEntryId: 'proj-titanium-exhaust',
    buildProjectId: DEFAULT_BUILD_PROJECT_ID,
    imageUrl: ENGINE_DETAIL_IMAGE_URL,
    caption: 'Heat-blued titanium headers and open Pro-Arm rear wheel after the first 500 km heat cycle.',
    order: 0,
  },
];

export const INITIAL_PROJECTS: BuildProject[] = [
  {
    id: 'proj-titanium-exhaust',
    buildProjectId: DEFAULT_BUILD_PROJECT_ID,
    index: '01',
    title: 'Titanium 4-into-1 Header & Compact Can',
    category: 'Exhaust & Flow',
    status: 'Completed',
    date: 'May 2026',
    hours: '6.5 hrs',
    weightDelta: '-4.2 kg',
    summary:
      'Replaced the heavy factory collector box with brushed titanium headers and a crisp low-slung slip-on.',
    notes:
      'Removed the stock catalytic muffler assembly to uncover the full face of the single-sided rear wheel. Paired with a custom ECU fuel map so throttle response stays linear through mid-range sweepers.',
    parts: [
      'Hand-welded titanium header pipes',
      'Compact matte carbon end-can',
      'New copper crush exhaust gaskets',
      'Dyno-tuned fuel map refinement',
    ],
  },
  {
    id: 'proj-tail-and-cockpit',
    buildProjectId: DEFAULT_BUILD_PROJECT_ID,
    index: '02',
    title: 'Minimal Tail Tidy & Machined Controls',
    category: 'Body & Ergonomics',
    status: 'Installed',
    date: 'March 2026',
    hours: '3.0 hrs',
    weightDelta: '-1.1 kg',
    summary:
      'Cleaned up the rear silhouette and refined bar-end visibility for tighter urban framing.',
    notes:
      'Dropped the rear swingarm fender extension for a tucked billet plate hanger with micro LED indicators. Swapped levers to adjustable black anodized blades for cleaner two-finger braking.',
    parts: [
      'CNC billet short license hanger',
      'Sequential smoked micro indicators',
      'Forged adjustable brake & clutch levers',
      'Low-profile bar-end mirror kit',
    ],
  },
  {
    id: 'proj-suspension-setup',
    buildProjectId: DEFAULT_BUILD_PROJECT_ID,
    index: '03',
    title: 'Showa SFF-BP Spring & Damping Dial-In',
    category: 'Chassis & Handling',
    status: 'Completed',
    date: 'February 2026',
    hours: '4.0 hrs',
    weightDelta: '0.0 kg',
    summary:
      'Set static and rider sag specifically for solo spirited backroad riding with a light tank bag.',
    notes:
      'Increased rear preload by two clicks and slowed rebound damping slightly to settle mid-corner bumps on older forest asphalt. Front dive under trail braking feels noticeably composed.',
    parts: [
      'Showa SFF-BP fork oil refresh (5W)',
      'Custom rear preload & rebound baseline',
      'Fresh steering head torque check',
      'Sport-touring silica compound tire pressures',
    ],
  },
  {
    id: 'proj-protective-finish',
    buildProjectId: DEFAULT_BUILD_PROJECT_ID,
    index: '04',
    title: 'Ceramic Matte Seal & Radiator Guard',
    category: 'Protection & Finish',
    status: 'In Progress',
    date: 'October 2026',
    hours: '2.5 hrs',
    weightDelta: '+0.3 kg',
    summary:
      'Preserving the satin graphite tank finish and brushed aluminum shrouds from alpine gravel.',
    notes:
      'Installing a tight hex-mesh stainless radiator shield before the next mountain trip and refreshing the two-year matte ceramic coating across the tank, belly pan, and swingarm hub.',
    parts: [
      'Black anodized hex radiator guard',
      'Matte-safe SiO2 ceramic coat',
      'Clear tank side grip pads',
      'Titanium caliper pinch bolts',
    ],
  },
];

export const RIDING_ROUTES: RidingRoute[] = [
  {
    id: 'route-alpine',
    index: '01',
    name: 'High Hairpin Overlook',
    region: 'Eastern Alps',
    distance: '142 km loop',
    bestLight: '18:30 – 19:45',
    surface: 'Clean alpine tarmac',
    filterCategory: 'Alpine',
    description:
      'Long sweeping third-gear climbs ending at an exposed ridge pullout overlooking layered valleys.',
  },
  {
    id: 'route-urban',
    index: '02',
    name: 'Dockyard & Brutalist Decks',
    region: 'Port District',
    distance: '28 km night run',
    bestLight: '21:30 – 00:30',
    surface: 'Wet concrete & asphalt',
    filterCategory: 'Urban',
    description:
      'Quiet industrial viaducts and empty multi-level concrete decks suited for slow-shutter tripod work.',
  },
  {
    id: 'route-coast',
    index: '03',
    name: 'North Headland Road',
    region: 'Atlantic Coast',
    distance: '96 km out-and-back',
    bestLight: 'Overcast midday',
    surface: 'Wind-swept cliffside road',
    filterCategory: 'Coast',
    description:
      'Exposed sea-wall turns with muted basalt backgrounds that let the metallic tank shrouds pop naturally.',
  },
  {
    id: 'route-forest',
    index: '04',
    name: 'Timber Ridge Sweep',
    region: 'Northern Highlands',
    distance: '84 km dawn route',
    bestLight: '05:00 – 06:30',
    surface: 'Shaded pine ribbon',
    filterCategory: 'Forest',
    description:
      'Empty early-morning curves running beneath tall conifers where valley mist lingers across every hollow.',
  },
];

export const BIKE_SPECS: SpecRow[] = [
  { label: 'Model', value: 'Honda CB1000R (SC80)' },
  { label: 'Engine', value: '998 cc liquid-cooled inline-four' },
  { label: 'Peak Output', value: '143 hp @ 10,500 rpm' },
  { label: 'Peak Torque', value: '104 Nm @ 8,250 rpm' },
  { label: 'Suspension', value: 'Showa SFF-BP USD / Monoshock' },
  { label: 'Swingarm', value: 'Cast aluminum single-sided Pro-Arm' },
  { label: 'Brakes', value: 'Dual 310 mm floating discs, radial 4-piston' },
  { label: 'Wet Weight', value: '212 kg (stock) / ~207 kg current' },
];

export const CAMERA_SPECS: SpecRow[] = [
  { label: 'Primary Body', value: 'Sony A7 IV (full-frame mirrorless)' },
  { label: 'Night Carry', value: 'Leica Q3 fixed 28mm f/1.7' },
  { label: 'Favorite Primes', value: '35mm f/1.8 · 50mm f/1.4 · 85mm f/1.8' },
  { label: 'Filters', value: 'Circular polarizer & 1/8 black mist' },
  { label: 'Support', value: 'Carbon travel tripod (fits tank pack)' },
  { label: 'Editing Flow', value: 'Natural contrast, low saturation shadows' },
];

export const PHOTO_CATEGORIES = ['All', 'Alpine', 'Urban', 'Coast', 'Forest', 'Detail'] as const;

export const INITIAL_CATEGORIES: Array<{
  id: string;
  name: string;
  description: string;
  order: number;
}> = [
  {
    id: 'default_urban',
    name: 'Urban',
    description: 'Rain-slick viaducts, concrete decks, and blue-hour sodium glow.',
    order: 0,
  },
  {
    id: 'default_alpine',
    name: 'Alpine',
    description: 'High switchbacks, valley mist, and late golden ridge light.',
    order: 1,
  },
  {
    id: 'default_coast',
    name: 'Coast',
    description: 'Salt spray, basalt cliffs, and overcast headland horizons.',
    order: 2,
  },
  {
    id: 'default_forest',
    name: 'Forest',
    description: 'Quiet dawn timber roads wrapped in low morning fog.',
    order: 3,
  },
  {
    id: 'default_detail',
    name: 'Detail',
    description: 'Brushed aluminum, heat-blued titanium welds, and chassis craft.',
    order: 4,
  },
];
