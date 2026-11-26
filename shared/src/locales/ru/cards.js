/* eslint-disable no-template-curly-in-string */
// Texts of Chance / Community Chest cards. Key = card id from backend/.../engine/cards/*.json.
// Placeholders: {amount}, {house}, {hotel}, {salary} -- see the card's "effect" params.
export default {
  // --- Шанс ---
  'chance.advance_to_go': 'Отправляйтесь на «Старт» и получите ${salary}.',
  'chance.advance_illinois': 'Отправляйтесь на Illinois Avenue. Если вы проходите «Старт», получите ${salary}.',
  'chance.advance_st_charles': 'Отправляйтесь на St. Charles Place. Если вы проходите «Старт», получите ${salary}.',
  'chance.nearest_utility': 'Отправляйтесь на ближайшее коммунальное предприятие. Если у него нет владельца, вы можете его купить. Если есть — бросьте кубики и заплатите владельцу в 10 раз больше выпавшей суммы.',
  'chance.nearest_railroad_1': 'Отправляйтесь на ближайшую железную дорогу и заплатите владельцу двойную аренду. Если у неё нет владельца, вы можете её купить.',
  'chance.nearest_railroad_2': 'Отправляйтесь на ближайшую железную дорогу и заплатите владельцу двойную аренду. Если у неё нет владельца, вы можете её купить.',
  'chance.dividend': 'Банк выплачивает вам дивиденды: ${amount}.',
  'chance.jail_free': 'Освобождение из тюрьмы. Сохраните карточку, пока она не понадобится.',
  'chance.go_back_3': 'Вернитесь на 3 клетки назад.',
  'chance.go_to_jail': 'Отправляйтесь прямо в тюрьму. Не проходите «Старт» и не получайте ${salary}.',
  'chance.repairs': 'Ремонт вашей недвижимости: заплатите ${house} за каждый дом и ${hotel} за каждый отель.',
  'chance.speeding_fine': 'Штраф за превышение скорости: ${amount}.',
  'chance.trip_reading': 'Отправляйтесь на Reading Railroad. Если вы проходите «Старт», получите ${salary}.',
  'chance.advance_boardwalk': 'Отправляйтесь на Boardwalk.',
  'chance.chairman': 'Вас избрали председателем совета директоров. Заплатите каждому игроку по ${amount}.',
  'chance.loan_matures': 'Срок строительного займа истёк: получите ${amount}.',

  // --- Казна ---
  'chest.advance_to_go': 'Отправляйтесь на «Старт» и получите ${salary}.',
  'chest.bank_error': 'Банковская ошибка в вашу пользу. Получите ${amount}.',
  'chest.doctor_fee': 'Оплатите визит к врачу: ${amount}.',
  'chest.stock_sale': 'Вы продали акции и получили ${amount}.',
  'chest.jail_free': 'Освобождение из тюрьмы. Сохраните карточку, пока она не понадобится.',
  'chest.go_to_jail': 'Отправляйтесь прямо в тюрьму. Не проходите «Старт» и не получайте ${salary}.',
  'chest.holiday_fund': 'Выплата из праздничного фонда: получите ${amount}.',
  'chest.tax_refund': 'Возврат подоходного налога: получите ${amount}.',
  'chest.birthday': 'У вас день рождения! Получите по ${amount} от каждого игрока.',
  'chest.life_insurance': 'Страховка жизни погашена: получите ${amount}.',
  'chest.hospital_fees': 'Оплатите больничные расходы: ${amount}.',
  'chest.school_fees': 'Оплатите школьные взносы: ${amount}.',
  'chest.consultancy': 'Вы получили гонорар за консультацию: ${amount}.',
  'chest.street_repairs': 'Ремонт улиц: заплатите ${house} за каждый дом и ${hotel} за каждый отель.',
  'chest.beauty_contest': 'Вы заняли второе место на конкурсе красоты. Получите ${amount}.',
  'chest.inheritance': 'Вы получили наследство: ${amount}.'
}
