import React from 'react'

const DiscardPile = ({
    topDiscardCard,
    displayValue,
}) => {
  return (
    <div className="discard-section">
        <h2>Top Discard Card</h2>
        {topDiscardCard ? (
        <div className={`discard-card ${topDiscardCard.color}`}>
            {displayValue}
        </div>
        ) : (
        <p>No discard card yet</p>
        )}
    </div>
  )
}

export default DiscardPile