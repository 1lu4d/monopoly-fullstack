// Board tiles: names of the special tiles and the texts of the details window.
export default {
  special: {
    start: 'Go',
    chance: 'Chance',
    chest: 'Chest',
    incometax: 'Tax',
    '100tax': 'Tax',
    jail: 'Jail',
    parking: 'Parking',
    gotojail: 'Go to jail'
  },
  description: {
    start: 'Every time you pass Go the bank pays you a salary.',
    chance: 'Draw a Chance card and do what it says.',
    chest: 'Draw a Community Chest card and do what it says.',
    incometax: 'Pay the bank $200 tax.',
    '100tax': 'Pay the bank $100 tax.',
    jail: 'Just visiting, unless you were sent here. You leave jail by paying the fine, using a card or rolling doubles.',
    parking: 'Free parking. Nothing happens.',
    gotojail: 'Go directly to jail without collecting the Go salary.'
  },
  jailCard: {
    name: 'Get Out of Jail Free',
    description: 'Keep this card: when you are in jail you can use it to get out for free instead of paying the $50 fine. You can trade the card to another player. A used card goes back to its deck.'
  },
  details: {
    price: 'Price',
    owner: 'Owner',
    noOwner: 'Unowned',
    sellValue: 'Sell to the bank',
    houseCost: 'House cost',
    buildings: 'Buildings',
    hotel: 'Hotel',
    houses: 'Houses: {count}',
    rent: 'Rent',
    close: 'Close'
  },
  rent: {
    base: 'No buildings',
    set: 'Full colour set',
    house1: '1 house',
    house2: '2 houses',
    house3: '3 houses',
    house4: '4 houses',
    hotel: 'Hotel',
    plane1: '1 railroad',
    plane2: '2 railroads',
    plane3: '3 railroads',
    plane4: '4 railroads',
    company1: 'One utility: {multiplier}× dice',
    company2: 'Both utilities: {multiplier}× dice'
  }
}
