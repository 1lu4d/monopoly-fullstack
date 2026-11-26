import { useEffect } from 'react';
import { useGameStore } from '../gameStore.js';
import { cardText } from '../../../lib/i18n.js';

const deckTitles = { chance: 'Шанс', chest: 'Казна' };

// Shows the card that was just drawn to EVERY player. Several cards drawn in a row are queued.
export function CardModal({ players }) {
  const card = useGameStore((state) => state.cards[0]);
  const dismissCard = useGameStore((state) => state.dismissCard);

  useEffect(() => {
    if (!card) return undefined;
    const timer = setTimeout(dismissCard, 8000);
    return () => clearTimeout(timer);
  }, [card, dismissCard]);

  if (!card) return null;
  return (
    <div className="card-overlay" role="dialog" aria-live="polite" onClick={dismissCard}>
      <article className={`drawn-card drawn-card-${card.deck}`} onClick={(event) => event.stopPropagation()}>
        <p className="eyebrow">{deckTitles[card.deck] ?? card.deck}</p>
        <p className="drawn-card-who">{players[card.playerId]?.name} тянет карточку</p>
        <p className="drawn-card-text">{cardText(card.cardId, card.params)}</p>
        <button className="secondary-button" onClick={dismissCard}>Понятно</button>
      </article>
    </div>
  );
}
