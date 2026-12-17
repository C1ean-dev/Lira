export type DigimonStage = 'In-Training' | 'Rookie' | 'Champion' | 'Ultimate' | 'Mega'
export type DigimonAttribute = 'Vaccine' | 'Data' | 'Virus' | 'Free' | 'Unknown'
export type DigimonRarity = 'common' | 'uncommon' | 'rare' | 'mega'
export type DigimonEmotion = 'light' | 'fury' | 'harmony' | 'shadow'
export type DigimonStatKey = 'hp' | 'atk' | 'def' | 'spa' | 'spd' | 'spe'

export interface EvolutionRoute {
  targetId: number
  minLevel: number
  label?: string
  requiresCatalyst?: string
  preferredCatalyst?: string
  requiresBondMin?: number
  requiresCareMistakesMin?: number
  requiresMaxCareMistakes?: number
  preferredEmotion?: DigimonEmotion
  preferredStat?: DigimonStatKey
  isDark?: boolean
}

export interface DigimonSpecies {
  id: number
  apiId: number
  name: string
  aliases: string[]
  stage: DigimonStage
  attribute: DigimonAttribute
  rarity: DigimonRarity
  spawnWeight: number
  evolvesTo?: { id: number; level: number }
  evolutions: EvolutionRoute[]
  imageSlug: string
  baseStats: readonly [number, number, number, number, number, number]
}

type CompactDigimon = readonly [
  id: number,
  apiId: number,
  name: string,
  aliases: readonly string[],
  stage: DigimonStage,
  attribute: DigimonAttribute,
  rarity: DigimonRarity,
  spawnWeight: number,
  evoId: number | null,
  evoLevel: number | null,
  imageSlug: string,
  baseStats: readonly [number, number, number, number, number, number],
]

const RAW_DIGIMON_SPECIES: readonly CompactDigimon[] = [
  // Linha Agumon
  [1, 36, 'Koromon', [], 'In-Training', 'Data', 'common', 34, 2, 5, 'Koromon', [35, 38, 30, 32, 30, 35]],
  [2, 1, 'Agumon', [], 'Rookie', 'Vaccine', 'uncommon', 22, 3, 16, 'Agumon', [55, 68, 52, 50, 48, 55]],
  [3, 34, 'Greymon', [], 'Champion', 'Vaccine', 'uncommon', 12, 4, 30, 'Greymon', [82, 95, 78, 70, 68, 72]],
  [4, 169, 'MetalGreymon', ['Metal Greymon'], 'Ultimate', 'Vaccine', 'rare', 5, 5, 45, 'Metal_Greymon', [102, 118, 95, 88, 82, 85]],
  [5, 202, 'WarGreymon', ['War Greymon'], 'Mega', 'Vaccine', 'mega', 2, null, null, 'War_Greymon', [120, 138, 110, 100, 96, 105]],

  // Linha Gabumon
  [6, 24, 'Tsunomon', ['Tunomon'], 'In-Training', 'Data', 'common', 34, 7, 5, 'Tunomon', [34, 36, 32, 30, 30, 38]],
  [7, 16, 'Gabumon', [], 'Rookie', 'Data', 'uncommon', 22, 8, 16, 'Gabumon', [54, 64, 54, 56, 52, 58]],
  [8, 33, 'Garurumon', [], 'Champion', 'Vaccine', 'uncommon', 12, 9, 30, 'Garurumon', [80, 90, 74, 76, 72, 86]],
  [9, 205, 'WereGarurumon', ['Were Garurumon'], 'Ultimate', 'Vaccine', 'rare', 5, 10, 45, 'Were_Garurumon', [96, 112, 88, 90, 86, 112]],
  [10, 168, 'MetalGarurumon', ['Metal Garurumon'], 'Mega', 'Data', 'mega', 2, null, null, 'Metal_Garurumon', [114, 126, 104, 120, 102, 124]],

  // Fusão lendária
  [11, 183, 'Omnimon', ['Omegamon'], 'Mega', 'Vaccine', 'mega', 1, null, null, 'Omegamon', [135, 145, 125, 135, 120, 130]],

  // Linha Patamon
  [12, 86, 'Tokomon', [], 'In-Training', 'Data', 'common', 34, 13, 5, 'Tokomon', [34, 34, 30, 36, 34, 36]],
  [13, 98, 'Patamon', [], 'Rookie', 'Data', 'uncommon', 22, 14, 16, 'Patamon', [56, 52, 50, 66, 62, 60]],
  [14, 3, 'Angemon', [], 'Champion', 'Vaccine', 'uncommon', 12, 15, 30, 'Angemon', [78, 84, 72, 94, 88, 82]],
  [15, 121, 'MagnaAngemon', ['HolyAngemon', 'Holy Angemon'], 'Ultimate', 'Vaccine', 'rare', 5, 16, 45, 'Holy_Angemon', [95, 102, 88, 116, 110, 98]],
  [16, 384, 'Seraphimon', [], 'Mega', 'Vaccine', 'mega', 2, null, null, 'Seraphimon', [118, 118, 108, 136, 128, 108]],

  // Linha Biyomon
  [17, 225, 'Yokomon', ['Pyocomon'], 'In-Training', 'Data', 'common', 34, 18, 5, 'Pyocomon', [33, 34, 30, 35, 32, 40]],
  [18, 101, 'Biyomon', ['Piyomon'], 'Rookie', 'Vaccine', 'uncommon', 20, 19, 16, 'Piyomon', [52, 58, 48, 60, 52, 68]],
  [19, 5, 'Birdramon', [], 'Champion', 'Data', 'uncommon', 12, 20, 30, 'Birdramon', [78, 86, 68, 88, 72, 94]],
  [20, 165, 'Garudamon', [], 'Ultimate', 'Vaccine', 'rare', 5, 21, 45, 'Garudamon', [96, 108, 84, 104, 88, 114]],
  [21, 248, 'Phoenixmon', ['Hououmon'], 'Mega', 'Vaccine', 'mega', 2, null, null, 'Hououmon', [116, 116, 98, 132, 114, 124]],

  // Linha Tentomon
  [22, 71, 'Motimon', ['Mochimon'], 'In-Training', 'Data', 'common', 34, 23, 5, 'Mochimon', [35, 34, 35, 36, 35, 32]],
  [23, 85, 'Tentomon', [], 'Rookie', 'Vaccine', 'uncommon', 20, 24, 16, 'Tentomon', [54, 54, 62, 64, 58, 54]],
  [24, 35, 'Kabuterimon', [], 'Champion', 'Vaccine', 'uncommon', 12, 25, 30, 'Kabuterimon', [82, 86, 92, 82, 76, 74]],
  [25, 134, 'MegaKabuterimon', ['AtlurKabuterimon', 'Atlur Kabuterimon'], 'Ultimate', 'Vaccine', 'rare', 5, 26, 45, 'Atlur_Kabuterimon_(Red)', [102, 106, 118, 100, 92, 78]],
  [26, 120, 'HerculesKabuterimon', ['HerakleKabuterimon', 'Herakle Kabuterimon'], 'Mega', 'Vaccine', 'mega', 2, null, null, 'Herakle_Kabuterimon', [118, 128, 132, 114, 106, 98]],

  // Linha Palmon
  [27, 84, 'Tanemon', [], 'In-Training', 'Data', 'common', 34, 28, 5, 'Tanemon', [36, 32, 34, 36, 34, 32]],
  [28, 81, 'Palmon', [], 'Rookie', 'Data', 'uncommon', 20, 29, 16, 'Palmon', [58, 54, 54, 62, 58, 52]],
  [29, 195, 'Togemon', [], 'Champion', 'Data', 'uncommon', 12, 30, 30, 'Togemon', [88, 90, 86, 72, 76, 66]],
  [30, 166, 'Lillymon', ['Lilimon'], 'Ultimate', 'Data', 'rare', 5, 31, 45, 'Lilimon', [92, 86, 82, 116, 108, 104]],
  [31, 228, 'Rosemon', [], 'Mega', 'Data', 'mega', 2, null, null, 'Rosemon', [110, 104, 96, 128, 118, 118]],

  // Linha Gomamon
  [32, 103, 'Bukamon', ['Pukamon'], 'In-Training', 'Data', 'common', 34, 33, 5, 'Pukamon', [36, 34, 34, 34, 34, 36]],
  [33, 117, 'Gomamon', [], 'Rookie', 'Vaccine', 'uncommon', 20, 34, 16, 'Gomamon', [60, 58, 56, 54, 56, 54]],
  [34, 124, 'Ikkakumon', [], 'Champion', 'Vaccine', 'uncommon', 12, 35, 30, 'Ikkakumon', [92, 92, 88, 70, 74, 64]],
  [35, 96, 'Zudomon', [], 'Ultimate', 'Vaccine', 'rare', 5, 36, 45, 'Zudomon', [112, 116, 108, 84, 88, 74]],
  [36, 351, 'Vikemon', [], 'Mega', 'Data', 'mega', 2, null, null, 'Vikemon', [126, 130, 122, 94, 100, 84]],

  // Linha Gatomon
  [37, 181, 'Nyaromon', [], 'In-Training', 'Free', 'common', 30, 38, 5, 'Nyaromon', [34, 34, 30, 36, 36, 38]],
  [38, 222, 'Salamon', ['Plotmon'], 'Rookie', 'Vaccine', 'uncommon', 18, 39, 14, 'Plotmon', [54, 52, 50, 62, 62, 60]],
  [39, 83, 'Gatomon', ['Tailmon'], 'Champion', 'Free', 'uncommon', 14, 40, 28, 'Tailmon', [76, 86, 74, 84, 82, 96]],
  [40, 38, 'Angewomon', [], 'Ultimate', 'Free', 'rare', 6, 41, 45, 'Angewomon', [98, 96, 88, 122, 118, 108]],
  [41, 445, 'Ophanimon', ['Ofanimon'], 'Mega', 'Vaccine', 'mega', 2, null, null, 'Ofanimon', [118, 114, 112, 134, 130, 110]],
  [42, 123, 'Magnadramon', ['Holydramon'], 'Mega', 'Free', 'mega', 2, null, null, 'Holydramon', [124, 116, 110, 132, 126, 106]],

  // Linha Veemon / 02
  [43, 289, 'DemiVeemon', ['Chibimon'], 'In-Training', 'Free', 'common', 28, 44, 5, 'Chibimon', [35, 38, 32, 32, 30, 38]],
  [44, 349, 'Veemon', ['V-mon', 'Vmon'], 'Rookie', 'Free', 'uncommon', 20, 45, 16, 'V-mon', [58, 68, 56, 52, 50, 66]],
  [45, 358, 'ExVeemon', ['XV-mon', 'XVmon'], 'Champion', 'Free', 'uncommon', 11, 46, 30, 'XV-mon', [84, 98, 80, 74, 72, 90]],
  [46, 331, 'Paildramon', [], 'Ultimate', 'Data', 'rare', 5, 47, 46, 'Paildramon', [104, 116, 94, 106, 92, 104]],
  [47, 403, 'Imperialdramon', ['Imperialdramon Dragon Mode'], 'Mega', 'Free', 'mega', 2, null, null, 'Imperialdramon(Dragon_Mode)', [126, 132, 112, 128, 110, 116]],
  [48, 305, 'Flamedramon', ['Fladramon'], 'Champion', 'Free', 'rare', 7, null, null, 'Fladramon', [82, 102, 76, 86, 72, 98]],
  [49, 312, 'Raidramon', ['Lighdramon'], 'Champion', 'Free', 'rare', 7, null, null, 'Lighdramon', [80, 94, 76, 88, 76, 116]],
  [50, 315, 'Magnamon', [], 'Mega', 'Free', 'mega', 2, null, null, 'Magnamon', [118, 124, 128, 118, 116, 112]],

  [51, 356, 'Wormmon', [], 'Rookie', 'Free', 'common', 26, 52, 16, 'Wormmon', [52, 52, 54, 54, 54, 52]],
  [52, 336, 'Stingmon', [], 'Champion', 'Free', 'uncommon', 11, 46, 32, 'Stingmon', [80, 96, 74, 76, 72, 102]],
  [53, 399, 'Hawkmon', [], 'Rookie', 'Data', 'common', 24, 54, 16, 'Hawkmon', [52, 58, 48, 54, 50, 68]],
  [54, 267, 'Aquilamon', [], 'Champion', 'Free', 'uncommon', 11, 55, 30, 'Aquilamon', [80, 90, 72, 82, 74, 98]],
  [55, 390, 'Silphymon', [], 'Ultimate', 'Data', 'rare', 5, 56, 45, 'Silphymon', [96, 104, 86, 108, 94, 114]],
  [56, 350, 'Valkyrimon', [], 'Mega', 'Data', 'mega', 2, null, null, 'Valkyrimon', [114, 122, 100, 120, 108, 126]],
  [57, 271, 'Armadillomon', ['Armadimon'], 'Rookie', 'Free', 'common', 24, 58, 16, 'Armadimon', [60, 54, 70, 44, 56, 40]],
  [58, 266, 'Ankylomon', [], 'Champion', 'Free', 'uncommon', 11, 59, 30, 'Ankylomon', [94, 88, 112, 60, 82, 50]],
  [59, 387, 'Shakkoumon', [], 'Ultimate', 'Data', 'rare', 5, null, null, 'Shakkoumon', [114, 88, 122, 110, 118, 66]],

  // Linha Tamers
  [60, 477, 'Guilmon', [], 'Rookie', 'Virus', 'uncommon', 18, 61, 16, 'Guilmon', [58, 72, 52, 58, 48, 58]],
  [61, 475, 'Growlmon', ['Growmon'], 'Champion', 'Virus', 'uncommon', 10, 62, 30, 'Growmon', [86, 102, 78, 78, 68, 72]],
  [62, 439, 'WarGrowlmon', ['MegaloGrowmon', 'Megalo Growmon'], 'Ultimate', 'Virus', 'rare', 5, 63, 45, 'Megalo_Growmon', [106, 122, 96, 98, 82, 84]],
  [63, 434, 'Gallantmon', ['Dukemon'], 'Mega', 'Virus', 'mega', 2, null, null, 'Dukemon', [124, 134, 114, 120, 106, 110]],
  [64, 341, 'Terriermon', [], 'Rookie', 'Data', 'uncommon', 20, 65, 16, 'Terriermon', [54, 56, 52, 60, 56, 66]],
  [65, 308, 'Gargomon', ['Galgomon'], 'Champion', 'Vaccine', 'uncommon', 11, 66, 30, 'Galgomon', [82, 92, 78, 86, 74, 82]],
  [66, 463, 'Rapidmon', ['Rapidmon Perfect'], 'Ultimate', 'Vaccine', 'rare', 5, 67, 45, 'Rapidmon_Perfect', [96, 104, 90, 112, 96, 118]],
  [67, 466, 'MegaGargomon', ['SaintGalgomon', 'Saint Galgomon'], 'Mega', 'Vaccine', 'mega', 2, null, null, 'Saint_Galgomon', [128, 122, 122, 124, 112, 76]],
  [68, 465, 'Renamon', [], 'Rookie', 'Data', 'uncommon', 18, 69, 16, 'Renamon', [52, 60, 50, 66, 60, 74]],
  [69, 490, 'Kyubimon', [], 'Champion', 'Data', 'uncommon', 10, 70, 30, 'Kyubimon', [78, 82, 72, 96, 86, 102]],
  [70, 448, 'Taomon', [], 'Ultimate', 'Data', 'rare', 5, 71, 45, 'Taomon', [94, 88, 86, 120, 114, 106]],
  [71, 467, 'Sakuyamon', [], 'Mega', 'Data', 'mega', 2, null, null, 'Sakuyamon', [112, 104, 98, 134, 126, 118]],
  [72, 482, 'Impmon', [], 'Rookie', 'Virus', 'uncommon', 18, 73, 42, 'Impmon', [50, 58, 46, 66, 54, 70]],
  [73, 421, 'Beelzemon', ['Beelzebumon'], 'Mega', 'Virus', 'mega', 2, null, null, 'Beelzebumon', [116, 136, 96, 126, 100, 124]],
  [74, 313, 'Lopmon', [], 'Rookie', 'Data', 'uncommon', 18, 75, 16, 'Lopmon', [56, 54, 54, 58, 60, 60]],
  [75, 353, 'Wendigomon', ['Wendimon'], 'Champion', 'Virus', 'uncommon', 9, 76, 30, 'Wendimon', [92, 96, 86, 76, 74, 68]],
  [76, 265, 'Antylamon', ['Andiramon'], 'Ultimate', 'Data', 'rare', 5, 77, 45, 'Andiramon', [102, 114, 90, 96, 96, 110]],
  [77, 288, 'Cherubimon', ['Cherubimon Virtue'], 'Mega', 'Vaccine', 'mega', 2, null, null, 'Cherubimon_(Virtue)', [124, 116, 108, 132, 126, 98]],

  // Clássicos & Selvagens da Ilha Arquivo
  [78, 15, 'Elecmon', [], 'Rookie', 'Data', 'common', 28, 79, 16, 'Elecmon', [54, 60, 50, 62, 54, 64]],
  [79, 60, 'Leomon', [], 'Champion', 'Vaccine', 'uncommon', 13, 80, 42, 'Leomon', [88, 104, 82, 68, 72, 86]],
  [80, 107, 'SaberLeomon', ['Saber Leomon'], 'Mega', 'Data', 'mega', 3, null, null, 'Saber_Leomon', [110, 132, 96, 86, 88, 118]],
  [81, 4, 'Betamon', [], 'Rookie', 'Virus', 'common', 30, 82, 16, 'Betamon', [54, 56, 54, 60, 54, 52]],
  [82, 31, 'Seadramon', [], 'Champion', 'Data', 'uncommon', 14, 83, 30, 'Seadramon', [82, 84, 78, 86, 80, 78]],
  [83, 65, 'MegaSeadramon', ['Mega Seadramon'], 'Ultimate', 'Data', 'rare', 6, 84, 45, 'Mega_Seadramon', [100, 98, 92, 112, 98, 94]],
  [84, 68, 'MetalSeadramon', ['Metal Seadramon'], 'Mega', 'Data', 'mega', 2, null, null, 'Metal_Seadramon', [118, 114, 116, 128, 112, 104]],

  // Trevas & Vilões
  [85, 216, 'DemiDevimon', ['PicoDevimon', 'Pico Devimon'], 'Rookie', 'Virus', 'common', 26, 86, 16, 'Pico_Devimon', [48, 56, 46, 62, 52, 68]],
  [86, 14, 'Devimon', [], 'Champion', 'Virus', 'uncommon', 13, 87, 30, 'Devimon', [82, 96, 74, 90, 78, 86]],
  [87, 199, 'Myotismon', ['Vamdemon'], 'Ultimate', 'Virus', 'rare', 5, 88, 46, 'Vamdemon', [104, 106, 92, 122, 108, 98]],
  [88, 200, 'VenomMyotismon', ['VenomVamdemon', 'Venom Vamdemon'], 'Mega', 'Virus', 'mega', 2, null, null, 'Venom_Vamdemon', [132, 136, 116, 126, 110, 88]],
  [89, 218, 'Piedmon', ['Piemon'], 'Mega', 'Virus', 'mega', 2, null, null, 'Piemon', [114, 122, 98, 134, 112, 118]],
  [90, 54, 'Etemon', [], 'Ultimate', 'Virus', 'rare', 7, 91, 45, 'Etemon', [98, 100, 94, 96, 88, 86]],
  [91, 67, 'MetalEtemon', ['Metal Etemon'], 'Mega', 'Virus', 'mega', 3, null, null, 'Metal_Etemon', [118, 118, 126, 104, 102, 92]],
  [92, 176, 'Machinedramon', ['Mugendramon'], 'Mega', 'Virus', 'mega', 2, null, null, 'Mugendramon', [128, 132, 134, 124, 106, 82]],
  [93, 219, 'Puppetmon', ['Pinochimon'], 'Mega', 'Virus', 'mega', 2, null, null, 'Pinochimon', [106, 116, 100, 126, 108, 108]],
  [94, 132, 'Apocalymon', [], 'Mega', 'Unknown', 'mega', 1, null, null, 'Apocalymon', [138, 128, 126, 142, 134, 96]],
  [95, 156, 'Diaboromon', ['Diablomon'], 'Mega', 'Unknown', 'mega', 1, null, null, 'Diablomon', [116, 134, 98, 132, 104, 134]],
  [96, 32, 'SkullGreymon', ['Skull Greymon'], 'Ultimate', 'Virus', 'rare', 5, null, null, 'Skull_Greymon', [108, 128, 96, 92, 76, 84]],

  // Mais espécies clássicas
  [97, 78, 'Ogremon', ['Orgemon'], 'Champion', 'Virus', 'uncommon', 16, null, null, 'Orgemon', [88, 100, 82, 58, 66, 72]],
  [98, 127, 'Kuwagamon', [], 'Champion', 'Virus', 'uncommon', 16, null, null, 'Kuwagamon', [78, 98, 72, 66, 64, 88]],
  [99, 2, 'Airdramon', [], 'Champion', 'Vaccine', 'uncommon', 15, null, null, 'Airdramon', [78, 86, 70, 88, 76, 94]],
  [100, 21, 'Monzaemon', [], 'Ultimate', 'Vaccine', 'rare', 6, null, null, 'Monzaemon', [110, 96, 98, 102, 104, 72]],
  [101, 22, 'Numemon', [], 'Champion', 'Virus', 'common', 26, 100, 32, 'Numemon', [68, 58, 62, 54, 58, 56]],
  [102, 108, 'Sukamon', ['Scumon'], 'Champion', 'Virus', 'common', 24, null, null, 'Sukamon', [70, 62, 64, 56, 60, 58]],
  [103, 37, 'Andromon', [], 'Ultimate', 'Vaccine', 'rare', 6, null, null, 'Andromon', [102, 110, 114, 98, 94, 82]],
  [104, 18, 'Meramon', [], 'Champion', 'Data', 'uncommon', 16, null, null, 'Meramon', [80, 94, 72, 92, 70, 82]],
  [105, 206, 'Wizardmon', ['Wizarmon'], 'Champion', 'Data', 'uncommon', 14, null, null, 'Wizarmon', [74, 68, 68, 104, 96, 86]],
  [106, 119, 'Gotsumon', ['Gottsumon'], 'Rookie', 'Data', 'common', 28, null, null, 'Gottsumon', [62, 60, 74, 46, 54, 40]],
  [107, 111, 'Gazimon', [], 'Rookie', 'Virus', 'common', 28, null, null, 'Gazimon', [54, 62, 50, 52, 48, 66]],
  [108, 143, 'Candlemon', ['Candmon'], 'Rookie', 'Data', 'common', 28, null, null, 'Candmon', [52, 50, 50, 66, 58, 52]],
  [109, 41, 'Bakemon', [], 'Champion', 'Virus', 'common', 22, 110, 30, 'Bakemon', [74, 72, 66, 88, 80, 78]],
  [110, 160, 'Phantomon', ['Fantomon'], 'Ultimate', 'Virus', 'rare', 6, null, null, 'Fantomon', [92, 98, 80, 116, 102, 98]],
  [111, 25, 'Tyrannomon', ['Tyranomon'], 'Champion', 'Data', 'uncommon', 15, null, null, 'Tyranomon', [86, 94, 80, 68, 68, 74]],
  [112, 48, 'DarkTyrannomon', ['Dark Tyranomon'], 'Champion', 'Virus', 'uncommon', 13, null, null, 'Dark_Tyranomon', [88, 98, 82, 70, 66, 72]],
  [113, 92, 'Unimon', [], 'Champion', 'Vaccine', 'uncommon', 15, null, null, 'Unimon', [78, 84, 72, 84, 78, 98]],
  [114, 43, 'Centarumon', ['Centalmon'], 'Champion', 'Data', 'uncommon', 14, null, null, 'Centalmon', [82, 86, 78, 80, 76, 94]],
  [115, 29, 'Frigimon', ['Yukidarumon'], 'Champion', 'Vaccine', 'uncommon', 15, null, null, 'Yukidarumon', [94, 86, 90, 74, 82, 58]],
  [116, 28, 'Whamon', [], 'Champion', 'Vaccine', 'uncommon', 12, null, null, 'Whamon', [118, 86, 92, 88, 90, 56]],
  [117, 110, 'Shellmon', [], 'Champion', 'Data', 'uncommon', 15, null, null, 'Shellmon', [96, 82, 104, 78, 84, 48]],
  [118, 52, 'Drimogemon', [], 'Champion', 'Data', 'uncommon', 15, null, null, 'Drimogemon', [84, 92, 88, 56, 64, 74]],
  [119, 72, 'Mojyamon', [], 'Champion', 'Vaccine', 'uncommon', 15, null, null, 'Mojyamon', [88, 84, 82, 68, 72, 64]],
  [120, 27, 'Vegiemon', ['Vegimon'], 'Champion', 'Virus', 'common', 20, null, null, 'Vegimon', [76, 74, 72, 76, 74, 66]],

  // Royal Knights & modernos
  [121, 657, 'Dorumon', ['DORUmon'], 'Rookie', 'Data', 'uncommon', 16, 122, 42, 'DORUmon', [60, 68, 58, 60, 56, 64]],
  [122, 636, 'Alphamon', [], 'Mega', 'Vaccine', 'mega', 1, null, null, 'Alphamon', [130, 140, 124, 134, 120, 120]],
  [123, 1156, 'Hackmon', [], 'Rookie', 'Data', 'uncommon', 16, 124, 42, 'Hackmon', [56, 68, 54, 60, 54, 68]],
  [124, 1187, 'Jesmon', ['JESmon'], 'Mega', 'Data', 'mega', 1, null, null, 'JESmon', [122, 138, 112, 124, 108, 128]],
  [125, 1372, 'Gammamon', [], 'Rookie', 'Virus', 'uncommon', 18, null, null, 'Gammamon', [58, 70, 54, 62, 52, 66]],

  // Espécies ramificadas (teia Patamon, Agumon, Gabumon, Veemon e linhas sombrias/sagradas)
  [126, 363, 'Pegasusmon', ['Pegasmon'], 'Champion', 'Free', 'uncommon', 10, null, null, 'Pegasmon', [78, 82, 72, 88, 84, 102]],
  [127, 368, 'Prairiemon', [], 'Champion', 'Vaccine', 'uncommon', 10, null, null, 'Prairiemon', [82, 92, 76, 74, 74, 88]],
  [128, 470, 'Seasarmon', ['Siesamon'], 'Champion', 'Vaccine', 'uncommon', 10, null, null, 'Siesamon', [86, 88, 90, 82, 82, 74]],
  [129, 918, 'Baalmon', [], 'Ultimate', 'Free', 'rare', 5, null, null, 'Baalmon', [96, 108, 86, 114, 96, 104]],
  [130, 429, 'Cerberumon', [], 'Ultimate', 'Vaccine', 'rare', 5, null, null, 'Cerberumon', [98, 116, 86, 100, 86, 106]],
  [131, 428, 'Caturamon', [], 'Ultimate', 'Data', 'rare', 5, null, null, 'Caturamon', [104, 102, 108, 94, 100, 86]],
  [132, 507, 'Bastemon', [], 'Ultimate', 'Virus', 'rare', 5, null, null, 'Bastemon', [94, 98, 82, 112, 98, 110]],
  [133, 633, 'Kyukimon', [], 'Ultimate', 'Virus', 'rare', 5, null, null, 'Kyukimon', [96, 112, 84, 98, 90, 114]],
  [134, 618, 'HippoGryphonmon', ['Hippogriffomon', 'Hippo Gryphonmon'], 'Ultimate', 'Data', 'rare', 5, null, null, 'Hippogriffomon', [100, 114, 90, 100, 92, 108]],
  [135, 781, 'Chirinmon', ['Tyilinmon'], 'Ultimate', 'Vaccine', 'rare', 5, null, null, 'Tyilinmon', [98, 96, 88, 116, 108, 112]],
  [136, 415, 'Anubismon', ['Anubimon'], 'Mega', 'Vaccine', 'mega', 2, null, null, 'Anubimon', [118, 120, 106, 130, 122, 114]],
  [137, 1202, 'CresGarurumon', ['Cres Garurumon'], 'Mega', 'Data', 'mega', 2, null, null, 'Cres_Garurumon', [118, 134, 112, 112, 104, 120]],
  [138, 489, 'Kuzuhamon', [], 'Mega', 'Data', 'mega', 2, null, null, 'Kuzuhamon', [112, 106, 98, 134, 126, 116]],
  [139, 892, 'Leopardmon', ['Duftmon'], 'Mega', 'Data', 'mega', 2, null, null, 'Duftmon', [114, 128, 104, 118, 110, 132]],
  [140, 1330, 'Mitamamon', [], 'Mega', 'Vaccine', 'mega', 2, null, null, 'Mitamamon', [118, 116, 104, 132, 124, 118]],
  [141, 784, 'Valdurmon', [], 'Mega', 'Vaccine', 'mega', 2, null, null, 'Valdurmon', [120, 112, 108, 134, 128, 116]],
  [142, 128, 'LadyDevimon', ['Lady Devimon'], 'Ultimate', 'Virus', 'rare', 5, null, null, 'Lady_Devimon', [96, 104, 84, 118, 104, 108]],
  [143, 277, 'BlackWarGreymon', ['Black War Greymon'], 'Mega', 'Virus', 'mega', 2, null, null, 'Black_War_Greymon', [120, 140, 112, 100, 96, 104]],
  [144, 93, 'Veedramon', ['V-dramon', 'Vdramon'], 'Champion', 'Vaccine', 'uncommon', 10, null, null, 'V-dramon', [86, 96, 82, 76, 74, 86]],
  [145, 129, 'AeroVeedramon', ['Aero V-dramon', 'AeroVdramon'], 'Ultimate', 'Vaccine', 'rare', 5, null, null, 'Aero_V-dramon', [102, 116, 92, 96, 90, 114]],
  [146, 588, 'UlforceVeedramon', ['Ulforce V-dramon', 'UlforceVdramon'], 'Mega', 'Vaccine', 'mega', 2, null, null, 'Ulforce_V-dramon', [118, 132, 104, 112, 104, 140]],
  [147, 441, 'Megidramon', [], 'Mega', 'Virus', 'mega', 2, null, null, 'Megidramon', [126, 142, 110, 128, 102, 108]],
  [148, 552, 'Lilithmon', [], 'Mega', 'Virus', 'mega', 2, null, null, 'Lilithmon', [112, 104, 96, 140, 128, 118]],

  // Linha Diaboromon (Adventure 02: O Contra-Ataque de Diaboromon)
  [149, 410, 'Keramon', [], 'Rookie', 'Virus', 'uncommon', 20, 150, 16, 'Keramon', [52, 58, 50, 62, 54, 64]],
  [150, 292, 'Chrysalimon', [], 'Champion', 'Virus', 'uncommon', 12, 151, 30, 'Chrysalimon', [80, 88, 78, 84, 76, 82]],
  [151, 406, 'Infermon', [], 'Ultimate', 'Virus', 'rare', 5, 95, 45, 'Infermon', [98, 104, 92, 108, 96, 100]],

  // Linha de gelo da Renamon (Digimon Alysion): atributo Virus oficial,
  // rota por Harmonia; stats espelham Kyubimon/Taomon/Sakuyamon com
  // menos ATK e mais DEF/SPD/SPE. apiId 0 = ainda sem entrada na digi-api.
  [152, 0, 'Tenkomon', ['Tenkamon'], 'Champion', 'Virus', 'uncommon', 10, 153, 30, 'Tenkomon', [78, 74, 76, 96, 94, 110]],
  [153, 0, 'Sekkamon', [], 'Ultimate', 'Virus', 'rare', 5, 154, 45, 'Sekkamon', [94, 80, 90, 120, 122, 114]],
  [154, 0, 'Yukinamon', [], 'Mega', 'Virus', 'mega', 2, null, null, 'Yukinamon', [112, 96, 102, 134, 134, 126]],
]

/**
 * Rota dark universal de punição (Digimon World 1): qualquer Rookie com 4 ou mais
 * erros de cuidado (ou com o Chip Sombrio equipado) pode virar Sukamon em vez da
 * evolução normal. Vai sempre por último nas listas para as rotas próprias da
 * espécie vencerem empates de pontuação.
 */
const SUKAMON_ROUTE: EvolutionRoute = {
  targetId: 102,
  minLevel: 16,
  preferredEmotion: 'shadow',
  requiresCareMistakesMin: 4,
  isDark: true,
}

const BRANCHING_EVOLUTIONS: Record<number, EvolutionRoute[]> = {
  // Teia completa do Patamon (como no diagrama clássico + Dark Devimon)
  13: [
    { targetId: 14, minLevel: 16, preferredEmotion: 'light', preferredStat: 'spa' },
    { targetId: 126, minLevel: 16, preferredEmotion: 'light', preferredStat: 'spe', preferredCatalyst: 'digi_egg_hope' },
    { targetId: 127, minLevel: 16, preferredEmotion: 'harmony', preferredStat: 'atk' },
    { targetId: 128, minLevel: 16, preferredEmotion: 'fury', preferredStat: 'def' },
    { targetId: 86, minLevel: 16, preferredEmotion: 'shadow', requiresCareMistakesMin: 2, isDark: true },
    { targetId: 113, minLevel: 16, preferredEmotion: 'light', preferredStat: 'def' },
    SUKAMON_ROUTE,
  ],
  14: [
    { targetId: 15, minLevel: 30, preferredEmotion: 'light', requiresMaxCareMistakes: 2 },
    { targetId: 129, minLevel: 30, preferredEmotion: 'shadow', requiresCareMistakesMin: 1, isDark: true },
  ],
  126: [
    { targetId: 134, minLevel: 30, preferredEmotion: 'fury', preferredStat: 'atk' },
    { targetId: 135, minLevel: 30, preferredEmotion: 'light', preferredStat: 'spe' },
  ],
  128: [
    { targetId: 131, minLevel: 30, preferredEmotion: 'harmony', preferredStat: 'def' },
    { targetId: 130, minLevel: 30, preferredEmotion: 'shadow', preferredStat: 'atk', requiresCareMistakesMin: 1, isDark: true },
  ],
  127: [
    { targetId: 133, minLevel: 30, preferredEmotion: 'fury', preferredStat: 'spe' },
    { targetId: 132, minLevel: 30, preferredEmotion: 'shadow', preferredStat: 'spa' },
  ],
  15: [
    { targetId: 16, minLevel: 45, preferredEmotion: 'light', requiresBondMin: 30 },
    { targetId: 56, minLevel: 45, preferredEmotion: 'fury', preferredStat: 'spe' },
  ],
  129: [
    { targetId: 16, minLevel: 45, preferredEmotion: 'light', requiresBondMin: 40 },
    { targetId: 136, minLevel: 45, preferredEmotion: 'shadow' },
    { targetId: 73, minLevel: 45, preferredEmotion: 'fury', requiresCareMistakesMin: 2, isDark: true },
  ],
  134: [
    { targetId: 56, minLevel: 45, preferredEmotion: 'fury' },
    { targetId: 141, minLevel: 45, preferredEmotion: 'light' },
  ],
  135: [
    { targetId: 141, minLevel: 45, preferredEmotion: 'light' },
    { targetId: 140, minLevel: 45, preferredEmotion: 'harmony' },
  ],
  130: [
    { targetId: 136, minLevel: 45, preferredEmotion: 'shadow' },
    { targetId: 137, minLevel: 45, preferredEmotion: 'fury' },
  ],
  131: [
    { targetId: 137, minLevel: 45, preferredEmotion: 'fury' },
    { targetId: 138, minLevel: 45, preferredEmotion: 'harmony' },
  ],
  132: [
    { targetId: 138, minLevel: 45, preferredEmotion: 'harmony' },
    { targetId: 139, minLevel: 45, preferredEmotion: 'fury' },
    { targetId: 148, minLevel: 45, preferredEmotion: 'shadow', requiresCareMistakesMin: 2, isDark: true },
  ],
  133: [
    { targetId: 139, minLevel: 45, preferredEmotion: 'fury' },
    { targetId: 140, minLevel: 45, preferredEmotion: 'harmony' },
  ],

  // Teia Agumon
  2: [
    { targetId: 3, minLevel: 16, preferredEmotion: 'fury', preferredStat: 'atk' },
    { targetId: 111, minLevel: 16, preferredEmotion: 'harmony', preferredStat: 'hp' },
    { targetId: 104, minLevel: 16, preferredEmotion: 'light', preferredStat: 'spa' },
    { targetId: 112, minLevel: 16, preferredEmotion: 'shadow', requiresCareMistakesMin: 2, isDark: true },
    { targetId: 101, minLevel: 16, preferredEmotion: 'shadow', requiresCareMistakesMin: 4, isDark: true },
    SUKAMON_ROUTE,
  ],
  3: [
    { targetId: 4, minLevel: 30, preferredEmotion: 'fury', preferredStat: 'atk' },
    { targetId: 96, minLevel: 30, preferredEmotion: 'shadow', requiresCareMistakesMin: 2, isDark: true },
    { targetId: 103, minLevel: 30, preferredEmotion: 'harmony', requiresCatalyst: 'metal_chip' },
  ],
  111: [
    { targetId: 4, minLevel: 30, preferredEmotion: 'fury' },
    { targetId: 96, minLevel: 30, preferredEmotion: 'shadow', requiresCareMistakesMin: 2, isDark: true },
  ],
  112: [
    { targetId: 96, minLevel: 30, preferredEmotion: 'shadow', isDark: true },
    { targetId: 4, minLevel: 30, preferredEmotion: 'fury' },
  ],
  4: [
    { targetId: 5, minLevel: 45, preferredEmotion: 'fury', requiresBondMin: 25 },
    { targetId: 143, minLevel: 45, preferredEmotion: 'shadow', requiresCareMistakesMin: 1, isDark: true },
    { targetId: 92, minLevel: 45, preferredEmotion: 'shadow', requiresCatalyst: 'metal_chip' },
  ],
  96: [
    { targetId: 143, minLevel: 45, preferredEmotion: 'shadow' },
    { targetId: 92, minLevel: 45, preferredEmotion: 'fury' },
  ],
  5: [
    { targetId: 11, minLevel: 55, preferredEmotion: 'light', requiresCatalyst: 'omega_crest', requiresBondMin: 50 },
  ],

  // Teia Gabumon
  7: [
    { targetId: 8, minLevel: 16, preferredEmotion: 'harmony', preferredStat: 'spe' },
    { targetId: 114, minLevel: 16, preferredEmotion: 'light', preferredStat: 'def' },
    { targetId: 118, minLevel: 16, preferredEmotion: 'fury', preferredStat: 'atk' },
    { targetId: 97, minLevel: 16, preferredEmotion: 'shadow', requiresCareMistakesMin: 2, isDark: true },
    SUKAMON_ROUTE,
  ],
  8: [
    { targetId: 9, minLevel: 30, preferredEmotion: 'fury', preferredStat: 'spe' },
    { targetId: 130, minLevel: 30, preferredEmotion: 'shadow', requiresCareMistakesMin: 2, isDark: true },
  ],
  9: [
    { targetId: 10, minLevel: 45, preferredEmotion: 'harmony', preferredStat: 'spa' },
    { targetId: 137, minLevel: 45, preferredEmotion: 'fury', preferredStat: 'atk' },
  ],
  10: [
    { targetId: 11, minLevel: 55, preferredEmotion: 'light', requiresCatalyst: 'omega_crest', requiresBondMin: 50 },
  ],

  // Teia Veemon
  44: [
    { targetId: 45, minLevel: 16, preferredEmotion: 'fury', preferredStat: 'atk' },
    { targetId: 144, minLevel: 16, preferredEmotion: 'light', preferredStat: 'hp' },
    { targetId: 48, minLevel: 16, preferredEmotion: 'fury', requiresCatalyst: 'digi_egg_courage' },
    { targetId: 49, minLevel: 16, preferredEmotion: 'harmony', requiresCatalyst: 'digi_egg_friendship' },
    { targetId: 86, minLevel: 16, preferredEmotion: 'shadow', requiresCareMistakesMin: 3, isDark: true },
    SUKAMON_ROUTE,
  ],
  45: [
    { targetId: 46, minLevel: 30, preferredEmotion: 'fury' },
    { targetId: 145, minLevel: 30, preferredEmotion: 'light', preferredStat: 'spe' },
  ],
  144: [
    { targetId: 145, minLevel: 30, preferredEmotion: 'light' },
    { targetId: 46, minLevel: 30, preferredEmotion: 'fury' },
  ],
  48: [
    { targetId: 145, minLevel: 32, preferredEmotion: 'fury' },
    { targetId: 50, minLevel: 32, preferredEmotion: 'light', requiresCatalyst: 'digi_egg_miracles' },
  ],
  49: [
    { targetId: 46, minLevel: 32, preferredEmotion: 'harmony' },
    { targetId: 50, minLevel: 32, preferredEmotion: 'light', requiresCatalyst: 'digi_egg_miracles' },
  ],
  46: [
    { targetId: 47, minLevel: 46, preferredEmotion: 'fury' },
    { targetId: 50, minLevel: 46, preferredEmotion: 'light', requiresCatalyst: 'digi_egg_miracles' },
  ],
  145: [
    { targetId: 146, minLevel: 46, preferredEmotion: 'light', preferredStat: 'spe' },
    { targetId: 47, minLevel: 46, preferredEmotion: 'fury' },
  ],

  // Teias Gatomon, Guilmon, Renamon, Devimon
  39: [
    { targetId: 40, minLevel: 28, preferredEmotion: 'light' },
    { targetId: 132, minLevel: 28, preferredEmotion: 'harmony' },
    { targetId: 142, minLevel: 28, preferredEmotion: 'shadow', requiresCareMistakesMin: 2, isDark: true },
  ],
  40: [
    { targetId: 41, minLevel: 45, preferredEmotion: 'light', requiresBondMin: 30 },
    { targetId: 42, minLevel: 45, preferredEmotion: 'harmony' },
    { targetId: 56, minLevel: 45, preferredEmotion: 'fury' },
  ],
  142: [
    { targetId: 148, minLevel: 45, preferredEmotion: 'shadow', isDark: true },
    { targetId: 136, minLevel: 45, preferredEmotion: 'harmony' },
  ],
  62: [
    { targetId: 63, minLevel: 45, preferredEmotion: 'light', requiresMaxCareMistakes: 2 },
    { targetId: 147, minLevel: 45, preferredEmotion: 'shadow', requiresCareMistakesMin: 2, isDark: true },
  ],
  70: [
    { targetId: 71, minLevel: 45, preferredEmotion: 'light' },
    { targetId: 138, minLevel: 45, preferredEmotion: 'shadow' },
  ],
  86: [
    { targetId: 87, minLevel: 30, preferredEmotion: 'shadow' },
    { targetId: 142, minLevel: 30, preferredEmotion: 'harmony' },
    { targetId: 129, minLevel: 30, preferredEmotion: 'light' },
  ],

  // Rotas que desbloqueiam as espécies antes inalcançáveis (ver relatório de evoluções)
  // Biyomon: Birdramon continua o padrão (Luz/SPA); Airdramon é o ramo veloz (Luz/SPE)
  18: [
    { targetId: 19, minLevel: 16, preferredEmotion: 'light', preferredStat: 'spa' },
    { targetId: 99, minLevel: 16, preferredEmotion: 'light', preferredStat: 'spe' },
    SUKAMON_ROUTE,
  ],
  // Tentomon: Kabuterimon continua o padrão (Harmonia/DEF); Kuwagamon é o ramo agressivo (Fúria/ATK)
  23: [
    { targetId: 24, minLevel: 16, preferredEmotion: 'harmony', preferredStat: 'def' },
    { targetId: 98, minLevel: 16, preferredEmotion: 'fury', preferredStat: 'atk' },
    SUKAMON_ROUTE,
  ],
  // Palmon: Togemon continua o padrão (Harmonia/HP); Vegiemon é o ramo agressivo (Fúria/ATK)
  28: [
    { targetId: 29, minLevel: 16, preferredEmotion: 'harmony', preferredStat: 'hp' },
    { targetId: 120, minLevel: 16, preferredEmotion: 'fury', preferredStat: 'atk' },
    SUKAMON_ROUTE,
  ],
  // Lillymon: Rosemon continua o padrão (Luz/SPA); Puppetmon é o ramo sombrio (Sombra/DEF)
  30: [
    { targetId: 31, minLevel: 45, preferredEmotion: 'light', preferredStat: 'spa' },
    { targetId: 93, minLevel: 45, preferredEmotion: 'shadow', preferredStat: 'def' },
  ],
  // Gomamon vira a teia aquática: Ikkakumon (Fúria/ATK), Frigimon (Luz/DEF),
  // Whamon (Harmonia/HP) e Mojyamon (Luz/HP)
  33: [
    { targetId: 34, minLevel: 16, preferredEmotion: 'fury', preferredStat: 'atk' },
    { targetId: 115, minLevel: 16, preferredEmotion: 'light', preferredStat: 'def' },
    { targetId: 116, minLevel: 16, preferredEmotion: 'harmony', preferredStat: 'hp' },
    { targetId: 119, minLevel: 16, preferredEmotion: 'light', preferredStat: 'hp' },
    SUKAMON_ROUTE,
  ],
  // Salamon: Gatomon continua o padrão (Nv. 14, sem condição)
  38: [
    { targetId: 39, minLevel: 14 },
    SUKAMON_ROUTE,
  ],
  // Wormmon, Hawkmon, Armadillomon, Guilmon, Terriermon, Renamon, Lopmon, Elecmon:
  // rota linear original preservada como primeira entrada + Sukamon
  51: [
    { targetId: 52, minLevel: 16 },
    SUKAMON_ROUTE,
  ],
  53: [
    { targetId: 54, minLevel: 16 },
    SUKAMON_ROUTE,
  ],
  57: [
    { targetId: 58, minLevel: 16 },
    SUKAMON_ROUTE,
  ],
  60: [
    { targetId: 61, minLevel: 16 },
    SUKAMON_ROUTE,
  ],
  64: [
    { targetId: 65, minLevel: 16 },
    SUKAMON_ROUTE,
  ],
  // Renamon: Kyubimon é o ramo clássico (Luz/SPA); Tenkomon abre a
  // linha de gelo do Alysion (Harmonia/SPE) -> Sekkamon -> Yukinamon
  68: [
    { targetId: 69, minLevel: 16, preferredEmotion: 'light', preferredStat: 'spa' },
    { targetId: 152, minLevel: 16, preferredEmotion: 'harmony', preferredStat: 'spe' },
    SUKAMON_ROUTE,
  ],
  72: [
    { targetId: 73, minLevel: 42 },
    SUKAMON_ROUTE,
  ],
  74: [
    { targetId: 75, minLevel: 16 },
    SUKAMON_ROUTE,
  ],
  78: [
    { targetId: 79, minLevel: 16 },
    SUKAMON_ROUTE,
  ],
  // Betamon: Seadramon continua o padrão (Harmonia/SPA); Shellmon é o ramo defensivo (Fúria/DEF)
  81: [
    { targetId: 82, minLevel: 16, preferredEmotion: 'harmony', preferredStat: 'spa' },
    { targetId: 117, minLevel: 16, preferredEmotion: 'fury', preferredStat: 'def' },
    SUKAMON_ROUTE,
  ],
  // DemiDevimon: Devimon (Sombra/ATK), Wizardmon (Sombra/SPA) e Bakemon (dark, 2+ erros)
  85: [
    { targetId: 86, minLevel: 16, preferredEmotion: 'shadow', preferredStat: 'atk' },
    { targetId: 105, minLevel: 16, preferredEmotion: 'shadow', preferredStat: 'spa' },
    { targetId: 109, minLevel: 16, preferredEmotion: 'shadow', requiresCareMistakesMin: 2, isDark: true },
    SUKAMON_ROUTE,
  ],
  // Piedmon -> Apocalymon (Mega dark, Nv. 55, mesmo patamar do Omnimon)
  89: [
    { targetId: 94, minLevel: 55, preferredEmotion: 'shadow', requiresCareMistakesMin: 2, isDark: true },
  ],
  // Sukamon -> Etemon (a cadeia do Etemon; MetalEtemon já existia em Etemon)
  102: [
    { targetId: 90, minLevel: 30, preferredEmotion: 'fury' },
  ],
  // Gotsumon, Gazimon e Gammamon não tinham nenhuma evolução: Sukamon dá a eles uma saída
  106: [SUKAMON_ROUTE],
  107: [SUKAMON_ROUTE],
  // Candlemon: Wizardmon é a primeira evolução do Rookie (Sombra/SPA)
  108: [
    { targetId: 105, minLevel: 16, preferredEmotion: 'shadow', preferredStat: 'spa' },
    SUKAMON_ROUTE,
  ],
  // Phantomon -> Piedmon (a cadeia do Piedmon; Bakemon -> Phantomon já existia)
  110: [
    { targetId: 89, minLevel: 45, preferredEmotion: 'shadow', preferredStat: 'spa' },
  ],
  // Dorumon e Hackmon: rota linear original (Nv. 42) preservada + Sukamon
  121: [
    { targetId: 122, minLevel: 42 },
    SUKAMON_ROUTE,
  ],
  123: [
    { targetId: 124, minLevel: 42 },
    SUKAMON_ROUTE,
  ],
  125: [SUKAMON_ROUTE],
  // Keramon: Chrysalimon continua o padrão (Nv. 16, sem condição)
  149: [
    { targetId: 150, minLevel: 16 },
    SUKAMON_ROUTE,
  ],
}

export const DIGIMON_SPECIES: DigimonSpecies[] = RAW_DIGIMON_SPECIES.map(
  ([id, apiId, name, aliases, stage, attribute, rarity, spawnWeight, evoId, evoLevel, imageSlug, baseStats]) => {
    const fallbackRoutes: EvolutionRoute[] = evoId && evoLevel ? [{ targetId: evoId, minLevel: evoLevel }] : []
    const evolutions = BRANCHING_EVOLUTIONS[id] ?? fallbackRoutes
    const firstRoute = evolutions[0]
    return {
      id,
      apiId,
      name,
      aliases: [...aliases],
      stage,
      attribute,
      rarity,
      spawnWeight,
      ...(firstRoute ? { evolvesTo: { id: firstRoute.targetId, level: firstRoute.minLevel } } : {}),
      evolutions,
      imageSlug,
      baseStats,
    }
  }
)

const SPECIES_BY_ID = new Map<number, DigimonSpecies>(DIGIMON_SPECIES.map((s) => [s.id, s]))

const PRIOR_SPECIES_MAP = new Map<number, number[]>()
for (const species of DIGIMON_SPECIES) {
  for (const route of species.evolutions) {
    const existing = PRIOR_SPECIES_MAP.get(route.targetId) ?? []
    if (!existing.includes(species.id)) existing.push(species.id)
    PRIOR_SPECIES_MAP.set(route.targetId, existing)
  }
}

export function getEvolutionRoutes(speciesId: number): EvolutionRoute[] {
  return SPECIES_BY_ID.get(speciesId)?.evolutions ?? []
}

export function getPriorSpeciesIds(speciesId: number): number[] {
  return PRIOR_SPECIES_MAP.get(speciesId) ?? []
}

export function normalizeDigimonName(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’.()]/g, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const SPECIES_BY_NORMALIZED_NAME = new Map<string, DigimonSpecies>()
for (const species of DIGIMON_SPECIES) {
  SPECIES_BY_NORMALIZED_NAME.set(normalizeDigimonName(species.name), species)
  for (const alias of species.aliases) {
    SPECIES_BY_NORMALIZED_NAME.set(normalizeDigimonName(alias), species)
  }
}

const TOTAL_SPAWN_WEIGHT = DIGIMON_SPECIES.reduce((acc, s) => acc + s.spawnWeight, 0)

export const STARTER_DIGIMON_IDS = [2, 7, 13, 44] as const // Agumon, Gabumon, Patamon, Veemon
export const ALLOWED_PICK_STARTER_IDS = [2, 7, 13, 18, 23, 28, 33, 38, 44, 60, 64, 68] as const
export const IN_TRAINING_SPECIES_IDS: readonly number[] = DIGIMON_SPECIES
  .filter((s) => s.stage === 'In-Training')
  .map((s) => s.id)
export const ROOKIE_SPECIES_IDS: readonly number[] = DIGIMON_SPECIES
  .filter((s) => s.stage === 'Rookie')
  .map((s) => s.id)
export const CHAMPION_SPECIES_IDS: readonly number[] = DIGIMON_SPECIES
  .filter((s) => s.stage === 'Champion')
  .map((s) => s.id)

export function getDigimonSpeciesById(id: number): DigimonSpecies | undefined {
  return SPECIES_BY_ID.get(id)
}

export function findDigimonSpeciesByName(query: string): DigimonSpecies | undefined {
  const normalized = normalizeDigimonName(query)
  if (!normalized) return undefined
  const direct = SPECIES_BY_NORMALIZED_NAME.get(normalized)
  if (direct) return direct
  const compact = normalized.replace(/\s+/g, '')
  for (const [key, species] of SPECIES_BY_NORMALIZED_NAME.entries()) {
    if (key.replace(/\s+/g, '') === compact) return species
  }
  return undefined
}

export function pickRandomWildDigimon(rng: () => number = Math.random): { species: DigimonSpecies; rareData: boolean } {
  let cursor = rng() * TOTAL_SPAWN_WEIGHT
  let chosen = DIGIMON_SPECIES[0]
  for (const species of DIGIMON_SPECIES) {
    cursor -= species.spawnWeight
    if (cursor <= 0) {
      chosen = species
      break
    }
  }
  const rareData = rng() < 1 / 128
  return { species: chosen, rareData }
}

export function buildDigimonHint(name: string, rng: () => number = Math.random): string {
  const chars = Array.from(name)
  const letterIndices = chars
    .map((ch, idx) => ({ ch, idx }))
    .filter(({ ch }) => /[a-zA-Z0-9]/.test(ch))
    .map(({ idx }) => idx)

  if (letterIndices.length <= 2) {
    return chars.map((ch, idx) => (idx === 0 || !/[a-zA-Z0-9]/.test(ch) ? ch : '_')).join('')
  }

  const revealCount = Math.max(1, Math.min(letterIndices.length - 1, Math.round(letterIndices.length * 0.4)))
  const pool = [...letterIndices]
  const revealed = new Set<number>([letterIndices[0]])
  while (revealed.size < revealCount && pool.length > 0) {
    const pickIdx = Math.floor(rng() * pool.length)
    revealed.add(pool[pickIdx])
    pool.splice(pickIdx, 1)
  }

  return chars
    .map((ch, idx) => {
      if (!/[a-zA-Z0-9]/.test(ch)) return ch
      return revealed.has(idx) ? ch : '_'
    })
    .join('')
}

const VOXEL_ARTWORK_BY_SLUG: Record<string, string> = {
  Agumon: 'Agumon.webp',
  Koromon: 'Koromon.webp',
  Greymon: 'Greymon.webp',
  Metal_Greymon: 'Metal_Greymon.webp',
  War_Greymon: 'War_Greymon.webp',
  Tunomon: 'Tunomon.webp',
  Gabumon: 'Gabumon.webp',
  Garurumon: 'Garurumon.webp',
  Were_Garurumon: 'Were_Garurumon.webp',
  Metal_Garurumon: 'Metal_Garurumon.webp',
  Omegamon: 'Omegamon.webp',
  Tokomon: 'Tokomon.webp',
  Patamon: 'Patamon.webp',
  Angemon: 'Angemon.webp',
  Holy_Angemon: 'Holy_Angemon.webp',
  Seraphimon: 'Seraphimon.webp',
  Chibimon: 'Chibimon.webp',
  'V-mon': 'V-mon.webp',
  'XV-mon': 'XV-mon.webp',
  Paildramon: 'Paildramon.webp',
  'Imperialdramon(Dragon_Mode)': 'Imperialdramon(Dragon_Mode).webp',
  Fladramon: 'Fladramon.webp',
  Lighdramon: 'Lighdramon.webp',
  Magnamon: 'Magnamon.webp',
  Mugendramon: 'Mugendramon.webp',
  Skull_Greymon: 'Skull_Greymon.webp',
  Monzaemon: 'Monzaemon.webp',
  Numemon: 'Numemon.webp',
  Andromon: 'Andromon.webp',
  Meramon: 'Meramon.webp',
  Tyranomon: 'Tyranomon.webp',
  Dark_Tyranomon: 'Dark_Tyranomon.webp',
  Black_War_Greymon: 'Black_War_Greymon.webp',
  Orgemon: 'Orgemon.webp',
  Centalmon: 'Centalmon.webp',
  Drimogemon: 'Drimogemon.webp',
  Cerberumon: 'Cerberumon.webp',
  Cres_Garurumon: 'Cres_Garurumon.webp',
  Pegasmon: 'Pegasmon.webp',
  Prairiemon: 'Prairiemon.webp',
  Siesamon: 'Siesamon.webp',
  Baalmon: 'Baalmon.webp',
  Caturamon: 'Caturamon.webp',
  Bastemon: 'Bastemon.webp',
  Kyukimon: 'Kyukimon.webp',
  Hippogriffomon: 'Hippogriffomon.webp',
  Tyilinmon: 'Tyilinmon.webp',
  Anubimon: 'Anubimon.webp',
  Kuzuhamon: 'Kuzuhamon.webp',
  Duftmon: 'Duftmon.webp',
  Mitamamon: 'Mitamamon.webp',
  Valdurmon: 'Valdurmon.webp',
  'V-dramon': 'V-dramon.webp',
  'Aero_V-dramon': 'Aero_V-dramon.webp',
  'Ulforce_V-dramon': 'Ulforce_V-dramon.webp',
  Pyocomon: 'Pyocomon.webp',
  Piyomon: 'Piyomon.webp',
  Birdramon: 'Birdramon.webp',
  Garudamon: 'Garudamon.webp',
  Hououmon: 'Hououmon.webp',
  Mochimon: 'Mochimon.webp',
  Tentomon: 'Tentomon.webp',
  Kabuterimon: 'Kabuterimon.webp',
  'Atlur_Kabuterimon_(Red)': 'Atlur_Kabuterimon_(Red).webp',
  Herakle_Kabuterimon: 'Herakle_Kabuterimon.webp',
  Tanemon: 'Tanemon.webp',
  Palmon: 'Palmon.webp',
  Togemon: 'Togemon.webp',
  Lilimon: 'Lilimon.webp',
  Rosemon: 'Rosemon.webp',
  Pukamon: 'Pukamon.webp',
  Gomamon: 'Gomamon.webp',
  Ikkakumon: 'Ikkakumon.webp',
  Zudomon: 'Zudomon.webp',
  Vikemon: 'Vikemon.webp',
  Nyaromon: 'Nyaromon.webp',
  Plotmon: 'Plotmon.webp',
  Tailmon: 'Tailmon.webp',
  Angewomon: 'Angewomon.webp',
  Ofanimon: 'Ofanimon.webp',
  Holydramon: 'Holydramon.webp',
  Lady_Devimon: 'Lady_Devimon.webp',
  Lilithmon: 'Lilithmon.webp',
  Guilmon: 'Guilmon.webp',
  Growmon: 'Growmon.webp',
  Megalo_Growmon: 'Megalo_Growmon.webp',
  Dukemon: 'Dukemon.webp',
  Megidramon: 'Megidramon.webp',
  Terriermon: 'Terriermon.webp',
  Galgomon: 'Galgomon.webp',
  Rapidmon_Perfect: 'Rapidmon_Perfect.webp',
  Saint_Galgomon: 'Saint_Galgomon.webp',
  Renamon: 'Renamon.webp',
  Kyubimon: 'Kyubimon.webp',
  Taomon: 'Taomon.webp',
  Sakuyamon: 'Sakuyamon.webp',
  Tenkomon: 'Tenkomon.webp',
  Sekkamon: 'Sekkamon.webp',
  Yukinamon: 'Yukinamon.webp',
  Wormmon: 'Wormmon.webp',
  Stingmon: 'Stingmon.webp',
  Hawkmon: 'Hawkmon.webp',
  Aquilamon: 'Aquilamon.webp',
  Silphymon: 'Silphymon.webp',
  Valkyrimon: 'Valkyrimon.webp',
  Armadimon: 'Armadimon.webp',
  Ankylomon: 'Ankylomon.webp',
  Shakkoumon: 'Shakkoumon.webp',
  Impmon: 'Impmon.webp',
  Beelzebumon: 'Beelzebumon.webp',
  Lopmon: 'Lopmon.webp',
  Wendimon: 'Wendimon.webp',
  Andiramon: 'Andiramon.webp',
  'Cherubimon_(Virtue)': 'Cherubimon_(Virtue).webp',
  Elecmon: 'Elecmon.webp',
  Leomon: 'Leomon.webp',
  Saber_Leomon: 'Saber_Leomon.webp',
  Betamon: 'Betamon.webp',
  Seadramon: 'Seadramon.webp',
  Mega_Seadramon: 'Mega_Seadramon.webp',
  Metal_Seadramon: 'Metal_Seadramon.webp',
  Whamon: 'Whamon.webp',
  Shellmon: 'Shellmon.webp',
  Kuwagamon: 'Kuwagamon.webp',
  Airdramon: 'Airdramon.webp',
  Sukamon: 'Sukamon.webp',
  Wizarmon: 'Wizarmon.webp',
  Gottsumon: 'Gottsumon.webp',
  Gazimon: 'Gazimon.webp',
  Candmon: 'Candmon.webp',
  Bakemon: 'Bakemon.webp',
  Fantomon: 'Fantomon.webp',
  Unimon: 'Unimon.webp',
  Yukidarumon: 'Yukidarumon.webp',
  Mojyamon: 'Mojyamon.webp',
  Vegimon: 'Vegimon.webp',
  Pico_Devimon: 'Pico_Devimon.webp',
  Devimon: 'Devimon.webp',
  Vamdemon: 'Vamdemon.webp',
  Venom_Vamdemon: 'Venom_Vamdemon.webp',
  Piemon: 'Piemon.webp',
  Etemon: 'Etemon.webp',
  Metal_Etemon: 'Metal_Etemon.webp',
  Pinochimon: 'Pinochimon.webp',
  Apocalymon: 'Apocalymon.webp',
  Diablomon: 'Diablomon.webp',
  Keramon: 'Keramon.webp',
  Chrysalimon: 'Chrysalimon.webp',
  Infermon: 'Infermon.webp',
  DORUmon: 'DORUmon.webp',
  Alphamon: 'Alphamon.webp',
  Hackmon: 'Hackmon.webp',
  JESmon: 'JESmon.webp',
  Gammamon: 'Gammamon.webp',
}

const SLUG_BY_VOXEL_FILE = new Map<string, string>(
  Object.entries(VOXEL_ARTWORK_BY_SLUG).map(([slug, file]) => [file, slug])
)

function resolveDigimonAssetBase(base = import.meta.env.BASE_URL): string {
  return base === '/' && typeof window !== 'undefined' && window.location?.protocol === 'file:'
    ? './'
    : base
}

export function getDigimonFallbackArtworkUrl(species: Pick<DigimonSpecies, 'imageSlug'>): string {
  return `https://digi-api.com/images/digimon/w/${species.imageSlug}.png`
}

export function getDigimonVoxelArtworkUrl(
  species: Pick<DigimonSpecies, 'imageSlug'>,
  base = import.meta.env.BASE_URL
): string | null {
  const file = Object.prototype.hasOwnProperty.call(VOXEL_ARTWORK_BY_SLUG, species.imageSlug)
    ? VOXEL_ARTWORK_BY_SLUG[species.imageSlug]
    : undefined
  return file ? `${resolveDigimonAssetBase(base)}assets/digimon-voxel/${file}` : null
}

export function getDigimonArtworkUrl(
  species: Pick<DigimonSpecies, 'imageSlug'>,
  base = import.meta.env.BASE_URL
): string {
  return getDigimonVoxelArtworkUrl(species, base) ?? getDigimonFallbackArtworkUrl(species)
}

export function resolveDigimonEmbedArtworkUrl(
  url: string | undefined,
  base = import.meta.env.BASE_URL
): string | undefined {
  if (!url) return url
  const localMatch = url.match(/^\.?\/assets\/digimon-voxel\/([^/?#]+)$/)
  if (localMatch) {
    // Embeds salvos antes da conversão WebP apontam para .png; normaliza.
    const file = localMatch[1].replace(/\.png$/i, '.webp')
    return `${resolveDigimonAssetBase(base)}assets/digimon-voxel/${file}`
  }
  const remoteMatch = url.match(/^https:\/\/digi-api\.com\/images\/digimon\/w\/([^/?#]+)\.png$/)
  if (remoteMatch) {
    return getDigimonVoxelArtworkUrl({ imageSlug: remoteMatch[1] }, base) ?? url
  }
  return url
}

export function getDigimonFallbackArtworkUrlFromSrc(url: string | undefined): string | undefined {
  if (!url) return undefined
  const localMatch = url.match(/(?:^|\/)assets\/digimon-voxel\/([^/?#]+)$/)
  if (!localMatch) return undefined
  const slug = SLUG_BY_VOXEL_FILE.get(localMatch[1]) ?? SLUG_BY_VOXEL_FILE.get(localMatch[1].replace(/\.png$/i, '.webp'))
  return slug ? getDigimonFallbackArtworkUrl({ imageSlug: slug }) : undefined
}

const descriptionCache = new Map<number, string | null>()

export async function fetchDigimonDescription(apiId: number, timeoutMs = 2500): Promise<string | null> {
  if (descriptionCache.has(apiId)) return descriptionCache.get(apiId) ?? null
  if (typeof fetch !== 'function') return null

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null
  try {
    const response = await fetch(`https://digi-api.com/api/v1/digimon/${apiId}`, {
      signal: controller?.signal,
    })
    if (!response.ok) {
      descriptionCache.set(apiId, null)
      return null
    }
    const data = (await response.json()) as {
      descriptions?: Array<{ description?: string; language?: string }>
    }
    const entries = Array.isArray(data?.descriptions) ? data.descriptions : []
    const preferred =
      entries.find((d) => d.language === 'pt-br' || d.language === 'pt') ||
      entries.find((d) => d.language === 'en_us') ||
      entries.find((d) => d.language === 'en') ||
      entries[0]
    const rawText = preferred?.description?.replace(/[\f\n\r]+/g, ' ').replace(/\s+/g, ' ').trim()
    const cleaned = rawText ? (rawText.length > 220 ? `${rawText.slice(0, 217).trimEnd()}...` : rawText) : null
    descriptionCache.set(apiId, cleaned)
    return cleaned
  } catch {
    return null
  } finally {
    if (timer) clearTimeout(timer)
  }
}
