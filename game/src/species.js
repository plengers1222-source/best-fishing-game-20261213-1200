export const RARITY_COLORS = {
  common: '#8ab4f8',
  uncommon: '#81c995',
  rare: '#f29900',
  epic: '#c58af9',
  legendary: '#ff8bcb'
};

export const SPECIES = [
  {
    id: 'emberfin_dace',
    name: 'Emberfin Dace',
    rarity: 'common',
    minKg: 0.3,
    maxKg: 1.5,
    pricePerKg: 12,
    depth: 0.1,
    strength: 0.6,
    color: '#ff7043',
    belly: '#ffe0b2',
    fin: '#ff5722'
  },
  {
    id: 'glass_koi',
    name: 'Glass Koi',
    rarity: 'common',
    minKg: 0.5,
    maxKg: 2.2,
    pricePerKg: 15,
    depth: 0.2,
    strength: 0.7,
    color: '#b2ebf2',
    belly: '#e0f7fa',
    fin: '#80deea'
  },
  {
    id: 'saffron_perch',
    name: 'Saffron Perch',
    rarity: 'common',
    minKg: 0.4,
    maxKg: 1.8,
    pricePerKg: 14,
    depth: 0.3,
    strength: 0.65,
    color: '#ffd54f',
    belly: '#fffde7',
    fin: '#ffca28'
  },
  {
    id: 'moonmullet',
    name: 'Moonmullet',
    rarity: 'uncommon',
    minKg: 1.0,
    maxKg: 4.5,
    pricePerKg: 25,
    depth: 0.4,
    strength: 0.9,
    color: '#90caf9',
    belly: '#e3f2fd',
    fin: '#64b5f6'
  },
  {
    id: 'copperjaw',
    name: 'Copperjaw',
    rarity: 'uncommon',
    minKg: 1.5,
    maxKg: 6.0,
    pricePerKg: 30,
    depth: 0.5,
    strength: 1.0,
    color: '#a1887f',
    belly: '#d7ccc8',
    fin: '#8d6e63'
  },
  {
    id: 'brine_catfish',
    name: 'Brine Catfish',
    rarity: 'uncommon',
    minKg: 2.0,
    maxKg: 8.5,
    pricePerKg: 28,
    depth: 0.6,
    strength: 1.1,
    color: '#78909c',
    belly: '#cfd8dc',
    fin: '#546e7a'
  },
  {
    id: 'velvet_eel',
    name: 'Velvet Eel',
    rarity: 'rare',
    minKg: 2.5,
    maxKg: 12.0,
    pricePerKg: 55,
    depth: 0.7,
    strength: 1.4,
    color: '#7e57c2',
    belly: '#ede7f6',
    fin: '#5e35b1'
  },
  {
    id: 'lantern_pike',
    name: 'Lantern Pike',
    rarity: 'rare',
    minKg: 3.0,
    maxKg: 15.0,
    pricePerKg: 65,
    depth: 0.8,
    strength: 1.5,
    color: '#26a69a',
    belly: '#e0f2f1',
    fin: '#00897b'
  },
  {
    id: 'prism_trout',
    name: 'Prism Trout',
    rarity: 'rare',
    minKg: 2.0,
    maxKg: 10.0,
    pricePerKg: 70,
    depth: 0.5,
    strength: 1.3,
    color: '#ec407a',
    belly: '#fce4ec',
    fin: '#d81b60'
  },
  {
    id: 'old_king_salmon',
    name: 'Old King Salmon',
    rarity: 'epic',
    minKg: 8.0,
    maxKg: 28.0,
    pricePerKg: 140,
    depth: 0.75,
    strength: 1.8,
    color: '#ef5350',
    belly: '#ffebee',
    fin: '#e53935'
  },
  {
    id: 'ghost_sturgeon',
    name: 'Ghost Sturgeon',
    rarity: 'epic',
    minKg: 12.0,
    maxKg: 45.0,
    pricePerKg: 170,
    depth: 0.9,
    strength: 1.9,
    color: '#b0bec5',
    belly: '#eceff1',
    fin: '#90a4ae'
  },
  {
    id: 'Aurora Leviathan',
    name: 'Aurora Leviathan',
    rarity: 'legendary',
    minKg: 35.0,
    maxKg: 120.0,
    pricePerKg: 500,
    depth: 1.0,
    strength: 2.2,
    color: '#ab47bc',
    belly: '#f3e5f5',
    fin: '#8e24aa'
  }
];

export function pickSpecies(rand, depth01, lureLevel = 0) {
  // Weights based on depth closeness and rarity, with lureLevel boosting rare/epic/legendary weights
  const rarityWeights = {
    common: 100,
    uncommon: 45,
    rare: 15,
    epic: 4,
    legendary: 0.8
  };

  // Lure level boosts rare+ weights
  const boost = 1 + lureLevel * 0.35;
  rarityWeights.rare *= boost;
  rarityWeights.epic *= boost * 1.2;
  rarityWeights.legendary *= boost * 1.5;

  const scored = SPECIES.map(s => {
    // Depth match score: closer to target depth gets higher weight
    const depthDiff = Math.abs(s.depth - depth01);
    const depthFactor = Math.max(0.1, 1 - depthDiff * 1.2);
    const rWeight = rarityWeights[s.rarity] || 10;
    const weight = rWeight * depthFactor;
    return { species: s, weight };
  });

  const totalWeight = scored.reduce((sum, item) => sum + item.weight, 0);
  let choiceRand = rand() * totalWeight;

  for (const item of scored) {
    if (choiceRand < item.weight) {
      return item.species;
    }
    choiceRand -= item.weight;
  }
  return SPECIES[0];
}
