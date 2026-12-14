/** Public API of the Blue Sheep game core. Pure TS, no DOM. */
export * from "./types.js";
export * from "./config.js";
export {
  species, seasonLabel, seasonOfYear, yearOf, ageOf, isAdult, isIll, canBreed, flockSheep, pedigreeOf, genomeOf,
  newGame, serialize, deserialize, OldSaveError, nextFairSeason, unlocksUpTo, addLog, marketSize,
} from "./state.js";
export { advanceSeason, renameSheep, twinChance } from "./sim.js";
export { planMating, unplanMating, plannedPairings, ramLoad, ramAvailable, lambRoom, overCap, growingLambs } from "./breeding.js";
export { buySheep, sellSheep, sheepValue, buyPrice, ramPrice, woolIncome, finenessMultiplier, fleeceRate } from "./economy.js";
export { vetTest, forecastVet, isTestLocus, wasTested, vetScreen, forecastScreen, wasScreened, screenOpen } from "./vet.js";
export {
  RARE, RARE_IDS, RARE_LOCI, rareDef, rareOfLocus, isRareLocus, rareWoolsOf, rareWoolOf, noteRareWools, rareSeenCount, crimsonAmount, seasonalWool,
  plantRareSheep, type RareDef, type RareId,
} from "./rare.js";
export {
  woolOf, woolFromPhenotype, dressWool, colourFields, setColour, isTrueBlue, isColoured, bandRank, woolMatches, targetWords, woolPricePerKg,
  colourValue, colourShowScore, woolInSeason, POHUTUKAWA_SEASON, BANDS, PASTEL_NAMES, HUE_NAMES, type Wool, type Band, type ColourTarget,
} from "./colour.js";
export {
  buyUpgrade, forecastUpgrade, upgradeBlocked, upgradeOffered, upgradeDef, hasUpgrade, upgradeCapBonus, feedPerHead, feedDue, chanceWords, type UpgradeForecast,
} from "./upgrades.js";
export {
  fondnessOf, defaultFondness, fondnessWord, fondnessHearts, fondWoolMultiplier, greetAnimal, giveTreat, treatBlocked,
  brushAnimal, brushedThisSeason, forecastBrush,
  forecastTreat, greetedThisSeason, treatedThisSeason, isPetId, isOwnAnimal, ownedPets, petEffort, fleeceAt, seasonCare, treatCost,
  type TreatForecast,
} from "./care.js";
export {
  isBirdId, birdHere, birdName, birdConditions, birdConditionsMet, powerCurve, birdPower, birdsHere, birdLeavesIn, seasonBirds,
  type BirdCondition,
} from "./birds.js";
export { flyChance, forecastFly, rollFlystrike, flystruckAtShearing } from "./fly.js";
export {
  forecastRuru, forecastTui, forecastKaka, kakaTip, forecastKiwi, kiwiForage, kiwiPick, carrierChance, birdForecastText,
  keaCandidates, keaWreckChance, keaBlocked, offerToKea, keaPinch, forecastKea,
} from "./birdpowers.js";
export { paddocks, paddockMates, landZoneFor, flatsOpen, type PaddockId } from "./paddocks.js";
export { hasCat, catCatch, miceCost, miceNow, miceComingText, MICE_ANNOUNCE } from "./mice.js";
export {
  acceptOrder, declineOrder, forecastOrder, forecastOrderFor, sheepMatchesOrder, orderBoardLimit, orderTarget, colourChanceBySample,
  itemsForOrder, orderableItems, itemCountWords, postItemOrder,
} from "./orders.js";
export {
  SHEEP_CLASSES, CRAFT_CLASSES, CRAFT_CLASS_ITEMS, PUREBRED, nextShowSeason, showClassesFor, scheduleShow, showClasses, sheepClass, craftClass,
  craftClassReachable, classLabel, classInSentence, classBlurb, rosetteLabel, resultLabel, showSheepScore, showItemQ, showItemScore, fieldMean, fairOdds, fairText,
  forecastShowSheep, forecastFair, forecastShowItem, showSheepEntrants, showItemEntrants, enterFair, enterShowSheep, enterShowItem, judgeShow,
  type ShowForecast,
} from "./show.js";
export {
  RAINBOW, noteRainbow, goldenOpen, plantRainbowSheep, giveSignatureKnit, plantGoldenFixture, rainbowFamilies, assignRainbow, rareFleecesThisYear, goldenFleeceStatus, forecastGoldenFleece,
  enterGolden, judgeGolden,
  type GoldenStatus, type GoldenForecast,
} from "./golden.js";
export { hireVisitingRam, forecastVisitor } from "./visitor.js";
export { announceText, eventPool, ownedDogs, predatorRisk, dogGuardChance, foxGuard, type Predator } from "./events.js";
export {
  forecastCross, candidates, rankCandidates, scoreCross, flockStats, traitRecords, blueText, lambChanceText, learnText, colourText, colourClasses,
  litterOf, longShotsOf, longShotNames, orList, NAMED_MIN, pColour, goalColour, GOALS, forecastRare, type Goal,
} from "./forecast.js";
export {
  factsFor, posteriors, updateDiscoveries, marginal, geneDist, geneLoci, entropyBits, channelClassWords, isChannel,
  rareFactsFor, rareFact, rareCarrierChance, rareCases, isRareGene, RARE_TRAITS, SOUTHERN_CARRIER_FREQ,
  DISCRETE_TRAITS, LOCUS_WORDS, GENE_LABEL, GENES, CHANNELS, type Fact, type GeneId, type Channel, type RareLocus,
} from "./knowledge.js";
export { familyTree, type FamilyTree, type TreeNode, type AncestorNode, type DescendantNode } from "./tree.js";
export {
  currentAct, actInfo, isEnding, markEndingShown, enterAct, checkActAdvance, chapterLabel, chapterWaitsUntil,
} from "./acts.js";
export { oddsText, oddsLabel, oddsHint, percentText, shareWord, learnBand, fractionWords, hornKey, LONG_SHOT, MENTION_MIN, ALMOST, CERTAIN, isLongShot } from "./words.js";
export {
  personalityOf, personalityFromBoldness, personalityLine, flavoursOf, PERSONALITY_WORD, PERSONALITY_ICON,
  type Personality, type Flavour,
} from "./personality.js";
export { EWE_NAMES, RAM_NAMES, VILLAGERS } from "./names.js";
export {
  PACING, CALENDAR, ORDERS_BY, paceStep, unlockedAt, latestUnlock, nextUnlock, nextDated, arrivesIn, grantUnlock, checkPacing, tutorialOver, type PaceStep,
} from "./pacing.js";
export {
  LESSONS, lessonDef, lessonInfo, lessonActive, startLesson, lessonStepMet, advanceLesson, ackLesson, skipLesson, lessonSpeech,
  type LessonDef, type LessonStep, type LessonPoint, type LessonView, type LessonInfo,
} from "./lessons.js";
export {
  PUNNET_GENES, punnetSquare, punnetLook, knownCopies, knownPunnet, type PunnetGene, type PunnetSquare, type PunnetCell,
} from "./punnet.js";
export {
  TUTORIAL_STEPS, MENTOR, newTutorialGame, advanceTutorial, skipTutorial, tutorialInfo, tutorialActive, tutorialStep,
  cheapestMarketEwe, isTutorialFirstMating, tutorialLambIndex, tutorialLambs, TUTORIAL_LAMBS, TUTORIAL_VERSION, colourOf, hornsOf, type TutorialStepId, type TutorialStepDef, type TutorialInfo,
} from "./tutorial.js";
export {
  marketBreeds, icelandicUnlocked, breedOf, breedFractions, breedShares, breedLine, mainBreed, type BreedFractions,
} from "./breeds.js";
export {
  woolTypeOf, fleeceOf, fleeceWords, finenessWord, stapleWord, lustreWord, strengthWord, strengthFraction, woolSuit, itemsSuiting,
  WOOL_TYPE_LABEL, WOOL_TYPES, WOOL_TYPE_BLURB, ITEM_IDS, SUIT, type WoolType, type FleeceWords, type ItemId,
} from "./wool.js";
export * from "./demand.js";
export { isShearingSeason, clipKg, storeCap, storeOf, autoSellOn, boomColourNow, makeLot, lotPrice, sellLotNow, sellLot, forecastSale, sellStoreForCash, shearFlock, type LotPrice, type SaleForecast } from "./woolstore.js";
export {
  recipeOf, itemName, craftOn, jobsOf, itemsOf, fibreOf, patternsOf, patternList, patternHint, benchTier, benchCapacity, benchOwned,
  benchBonus, handsLevel, handsWord, sigmaAt, routeFor, jobKg, stageUnits, sourceOf, allSources, qualityFactors, qualityBase, evenFactor,
  starsOf, starsWord, qualityWord, itemPrice, itemValue, kakaTipMult, birdPriceMult, pQualityAtLeast, bredColours, bandSource, forecastJob, projectFinish, queueJob, cancelJob, sellItem, sellItems, forecastItemSale,
  craftSeason, updatePatterns, onCraftArrives, giftFleece, giveItem, STOCK_KINDS,
  type JobForecast, type JobPlan, type Source, type PatternState, type ItemSaleForecast, type QFactors,
} from "./craft.js";
