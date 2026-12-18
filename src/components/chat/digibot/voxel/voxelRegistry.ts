import type { DigimonSpecies } from '../../../../services/bots/digimonCatalog'
import {
  createAnkylomonVoxelRig,
  createAquilamonVoxelRig,
  createArmadillomonVoxelRig,
  createHawkmonVoxelRig,
  createShakkoumonVoxelRig,
  createSilphymonVoxelRig,
  createStingmonVoxelRig,
  createValkyrimonVoxelRig,
  createWormmonVoxelRig,
} from './adventure02Models'
import { createAgumonVoxelRig } from './agumonModel'
import {
  createAndromonVoxelRig,
  createMeramonVoxelRig,
  createMonzaemonVoxelRig,
  createNumemonVoxelRig,
} from './agumonBranchModels'
import {
  createDarkTyrannomonVoxelRig,
  createMachinedramonVoxelRig,
  createSkullGreymonVoxelRig,
  createTyrannomonVoxelRig,
} from './agumonDinosaurModels'
import { createAngemonVoxelRig, createMagnaAngemonVoxelRig, createSeraphimonVoxelRig } from './angemonModel'
import { createGabumonVoxelRig } from './gabumonModel'
import {
  createCresGarurumonVoxelRig,
  createDrimogemonVoxelRig,
  createOgremonVoxelRig,
} from './gabumonBranchBipeds'
import {
  createCentarumonVoxelRig,
  createCerberumonVoxelRig,
} from './gabumonBranchQuadrupeds'
import {
  createApocalymonVoxelRig,
  createChrysalimonVoxelRig,
  createDemiDevimonVoxelRig,
  createDevimonVoxelRig,
  createDiaboromonVoxelRig,
  createEtemonVoxelRig,
  createInfermonVoxelRig,
  createKeramonVoxelRig,
  createMetalEtemonVoxelRig,
  createMyotismonVoxelRig,
  createPiedmonVoxelRig,
  createPuppetmonVoxelRig,
  createVenomMyotismonVoxelRig,
} from './darkVillainsModels'
import {
  createBetamonVoxelRig,
  createElecmonVoxelRig,
  createLeomonVoxelRig,
  createSaberLeomonVoxelRig,
  createShellmonVoxelRig,
} from './fileIslandBeastsModels'
import {
  createAirdramonVoxelRig,
  createMegaSeadramonVoxelRig,
  createMetalSeadramonVoxelRig,
  createSeadramonVoxelRig,
  createWhamonVoxelRig,
} from './fileIslandAquaticModels'
import {
  createBakemonVoxelRig,
  createCandlemonVoxelRig,
  createFrigimonVoxelRig,
  createGazimonVoxelRig,
  createGotsumonVoxelRig,
  createKuwagamonVoxelRig,
  createMojyamonVoxelRig,
  createPhantomonVoxelRig,
  createSukamonVoxelRig,
  createUnimonVoxelRig,
  createVegiemonVoxelRig,
  createWizardmonVoxelRig,
} from './fileIslandWildsModels'
import { createGarurumonVoxelRig, createMetalGarurumonVoxelRig } from './garurumonModel'
import { createGreymonVoxelRig } from './greymonModel'
import {
  createAngewomonVoxelRig,
  createGatomonVoxelRig,
  createLadyDevimonVoxelRig,
  createLilithmonVoxelRig,
  createMagnadramonVoxelRig,
  createNyaromonVoxelRig,
  createOphanimonVoxelRig,
  createSalamonVoxelRig,
} from './gatomonLineModels'
import {
  createBukamonVoxelRig,
  createGomamonVoxelRig,
  createIkkakumonVoxelRig,
  createVikemonVoxelRig,
  createZudomonVoxelRig,
} from './gomamonLineModels'
import { createGrowlmonVoxelRig, createGuilmonVoxelRig, createWarGrowlmonVoxelRig } from './guilmonLineModels'
import { createGallantmonVoxelRig, createMegidramonVoxelRig } from './guilmonMegaModels'
import { createKoromonVoxelRig } from './koromonModel'
import { createMetalGreymonVoxelRig } from './metalGreymonModel'
import { createOmnimonVoxelRig } from './omnimonModel'
import {
  createLillymonVoxelRig,
  createPalmonVoxelRig,
  createRosemonVoxelRig,
  createTanemonVoxelRig,
  createTogemonVoxelRig,
} from './palmonLineModels'
import {
  createBaalmonVoxelRig,
  createBastemonVoxelRig,
  createKyukimonVoxelRig,
  createPrairiemonVoxelRig,
} from './patamonBranchBipeds'
import {
  createAnubismonVoxelRig,
  createKuzuhamonVoxelRig,
  createLeopardmonVoxelRig,
  createValdurmonVoxelRig,
} from './patamonBranchMegas'
import {
  createCaturamonVoxelRig,
  createChirinmonVoxelRig,
  createHippoGryphonmonVoxelRig,
  createMitamamonVoxelRig,
  createPegasusmonVoxelRig,
  createSeasarmonVoxelRig,
} from './patamonBranchQuadrupeds'
import { createPatamonVoxelRig } from './patamonModel'
import {
  createAntylamonVoxelRig,
  createBeelzemonVoxelRig,
  createCherubimonVoxelRig,
  createImpmonVoxelRig,
  createLopmonVoxelRig,
  createWendigomonVoxelRig,
} from './tamersSecondaryModels'
import {
  createBiyomonVoxelRig,
  createBirdramonVoxelRig,
  createGarudamonVoxelRig,
  createPhoenixmonVoxelRig,
  createYokomonVoxelRig,
} from './biyomonLineModels'
import {
  createKyubimonVoxelRig,
  createRenamonVoxelRig,
  createSakuyamonVoxelRig,
  createTaomonVoxelRig,
} from './renamonLineModels'
import {
  createSekkamonVoxelRig,
  createTenkomonVoxelRig,
  createYukinamonVoxelRig,
} from './yukinamonLineModels'
import {
  createAlphamonVoxelRig,
  createDorumonVoxelRig,
  createGammamonVoxelRig,
  createHackmonVoxelRig,
  createJesmonVoxelRig,
} from './royalKnightsModernModels'
import {
  createHerculesKabuterimonVoxelRig,
  createKabuterimonVoxelRig,
  createMegaKabuterimonVoxelRig,
  createMotimonVoxelRig,
  createTentomonVoxelRig,
} from './tentomonLineModels'
import {
  createGargomonVoxelRig,
  createMegaGargomonVoxelRig,
  createRapidmonVoxelRig,
  createTerriermonVoxelRig,
} from './terriermonLineModels'
import { createTokomonVoxelRig } from './tokomonModel'
import { createTsunomonVoxelRig } from './tsunomonModel'
import { createVeemonVoxelRig } from './veemonModel'
import {
  createAeroVeedramonVoxelRig,
  createUlforceVeedramonVoxelRig,
  createVeedramonVoxelRig,
} from './veedramonBranchModels'
import {
  createDemiVeemonVoxelRig,
  createExVeemonVoxelRig,
  createFlamedramonVoxelRig,
  createMagnamonVoxelRig,
  createPaildramonVoxelRig,
} from './veemonEvolutionsModel'
import { createImperialdramonVoxelRig, createRaidramonVoxelRig } from './veemonQuadrupedsModel'
import { createBlackWarGreymonVoxelRig, createWarGreymonVoxelRig } from './warGreymonModel'
import { createWereGarurumonVoxelRig } from './wereGarurumonModel'
import type { VoxelRigController } from './voxelTypes'

const VOXEL_RIG_BUILDERS: Record<string, () => VoxelRigController> = {
  Agumon: createAgumonVoxelRig,
  Koromon: createKoromonVoxelRig,
  Greymon: createGreymonVoxelRig,
  Metal_Greymon: createMetalGreymonVoxelRig,
  War_Greymon: createWarGreymonVoxelRig,
  Tunomon: createTsunomonVoxelRig,
  Gabumon: createGabumonVoxelRig,
  Garurumon: createGarurumonVoxelRig,
  Were_Garurumon: createWereGarurumonVoxelRig,
  Metal_Garurumon: createMetalGarurumonVoxelRig,
  Omegamon: createOmnimonVoxelRig,
  Tokomon: createTokomonVoxelRig,
  Patamon: createPatamonVoxelRig,
  Angemon: createAngemonVoxelRig,
  Holy_Angemon: createMagnaAngemonVoxelRig,
  Seraphimon: createSeraphimonVoxelRig,
  Chibimon: createDemiVeemonVoxelRig,
  'V-mon': createVeemonVoxelRig,
  'XV-mon': createExVeemonVoxelRig,
  Paildramon: createPaildramonVoxelRig,
  'Imperialdramon(Dragon_Mode)': createImperialdramonVoxelRig,
  Fladramon: createFlamedramonVoxelRig,
  Lighdramon: createRaidramonVoxelRig,
  Magnamon: createMagnamonVoxelRig,
  Mugendramon: createMachinedramonVoxelRig,
  Skull_Greymon: createSkullGreymonVoxelRig,
  Monzaemon: createMonzaemonVoxelRig,
  Numemon: createNumemonVoxelRig,
  Andromon: createAndromonVoxelRig,
  Meramon: createMeramonVoxelRig,
  Tyranomon: createTyrannomonVoxelRig,
  Dark_Tyranomon: createDarkTyrannomonVoxelRig,
  Black_War_Greymon: createBlackWarGreymonVoxelRig,
  Orgemon: createOgremonVoxelRig,
  Centalmon: createCentarumonVoxelRig,
  Drimogemon: createDrimogemonVoxelRig,
  Cerberumon: createCerberumonVoxelRig,
  Cres_Garurumon: createCresGarurumonVoxelRig,
  Pegasmon: createPegasusmonVoxelRig,
  Prairiemon: createPrairiemonVoxelRig,
  Siesamon: createSeasarmonVoxelRig,
  Baalmon: createBaalmonVoxelRig,
  Caturamon: createCaturamonVoxelRig,
  Bastemon: createBastemonVoxelRig,
  Kyukimon: createKyukimonVoxelRig,
  Hippogriffomon: createHippoGryphonmonVoxelRig,
  Tyilinmon: createChirinmonVoxelRig,
  Anubimon: createAnubismonVoxelRig,
  Kuzuhamon: createKuzuhamonVoxelRig,
  Duftmon: createLeopardmonVoxelRig,
  Mitamamon: createMitamamonVoxelRig,
  Valdurmon: createValdurmonVoxelRig,
  'V-dramon': createVeedramonVoxelRig,
  'Aero_V-dramon': createAeroVeedramonVoxelRig,
  'Ulforce_V-dramon': createUlforceVeedramonVoxelRig,
  Pyocomon: createYokomonVoxelRig,
  Piyomon: createBiyomonVoxelRig,
  Birdramon: createBirdramonVoxelRig,
  Garudamon: createGarudamonVoxelRig,
  Hououmon: createPhoenixmonVoxelRig,
  Mochimon: createMotimonVoxelRig,
  Tentomon: createTentomonVoxelRig,
  Kabuterimon: createKabuterimonVoxelRig,
  'Atlur_Kabuterimon_(Red)': createMegaKabuterimonVoxelRig,
  Herakle_Kabuterimon: createHerculesKabuterimonVoxelRig,
  Tanemon: createTanemonVoxelRig,
  Palmon: createPalmonVoxelRig,
  Togemon: createTogemonVoxelRig,
  Lilimon: createLillymonVoxelRig,
  Rosemon: createRosemonVoxelRig,
  Pukamon: createBukamonVoxelRig,
  Gomamon: createGomamonVoxelRig,
  Ikkakumon: createIkkakumonVoxelRig,
  Zudomon: createZudomonVoxelRig,
  Vikemon: createVikemonVoxelRig,
  Nyaromon: createNyaromonVoxelRig,
  Plotmon: createSalamonVoxelRig,
  Tailmon: createGatomonVoxelRig,
  Angewomon: createAngewomonVoxelRig,
  Ofanimon: createOphanimonVoxelRig,
  Holydramon: createMagnadramonVoxelRig,
  Lady_Devimon: createLadyDevimonVoxelRig,
  Lilithmon: createLilithmonVoxelRig,
  Guilmon: createGuilmonVoxelRig,
  Growmon: createGrowlmonVoxelRig,
  Megalo_Growmon: createWarGrowlmonVoxelRig,
  Dukemon: createGallantmonVoxelRig,
  Megidramon: createMegidramonVoxelRig,
  Terriermon: createTerriermonVoxelRig,
  Galgomon: createGargomonVoxelRig,
  Rapidmon_Perfect: createRapidmonVoxelRig,
  Saint_Galgomon: createMegaGargomonVoxelRig,
  Renamon: createRenamonVoxelRig,
  Kyubimon: createKyubimonVoxelRig,
  Taomon: createTaomonVoxelRig,
  Sakuyamon: createSakuyamonVoxelRig,
  Tenkomon: createTenkomonVoxelRig,
  Sekkamon: createSekkamonVoxelRig,
  Yukinamon: createYukinamonVoxelRig,
  Wormmon: createWormmonVoxelRig,
  Stingmon: createStingmonVoxelRig,
  Hawkmon: createHawkmonVoxelRig,
  Aquilamon: createAquilamonVoxelRig,
  Silphymon: createSilphymonVoxelRig,
  Valkyrimon: createValkyrimonVoxelRig,
  Armadimon: createArmadillomonVoxelRig,
  Ankylomon: createAnkylomonVoxelRig,
  Shakkoumon: createShakkoumonVoxelRig,
  Impmon: createImpmonVoxelRig,
  Beelzebumon: createBeelzemonVoxelRig,
  Lopmon: createLopmonVoxelRig,
  Wendimon: createWendigomonVoxelRig,
  Andiramon: createAntylamonVoxelRig,
  'Cherubimon_(Virtue)': createCherubimonVoxelRig,
  Elecmon: createElecmonVoxelRig,
  Leomon: createLeomonVoxelRig,
  Saber_Leomon: createSaberLeomonVoxelRig,
  Betamon: createBetamonVoxelRig,
  Seadramon: createSeadramonVoxelRig,
  Mega_Seadramon: createMegaSeadramonVoxelRig,
  Metal_Seadramon: createMetalSeadramonVoxelRig,
  Whamon: createWhamonVoxelRig,
  Shellmon: createShellmonVoxelRig,
  Kuwagamon: createKuwagamonVoxelRig,
  Airdramon: createAirdramonVoxelRig,
  Sukamon: createSukamonVoxelRig,
  Wizarmon: createWizardmonVoxelRig,
  Gottsumon: createGotsumonVoxelRig,
  Gazimon: createGazimonVoxelRig,
  Candmon: createCandlemonVoxelRig,
  Bakemon: createBakemonVoxelRig,
  Fantomon: createPhantomonVoxelRig,
  Unimon: createUnimonVoxelRig,
  Yukidarumon: createFrigimonVoxelRig,
  Mojyamon: createMojyamonVoxelRig,
  Vegimon: createVegiemonVoxelRig,
  Pico_Devimon: createDemiDevimonVoxelRig,
  Devimon: createDevimonVoxelRig,
  Vamdemon: createMyotismonVoxelRig,
  Venom_Vamdemon: createVenomMyotismonVoxelRig,
  Piemon: createPiedmonVoxelRig,
  Etemon: createEtemonVoxelRig,
  Metal_Etemon: createMetalEtemonVoxelRig,
  Pinochimon: createPuppetmonVoxelRig,
  Apocalymon: createApocalymonVoxelRig,
  Diablomon: createDiaboromonVoxelRig,
  Keramon: createKeramonVoxelRig,
  Chrysalimon: createChrysalimonVoxelRig,
  Infermon: createInfermonVoxelRig,
  DORUmon: createDorumonVoxelRig,
  Alphamon: createAlphamonVoxelRig,
  Hackmon: createHackmonVoxelRig,
  JESmon: createJesmonVoxelRig,
  Gammamon: createGammamonVoxelRig,
}

export function getRegisteredVoxelSlugs(): string[] {
  return Object.keys(VOXEL_RIG_BUILDERS)
}

export function hasInteractiveVoxelModel(
  species?: Pick<DigimonSpecies, 'imageSlug'> | null
): boolean {
  return Boolean(
    species && Object.prototype.hasOwnProperty.call(VOXEL_RIG_BUILDERS, species.imageSlug)
  )
}

export function createVoxelRigForSpecies(
  species: Pick<DigimonSpecies, 'imageSlug'>
): VoxelRigController | null {
  const builder = Object.prototype.hasOwnProperty.call(VOXEL_RIG_BUILDERS, species.imageSlug)
    ? VOXEL_RIG_BUILDERS[species.imageSlug]
    : undefined
  return builder ? builder() : null
}
