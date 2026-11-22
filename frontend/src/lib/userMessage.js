const messages = {
  BAD_CREDENTIALS: "Неверное имя пользователя или пароль.",
  USERNAME_TAKEN: "Это имя пользователя уже занято.",
  VALIDATION: "Проверьте введённые данные и попробуйте снова.",
  ROOM_NOT_FOUND: "Комната не найдена. Проверьте код.",
  GAME_STARTED: "Игра в этой комнате уже началась.",
  ROOM_FULL: "В комнате нет свободных мест.",
  HOST_ONLY: "Начать игру может только создатель комнаты.",
  NOT_ENOUGH_PLAYERS: "Для начала игры нужны как минимум два игрока.",
  NOT_IN_ROOM: "Сначала подключитесь к комнате.",
  GAME_NOT_FOUND: "Состояние игры не найдено. Перезагрузите страницу.",
  GAME_OVER: "Игра уже завершена.",
  BAD_ACTION: "Не удалось распознать действие. Обновите страницу.",
  UNKNOWN_ACTION: "Это действие пока не поддерживается.",
  NOT_YOUR_TURN: "Сейчас ход другого игрока.",
  WRONG_PHASE: "Это действие сейчас недоступно.",
  INSUFFICIENT_CASH: "Недостаточно денег.",
  NOT_PURCHASABLE_ASSET: "Эту клетку нельзя купить.",
  NOT_LANDED_ON_ASSET: "Купить можно только актив на вашей клетке.",
  ASSET_OWNED: "Этот актив уже принадлежит игроку.",
  NOT_OWNER: "Этот актив вам не принадлежит.",
  NO_JAIL_CARD: "У вас нет карты выхода из тюрьмы.",
  NOT_IN_JAIL: "Вы не находитесь в тюрьме.",
  INTERNAL: "На сервере произошла ошибка. Попробуйте позже.",
  UNAUTHORIZED: "Сессия недействительна. Войдите снова.",
  NETWORK_ERROR: "Не удалось связаться с сервером. Проверьте подключение.",
  ALREADY_BOUGHT: "В этот ход вы уже покупали недвижимость.",
};

export function getUserMessage(error) {
  if (!error) return "";
  if (error.code === "VALIDATION") {
    const paths = (error.details ?? []).map((detail) => detail.path ?? "");
    const messages = [];
    if (paths.some((path) => path.endsWith("username"))) {
      messages.push("имя пользователя — 3–20 символов");
    }
    if (paths.some((path) => path.endsWith("password"))) {
      messages.push("пароль — 8–72 символа");
    }
    return messages.length
      ? `Проверьте данные: ${messages.join(", ")}.`
      : "Проверьте введённые данные и попробуйте снова.";
  }
  return (
    messages[error.code] ?? "Не удалось выполнить действие. Попробуйте ещё раз."
  );
}
