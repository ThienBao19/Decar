// Body style of a catalogue vehicle, from its NHTSA vPIC vehicle types plus curated name rules.
// vPIC only knows coarse types (Passenger Car, MPV, Truck…); the name rules split those into
// sedan/coupe/hatchback/wagon, SUV/van and pickup/heavy truck, and cover models vPIC no longer lists.

export type BodyStyle =
  | 'sedan' | 'coupe' | 'hatchback' | 'wagon' | 'suv' | 'van' | 'pickup'
  | 'heavy-truck' | 'bus' | 'motorcycle' | 'offroad' | 'trailer' | 'other'

// Light vehicles a Decar body can stand in for; the rest show photos only
export const PASSENGER_STYLES: readonly BodyStyle[] = ['sedan', 'coupe', 'hatchback', 'wagon', 'suv', 'van', 'pickup']

export type VpicType =
  | 'Passenger Car' | 'Multipurpose Passenger Vehicle (MPV)' | 'Truck' | 'Bus' | 'Motorcycle'
  | 'Trailer' | 'Off Road Vehicle' | 'Low Speed Vehicle (LSV)' | 'Incomplete Vehicle'

// When vPIC lists a model under several types, the first one here wins
const VPIC_PRIORITY: [VpicType, BodyStyle][] = [
  ['Passenger Car', 'sedan'],
  ['Multipurpose Passenger Vehicle (MPV)', 'suv'],
  ['Motorcycle', 'motorcycle'],
  ['Truck', 'heavy-truck'],
  ['Bus', 'bus'],
  ['Off Road Vehicle', 'offroad'],
  ['Low Speed Vehicle (LSV)', 'other'],
  ['Trailer', 'trailer'],
  ['Incomplete Vehicle', 'other'],
]

// "make model" prefixes in lower-case words; the longest matching prefix wins,
// so "ferrari purosangue" beats "ferrari"
const NAME_RULES: Record<Exclude<BodyStyle, 'offroad'>, string[]> = {
  sedan: [
    'cadillac 60 special', 'cadillac ats', 'cadillac brougham', 'cadillac catera', 'cadillac cimarron',
    'cadillac ct6', 'cadillac cts', 'cadillac deville', 'cadillac dts', 'cadillac fleetwood', 'cadillac seville',
    'cadillac sts', 'cadillac xts', 'chevrolet caprice', 'chevrolet cruze', 'chevrolet geo prizm',
    'chevrolet impala', 'chevrolet ss', 'hyundai accent', 'lexus gs', 'mercedes benz 190', 'mercedes benz 240',
    'mercedes benz 260', 'mercedes benz 280', 'mercedes benz 300', 'mercedes benz 350', 'mercedes benz 380',
    'mercedes benz 400', 'mercedes benz 420', 'mercedes benz 500', 'mercedes benz 560', 'mercedes benz 600',
    'volvo 850 series', 'volvo 940 series', 'volvo 960 series', 'volvo s40', 'volvo s60 cross country',
    'volvo s80', 'stanford customs',
  ],
  coupe: [
    'audi a5', 'audi r8', 'audi rs 5', 'audi s5', 'audi tt', 'audi tts', 'bmw 230i', 'bmw 430i', 'bmw 440i',
    'bmw 840i', 'bmw m2', 'bmw m240i', 'bmw m4', 'bmw m440i', 'bmw m8', 'bmw m850i', 'bmw z4',
    'cadillac allante', 'cadillac eldorado', 'cadillac elr', 'cadillac xlr', 'chevrolet camaro',
    'chevrolet corvette', 'ferrari', 'ford 34', 'ford gt', 'ford mustang', 'lamborghini huracan',
    'lamborghini revuelto', 'lexus lc', 'lexus rc', 'lexus sc', 'mazda mx 5', 'mclaren',
    'mercedes benz amg gt', 'mercedes benz cl class', 'mercedes benz cle', 'mercedes benz clk class',
    'mercedes benz sl class', 'mercedes benz slc class', 'mercedes benz slk class', 'mercedes benz slr',
    'mercedes benz sls class', 'mgs grand sport', 'nissan gt r', 'nissan nissan z', 'porsche 718',
    'porsche 911', 'subaru brz', 'toyota celica', 'toyota gr86', 'toyota paseo', 'toyota supra', 'volvo c70',
  ],
  hatchback: [
    'chevrolet aveo', 'chevrolet bolt', 'chevrolet sonic', 'chevrolet spark', 'chevrolet volt',
    'ford fiesta', 'ford focus', 'honda civic type r', 'mercedes benz b class', 'nissan leaf',
    'toyota gr corolla', 'toyota prius', 'toyota yaris', 'volkswagen golf', 'volkswagen gti', 'volvo c30',
  ],
  wagon: [
    'audi a4 allroad', 'audi a6 allroad', 'audi rs 6 avant', 'subaru outback', 'volvo v50', 'volvo v60',
    'volvo v60cc', 'volvo v70', 'volvo v90', 'volvo v90cc', 'volvo xc70',
  ],
  suv: [
    'cadillac srx', 'cadillac xt4', 'cadillac xt6', 'chevrolet captiva', 'ferrari purosangue', 'ford ecosport',
    'ford flex', 'hyundai santa fe', 'hyundai venue', 'lexus ux', 'mazda mx 30', 'mercedes benz gl class',
    'mercedes benz glk class', 'mercedes benz m class', 'mercedes benz ml class', 'nissan ariya',
    'nissan kicks', 'ford mustang mach e', 'toyota c hr', 'toyota crown signia', 'toyota fchv',
  ],
  van: [
    'chevrolet brightdrop', 'chevrolet express', 'chevrolet orlando', 'ford transit', 'honda odyssey',
    'kia carnival', 'mercedes benz esprinter', 'mercedes benz metris', 'mercedes benz r class',
    'mercedes benz sprinter', 'nissan nv', 'nissan nv200', 'toyota sienna', 'volkswagen id buzz',
  ],
  pickup: [
    'chevrolet colorado', 'chevrolet silverado', 'ford f 150', 'ford f 250', 'ford f 350', 'ford maverick',
    'ford ranger', 'honda ridgeline', 'hyundai santa cruz', 'nissan frontier', 'nissan titan',
    'tesla cybertruck', 'toyota tacoma', 'toyota tundra',
  ],
  'heavy-truck': ['chevrolet w4', 'chevrolet w5', 'chevrolet w7', 'hyundai xcient', 'tesla semi', 'volvo truck'],
  bus: ['volvo 9700'],
  motorcycle: [],
  trailer: [],
  other: [
    'cadillac armored vehicle', 'cadillac commercial chassis', 'cadillac funeral coach', 'cadillac hearse',
    'cadillac limousine', 'cadillac stretch limousine',
  ],
}

// Model-code patterns for makes whose catalogue mixes vehicle kinds
const PATTERN_RULES: { make: string; pattern: RegExp; style: BodyStyle }[] = [
  {
    make: 'honda',
    pattern: /^(cb|cbr|cr\d|crf|xr|nx\d|vfr|vtr|vt\d|nch|ncw|ns50|z50|dax|rc30|rebel|super cub|elite|hawk|pacific coast|tourist trophy|xl\d|cota|montesa|grom|monkey|pcx|adv|trail|navi|fury|gold wing|shadow|africa twin|transalp|nt1100|st1300|scl|fireblade)/,
    style: 'motorcycle',
  },
  { make: 'honda', pattern: /^(trx|fourtrax|foreman|rancher|recon|rubicon|rincon|sxs|pioneer|talon)/, style: 'offroad' },
  { make: 'mercedes benz', pattern: /^lp?s?\d{4}$/, style: 'heavy-truck' },
  { make: 'chevrolet', pattern: /^\d{4}/, style: 'heavy-truck' },
  { make: 'ford', pattern: /^f (450|550|600|650|750)$/, style: 'heavy-truck' },
]

const words = (text: string) => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).join(' ')

const ALIASES: [string, BodyStyle][] = Object.entries(NAME_RULES).flatMap(([style, aliases]) =>
  aliases.map((alias): [string, BodyStyle] => [` ${words(alias)} `, style as BodyStyle]))

function styleFromName(make: string, model: string): BodyStyle | null {
  const key = ` ${words(make)} ${words(model)} `
  let best: [string, BodyStyle] | null = null
  for (const entry of ALIASES) {
    if (key.startsWith(entry[0]) && entry[0].length > (best?.[0].length ?? 0)) best = entry
  }
  return best?.[1] ?? null
}

function styleFromPattern(make: string, model: string): BodyStyle | null {
  const makeWords = words(make)
  const modelWords = words(model)
  const rule = PATTERN_RULES.find((r) => makeWords === r.make && r.pattern.test(modelWords))
  return rule?.style ?? null
}

function styleFromVpic(types: readonly string[]): BodyStyle | null {
  const match = VPIC_PRIORITY.find(([type]) => types.includes(type))
  return match?.[1] ?? null
}

export function classifyBodyStyle(make: string, model: string, vpicTypes: readonly string[] = []): BodyStyle {
  return styleFromName(make, model) ?? styleFromPattern(make, model) ?? styleFromVpic(vpicTypes) ?? 'other'
}

export function vpicKey(make: string, model: string): string {
  return `${make.toUpperCase()}|${model.toLowerCase()}`
}

export function hasPassengerBody(style: BodyStyle): boolean {
  return PASSENGER_STYLES.includes(style)
}
