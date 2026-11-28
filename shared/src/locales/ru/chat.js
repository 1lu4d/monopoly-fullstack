// Chat texts. System messages are sent as { key, params } and rendered here, so each
// player sees them in their own language.
export default {
  title: 'Чат',
  placeholder: 'Сообщение…',
  send: 'Отправить',
  empty: 'Сообщений пока нет',
  invite: 'Ссылка-приглашение',
  copy: 'Скопировать',
  copied: 'Скопировано',
  open: 'Открыть чат',
  close: 'Закрыть',
  system: {
    player_joined: '{name} вошёл в комнату',
    player_left: '{name} вышел из комнаты',
    player_kicked: '{name} исключён из комнаты',
    player_disconnected: '{name} отключился',
    player_reconnected: '{name} вернулся',
    game_started: 'Игра началась!'
  }
}
