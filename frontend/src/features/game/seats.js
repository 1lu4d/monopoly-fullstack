// Who sits where, seen from one user. "Seated" = may play; everybody else watches.
//  - eliminated: played in this game and left / went bankrupt: can only watch from now on;
//  - seatsFree: fewer people sit than the room's maxPlayers allows.
export function seatInfo(room, userId) {
  const seated = room.players.some((player) => player.id === userId);
  const eliminated = (room.eliminated ?? []).includes(userId);
  const seatsFree = room.players.length < room.settings.maxPlayers;
  return { seated, eliminated, seatsFree, canTakeSeat: !seated && !eliminated && seatsFree };
}
