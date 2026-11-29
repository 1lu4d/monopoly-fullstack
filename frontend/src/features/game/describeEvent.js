import { cardText } from '../../lib/i18n.js';

const eventNames = {
  DICE_ROLLED: 'бросил кубики',
  PLAYER_LEFT: 'исключён из игры: нет соединения',
  PLAYER_JOINED: 'вошёл в игру',
  PASSED_GO: 'прошёл через старт и получил $200',
  MOVED: 'переместился по полю',
  SENT_TO_JAIL: 'отправлен в тюрьму',
  LEFT_JAIL: 'вышел из тюрьмы',
  RENT_CHARGED: 'заплатил аренду',
  TAX_CHARGED: 'заплатил налог',
  ASSET_BOUGHT: 'купил актив',
  ASSET_SOLD: 'продал актив',
  BUILDING_BUILT: 'построил',
  BUILDING_SOLD: 'продал',
  AUCTION_STARTED: 'начал аукцион',
  AUCTION_BID: 'делает ставку',
  AUCTION_PASSED: 'пасует',
  AUCTION_WON: 'выиграл аукцион',
  AUCTION_UNSOLD: 'аукцион завершён без ставок',
  TRADE_CREATED: 'предложил обмен',
  TRADE_ACCEPTED: 'обмен принят',
  TRADE_DECLINED: 'отклонил обмен',
  TRADE_CANCELLED: 'обмен отменён',
  DEBT_CREATED: 'получил долг',
  DEBT_PAID: 'погасил долг',
  BANKRUPT: 'объявил банкротство',
  TURN_ENDED: 'завершил ход',
  CARD_DRAWN: 'вытянул карточку',
  EXTRA_ROLL: 'выбросил дубль и ходит ещё раз',
  GAME_OVER: 'победил в игре',
};

export function describeEvent(event, players, assets) {
  const playerName = players[event.playerId]?.name;
  const prefix = playerName ? `${playerName} ` : '';
  const name = eventNames[event.type] ?? event.type.replaceAll('_', ' ').toLowerCase();
  if (event.type === 'DICE_ROLLED') return `${prefix}${name}: ${event.dice.join(' + ')}`;
  if (event.type === 'RENT_CHARGED') return `${players[event.from]?.name} заплатил аренду $${event.amount}`;
  if (event.type === 'TAX_CHARGED') return `${prefix}${name} $${event.amount}`;
  if (event.type === 'ASSET_BOUGHT') return `${prefix}${name} за $${event.price}`;
  if (event.type === 'ASSET_SOLD') return `${prefix}${name} за $${event.amount}`;
  if (event.type === 'DEBT_CREATED') return `${prefix}${name} $${event.amount}`;
  if (event.type === 'BUILDING_BUILT') return `${prefix}${name} ${event.level === 5 ? 'отель' : 'дом'} на ${assets.find((asset) => asset.id === event.tileId)?.name} за $${event.cost}`;
  if (event.type === 'BUILDING_SOLD') return `${prefix}${name} ${event.level === 4 ? 'отель' : 'дом'} на ${assets.find((asset) => asset.id === event.tileId)?.name} за $${event.amount}`;
  if (event.type === 'AUCTION_STARTED') return `${players[event.starterId]?.name} выставил ${assets.find((asset) => asset.id === event.tileId)?.name} на аукцион`;
  if (event.type === 'AUCTION_BID') return `${prefix}${name}: $${event.bid}`;
  if (event.type === 'AUCTION_PASSED') return `${prefix}${event.auto ? 'не может поднять ставку и выбывает' : name}`;
  if (event.type === 'AUCTION_WON') return `${prefix}${name}: ${assets.find((asset) => asset.id === event.tileId)?.name} за $${event.price}`;
  if (event.type === 'AUCTION_UNSOLD') return `Аукцион: ${assets.find((asset) => asset.id === event.tileId)?.name} остался без владельца`;
  if (event.type === 'TRADE_CREATED') return `${players[event.fromId]?.name} предложил обмен игроку ${players[event.toId]?.name}`;
  if (event.type === 'TRADE_ACCEPTED') return `${players[event.toId]?.name} принял обмен с ${players[event.fromId]?.name}`;
  if (event.type === 'TRADE_DECLINED') return `${prefix}${name} отклонил предложение обмена${event.countered ? ' и ответил встречным' : ''}`;
  if (event.type === 'TRADE_CANCELLED') return event.reason === 'invalid' ? `Обмен №${event.tradeId} отменён: условия больше не выполняются` : `${prefix}${name} отменил своё предложение обмена`;
  if (event.type === 'CARD_DRAWN') return `${prefix}${name}: ${cardText(event.cardId, event.params)}`;
  return `${prefix}${name}`;
}
