// Decar Originals: cars Decar designs itself with scripts/models/generator/car.py.
// The 3D models come from the registry (model.json "original": true); this file holds the page copy.
// Specs mirror the generator's DESIGNS table; originals.test.ts checks them against the models.
import generated from '@/data/generated-originals.json'

import { getModel, type ModelEntry } from './model-registry'

export interface OriginalSpecs {
  lengthMm: number
  widthMm: number
  heightMm: number
  wheelbaseMm: number
  wheels: string
}

export interface Original {
  model: ModelEntry
  bodyType: string
  tagline: string
  description: string
  specs: OriginalSpecs
  highlights: string[]
}

type OriginalContent = Omit<Original, 'model'>

const CONTENT: Record<string, OriginalContent> = {
  'decar-s1': {
    bodyType: 'Sedan',
    tagline: 'A low, wide four-door with a floating roof.',
    description:
      'The S1 is the first Decar original: a four-door sedan with a long hood, rear haunches and a gloss-black C pillar that lets the roof float over the body.',
    specs: { lengthMm: 4820, widthMm: 1880, heightMm: 1400, wheelbaseMm: 2880, wheels: '20 in, 255/35' },
    highlights: [
      'Projector headlights with an L-shaped LED guide',
      'Honeycomb grille in a chrome frame',
      'Full-width LED tail bar and a duck-tail lip',
      'Floating roof with a gloss-black C pillar',
    ],
  },
  'decar-x1': {
    bodyType: 'SUV',
    tagline: 'High, square-shouldered, ready for the long way round.',
    description:
      'The X1 is a five-seat SUV with a flat, high hood, a belt line that kicks up toward the rear and a roof that falls to a spoiler over the tailgate.',
    specs: { lengthMm: 4750, widthMm: 1920, heightMm: 1700, wheelbaseMm: 2920, wheels: '21 in, 275/45' },
    highlights: [
      'Roof rails, black arch cladding and silver skid plates',
      'Three side windows with a gloss-black D pillar',
      'Floating centre screen over a horizontal slab dash',
      '60/40 rear bench and a covered cargo bay',
    ],
  },
  'decar-c1': {
    bodyType: 'Coupe',
    tagline: 'Two doors, one line from the windshield to the tail.',
    description:
      'The C1 is a 2+2 fastback coupe: 1.33 m tall, with wide rear haunches, a clean nose and bucket seats with red stripes.',
    specs: { lengthMm: 4700, widthMm: 1900, heightMm: 1330, wheelbaseMm: 2750, wheels: '20 in, 265/35' },
    highlights: [
      'Full-width LED bar and quad-LED corner lamps',
      'Slatted lower intake with air curtains',
      'Fastback roof with a duck-tail',
      'Bucket seats with tall bolsters, 2+2 layout',
    ],
  },
  'decar-h1': {
    bodyType: 'Hatchback',
    tagline: 'Short overhangs, a steep hatch and room for five.',
    description:
      'The H1 is a compact five-door hatchback: 4.3 m long, with a short hood, an upright hatch and a tall glasshouse for a light cabin.',
    specs: { lengthMm: 4300, widthMm: 1800, heightMm: 1480, wheelbaseMm: 2640, wheels: '18 in, 225/45' },
    highlights: [
      'Steeply raked hatch with a full-width LED bar',
      'Short hood and wheels pushed to the corners',
      'Five doors with a gloss-black B pillar',
      'Upright seating with a split-folding rear bench',
    ],
  },
  'decar-w1': {
    bodyType: 'Wagon',
    tagline: 'The sedan\'s stance with a long roof and a real load bay.',
    description:
      'The W1 is a five-door estate built on the S1\'s proportions: the same long hood, a roof that runs straight back to an upright tailgate, and roof rails on top.',
    specs: { lengthMm: 4820, widthMm: 1880, heightMm: 1470, wheelbaseMm: 2880, wheels: '19 in, 245/40' },
    highlights: [
      'Long roof with integrated roof rails',
      'Three side windows and a wraparound rear quarter',
      'Upright tailgate with a full-width LED bar',
      'Covered cargo bay behind a 60/40 bench',
    ],
  },
  'decar-v1': {
    bodyType: 'Van',
    tagline: 'A one-box people carrier with a flat roof and a big glasshouse.',
    description:
      'The V1 is a family minivan: a short sloping nose, a long raked windshield, a flat 1.78 m roof and an upright tailgate over a wide, low load floor.',
    specs: { lengthMm: 5150, widthMm: 1990, heightMm: 1780, wheelbaseMm: 3030, wheels: '18 in, 235/60' },
    highlights: [
      'Long raked windshield and a flat roof with rails',
      'Four side windows for a bright second and third row',
      'Upright tailgate with a high brake light',
      'High seating position and a slab dash',
    ],
  },
  'decar-p1': {
    bodyType: 'Pickup',
    tagline: 'A crew cab, a long flat hood and an open bed.',
    description:
      'The P1 is a full-size crew-cab pickup: 5.8 m long on a 3.65 m wheelbase, with an upright cab, four doors and an open cargo bed behind it.',
    specs: { lengthMm: 5800, widthMm: 2000, heightMm: 1890, wheelbaseMm: 3650, wheels: '20 in, 275/60' },
    highlights: [
      'Crew cab with four full-size doors',
      'Open cargo bed with a lined floor',
      'Tall ride height with black arch cladding',
      'Drop tailgate with a full-width tail bar',
    ],
  },
}

// Cars built by the pipeline (pnpm car:new) bring their own page copy
const GENERATED = generated as Record<string, OriginalContent>
const ALL_CONTENT: Record<string, OriginalContent> = { ...GENERATED, ...CONTENT }

// Page order: the first three launched, the rest of the hand-designed range, then generated cars
const CURATED_ORDER = ['decar-s1', 'decar-x1', 'decar-c1', 'decar-p1', 'decar-h1', 'decar-w1', 'decar-v1']
const ORDER = [...CURATED_ORDER, ...Object.keys(GENERATED).filter((id) => !CURATED_ORDER.includes(id)).sort()]

export function getOriginal(id: string): Original | null {
  const model = getModel(id)
  const content = ALL_CONTENT[id]
  return model?.original && content ? { model, ...content } : null
}

export function listOriginals(): Original[] {
  return ORDER.map(getOriginal).filter((o): o is Original => o !== null)
}
