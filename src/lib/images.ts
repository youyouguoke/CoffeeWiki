// Central image registry. Photos originate from the project Stitch prototype
// (AI-generated, owned by this project). 1408x768 JPEGs in /public/images/.

export const HERO_IMAGE = {
  src: '/images/hero/v60-hero.jpg',
  alt: 'A ceramic V60 coffee dripper resting on a clear glass carafe, filled with freshly brewed pour over coffee',
};

export const METHOD_IMAGES: Record<string, { src: string; alt: string }> = {
  'v60': { src: '/images/recipes/v60.jpg', alt: 'Overhead shot of a white ceramic V60 dripper set on a glass server' },
  'chemex': { src: '/images/recipes/chemex.jpg', alt: 'Chemex and pour over specialty coffee extraction' },
  'french-press': { src: '/images/recipes/french-press.jpg', alt: 'Glass French press coffee maker on pale textured stone' },
  'aeropress': { src: '/images/recipes/aeropress.jpg', alt: 'Translucent AeroPress coffee maker on a ceramic decanter' },
  'espresso': { src: '/images/recipes/espresso.jpg', alt: 'Freshly pulled espresso streaming from a bottomless portafilter' },
  'cold-brew': { src: '/images/recipes/cold-brew.jpg', alt: 'Amber glass bottle filled with cold brew coffee' },
};

export const ORIGIN_IMAGES: Record<string, { src: string; alt: string }> = {
  'panama': { src: '/images/origins/panama.jpg', alt: 'Geisha coffee trees on the terraced, misty slopes of a Panamanian volcano' },
  'kenya': { src: '/images/origins/kenya.jpg', alt: 'Red coffee cherries drying on raised African beds against Mount Kenya' },
  'colombia': { src: '/images/origins/colombia.jpg', alt: 'Stainless steel micro-lot fermentation tanks and ceramic cupping tables at a Colombian farm' },
  'ethiopia': { src: '/images/origins/ethiopia.jpg', alt: 'Bamboo drying beds carrying ripe Ethiopian heirloom coffee cherries' },
  'guatemala': { src: '/images/origins/guatemala.jpg', alt: 'Shade-grown coffee plantation in Antigua Guatemala with a volcano behind' },
};

export const GUIDE_IMAGES: Record<string, { src: string; alt: string }> = {
  'coffee-to-water-ratio': { src: '/images/learn/ratio-still-life.jpg', alt: 'Close-up still life of manual pour over extraction on natural stone' },
  'grind-size': { src: '/images/learn/grinder-burrs.jpg', alt: 'Macro view of precision machined steel grinder burrs' },
  'water-for-coffee-brewing': { src: '/images/learn/water-lab.jpg', alt: 'Laboratory glassware used for water chemistry analysis' },
  'coffee-freshness-and-storage': { src: '/images/learn/roasted-beans.jpg', alt: 'Macro close-up of whole roasted specialty coffee beans' },
  'coffee-extraction-explained': { src: '/images/learn/pour-over-viz.jpg', alt: 'Top-down view of a conical pour over brewer during extraction' },
  'how-to-bloom-coffee': { src: '/images/learn/ratio-still-life.jpg', alt: 'Close-up still life of manual pour over extraction on natural stone' },
  'reading-a-coffee-label': { src: '/images/learn/roasted-beans.jpg', alt: 'Macro close-up of whole roasted specialty coffee beans' },
  'arabica-vs-robusta': { src: '/images/learn/roasted-beans.jpg', alt: 'Macro close-up of whole roasted specialty coffee beans' },
  'gesha-vs-geisha': { src: '/images/learn/roasted-beans.jpg', alt: 'Macro close-up of whole roasted specialty coffee beans' },
};

export function methodImage(brewingMethod: string) {
  return METHOD_IMAGES[brewingMethod] ?? null;
}
export function originImage(slug: string) {
  return ORIGIN_IMAGES[slug] ?? null;
}
export function guideImage(slug: string) {
  return GUIDE_IMAGES[slug] ?? null;
}
