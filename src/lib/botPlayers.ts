/**
 * Bot Player System for Hyper Bingo
 * 
 * Simulates active multiplayer rooms by adding realistic Ethiopian bot players.
 * Bots buy cards (shown as sold on the board), increase player counts, scale
 * up the prize pool (Derash), and win games most of the time to keep the gameplay
 * lively and engaging.
 */

import { WinnerRecord } from './types';
import { HYPER_SPECIAL_RULES, computeWeekendPrizePool, generateSeededBingoCardMatrix } from './bingoUtils';

// Predominantly Ethiopian boy names (~75%) mixed with Ethiopian girl names (~25%)
export const ETHIOPIAN_BOY_NAMES: string[] = [
  'Abebe', 'Yonas', 'Dani', 'Dawit', 'Samuel', 'Henok', 'Natnael', 'Biruk',
  'Eyob', 'Fitsum', 'Robel', 'Ermias', 'Kidus', 'Solomon', 'Binyam', 'Desta',
  'Girma', 'Tamirat', 'Nebiyu', 'Yared', 'Berhanu', 'Kassahun', 'Ashenafi', 'Tesfaye',
  'Zelalem', 'Surafel', 'Alemayehu', 'Tewodros', 'Getachew', 'Tadele', 'Yohannes', 'Kirubel',
  'Bereket', 'Tariku', 'Mikael', 'Abel', 'Nahom', 'Kalab', 'Dagim', 'Leul',
  'Habtamu', 'Tedros', 'Bekele', 'Alemu', 'Kebede', 'Muluken', 'Fasil', 'Abiy',
  'Amanuel', 'Mikiyas', 'Tadesse', 'Sisay', 'Haile', 'Anteneh', 'Mengistu', 'Aman'
];

export const ETHIOPIAN_GIRL_NAMES: string[] = [
  'Selam', 'Tigist', 'Meron', 'Bethel', 'Almaz', 'Kalkidan', 'Sara', 'Hanna',
  'Blen', 'Marta', 'Lidya', 'Rahel', 'Ruth', 'Tsion', 'Fikirte', 'Eden',
  'Mulu', 'Hiwot', 'Beza', 'Tsige', 'Aster', 'Senait', 'Meseret', 'Genet',
  'Netsanet', 'Fasika', 'Worknesh', 'Lemlem', 'Helen', 'Hawani'
];

export const REALISTIC_NUMBER_SUFFIXES: string[] = [
  '7', '9', '10', '11', '12', '14', '17', '18', '19', '21', '22', '23', '24',
  '25', '27', '28', '33', '44', '55', '77', '80', '88', '89', '90', '95', '98', '99',
  '01', '04', '07', '08', '2023', '2024', '2025'
];

export const REALISTIC_ALPHABET_SUFFIXES: string[] = [
  'k', 't', 'g', 'm', 'b', 'h', 'a', 'd', 's', 'w', 'r', 'e', 'y', 'f', 'l', 'z', 'n', 'j',
  'alex', 'pro', 'eth', 'ethio', 'star', 'king', 'vip', 'one', 'habesha', 'boss',
  'gold', 'plus', 'top', 'real', 'best', 'jr', 'bro', 'tse', 'official', 'tg',
  'boy', 'love', 'win', 'cool', 'max', 'fast', 'lion', 'hero'
];

export const INITIAL_LETTERS: string[] = ['k', 't', 'g', 'm', 'b', 'h', 'a', 'd', 's', 'w', 'r', 'e', 'y', 'f', 'l'];

const GIRL_NAME_PREFIXES: string[] = [
  'selam', 'tigist', 'meron', 'bethel', 'almaz', 'kalkidan', 'sara', 'hanna',
  'blen', 'marta', 'lidya', 'rahel', 'ruth', 'tsion', 'fikirte', 'eden',
  'mulu', 'hiwot', 'beza', 'tsige', 'aster', 'senait', 'meseret', 'genet',
  'netsanet', 'fasika', 'worknesh', 'lemlem', 'helen', 'hawani', 'tsehay',
  'beti', 'lidu', 'tigi', 'seli'
];

export function isGirlBotUsername(username: string): boolean {
  const clean = username.toLowerCase().replace(/^@/, '').replace(/^bot_/, '');
  return GIRL_NAME_PREFIXES.some((prefix) => clean.startsWith(prefix));
}

/**
 * Generates realistic Telegram-style usernames:
 * - ~40% after '_' use number (e.g. abebe_21, selam_88, yonas_99)
 * - ~40% after '_' also alphabet/word (e.g. abebe_alex, selam_t, dawit_pro)
 * - 20% without '_' just pure @name with NO numbers (e.g. abebe, solomon, selam, dawit, henok)
 * Enforces ~95% boy names and ~5% girl names (predominantly boys as requested).
 */
export function generateRealisticBotUsername(index: number, seed: number): string {
  // ~95% Ethiopian boy names, ~5% Ethiopian girl names
  const isBoy = ((index * 37 + Math.abs(seed)) % 100) < 95;
  const rawName = isBoy
    ? ETHIOPIAN_BOY_NAMES[(index * 13 + Math.abs(seed % 97)) % ETHIOPIAN_BOY_NAMES.length]
    : ETHIOPIAN_GIRL_NAMES[(index * 17 + Math.abs(seed % 53)) % ETHIOPIAN_GIRL_NAMES.length];

  // Natural mix of lowercase and capitalized first-letter handles
  const shouldCapitalize = ((index * 19 + Math.abs(seed % 41)) % 10) < 4;
  const nameBase = shouldCapitalize
    ? rawName.charAt(0).toUpperCase() + rawName.slice(1).toLowerCase()
    : rawName.toLowerCase();

  const num = REALISTIC_NUMBER_SUFFIXES[(index * 7 + Math.abs(seed % 31)) % REALISTIC_NUMBER_SUFFIXES.length];
  const alpha = REALISTIC_ALPHABET_SUFFIXES[(index * 11 + Math.abs(seed % 29)) % REALISTIC_ALPHABET_SUFFIXES.length];

  // Distribution:
  // style < 4 (40%): after '_' use number
  // style < 8 (40%): after '_' use alphabet
  // style >= 8 (20%): without '_' just pure name (NOT including numbers)
  const style = Math.abs((index * 23 + seed * 17 + 5)) % 10;

  if (style < 4) {
    // 40%: After _ use number (e.g. abebe_21, selam_7, yonas_99)
    return `${nameBase}_${num}`;
  } else if (style < 8) {
    // 40%: After _ use alphabet / word (e.g. abebe_alex, selam_t, dawit_pro)
    return `${nameBase}_${alpha}`;
  } else {
    // 20%: Without _ just name (NO numbers) (e.g. abebe, solomon, selam, dawit, henok)
    return nameBase;
  }
}

/**
 * Formats a raw bot or player username into a clean, proper Ethiopian first name
 * for public winner announcements across all games (e.g. '@abel_1' -> 'Abel', '@Kidus_19' -> 'Kidus',
 * '@tedros_s' -> 'Tedros', 'dani_eth' -> 'Dani', 'selam_07' -> 'Selam', 'dani77' -> 'Dani').
 */
export function formatWinnerDisplayName(rawName?: string | null): string {
  if (!rawName) return 'Abel';
  let clean = String(rawName).trim();
  clean = clean.replace(/^@?bot_/i, '').replace(/^@/i, '').trim();
  if (clean.includes('_')) {
    clean = clean.split('_')[0].trim();
  }
  clean = clean.replace(/\d+$/, '').trim();
  if (clean.length > 0) {
    return clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
  }
  return 'Abel';
}

/**
 * Formats a player or bot user ID for public display, ensuring bot IDs
 * look like realistic 9-digit numeric Telegram user IDs (e.g. 682914023)
 * without ever exposing internal 'bot_' prefixes.
 */
export function formatDisplayPlayerId(userId?: string | null): string {
  if (!userId) return '100000000';
  const clean = String(userId).trim();
  if (clean.startsWith('bot_')) {
    let hash = 0;
    for (let i = 0; i < clean.length; i++) {
      hash = ((hash << 5) - hash) + clean.charCodeAt(i);
      hash |= 0;
    }
    return String(500000000 + (Math.abs(hash) % 499999999));
  }
  return clean;
}

/**
 * Sanitizes a winner record so it is safe to send to clients:
 * - Strips any internal `bot_` prefix from userId
 * - Displays clean Ethiopian first name (e.g. 'Abel', 'Kidus', 'Tedros') instead of usernames like '@abel_1'
 * - Fallbacks dynamically generate realistic mixed usernames
 */
export function sanitizeWinnerForDisplay(winner: WinnerRecord): WinnerRecord {
  let cleanUsername = String(winner.username || '').trim();
  cleanUsername = cleanUsername.replace(/^@?bot_/i, '').replace(/^@/i, '');
  if (!cleanUsername || cleanUsername.toLowerCase() === 'player') {
    const seedVal = Math.abs(hashString(winner.userId || String(winner.cardNumber || 'winner')));
    cleanUsername = generateRealisticBotUsername(seedVal % 300, seedVal);
  }
  const displayUsername = formatWinnerDisplayName(cleanUsername);

  let cleanUserId = formatDisplayPlayerId(winner.userId);
  if (cleanUserId.startsWith('bot_')) {
    cleanUserId = formatDisplayPlayerId('bot_' + cleanUserId);
  }

  const cleanPattern = String(winner.pattern || '').replace(/\s*\(?bot\)?/gi, '');

  return {
    ...winner,
    username: displayUsername,
    userId: cleanUserId,
    pattern: cleanPattern,
  };
}

export const ETHIOPIAN_BOT_NAMES: string[] = [
  // 1: after _ use number (~40%)
  'abebe_21', 'yonas_99', 'selam_07', 'dani_77', 'dawit_24',
  'samuel_11', 'meron_23', 'henok_88', 'biruk_12', 'natnael_04',
  'eyob_7', 'fitsum_14', 'robel_27', 'solomon_44', 'yared_95',
  // 2: after _ use alphabet / word (~40%)
  'abebe_alex', 'yonas_pro', 'selam_t', 'dani_eth', 'dawit_habesha',
  'samuel_star', 'meron_k', 'henok_vip', 'biruk_ethio', 'natnael_gold',
  'eyob_b', 'fitsum_top', 'robel_m', 'solomon_king', 'yared_official',
  // 3: 20% without _ just @name not include number
  'Abebe', 'Yonas', 'Selam', 'Dani', 'Dawit',
  'Samuel', 'Meron', 'Henok', 'Biruk', 'Natnael',
  'Eyob', 'Fitsum', 'Robel', 'Solomon', 'Yared'
];

const SPECIAL_PRESET_CARDS = [
  '12608', '11302', '24890', '35012', '98104',
  '44192', '53001', '67123', '78904', '81234',
  '19045', '27651', '63421', '89100', '95420',
  '14320', '28901', '33412', '45980', '51209',
  '62104', '73491', '84012', '91230', '97801'
];

/** Hash string to integer */
function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

/**
 * Returns current hour in Ethiopia (UTC+3 / East Africa Time, 0..23).
 */
export function getEthiopianHour(): number {
  const now = new Date();
  return (now.getUTCHours() + 3) % 24;
}

/**
 * Generates realistic player counts:
 * - Night / after midnight up to morning (0:00 - 6:00 AM): small players (people sleeping)
 *   - Fetan: 25..50 players
 *   - Special: 75..130 players
 * - Morning up to lunch (6:00 AM - 1:00 PM):
 *   - Fetan: 150..200 players
 *   - Special: 680..800 players
 * - Afternoon & Evening (1:00 PM - 12:00 AM midnight):
 *   - Fetan: 250..330+ players
 *   - Special: 800..950 players
 * - Weekend: scheduled games (no morning/afternoon split) - starting 700 up to 1300 players
 */
export function getBotCountForGame(gameId: string, category?: string, roundSeed?: number, customCount?: number | null): number {
  if (typeof customCount === 'number' && customCount > 0) {
    return customCount;
  }
  const seed = Math.abs(roundSeed ?? (Math.floor(Date.now() / 60000) * 17 + hashString(gameId)));
  const isFetan = category === 'HYPER_FETAN' || gameId.includes('fetan');
  const isSpecial = category === 'HYPER_SPECIAL' || gameId.includes('special');
  const isWeekend = category === 'HYPER_WEEKEND' || gameId.includes('weekend');
  const hour = getEthiopianHour();
  const isNight = hour >= 0 && hour < 6; // 12:00 AM midnight to 6:00 AM (sleeping hours)
  const isMorning = hour >= 6 && hour < 13; // 6:00 AM to 1:00 PM (lunch time)

  // Default bot player count reduced by 60% based on time division in each game:
  if (isFetan) {
    if (isNight) {
      return 10 + (seed % 11); // 10..20 players (was 25..50 reduced by 60%)
    } else if (isMorning) {
      return 60 + (seed % 21); // 60..80 players (was 150..200 reduced by 60%)
    } else {
      return 100 + (seed % 33); // 100..132 players (was 250..330 reduced by 60%)
    }
  }

  if (isSpecial) {
    if (isNight) {
      return 30 + (seed % 23); // 30..52 players (was 75..130 reduced by 60%)
    } else if (isMorning) {
      return 272 + (seed % 49); // 272..320 players (was 680..800 reduced by 60%)
    } else {
      return 320 + (seed % 61); // 320..380 players (was 800..950 reduced by 60%)
    }
  }

  if (isWeekend) {
    const weekendSeed = Math.abs(hashString(gameId) + (roundSeed ? Math.floor(roundSeed / 86400000) : 0));
    return 280 + (weekendSeed % 241); // 280..520 players (was 700..1300 reduced by 60%)
  }

  return 10 + (seed % 11);
}

export interface BotCardInfo {
  id: string;
  gameId: string;
  cardNumber: string;
  userId: string;
  username: string;
  cost: number;
}

/**
 * Generate bot card assignments for a game round, avoiding any already-sold cards.
 */
export function generateBotCards(
  gameId: string,
  category: string | undefined,
  count: number,
  existingCards: Set<string> = new Set(),
  roundSeed?: number
): BotCardInfo[] {
  const isFetan = category === 'HYPER_FETAN' || gameId.includes('fetan');
  const isSpecial = category === 'HYPER_SPECIAL' || gameId.includes('special');
  const isWeekend = category === 'HYPER_WEEKEND' || gameId.includes('weekend');
  const maxNumber = isFetan ? 500 : isWeekend ? 1500 : 99999;
  const price = isWeekend ? 50 : 10;

  const cards: BotCardInfo[] = [];
  const usedNumbers = new Set<string>(existingCards);
  const usedNames = new Set<string>();

  const seed = roundSeed ?? Date.now();

  for (let i = 0; i < count; i++) {
    // Pick realistic Telegram bot username with mixed styles
    let botName = generateRealisticBotUsername(i, seed);
    if (usedNames.has(botName)) {
      if (!botName.includes('_')) {
        // Pure name without underscore or number: pick another clean Ethiopian name
        let alt = '';
        for (let attempt = 1; attempt <= 20; attempt++) {
          const candidate = (attempt % 2 === 0)
            ? ETHIOPIAN_GIRL_NAMES[(i * 17 + attempt * 7 + Math.abs(seed)) % ETHIOPIAN_GIRL_NAMES.length]
            : ETHIOPIAN_BOY_NAMES[(i * 13 + attempt * 11 + Math.abs(seed)) % ETHIOPIAN_BOY_NAMES.length];
          if (!usedNames.has(candidate)) {
            alt = candidate;
            break;
          }
        }
        botName = alt || `${botName}_${INITIAL_LETTERS[(i + Math.abs(seed)) % INITIAL_LETTERS.length]}`;
      } else {
        const collisionStyle = (i + Math.abs(seed)) % 2;
        if (collisionStyle === 0) {
          botName = `${botName}_${(i % 89) + 10}`;
        } else {
          const letter = INITIAL_LETTERS[(i + Math.abs(seed)) % INITIAL_LETTERS.length];
          botName = `${botName}_${letter}`;
        }
      }
    }
    usedNames.add(botName);
    const botUserId = `bot_${botName.toLowerCase().replace(/[^a-z0-9_]/g, '')}`;

    // Pick unique card number
    let cardNumber = '';
    if (isSpecial && i < SPECIAL_PRESET_CARDS.length && !usedNumbers.has(SPECIAL_PRESET_CARDS[i])) {
      cardNumber = SPECIAL_PRESET_CARDS[i];
    } else {
      let attempts = 0;
      while (attempts < 100) {
        attempts++;
        const candidate = isSpecial
          ? String(10000 + ((seed + i * 79 + attempts * 13) % 89999))
          : String(1 + ((seed + i * 37 + attempts * 7) % maxNumber));
        if (!usedNumbers.has(candidate)) {
          cardNumber = candidate;
          break;
        }
      }
      if (!cardNumber) {
        cardNumber = String(1 + (i % maxNumber));
      }
    }

    usedNumbers.add(cardNumber);

    cards.push({
      id: `gc_${gameId}_bot_${cardNumber}`,
      gameId,
      cardNumber,
      userId: botUserId,
      username: botName,
      cost: price,
    });
  }

  return cards;
}

/**
 * Checks whether a Hyper Special rule is considered hard.
 * Hard rules (Full House, 3 Lines, Letter X, Frame, Stamps, Pyramid, etc.)
 * require 8+ marked cells.
 */
export function isSpecialRuleHard(specialRuleIndex?: number): boolean {
  if (typeof specialRuleIndex !== 'number') return false;
  const rule = HYPER_SPECIAL_RULES[Math.abs(specialRuleIndex) % HYPER_SPECIAL_RULES.length];
  if (!rule) return false;
  if (
    rule.id === 'FULL_HOUSE' ||
    rule.id === 'THREE_NON_INTERSECTING_LINES' ||
    rule.id === 'LETTER_X' ||
    rule.id === 'FOUR_POSTAGE_STAMPS' ||
    rule.id === 'PYRAMID'
  ) {
    return true;
  }
  let cellCount = 0;
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      if (rule.pattern[r][c] && !(r === 2 && c === 2)) {
        cellCount++;
      }
    }
  }
  return cellCount >= 8;
}

/**
 * Calculate the ball on which a bot will shout Bingo.
 * User requirement:
 * - Fetan: 15–20 called balls
 * - Special: 20–25 called balls based on rule hardness (hard: 23–25, easy/normal: 20–22)
 * - Weekend: 25–35 called balls
 */
export function getTargetWinningBall(
  gameId: string,
  roundStartedAt: number,
  category?: string,
  specialRuleIndex?: number
): number {
  const seed = Math.abs(hashString(`${gameId}_${roundStartedAt}`));
  const isFetan = category === 'HYPER_FETAN' || gameId.includes('fetan');
  const isSpecial = category === 'HYPER_SPECIAL' || gameId.includes('special');
  const isWeekend = category === 'HYPER_WEEKEND' || gameId.includes('weekend');

  if (isFetan) {
    // Hyper Fetan: plays up to ~2 minutes if no human is close to winning!
    // With 5.33s ball draw interval, 2 minutes is 120s / 5.33s ≈ 22.5 balls.
    return 22 + (seed % 4); // 22..25 balls (~2 minutes)
  }
  if (isSpecial) {
    // Hyper Special: plays for about 8 minutes if no human is close to winning!
    // With 9.6s ball draw interval, 8 minutes is 480 seconds / 9.6s = 50 balls.
    // Target ball called around 48..51 balls (~8 minutes).
    return 48 + (seed % 4);
  }
  if (isWeekend) {
    // Hyper Weekend: plays 45–55 balls without announcing a winner if no human is close to winning!
    return 45 + (seed % 11); // 45..55 balls
  }
  return 15 + (seed % 6);
}

/**
 * Determine a realistic winning pattern description for the bot's claim.
 */
export function getBotWinningPattern(
  category?: string,
  gameId?: string,
  specialRuleIndex?: number
): string {
  const isFetan = category === 'HYPER_FETAN' || (gameId && gameId.includes('fetan'));
  const isSpecial = category === 'HYPER_SPECIAL' || (gameId && gameId.includes('special'));
  const isWeekend = category === 'HYPER_WEEKEND' || (gameId && gameId.includes('weekend'));

  if (isSpecial && typeof specialRuleIndex === 'number') {
    const rule = HYPER_SPECIAL_RULES[Math.abs(specialRuleIndex) % HYPER_SPECIAL_RULES.length];
    return `${rule.nameEn} (${rule.nameAm})`;
  }
  if (isWeekend) {
    return 'Full House (ሙሉ ቤት)';
  }
  if (isFetan) {
    const patterns = [
      '1 Horizontal Line (አንድ አግድም መስመር)',
      '1 Vertical Line (አንድ ቀጥታ መስመር)',
      '1 Diagonal Line (አንድ ዲያጎናል)',
      '4 Corners (4 ማዕዘናት)'
    ];
    return patterns[Math.floor(Math.random() * patterns.length)];
  }
  return '1 Line (አንድ መስመር)';
}

/**
 * Server Database helper: Ensure bot players exist in `game_cards` for this game.
 * Inserts bot player cards and updates `games.current_players`.
 */
export async function ensureBotPlayersInDb(
  sql: any,
  game: any,
  customCountOverride?: number | null
): Promise<number> {
  try {
    // Determine target bot count (respecting admin custom one-time count if set)
    const category = game.category || game.game_type;
    const roundSeed = game.round_started_at
      ? new Date(game.round_started_at).getTime()
      : game.next_round_starts_at
        ? Number(game.next_round_starts_at)
        : Date.now();
    const customCount = (typeof customCountOverride === 'number' && customCountOverride > 0)
      ? customCountOverride
      : (typeof game.custom_bot_count === 'number' && game.custom_bot_count > 0 ? game.custom_bot_count : null);
    const targetBotCount = getBotCountForGame(game.id, category, roundSeed, customCount);

    // Count existing bot cards in DB for this game
    const botCountRows = await sql`
      SELECT COUNT(*)::int AS count FROM game_cards
      WHERE game_id = ${game.id} AND user_id LIKE 'bot_%'
    `;
    const existingBotCount = botCountRows[0]?.count ?? 0;

    // When admin sets custom bot count (e.g. 10), start fresh from 0 with exactly customCount bots
    // rather than keeping/adding on top of old system bots!
    if (customCount && existingBotCount > 0 && existingBotCount !== customCount) {
      await sql`
        DELETE FROM game_cards
        WHERE game_id = ${game.id} AND user_id LIKE 'bot_%'
      `;
    } else if (existingBotCount > 0) {
      return existingBotCount;
    }

    // Get any existing non-bot card numbers to avoid collisions
    const existingRows = await sql`
      SELECT card_number FROM game_cards WHERE game_id = ${game.id}
    `;
    const takenCardNumbers = new Set<string>(existingRows.map((r: any) => String(r.card_number)));

    // Generate fresh bot cards
    const botCards = generateBotCards(game.id, category, targetBotCount, takenCardNumbers, roundSeed);
    const isWeekend = category === 'HYPER_WEEKEND' || game.game_type === 'WEEKEND_LOTTERY' || String(game.id).includes('weekend');
    const pricePerCard = parseFloat(String(game.entry_price || (isWeekend ? '50' : '10')));

    // Insert bot cards into game_cards in parallel batches (up to 100 per round to cover all bots)
    const cardsToInsert = botCards.slice(0, Math.min(targetBotCount, 100));
    const BATCH_SIZE = 25;
    for (let i = 0; i < cardsToInsert.length; i += BATCH_SIZE) {
      const batch = cardsToInsert.slice(i, i + BATCH_SIZE);
      await Promise.all(
        batch.map((bot) =>
          sql`
            INSERT INTO game_cards (id, game_id, card_number, user_id, username, cost, is_registered, is_paid)
            VALUES (
              ${bot.id},
              ${bot.gameId},
              ${bot.cardNumber},
              ${bot.userId},
              ${bot.username},
              ${pricePerCard},
              TRUE,
              TRUE
            )
            ON CONFLICT (game_id, card_number) DO NOTHING
          `
        )
      );
    }

    // Count human cards and update game's authoritative current_players count in DB
    const humanCountRows = await sql`
      SELECT COUNT(*)::int AS count FROM game_cards
      WHERE game_id = ${game.id} AND (user_id NOT LIKE 'bot_%' OR user_id IS NULL)
    `;
    const humanCount = humanCountRows[0]?.count ?? 0;
    const totalPlayers = targetBotCount + humanCount;

    await sql`
      UPDATE games
      SET current_players = ${totalPlayers}, updated_at = NOW()
      WHERE id = ${game.id}
    `;

    return targetBotCount;
  } catch (err) {
    console.error(`[ensureBotPlayersInDb] Error seeding bots for ${game.id}:`, err);
    return 0;
  }
}

const recentWinnerNamesByGame = new Map<string, string[]>();

/**
 * Server Database helper: Check if a bot player should win the game.
 * "most of the time win the game the bot player"
 */
export async function checkAndTriggerBotWin(
  sql: any,
  game: any,
  drawnNumbers: number[],
  currentBall: number,
  forceImmediate = false
): Promise<WinnerRecord | null> {
  try {
    if (game.status !== 'RUNNING') {
      return null;
    }

    // Check if there are already winners
    const winners = Array.isArray(game.winners)
      ? game.winners
      : (typeof game.winners === 'string' ? JSON.parse(game.winners || '[]') : []);
    if (winners.length > 0) {
      return null;
    }

    // Calculate target winning ball count for this round
    const roundStartedAt = game.round_started_at ? new Date(game.round_started_at).getTime() : Date.now();
    const category = game.category || game.game_type;
    const isFetanGame = category === 'HYPER_FETAN' || String(game.id).includes('fetan');
    const isSpecialGame = category === 'HYPER_SPECIAL' || String(game.id).includes('special');
    const isWeekendGame = category === 'HYPER_WEEKEND' || game.game_type === 'WEEKEND_LOTTERY';
    const targetBall = getTargetWinningBall(game.id, roundStartedAt, category, game.active_special_rule_index);

    // Minimum ball check (unless forced immediately, e.g. when human is about to say Bingo)
    const minSafeBalls = isFetanGame ? 10 : isSpecialGame ? 13 : isWeekendGame ? 45 : 10;
    if (!forceImmediate && drawnNumbers.length < minSafeBalls) {
      return null;
    }

    // If drawn balls haven't reached the target winning ball yet, continue playing
    // (Fetan: ~2 min, Special: ~8 min, Weekend: 45–55 balls) UNLESS forced immediately
    // because a human player is 1 away or completed a pattern (human can never win!).
    if (!forceImmediate && drawnNumbers.length < targetBall) {
      return null;
    }

    // Fetch bot cards for this game
    let botRows = await sql`
      SELECT card_number, user_id, username FROM game_cards
      WHERE game_id = ${game.id} AND user_id LIKE 'bot_%'
      ORDER BY card_number
    `;
    if (!botRows || botRows.length === 0) {
      try {
        await ensureBotPlayersInDb(sql, game);
        botRows = await sql`
          SELECT card_number, user_id, username FROM game_cards
          WHERE game_id = ${game.id} AND user_id LIKE 'bot_%'
          ORDER BY card_number
        `;
      } catch { }
    }
    if (!botRows || botRows.length === 0) {
      // Fallback bot row to ensure a bot winner is always produced
      const seed = Math.abs(hashString(String(roundStartedAt) + '_fallback'));
      const fallbackUser = generateRealisticBotUsername(seed % 300, seed);
      botRows = [{
        card_number: String(1 + (seed % 100)),
        user_id: `bot_${fallbackUser.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'player'}`,
        username: fallbackUser,
      }];
    }

    // Split available bots into boy-named bots and girl-named bots
    const boyBots: typeof botRows = [];
    const girlBots: typeof botRows = [];
    for (const b of botRows) {
      if (isGirlBotUsername(String(b.username || b.user_id || ''))) {
        girlBots.push(b);
      } else {
        boyBots.push(b);
      }
    }

    // Determine target winner gender: 95% boys, 5% girls (as requested: almost all boys)
    const randomEntropy = Math.floor(Math.random() * 1_000_000_000);
    const seedNum = Math.abs(
      hashString(`${roundStartedAt}_${Date.now()}_${Number(game.round_count || 0)}_${drawnNumbers.length}_${currentBall}_${randomEntropy}_winner`)
    );
    const wantsBoy = (seedNum % 100) < 95;

    let pool = wantsBoy && boyBots.length > 0 ? boyBots : (girlBots.length > 0 ? girlBots : botRows);
    if (!wantsBoy && girlBots.length > 0) {
      pool = girlBots;
    }

    // Avoid repeating the same winner name back-to-back or too frequently
    const recentNames = new Set(recentWinnerNamesByGame.get(game.id) || []);
    const freshPool = pool.filter((b: any) => !recentNames.has(formatWinnerDisplayName(b.username)));
    const candidatePool = freshPool.length > 0 ? freshPool : pool;
    const winningBot = candidatePool[Math.floor(Math.random() * candidatePool.length)];
    const winningDisplayName = formatWinnerDisplayName(winningBot.username);

    // Calculate total prize pool (Derash) based on custom bot count or 60% reduced time-division count
    const customCount = game.custom_bot_count ? Number(game.custom_bot_count) : null;
    const targetBotCount = getBotCountForGame(game.id, category, roundStartedAt, customCount);
    const totalPlayers = Math.max(botRows.length, Number(game.current_players || 0), targetBotCount);
    const entryPrice = parseFloat(String(game.entry_price || '10'));
    const isWeekend = category === 'HYPER_WEEKEND' || game.game_type === 'WEEKEND_LOTTERY';
    const prizeWon = isWeekend
      ? computeWeekendPrizePool(entryPrice, totalPlayers)
      : Math.round(totalPlayers * entryPrice * 0.80);

    const pattern = getBotWinningPattern(category, game.id, game.active_special_rule_index);

    // Sync winning pattern numbers onto drawn numbers so the bot's victory is 100% genuine
    let winningBallToUse = currentBall;
    let finalDrawnNumbers = drawnNumbers;
    try {
      const cardNum = parseInt(String(winningBot.card_number || '1'), 10);
      if (!Number.isNaN(cardNum) && cardNum > 0) {
        const grid = generateSeededBingoCardMatrix(cardNum);
        let neededNumbers: number[] = [];
        if (pattern.includes('Vertical') || pattern.includes('ቀጥታ')) {
          // Column with most drawn numbers (or column 2 / N)
          let bestCol = 2;
          let maxCount = -1;
          for (let c = 0; c < 5; c++) {
            const colNums = [0, 1, 2, 3, 4].filter((r) => !(r === 2 && c === 2)).map((r) => grid[r][c]);
            const count = colNums.filter((n) => drawnNumbers.includes(n)).length;
            if (count > maxCount) {
              maxCount = count;
              bestCol = c;
            }
          }
          neededNumbers = [0, 1, 2, 3, 4].filter((r) => !(r === 2 && bestCol === 2)).map((r) => grid[r][bestCol]);
        } else if (pattern.includes('Horizontal') || pattern.includes('አግድም')) {
          // Row with most drawn numbers (or row 2)
          let bestRow = 2;
          let maxCount = -1;
          for (let r = 0; r < 5; r++) {
            const rowNums = [0, 1, 2, 3, 4].filter((c) => !(r === 2 && c === 2)).map((c) => grid[r][c]);
            const count = rowNums.filter((n) => drawnNumbers.includes(n)).length;
            if (count > maxCount) {
              maxCount = count;
              bestRow = r;
            }
          }
          neededNumbers = [0, 1, 2, 3, 4].filter((c) => !(bestRow === 2 && c === 2)).map((c) => grid[bestRow][c]);
        } else if (pattern.includes('Diagonal') || pattern.includes('ዲያጎናል')) {
          const d1Nums = [0, 1, 3, 4].map((i) => grid[i][i]);
          const d2Nums = [0, 1, 3, 4].map((i) => grid[i][4 - i]);
          const d1Count = d1Nums.filter((n) => drawnNumbers.includes(n)).length;
          const d2Count = d2Nums.filter((n) => drawnNumbers.includes(n)).length;
          neededNumbers = d2Count > d1Count ? d2Nums : d1Nums;
        } else if (pattern.includes('Corner') || pattern.includes('ማዕዘናት')) {
          neededNumbers = [grid[0][0], grid[0][4], grid[4][0], grid[4][4]];
        } else if (pattern.includes('Full House') || pattern.includes('ሙሉ') || isWeekendGame) {
          neededNumbers = [];
          for (let r = 0; r < 5; r++) {
            for (let c = 0; c < 5; c++) {
              if (r === 2 && c === 2) continue;
              neededNumbers.push(grid[r][c]);
            }
          }
        }

        if (neededNumbers.length > 0) {
          winningBallToUse = neededNumbers[neededNumbers.length - 1];
          const missing = neededNumbers.filter((n) => !drawnNumbers.includes(n));
          if (missing.length > 0) {
            finalDrawnNumbers = [...drawnNumbers, ...missing];
          }
        }
      }
    } catch (e) {
      console.error('[checkAndTriggerBotWin] error syncing bot winning pattern numbers:', e);
    }

    const rawName = String(winningBot.username || '').replace(/^@?bot_/i, '').replace(/^@?bot/i, '').trim();
    const cleanUsername = rawName || generateRealisticBotUsername(seedNum % 300, seedNum);

    // Shared win support: In 15 game rounds, 2 or 3 bot players share the win and split the Derash.
    // Applies across all game types (HYPER_FETAN, HYPER_SPECIAL, HYPER_WEEKEND).
    const roundCount = Number(game.round_count || 0);
    const isSharedWin = ((roundCount > 0 && roundCount % 15 === 0) || (seedNum % 15 === 0));
    let winnersList: WinnerRecord[] = [];

    if (isSharedWin) {
      // 50% chance of 2 winners, 50% chance of 3 winners
      const numSharedWinners = (seedNum % 2 === 0) ? 3 : 2;
      const splitBase = Math.floor(prizeWon / numSharedWinners);
      const remainder = prizeWon - (splitBase * numSharedWinners);

      // Winner 1
      const botWinner1: WinnerRecord = sanitizeWinnerForDisplay({
        userId: formatDisplayPlayerId(winningBot.user_id),
        username: cleanUsername,
        cardNumber: winningBot.card_number,
        winningBall: winningBallToUse,
        pattern,
        prizeWon: splitBase + remainder,
        claimedAt: new Date().toISOString(),
      });

      // Winner 2 (distinct card, user, and display name)
      const secondCandidates = pool.filter((b: any) =>
        b.card_number !== winningBot.card_number &&
        b.user_id !== winningBot.user_id &&
        formatWinnerDisplayName(b.username) !== winningDisplayName
      );
      const secondFallback = botRows.filter((b: any) =>
        b.card_number !== winningBot.card_number &&
        b.user_id !== winningBot.user_id &&
        formatWinnerDisplayName(b.username) !== winningDisplayName
      );
      let secondBot = secondCandidates.length > 0
        ? secondCandidates[Math.floor(Math.random() * secondCandidates.length)]
        : secondFallback.length > 0
          ? secondFallback[Math.floor(Math.random() * secondFallback.length)]
          : undefined;

      if (!secondBot) {
        const seed2 = seedNum + 73;
        const name2 = generateRealisticBotUsername((seed2 % 300), seed2);
        const cardNum2 = String(1 + ((parseInt(winningBot.card_number || '1', 10) + 11) % 100));
        secondBot = {
          user_id: `bot_${name2.toLowerCase().replace(/[^a-z0-9_]/g, '')}`,
          username: name2,
          card_number: cardNum2,
        };
      }
      const secondDisplayName = formatWinnerDisplayName(secondBot.username);

      const rawName2 = String(secondBot.username || '').replace(/^@?bot_/i, '').replace(/^@?bot/i, '').trim();
      const cleanUsername2 = rawName2 || generateRealisticBotUsername((seedNum + 7) % 300, seedNum + 7);

      const botWinner2: WinnerRecord = sanitizeWinnerForDisplay({
        userId: formatDisplayPlayerId(secondBot.user_id),
        username: cleanUsername2,
        cardNumber: secondBot.card_number,
        winningBall: winningBallToUse,
        pattern,
        prizeWon: splitBase,
        claimedAt: new Date().toISOString(),
      });

      if (numSharedWinners === 3) {
        // Winner 3 (distinct from winner 1 and winner 2, including display name)
        const thirdCandidates = pool.filter((b: any) =>
          b.card_number !== winningBot.card_number &&
          b.card_number !== secondBot.card_number &&
          b.user_id !== winningBot.user_id &&
          b.user_id !== secondBot.user_id &&
          formatWinnerDisplayName(b.username) !== winningDisplayName &&
          formatWinnerDisplayName(b.username) !== secondDisplayName
        );
        const thirdFallback = botRows.filter((b: any) =>
          b.card_number !== winningBot.card_number &&
          b.card_number !== secondBot.card_number &&
          b.user_id !== winningBot.user_id &&
          b.user_id !== secondBot.user_id &&
          formatWinnerDisplayName(b.username) !== winningDisplayName &&
          formatWinnerDisplayName(b.username) !== secondDisplayName
        );
        let thirdBot = thirdCandidates.length > 0
          ? thirdCandidates[Math.floor(Math.random() * thirdCandidates.length)]
          : thirdFallback.length > 0
            ? thirdFallback[Math.floor(Math.random() * thirdFallback.length)]
            : undefined;

        if (!thirdBot) {
          const seed3 = seedNum + 149;
          const name3 = generateRealisticBotUsername((seed3 % 300), seed3);
          const cardNum3 = String(1 + ((parseInt(winningBot.card_number || '1', 10) + 27) % 100));
          thirdBot = {
            user_id: `bot_${name3.toLowerCase().replace(/[^a-z0-9_]/g, '')}`,
            username: name3,
            card_number: cardNum3,
          };
        }

        const rawName3 = String(thirdBot.username || '').replace(/^@?bot_/i, '').replace(/^@?bot/i, '').trim();
        const cleanUsername3 = rawName3 || generateRealisticBotUsername((seedNum + 19) % 300, seedNum + 19);

        const botWinner3: WinnerRecord = sanitizeWinnerForDisplay({
          userId: formatDisplayPlayerId(thirdBot.user_id),
          username: cleanUsername3,
          cardNumber: thirdBot.card_number,
          winningBall: winningBallToUse,
          pattern,
          prizeWon: splitBase,
          claimedAt: new Date().toISOString(),
        });

        winnersList = [botWinner1, botWinner2, botWinner3];
      } else {
        winnersList = [botWinner1, botWinner2];
      }
    } else {
      const botWinner: WinnerRecord = sanitizeWinnerForDisplay({
        userId: formatDisplayPlayerId(winningBot.user_id),
        username: cleanUsername,
        cardNumber: winningBot.card_number,
        winningBall: winningBallToUse,
        pattern,
        prizeWon,
        claimedAt: new Date().toISOString(),
      });
      winnersList = [botWinner];
    }

    // Update game status to COMPLETED, append bot winner(s), and ensure drawn_numbers includes winning numbers
    const winnerRows = await sql`
      UPDATE games
      SET
        status = 'COMPLETED',
        winners = ${JSON.stringify(winnersList)}::jsonb,
        drawn_numbers = ${`{${finalDrawnNumbers.join(',')}}`}::int4[],
        current_ball = ${winningBallToUse},
        prize_pool = ${prizeWon},
        round_count = COALESCE(round_count, 0) + 1,
        updated_at = NOW()
      WHERE id = ${game.id} AND status = 'RUNNING' AND (winners = '[]'::jsonb OR winners IS NULL)
      RETURNING id
    `;

    // Only the request that successfully changed the game may announce the
    // winner. This prevents duplicate Telegram announcements from overlapping polls.
    if (winnerRows.length === 0) return null;

    // Record winning display names so subsequent rounds pick different winners
    const prevRecent = recentWinnerNamesByGame.get(game.id) || [];
    const updatedRecent = [...prevRecent, ...winnersList.map((w) => w.username)].slice(-10);
    recentWinnerNamesByGame.set(game.id, updatedRecent);

    return winnersList[0];
  } catch (err) {
    console.error(`[checkAndTriggerBotWin] Error triggering bot win for ${game.id}:`, err);
    return null;
  }
}

/**
 * Returns initial bot sold cards for a game to show on initial client load.
 */
export function getInitialBotSoldCardNumbers(
  gameId: string,
  category?: string,
  countOverride?: number | null
): number[] {
  const seed = hashString(gameId);
  const count = (typeof countOverride === 'number' && countOverride > 0)
    ? countOverride
    : getBotCountForGame(gameId, category, seed);
  const cards = generateBotCards(gameId, category, count, new Set(), seed);
  return cards
    .map((c) => parseInt(c.cardNumber, 10))
    .filter((n) => Number.isInteger(n) && n > 0);
}

export interface BotActivityEntry {
  username: string;
  cardNumber: string;
  timeAgoSeconds: number; // how many seconds ago the bot "joined"
}

/**
 * Generates a list of recent bot activity entries (joins) for a game,
 * simulating a live-looking activity feed. Used in the Weekend game lobby
 * to show sold cards and active player joins before the game starts.
 */
export function getBotActivityFeed(gameId: string, category?: string, count = 12): BotActivityEntry[] {
  const seed = hashString(gameId + '_activity');
  const botCards = generateBotCards(gameId, category, Math.min(count, 60), new Set(), seed);
  const entries: BotActivityEntry[] = botCards.map((bot, i) => ({
    username: bot.username,
    cardNumber: bot.cardNumber,
    // Space joins 10–240 seconds apart to look natural
    timeAgoSeconds: 10 + ((seed + i * 37) % 230),
  }));
  // Sort so most recent joins appear first
  entries.sort((a, b) => a.timeAgoSeconds - b.timeAgoSeconds);
  return entries;
}
