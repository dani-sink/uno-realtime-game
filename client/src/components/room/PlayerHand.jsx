import React from 'react'

const PlayerHand = ({
    hand,
    isGameFinished,
    onCardClick,
    getCardState,
    formatCardValue
}) => {
    
    return (
        <div className="hand-section">
            <h2>My Hand</h2>
            <div className="hand">
            {hand.length > 0 ? (
                <ul className="card-list">
                {hand.map((card, index) => (
                    <li
                    key={`${card.color}-${card.value}-${index}`}
                    onClick={() => onCardClick(card)}
                    className={`card ${card.color} ${getCardState(card)}`}
                    >
                    {formatCardValue(card)}
                    </li>
                ))}
                </ul>
            ) : (
                !isGameFinished && <p>Game has not started yet</p>
            )}
            </div>
        </div>
    )
}

export default PlayerHand