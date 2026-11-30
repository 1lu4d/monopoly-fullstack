import { ACTIONS } from '@monopoly/shared'
import { BOARD, isPurchasableAsset } from './board.js'
import { GameRuleError, allowed } from './errors.js'
import { assertCanStartAuction, passAuction, placeBid, startAuction } from './auction.js'
import { acceptTrade, cancelTrade, counterTrade, createTrade, declineTrade } from './trades.js'
import { rulesOf } from './settings.js'
import { assertCanBuild, assertCanSellBuilding, hasBuildingsInSet, sellPrice } from './buildings.js'
import {
  buildingLevel,
  currentPlayer,
  currentPlayerId,
  ownerOf,
  tilesOwnedBy
} from './selectors.js'
import {
  MAX_DOUBLES,
  advanceTurn,
  checkGameOver,
  exitJailBeforeRoll,
  moveAndResolve,
  rollDie,
  rollInJail,
  sendToJail,
  settleDebt
} from './rules.js'

const requirePhase = (state, ...phases) => {
  if (!phases.includes(state.phase)) throw new GameRuleError('WRONG_PHASE')
}

function assetFromAction(action) {
  const tileId = action.payload?.tileId
  const tile = Number.isInteger(tileId) ? BOARD[tileId] : null
  if (!tile || !isPurchasableAsset(tile)) {
    throw new GameRuleError('NOT_PURCHASABLE_ASSET')
  }
  return tile
}

// who: 'current' = only the player whose turn it is.
// who: 'any'     = any player of the game (auction bids; trades later) - the action itself
//                  must check that this player may act right now.
export const actions = {
  [ACTIONS.ROLL_DICE]: {
    who: 'current',
    run(state, _action, ctx) {
      requirePhase(state, 'ROLL')
      const player = currentPlayer(state)
      const dice = [rollDie(ctx.rng), rollDie(ctx.rng)]
      const isDouble = dice[0] === dice[1]
      state.dice = dice
      state.phase = 'ACTION'
      state.extraRoll = false
      state.hasBought = false // a new roll is a new landing -> one purchase allowed again
      state.auctioned = false // ... and one auction
      ctx.events.push({ type: 'DICE_ROLLED', playerId: player.id, dice })

      if (player.jail) return rollInJail(state, ctx, player, isDouble)

      state.doubles = isDouble ? state.doubles + 1 : 0
      if (state.doubles === MAX_DOUBLES) return sendToJail(state, ctx, player)
      moveAndResolve(state, ctx, player, dice[0] + dice[1])
      if (isDouble && !player.jail) state.extraRoll = true
    }
  },

  [ACTIONS.PAY_JAIL_FINE]: {
    who: 'current',
    run: (state, _action, ctx) => exitJailBeforeRoll(state, ctx, 'fine')
  },

  [ACTIONS.USE_JAIL_CARD]: {
    who: 'current',
    run: (state, _action, ctx) => exitJailBeforeRoll(state, ctx, 'card')
  },

  [ACTIONS.BUY_ASSET]: {
    who: 'current',
    run(state, action, ctx) {
      requirePhase(state, 'ACTION')
      const player = currentPlayer(state)
      const tile = assetFromAction(action)
      if (player.pos !== tile.id) throw new GameRuleError('NOT_LANDED_ON_ASSET')
      if (state.hasBought) throw new GameRuleError('ALREADY_BOUGHT')
      if (state.auctioned) throw new GameRuleError('ALREADY_AUCTIONED')
      if (ownerOf(state, tile.id)) throw new GameRuleError('ASSET_OWNED')
      if (player.cash < tile.price) throw new GameRuleError('INSUFFICIENT_CASH')
      player.cash -= tile.price
      state.owners[tile.id] = player.id
      state.hasBought = true
      ctx.events.push({
        type: 'ASSET_BOUGHT',
        playerId: player.id,
        tileId: tile.id,
        price: tile.price
      })
    }
  },

  [ACTIONS.SELL_ASSET]: {
    who: 'current',
    run(state, action, ctx) {
      // also in ROLL: e.g. a player in jail needs cash for the fine BEFORE rolling
      requirePhase(state, 'ROLL', 'ACTION', 'DEBT')
      const player = currentPlayer(state)
      const tile = assetFromAction(action)
      if (ownerOf(state, tile.id) !== player.id) {
        throw new GameRuleError('NOT_OWNER')
      }
      // all houses / hotels of the colour set must be sold first
      if (hasBuildingsInSet(state, tile)) throw new GameRuleError('HAS_BUILDINGS')
      const amount = Math.floor(tile.price / 2)
      delete state.owners[tile.id]
      player.cash += amount
      ctx.events.push({
        type: 'ASSET_SOLD',
        playerId: player.id,
        tileId: tile.id,
        amount
      })
      settleDebt(state, ctx) // no-op unless the player is in debt
    }
  },

  [ACTIONS.BUILD]: {
    who: 'current',
    run(state, action, ctx) {
      requirePhase(state, 'ROLL', 'ACTION')
      const player = currentPlayer(state)
      const tile = assetFromAction(action)
      assertCanBuild(state, player.id, tile.id)
      player.cash -= tile.housecost
      state.buildings ??= {}
      state.buildings[tile.id] = buildingLevel(state, tile.id) + 1
      ctx.events.push({
        type: 'BUILDING_BUILT',
        playerId: player.id,
        tileId: tile.id,
        level: state.buildings[tile.id],
        cost: tile.housecost
      })
    }
  },

  [ACTIONS.SELL_BUILDING]: {
    who: 'current',
    run(state, action, ctx) {
      requirePhase(state, 'ROLL', 'ACTION', 'DEBT')
      const player = currentPlayer(state)
      const tile = assetFromAction(action)
      assertCanSellBuilding(state, player.id, tile.id)
      const level = buildingLevel(state, tile.id) - 1
      if (level === 0) delete state.buildings[tile.id]
      else state.buildings[tile.id] = level
      const amount = sellPrice(tile)
      player.cash += amount
      ctx.events.push({
        type: 'BUILDING_SOLD',
        playerId: player.id,
        tileId: tile.id,
        level,
        amount
      })
      settleDebt(state, ctx) // no-op unless the player is in debt
    }
  },

  [ACTIONS.DECLARE_BANKRUPTCY]: {
    who: 'current',
    run(state, _action, ctx) {
      requirePhase(state, 'DEBT')
      const { playerId, creditorId } = state.debt
      const player = state.players[playerId]
      // creditor inherits cash and assets; with no creditor assets go back to the bank
      for (const tileId of tilesOwnedBy(state, playerId)) {
        if (state.buildings) delete state.buildings[tileId] // buildings go back to the bank
        if (creditorId) state.owners[tileId] = creditorId
        else delete state.owners[tileId]
      }
      if (creditorId) state.players[creditorId].cash += player.cash
      player.cash = 0
      player.jail = null
      player.bankrupt = true
      state.debt = null
      ctx.events.push({ type: 'BANKRUPT', playerId, creditorId })
      if (checkGameOver(state, ctx)) return
      advanceTurn(state)
      ctx.events.push({
        type: 'TURN_ENDED',
        playerId,
        nextPlayerId: currentPlayerId(state)
      })
    }
  },

  [ACTIONS.START_AUCTION]: {
    who: 'current',
    run(state, _action, ctx) {
      requirePhase(state, 'ACTION')
      assertCanStartAuction(state, currentPlayerId(state))
      startAuction(state, ctx)
    }
  },

  [ACTIONS.AUCTION_BID]: {
    who: 'any',
    run(state, action, ctx) {
      requirePhase(state, 'AUCTION')
      placeBid(state, ctx, ctx.playerId, action.payload?.raise)
    }
  },

  [ACTIONS.AUCTION_PASS]: {
    who: 'any',
    run(state, _action, ctx) {
      requirePhase(state, 'AUCTION')
      passAuction(state, ctx, ctx.playerId)
    }
  },

  // Trades: any player, any time (no turn / phase rules) except during an auction.
  [ACTIONS.TRADE_CREATE]: {
    who: 'any',
    run(state, action, ctx) {
      createTrade(state, ctx, ctx.playerId, action.payload)
    }
  },

  [ACTIONS.TRADE_ACCEPT]: {
    who: 'any',
    run(state, action, ctx) {
      acceptTrade(state, ctx, ctx.playerId, action.payload?.tradeId)
      settleDebt(state, ctx) // money from a trade may pay off a debt (no-op otherwise)
    }
  },

  [ACTIONS.TRADE_DECLINE]: {
    who: 'any',
    run(state, action, ctx) {
      declineTrade(state, ctx, ctx.playerId, action.payload?.tradeId)
    }
  },

  [ACTIONS.TRADE_COUNTER]: {
    who: 'any',
    run(state, action, ctx) {
      counterTrade(state, ctx, ctx.playerId, action.payload?.tradeId, action.payload)
    }
  },

  [ACTIONS.TRADE_CANCEL]: {
    who: 'any',
    run(state, action, ctx) {
      cancelTrade(state, ctx, ctx.playerId, action.payload?.tradeId)
    }
  },

  [ACTIONS.END_TURN]: {
    who: 'current',
    run(state, _action, ctx) {
      requirePhase(state, 'ACTION')
      const playerId = currentPlayerId(state)
      // Leaving an unowned property you stand on without buying it = refusing it -> auction.
      // (The turn is NOT ended; the player presses "end turn" again once the auction is over.)
      // (only when the room's rules make the auction mandatory; otherwise the property stays unowned)
      if (rulesOf(state).auctionMandatory !== false && allowed(assertCanStartAuction, state, playerId)) {
        return startAuction(state, ctx)
      }
      if (state.extraRoll) {
        // rolled doubles: same player rolls again
        state.extraRoll = false
        state.phase = 'ROLL'
        ctx.events.push({ type: 'EXTRA_ROLL', playerId })
        return
      }
      advanceTurn(state)
      ctx.events.push({
        type: 'TURN_ENDED',
        playerId,
        nextPlayerId: currentPlayerId(state)
      })
    }
  }
}
