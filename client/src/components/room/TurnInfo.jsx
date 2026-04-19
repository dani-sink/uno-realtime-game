import React from 'react'

const TurnInfo = ({
    isGameInProgress,
    isMyTurn,
    isGameFinished,
}) => {
  return (
    <div className="turn-section">
        <h2>Turn Info</h2>
        <div>
        {isGameInProgress ? (
            isMyTurn ? (
            <p className="your-turn">Your Turn!</p>
            ) : (
            <p className="opponent-turn">Opponent&apos;s Turn</p>
            )
        ) : (
            <p className="game-over-turn">
            {isGameFinished ? 'Game Over' : 'Create or join a room first.'}
            </p>
        )}
        </div>
    </div>
  )
}

export default TurnInfo