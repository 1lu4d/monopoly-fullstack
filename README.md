# Monopoly online (neurflop edition)

Монорепо на npm workspaces: `shared/` (контракт событий), `backend/` (Express + Socket.IO), `frontend/` (Vite + React).

## Запуск
```
npm install
npm run infra:up                       # Postgres + Redis
cp backend/.env.example backend/.env
npm run migrate
npm run dev:backend                    # :3000
npm run dev:frontend                   # :5173
npm test                               # тесты движка
```

## Архитектура
**Backend** — модули по фичам (`src/modules/<feature>/`), в каждом слои:
`routes → controller → service → repository` (+ `schemas`, `handlers` для сокетов).
- `controller` — только HTTP, `service` — бизнес-логика, `repository` — единственное место, где есть SQL/Redis.
- `game/engine/` — **чистый** игровой движок (state + action → новый state), без Express/Redis/сокетов; RNG передаётся снаружи, поэтому легко тестируется.
- `infra/` — подключения к Postgres/Redis, `config/` — env с валидацией (zod), `common/` — ошибки и middleware.
- Хранение: **Redis** — живые комнаты и партии (TTL 24ч), **Postgres** — пользователи и история завершённых игр.
- Авторизация: JWT. Гости (`/api/auth/guest`) живут только в токене, аккаунты — в Postgres. Сокеты проверяют токен при подключении.

**Что не утекает на фронт**
1. Сервер авторитетный: клиент шлёт только намерения (`ROLL_DICE`, `BUY_ASSET`, `SELL_ASSET`, `END_TURN`…), результат считает движок.
2. Единственная точка выхода состояния — `game.serializer.js` (whitelist полей, отдельная проекция для каждого игрока). Колоды, seed, чужие скрытые данные остаются в `state.secret`.
3. `shared/` содержит только имена событий и константы — ничего секретного.

**Frontend** — `features/<feature>/` (auth, lobby, game): страницы, api, store (zustand), хуки. Правил игры на клиенте нет, он только рисует то, что прислал сервер.

## Как добавить фичу
- *Покупка актива*: после броска игрок может купить не принадлежащую никому улицу, железную дорогу или компанию на которой остановился, по указанной цене. В фазе действия владелец может продать любой свой актив банку за половину цены покупки.
- *Новое игровое действие*: тип в `shared/src/events.js` → обработчик в `engine/index.js` → тест → кнопка на фронте.
- *Новый модуль* (например `stats`, `chat`): папка в `backend/src/modules/`, роуты подключить в `app.js`, сокет-хендлеры — в `sockets/index.js`.

## TODO
- Полное поле (40 клеток), аренда, карточки, тюрьма, сделки, банкротство.
- Блокировка по комнате (Redis lock/очередь) от гонок между действиями.
- Запись результата в Postgres по окончании партии; реконнект и таймеры хода.
- ESLint/Prettier, Dockerfile для backend/frontend, CI.
- Токен лежит в localStorage — при желании перенести в httpOnly-cookie.
