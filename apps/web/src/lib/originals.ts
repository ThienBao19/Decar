// Decar Originals: cars Decar designs itself with scripts/models/generator/car.py.
// The 3D models come from the registry (model.json "original": true); this file holds the page copy.
// Specs mirror the generator's DESIGNS table; originals.test.ts checks them against the models.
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
}

// Page order: the sedan first, then the SUV, then the coupe
const ORDER = ['decar-s1', 'decar-x1', 'decar-c1']

export function getOriginal(id: string): Original | null {
  const model = getModel(id)
  const content = CONTENT[id]
  return model?.original && content ? { model, ...content } : null
}

export function listOriginals(): Original[] {
  return ORDER.map(getOriginal).filter((o): o is Original => o !== null)
}
