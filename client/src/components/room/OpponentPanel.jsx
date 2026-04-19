import React from 'react'

const OpponentPanel = ({
    opponentId,
    opponentCardCount,
}) => {
  return (
    <div className="opponent">
        <h2>Opponent</h2>
        {opponentId ? (
          <div>
            <h3>Connected</h3>
            <h3>{`Cards: ${opponentCardCount}`}</h3>
          </div>
        ) : (
          <h3>Waiting for opponent...</h3>
        )}
    </div>
  )
}

export default OpponentPanel