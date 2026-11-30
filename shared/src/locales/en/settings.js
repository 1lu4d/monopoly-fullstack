// Texts of the room settings panel. Key = setting key from shared/src/rules.js.
export default {
  title: 'Room settings',
  hostOnly: 'Only the host can change the settings',
  presets: { title: 'Preset', classic: 'Classic' },
  rulesTitle: 'Room rules',
  settings: {
    maxPlayers: { label: 'Max players', hint: 'How many people can join the room.' },
    startingCash: { label: 'Starting cash', hint: 'Money every player starts with.' },
    evenBuilding: { label: 'Even building', hint: 'Houses must be built and sold evenly across a colour set.' },
    buildingSupply: {
      label: 'Building supply',
      hint: 'How many houses and hotels are in the bank.',
      options: { classic: 'Classic: 32 houses, 12 hotels', unlimited: 'Unlimited' }
    },
    trading: { label: 'Trading between players', hint: 'Whether players can trade money and properties.' },
    auction: {
      label: 'Auction',
      hint: 'What happens when a player does not buy an unowned property.',
      options: { realtime: 'Real time', turns: 'Turn-based', off: 'Off' }
    },
    auctionSeconds: { label: 'Seconds per bid', hint: 'The countdown restarts after every bid.' },
    auctionMandatory: {
      label: 'Mandatory auction',
      hint: 'Whether refusing to buy at the market price forces an auction: when a player ends the turn without buying the unowned property they stand on, it is auctioned automatically. When off, it stays unowned (an auction starts only with the button).'
    }
  },
  seconds: '{n} s',
  on: 'On',
  off: 'Off'
}
