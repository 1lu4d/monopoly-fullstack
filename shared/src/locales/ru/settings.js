// Texts of the room settings panel. Key = setting key from shared/src/rules.js.
export default {
  title: 'Настройки комнаты',
  hostOnly: 'Настройки меняет только хост',
  presets: { title: 'Пресет', classic: 'Классика' },
  rulesTitle: 'Правила комнаты',
  settings: {
    maxPlayers: { label: 'Максимум игроков', hint: 'Сколько человек может войти в комнату.' },
    startingCash: { label: 'Стартовые деньги', hint: 'Сколько денег получает каждый игрок в начале игры.' },
    evenBuilding: { label: 'Равномерная застройка', hint: 'Дома нужно строить и продавать равномерно по всем улицам цвета.' },
    buildingSupply: {
      label: 'Запас построек',
      hint: 'Сколько домов и отелей в банке.',
      options: { classic: 'Классика: 32 дома, 12 отелей', unlimited: 'Без ограничений' }
    },
    trading: { label: 'Обмен между игроками', hint: 'Можно ли обмениваться деньгами и улицами.' },
    auction: {
      label: 'Аукцион',
      hint: 'Что происходит, когда игрок не купил свободную улицу.',
      options: { realtime: 'В реальном времени', turns: 'По очереди', off: 'Выключен' }
    },
    auctionSeconds: { label: 'Секунд на ставку', hint: 'После каждой ставки отсчёт начинается заново.' }
  },
  seconds: '{n} с',
  on: 'Вкл',
  off: 'Выкл'
}
