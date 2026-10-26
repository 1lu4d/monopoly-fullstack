// Reusable rules. Every function mutates the (already cloned) state and
// pushes public events into ctx.events.
import { BOARD, BOARD_SIZE, isPurchasableAsset } from './board.js'
import { GameRuleError } from './errors.js'
import {
  activePlayerIds,
  countOwned,
  currentPlayer,
  currentPlayerId,
  ownerOf,
  ownsFullSet
} from './selectors.js'

export const START_CASH = 1500
export const GO_SALARY = 200
export const JAIL_TILE = 10
export const JAIL_FINE = 50
export const MAX_JAIL_TURNS = 3
export const MAX_DOUBLES = 3
const TAXES = { incometax: 200, '100tax': 100 }

export const rollDie = (rng) => 1 + Math.floor(rng() * 6)

export function computeRent(state, tile, ownerId, dice) {
  if (tile.type === 'plane') {
    return 25 * 2 ** (countOwned(state, ownerId, 'plane') - 1)
  }
  if (tile.type === 'company') {
    const multiplier = countOwned(state, ownerId, 'company') === 2 ? 10 : 4
    return multiplier * (dice[0] + dice[1])
  }
  if (tile.type === 'property') {
    console.log(tile)
  }
  // TODO: houses / hotels -> tile.rent[buildings]
  const base = tile.rent[0]
  return ownsFullSet(state, ownerId, tile.color) ? base * 2 : base
}

// Takes money from a player. If they can't pay, the game enters the DEBT phase.
// resume = { steps }: a move that must happen once the debt is paid
export function charge(
  state,
  ctx,
  playerId,
  amount,
  creditorId = null,
  resume = null
) {
  const player = state.players[playerId]
  if (player.cash >= amount) {
    player.cash -= amount
    if (creditorId) state.players[creditorId].cash += amount
    return true
  }
  state.debt = { playerId, amount, creditorId, resume }
  state.phase = 'DEBT'
  ctx.events.push({ type: 'DEBT_CREATED', playerId, amount, creditorId })
  return false
}

// Called after the debtor raised cash (e.g. sold an asset)
export function settleDebt(state, ctx) {
  const { debt } = state
  if (!debt || state.players[debt.playerId].cash < debt.amount) return false
  state.players[debt.playerId].cash -= debt.amount
  if (debt.creditorId) state.players[debt.creditorId].cash += debt.amount
  state.debt = null
  state.phase = 'ACTION'
  const { playerId, amount, creditorId } = debt
  ctx.events.push({ type: 'DEBT_PAID', playerId, amount, creditorId })
  // a move that was waiting for the debt (jail fine after the 3rd failed roll)
  if (debt.resume) {
    moveAndResolve(state, ctx, state.players[playerId], debt.resume.steps)
  }
  return true
}

export function sendToJail(state, ctx, player) {
  player.pos = JAIL_TILE
  player.jail = { turns: 0 }
  state.extraRoll = false
  state.doubles = 0
  ctx.events.push({ type: 'SENT_TO_JAIL', playerId: player.id })
}

export function leaveJail(ctx, player, reason) {
  player.jail = null
  ctx.events.push({ type: 'LEFT_JAIL', playerId: player.id, reason })
}

export function moveAndResolve(state, ctx, player, steps) {
  const from = player.pos
  const target = from + steps
  if (target >= BOARD_SIZE) {
    player.cash += GO_SALARY
    ctx.events.push({ type: 'PASSED_GO', playerId: player.id })
  }
  player.pos = target % BOARD_SIZE
  ctx.events.push({ type: 'MOVED', playerId: player.id, from, to: player.pos })
  resolveLanding(state, ctx, player)
}

export function resolveLanding(state, ctx, player) {
  const tile = BOARD[player.pos]
  if (isPurchasableAsset(tile)) {
    const ownerId = ownerOf(state, tile.id)
    if (ownerId && ownerId !== player.id) {
      const amount = computeRent(state, tile, ownerId, state.dice)
      ctx.events.push({
        type: 'RENT_CHARGED',
        from: player.id,
        to: ownerId,
        tileId: tile.id,
        amount
      })
      charge(state, ctx, player.id, amount, ownerId)
    }
    return
  }
  if (TAXES[tile.type]) {
    const amount = TAXES[tile.type]
    ctx.events.push({
      type: 'TAX_CHARGED',
      playerId: player.id,
      tileId: tile.id,
      amount
    })
    charge(state, ctx, player.id, amount)
  } else if (tile.type === 'gotojail') {
    sendToJail(state, ctx, player)
  }
  // TODO: chance / chest cards
}

export function rollInJail(state, ctx, player, isDouble) {
  const steps = state.dice[0] + state.dice[1]
  if (isDouble) {
    leaveJail(ctx, player, 'doubles')
    return moveAndResolve(state, ctx, player, steps) // no extra roll
  }
  player.jail.turns += 1
  if (player.jail.turns < MAX_JAIL_TURNS) return
  // third failed attempt: pay the fine, leave and move.
  // If the fine can't be paid the game goes to DEBT; the move is resumed
  // automatically once the debt is settled (see settleDebt).
  leaveJail(ctx, player, 'max_attempts')
  if (charge(state, ctx, player.id, JAIL_FINE, null, { steps })) {
    moveAndResolve(state, ctx, player, steps)
  }
}

// Ways to leave jail BEFORE rolling (only possible in the ROLL phase, so never
// after a failed jail roll). Each method validates and pays its own price.
// To add a new way: add a method here + an action in actions.js.
const JAIL_EXITS = {
  fine(player) {
    if (player.cash < JAIL_FINE) throw new GameRuleError('INSUFFICIENT_CASH')
    player.cash -= JAIL_FINE
  },
  card(player) {
    if (player.jailCards < 1) throw new GameRuleError('NO_JAIL_CARD')
    player.jailCards -= 1
    // TODO(cards): return the card to the bottom of its deck in state.secret
  }
}

export function exitJailBeforeRoll(state, ctx, method) {
  if (state.phase !== 'ROLL') throw new GameRuleError('WRONG_PHASE')
  const player = currentPlayer(state)
  if (!player.jail) throw new GameRuleError('NOT_IN_JAIL')
  JAIL_EXITS[method](player)
  leaveJail(ctx, player, method) // the player then rolls as usual (doubles included)
}

export function advanceTurn(state) {
  do {
    state.turn = (state.turn + 1) % state.order.length
  } while (state.players[currentPlayerId(state)].bankrupt)
  state.phase = 'ROLL'
  state.extraRoll = false
  state.doubles = 0
}

export function checkGameOver(state, ctx) {
  const alive = activePlayerIds(state)
  if (alive.length > 1) return false
  state.phase = 'GAME_OVER'
  state.winnerId = alive[0]
  ctx.events.push({ type: 'GAME_OVER', winnerId: alive[0] })
  return true
}
