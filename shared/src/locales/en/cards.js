/* eslint-disable no-template-curly-in-string */
// Texts of Chance / Community Chest cards. Key = card id from backend/.../engine/cards/*.json.
// Placeholders: {amount}, {house}, {hotel}, {salary} -- see the card's "effect" params.
export default {
  // --- Chance ---
  'chance.advance_to_go': 'Advance to Go. Collect ${salary}.',
  'chance.advance_illinois': 'Advance to Illinois Avenue. If you pass Go, collect ${salary}.',
  'chance.advance_st_charles': 'Advance to St. Charles Place. If you pass Go, collect ${salary}.',
  'chance.nearest_utility': 'Advance to the nearest Utility. If unowned, you may buy it. If owned, roll the dice and pay the owner 10 times the amount rolled.',
  'chance.nearest_railroad_1': 'Advance to the nearest Railroad and pay the owner twice the rent. If unowned, you may buy it.',
  'chance.nearest_railroad_2': 'Advance to the nearest Railroad and pay the owner twice the rent. If unowned, you may buy it.',
  'chance.dividend': 'Bank pays you a dividend of ${amount}.',
  'chance.jail_free': 'Get Out of Jail Free. Keep this card until you need it.',
  'chance.go_back_3': 'Go back 3 spaces.',
  'chance.go_to_jail': 'Go directly to Jail. Do not pass Go, do not collect ${salary}.',
  'chance.repairs': 'Make general repairs on all your property: pay ${house} per house and ${hotel} per hotel.',
  'chance.speeding_fine': 'Speeding fine ${amount}.',
  'chance.trip_reading': 'Take a trip to Reading Railroad. If you pass Go, collect ${salary}.',
  'chance.advance_boardwalk': 'Advance to Boardwalk.',
  'chance.chairman': 'You have been elected Chairman of the Board. Pay each player ${amount}.',
  'chance.loan_matures': 'Your building loan matures. Collect ${amount}.',

  // --- Community Chest ---
  'chest.advance_to_go': 'Advance to Go. Collect ${salary}.',
  'chest.bank_error': 'Bank error in your favor. Collect ${amount}.',
  'chest.doctor_fee': "Doctor's fee. Pay ${amount}.",
  'chest.stock_sale': 'From sale of stock you get ${amount}.',
  'chest.jail_free': 'Get Out of Jail Free. Keep this card until you need it.',
  'chest.go_to_jail': 'Go directly to Jail. Do not pass Go, do not collect ${salary}.',
  'chest.holiday_fund': 'Holiday fund matures. Receive ${amount}.',
  'chest.tax_refund': 'Income tax refund. Collect ${amount}.',
  'chest.birthday': 'It is your birthday. Collect ${amount} from every player.',
  'chest.life_insurance': 'Life insurance matures. Collect ${amount}.',
  'chest.hospital_fees': 'Pay hospital fees of ${amount}.',
  'chest.school_fees': 'Pay school fees of ${amount}.',
  'chest.consultancy': 'Receive ${amount} consultancy fee.',
  'chest.street_repairs': 'You are assessed for street repairs: pay ${house} per house and ${hotel} per hotel.',
  'chest.beauty_contest': 'You have won second prize in a beauty contest. Collect ${amount}.',
  'chest.inheritance': 'You inherit ${amount}.'
}
