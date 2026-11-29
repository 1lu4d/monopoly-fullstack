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
  spectator: 'наблюдатель',
  open: 'Открыть чат',
  close: 'Закрыть',
  system: {
    player_joined: '{name} вошёл в комнату',
    player_left: '{name} вышел из комнаты',
    player_kicked: '{name} исключён из комнаты',
    game_started: 'Игра началась!'
  }
}
