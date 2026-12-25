import type { Muscles } from './types';

/** One named muscle, or part of one, that can light up. */
export type Region = string;

export const REGIONS: readonly Region[] = [
  'upper-chest', 'mid-chest', 'pectoralis-minor', 'front-deltoid', 'side-deltoid', 'rear-deltoid',
  'upper-trapezius', 'middle-trapezius', 'lower-trapezius', 'latissimus-dorsi', 'infraspinatus', 'teres-minor',
  'teres-major', 'rhomboids', 'levator-scapulae', 'supraspinatus', 'subscapularis', 'sternocleidomastoid',
  'deep-neck', 'erector-spinae', 'quadratus-lumborum', 'upper-abs', 'lower-abs', 'obliques',
  'transversus-abdominis', 'serratus-anterior', 'biceps-long-head', 'biceps-short-head', 'brachialis',
  'triceps-long-head', 'triceps-lateral-head', 'triceps-medial-head', 'brachioradialis', 'wrist-flexors',
  'pronators', 'wrist-extensors', 'intercostals', 'gluteus-maximus', 'gluteus-medius', 'gluteus-minimus',
  'deep-hip-rotators', 'tensor-fasciae-latae', 'iliopsoas', 'sartorius', 'rectus-femoris', 'vastus-lateralis',
  'vastus-medialis', 'vastus-intermedius', 'main-adductors', 'gracilis', 'biceps-femoris', 'semitendinosus',
  'semimembranosus', 'calf-medial-head', 'calf-lateral-head', 'soleus', 'popliteus', 'deep-calf',
  'tibialis-anterior', 'toe-extensors', 'fibularis', 'iliotibial-band', 'achilles-tendon',
];

/** The important muscles, in the order the missed list names them. */
export const GROUPS: readonly { name: string; regions: readonly Region[] }[] = [
  { name: 'Chest', regions: ['upper-chest', 'mid-chest', 'pectoralis-minor'] },
  { name: 'Shoulders', regions: ['front-deltoid', 'side-deltoid', 'rear-deltoid'] },
  { name: 'Back', regions: ['latissimus-dorsi', 'teres-major', 'rhomboids', 'middle-trapezius', 'lower-trapezius'] },
  { name: 'Biceps', regions: ['biceps-long-head', 'biceps-short-head', 'brachialis'] },
  { name: 'Triceps', regions: ['triceps-long-head', 'triceps-lateral-head', 'triceps-medial-head'] },
  { name: 'Abs', regions: ['upper-abs', 'lower-abs', 'transversus-abdominis'] },
  { name: 'Obliques', regions: ['obliques'] },
  { name: 'Lower back', regions: ['erector-spinae', 'quadratus-lumborum'] },
  { name: 'Glutes', regions: ['gluteus-maximus', 'gluteus-medius', 'gluteus-minimus', 'deep-hip-rotators'] },
  { name: 'Quads', regions: ['rectus-femoris', 'vastus-lateralis', 'vastus-medialis', 'vastus-intermedius'] },
  { name: 'Hamstrings', regions: ['biceps-femoris', 'semitendinosus', 'semimembranosus'] },
  { name: 'Calves', regions: ['calf-medial-head', 'calf-lateral-head', 'soleus', 'popliteus', 'deep-calf'] },
];

/** Deep muscles with no shape on the Flat body, and the nearest muscle it does show. */
export const FLAT_FALLBACK: Readonly<Record<Region, Region>> = {
  'popliteus': 'soleus',
  'transversus-abdominis': 'lower-abs',
  'quadratus-lumborum': 'erector-spinae',
  'gluteus-minimus': 'gluteus-medius',
  'deep-hip-rotators': 'gluteus-maximus',
  'vastus-intermedius': 'rectus-femoris',
  'rhomboids': 'middle-trapezius',
  'pectoralis-minor': 'mid-chest',
  'levator-scapulae': 'upper-trapezius',
  'supraspinatus': 'upper-trapezius',
  'subscapularis': 'infraspinatus',
  'intercostals': 'serratus-anterior',
};

const LABELS: Record<Region, string> = {
  'latissimus-dorsi': 'Lats',
  'mid-chest': 'Middle chest',
  'front-deltoid': 'Front shoulder',
  'side-deltoid': 'Side shoulder',
  'rear-deltoid': 'Rear shoulder',
  'upper-trapezius': 'Upper traps',
  'middle-trapezius': 'Middle traps',
  'lower-trapezius': 'Lower traps',
  'erector-spinae': 'Lower back',
  'gluteus-maximus': 'Glutes',
  'rectus-femoris': 'Front of thigh (rectus femoris)',
  'vastus-lateralis': 'Outer thigh (vastus lateralis)',
  'vastus-medialis': 'Inner knee (vastus medialis)',
  'vastus-intermedius': 'Deep front of thigh (vastus intermedius)',
  'main-adductors': 'Inner thigh (adductors)',
  'biceps-femoris': 'Hamstrings (biceps femoris)',
  'semitendinosus': 'Hamstrings (semitendinosus)',
  'semimembranosus': 'Hamstrings (semimembranosus)',
  'calf-medial-head': 'Inner calf',
  'calf-lateral-head': 'Outer calf',
};

const groupKey = (name: string) => name.toLowerCase().replace(/ /g, '-');
const BY_GROUP = new Map(GROUPS.map((g) => [groupKey(g.name), g.regions]));

/** Spells out group names as their regions. Where two entries name the same region, the strongest wins. */
export function expand(muscles: Muscles): Map<Region, number> {
  const out = new Map<Region, number>();
  for (const [name, strength] of Object.entries(muscles)) {
    for (const r of BY_GROUP.get(groupKey(name)) ?? [name]) out.set(r, Math.max(out.get(r) ?? 0, strength));
  }
  return out;
}

/** A plain name: 'mid-chest' becomes 'Middle chest'. */
export function regionLabel(r: Region): string {
  return LABELS[r] ?? r[0].toUpperCase() + r.slice(1).replace(/-/g, ' ');
}

/** Muscles that show best from behind. */
const BEHIND = new Set<Region>([
  'rear-deltoid', 'upper-trapezius', 'middle-trapezius', 'lower-trapezius', 'latissimus-dorsi', 'infraspinatus', 'teres-minor',
  'teres-major', 'rhomboids', 'levator-scapulae', 'supraspinatus', 'erector-spinae', 'quadratus-lumborum', 'triceps-long-head',
  'triceps-lateral-head', 'triceps-medial-head', 'wrist-extensors', 'gluteus-maximus', 'gluteus-medius', 'gluteus-minimus',
  'deep-hip-rotators', 'biceps-femoris', 'semitendinosus', 'semimembranosus', 'calf-medial-head', 'calf-lateral-head', 'soleus',
  'popliteus', 'deep-calf', 'achilles-tendon',
]);

/** The side of the body that shows most of these muscles. */
export function sideOf(regions: Region[]): 'front' | 'back' {
  return regions.filter((r) => BEHIND.has(r)).length * 2 > regions.length ? 'back' : 'front';
}
