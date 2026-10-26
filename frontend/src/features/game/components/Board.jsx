export function Board({ players }) {
  // TODO: render the 40 tiles and player tokens
  return <pre>{JSON.stringify(players, null, 2)}</pre>;
}
