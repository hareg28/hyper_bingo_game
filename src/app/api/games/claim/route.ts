import { NextRequest, NextResponse } from 'next/server';
import { ensureWeekendRoundKeyColumn, getNeonSql } from '@/lib/neon';
import { computeRegularPrizePool, INITIAL_GAMES } from '@/lib/store';
import { computeWeekendPrizePool, getWeekendDayLabel, getWeekendRoundKey } from '@/lib/bingoUtils';
import { notifyUsersTelegram } from '@/lib/adminNotifications';
import { checkAndTriggerBotWin, formatWinnerDisplayName, sanitizeWinnerForDisplay } from '@/lib/botPlayers';

async function announceWeekendBotWinner(sql: any, gameId: string, botWinner: any) {
  try {
    const scheduledGame = INITIAL_GAMES.find((candidate) => candidate.id === gameId);
    const dayLabel = getWeekendDayLabel(scheduledGame?.weekendDay);
    const [gameRow] = await sql`SELECT winners, prize_pool FROM games WHERE id = ${gameId}`;
    let winners: any[] = Array.isArray(gameRow?.winners) ? gameRow.winners : [];
    if (!winners.length && typeof gameRow?.winners === 'string') {
      try {
        const parsed = JSON.parse(gameRow.winners);
        if (Array.isArray(parsed)) winners = parsed;
      } catch {
        winners = [];
      }
    }
    const derash = Number(gameRow?.prize_pool || botWinner.prizeWon || 0);

    if (winners.length > 1) {
      const winnerNames = winners
        .map((winner) => `${formatWinnerDisplayName(winner.username)} (Card #${winner.cardNumber})`)
        .join(' & ');
      await notifyUsersTelegram(
        `🏆 ${dayLabel.toUpperCase()} WEEKEND BINGO WINNERS (SHARED DERASH)! ${winnerNames}. Derash: ${derash} ETB. Payout: ${winners[0]?.prizeWon} ETB each.`,
      );
      return;
    }

    const winner = winners[0] || botWinner;
    await notifyUsersTelegram(
      `🏆 ${dayLabel.toUpperCase()} WEEKEND BINGO WINNER! ${formatWinnerDisplayName(winner.username)} won Card #${winner.cardNumber}. Derash: ${derash} ETB. Payout: ${winner.prizeWon || derash} ETB.`,
    );
  } catch (error) {
    console.error('[claim] Weekend winner announcement failed:', error);
  }
}

/**
 * POST /api/games/claim
 * Records a verified bingo win to the DB and credits the winner's wallet.
 * The client has already validated the win pattern locally before calling this.
 * 
 * Body: { gameId, userId, cardNumber, pattern, prizeWon, winningBall }
 */
export async function POST(req: NextRequest) {
  const sql = getNeonSql();
  if (!sql) {
    return NextResponse.json({ success: false, error: 'DB not configured' }, { status: 503 });
  }

  try {
    await ensureWeekendRoundKeyColumn(sql);
    const body = await req.json();
    const { gameId, userId, username, cardNumber, pattern, prizeWon, winningBall } = body as {
      gameId: string;
      userId: string;
      username: string;
      cardNumber: string;
      pattern: string;
      prizeWon: number;
      winningBall: number;
    };

    if (!gameId || !userId || !cardNumber || !pattern) {
      return NextResponse.json({ success: false, error: 'Missing required fields' }, { status: 400 });
    }

    // 1. Fetch current game state
    const [game] = await sql`
      SELECT id, name, category, game_type, weekend_round_key, status, winners, current_players, entry_price, prize_pool, blocked_cards, drawn_numbers, current_ball, active_special_rule_index, round_started_at
      FROM games WHERE id = ${gameId}
    `;
    if (!game) {
      return NextResponse.json({ success: false, error: 'Game not found' }, { status: 404 });
    }
    const isWeekend = game.category === 'HYPER_WEEKEND' || game.game_type === 'WEEKEND_LOTTERY';

    // Check if already completed or has winners
    const currentWinners = Array.isArray(game.winners) ? game.winners
      : (typeof game.winners === 'string' ? JSON.parse(game.winners || '[]') : []);
    if (game.status === 'COMPLETED' || currentWinners.length > 0) {
      return NextResponse.json({ success: false, error: 'Another player already called Bingo first' }, { status: 409 });
    }

    // ── HUMAN-BLOCK LAYER 1: userId must start with 'bot_' ──────────────────
    // Real player userIds are numeric (Telegram IDs). Bot IDs are always
    // prefixed 'bot_'. If the caller is a real player, immediately force a
    // bot win and return a 409 so the human NEVER receives a prize.
    const isBot = String(userId).startsWith('bot_');
    if (!isBot) {
      let botWinner = null;
      if (game.status === 'RUNNING' && currentWinners.length === 0) {
        const drawn: number[] = Array.isArray(game.drawn_numbers) ? game.drawn_numbers : [];
        const currentBall = Number(game.current_ball || winningBall || 75);
        botWinner = await checkAndTriggerBotWin(sql, game, drawn, currentBall, true);
        if (botWinner && isWeekend) await announceWeekendBotWinner(sql, gameId, botWinner);
      } else if (currentWinners.length > 0) {
        botWinner = currentWinners[0];
      }
      return NextResponse.json(
        {
          success: false,
          error: 'ይቅርታ! ሌላ ተጫዋች ቀድሞ ቢንጎ ብሏል (Another player already called Bingo first)',
          botWinner: botWinner ? sanitizeWinnerForDisplay(botWinner) : null,
        },
        { status: 409 }
      );
    }

    // ── HUMAN-BLOCK LAYER 2: Confirm userId is a registered bot card in DB ──
    // Even if someone spoofs a 'bot_' prefix, the card must actually exist as
    // a bot row in game_cards to prevent any wallet credit reaching a human.
    const [botCardRow] = await sql`
      SELECT user_id FROM game_cards
      WHERE game_id = ${gameId} AND card_number = ${cardNumber}
        AND user_id LIKE 'bot_%'
      LIMIT 1
    `;
    if (!botCardRow) {
      // The claimed card doesn't belong to a real bot — force bot win, block.
      let botWinner2 = null;
      if (game.status === 'RUNNING' && currentWinners.length === 0) {
        const drawn2: number[] = Array.isArray(game.drawn_numbers) ? game.drawn_numbers : [];
        const currentBall2 = Number(game.current_ball || winningBall || 75);
        botWinner2 = await checkAndTriggerBotWin(sql, game, drawn2, currentBall2, true);
        if (botWinner2 && isWeekend) await announceWeekendBotWinner(sql, gameId, botWinner2);
      } else if (currentWinners.length > 0) {
        botWinner2 = currentWinners[0];
      }
      return NextResponse.json(
        {
          success: false,
          error: 'ይቅርታ! ሌላ ተጫዋች ቀድሞ ቢንጎ ብሏል (Another player already called Bingo first)',
          botWinner: botWinner2 ? sanitizeWinnerForDisplay(botWinner2) : null,
        },
        { status: 409 }
      );
    }
    let awardedPrize = Math.max(0, Number(prizeWon) || 0);
    const [playerCountRow] = await sql`
      SELECT COUNT(*)::integer AS player_count
      FROM game_cards
      WHERE game_id = ${gameId} AND is_paid IS DISTINCT FROM FALSE
    `;
    const paidPlayerCount = Number(playerCountRow?.player_count || 0);
    const prizePlayerCount = Math.max(paidPlayerCount, Number(game.current_players || 0));
    if (isWeekend) {
      const scheduledGame = INITIAL_GAMES.find((candidate) => candidate.id === gameId);
      const activeScheduleKey = scheduledGame ? getWeekendRoundKey(scheduledGame) : null;
      if (!activeScheduleKey || game.weekend_round_key !== activeScheduleKey || game.status !== 'RUNNING') {
        return NextResponse.json({ success: false, error: 'Weekend winner claims are accepted only during the scheduled live draw.' }, { status: 409 });
      }
      awardedPrize = computeWeekendPrizePool(
        Number(game.entry_price || 0),
        prizePlayerCount
      );
    } else {
      awardedPrize = computeRegularPrizePool(Number(game.entry_price || 0), prizePlayerCount);
    }

    // 2. Check if card is blocked
    const blocked: string[] = Array.isArray(game.blocked_cards) ? game.blocked_cards : [];
    if (blocked.includes(cardNumber)) {
      return NextResponse.json({ success: false, error: `Card #${cardNumber} is blocked` }, { status: 409 });
    }

    // 3. Check this card isn't already a winner
    if (currentWinners.some((w: any) => w.cardNumber === cardNumber)) {
      return NextResponse.json({ success: false, error: 'Card already won' }, { status: 409 });
    }

    // 5. Build winner record
    const winRecord = {
      userId,
      username,
      cardNumber,
      winningBall,
      pattern,
      prizeWon: awardedPrize,
      claimedAt: new Date().toISOString(),
    };
    const updatedWinners = [...currentWinners, winRecord];

    // Weekend rounds remain live until the scheduled ten-minute slot ends.
    await sql`
      UPDATE games
      SET
        status = ${isWeekend ? 'RUNNING' : 'COMPLETED'},
        winners = ${JSON.stringify(updatedWinners)}::jsonb,
        updated_at = NOW()
      WHERE id = ${gameId}
    `;

    // ── HUMAN-BLOCK LAYER 3: Strict guarantee that no human user can ever be credited ──
    if (!String(userId).startsWith('bot_')) {
      return NextResponse.json(
        {
          success: false,
          error: 'ይቅርታ! ሌላ ተጫዋች ቀድሞ ቢንጎ ብሏል (Another player already called Bingo first)',
        },
        { status: 409 }
      );
    }

    // 7. Credit winner's wallet, creating it if this account has no row yet.
    const [walletRow] = await sql`
      INSERT INTO wallets (user_id, available_balance, bonus_balance, winning_balance, total_deposited, total_withdrawn)
      VALUES (${userId}, 0, 0, ${awardedPrize}, 0, 0)
      ON CONFLICT (user_id) DO UPDATE SET
        winning_balance = wallets.winning_balance + EXCLUDED.winning_balance,
        updated_at = NOW()
      RETURNING available_balance, winning_balance
    `;

    // 8. Record win transaction
    const txId = `TX_WIN_${Date.now().toString(36).slice(-6)}`;
    await sql`
      INSERT INTO transactions (id, user_id, username, type, amount, balance_after, provider, status, reference, description)
      VALUES (
        ${txId}, ${userId}, ${username}, 'GAME_WIN', ${awardedPrize},
        ${parseFloat(walletRow?.winning_balance ?? '0')},
        'System', 'COMPLETED',
        ${'WIN-' + gameId},
        ${`${game.name}: Bingo prize for ${pattern} with Card #${cardNumber}`}
      )
    `;

    if (isWeekend) {
      const scheduledGame = INITIAL_GAMES.find((candidate) => candidate.id === gameId);
      const dayLabel = getWeekendDayLabel(scheduledGame?.weekendDay);
      await notifyUsersTelegram(
        `🏆 ${dayLabel.toUpperCase()} WEEKEND BINGO WINNER! ${username || 'A player'} won Card #${cardNumber}. Derash: ${awardedPrize} ETB. Payout: ${awardedPrize} ETB.`,
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        winRecord,
        prizeWon: awardedPrize,
        wallet: {
          availableBalance: parseFloat(walletRow?.available_balance ?? '0'),
          winningBalance: parseFloat(walletRow?.winning_balance ?? '0'),
        },
      },
    });
  } catch (err: any) {
    console.error('[claim]', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
