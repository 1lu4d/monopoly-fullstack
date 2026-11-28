// Chat texts. System messages are sent as { key, params } and rendered here, so each
// player sees them in their own language.
export default {
  title: 'Chat',
  placeholder: 'Message…',
  send: 'Send',
  empty: 'No messages yet',
  invite: 'Invite link',
  copy: 'Copy',
  copied: 'Copied',
  open: 'Open chat',
  close: 'Close',
  system: {
    player_joined: '{name} joined the room',
    player_left: '{name} left the room',
    player_kicked: '{name} was removed from the room',
    player_disconnected: '{name} disconnected',
    player_reconnected: '{name} is back',
    game_started: 'The game has started!'
  }
}
