import React from 'react'

const MetaInfo = ({
    roomIdDisplay,
    gameStatusDisplay,
    playerCount,
}) => {
  return (
    <div className="meta">
        <div className="meta-content">
          <p>Room ID: {roomIdDisplay}</p>
          <p>Game Status: {gameStatusDisplay}</p>
          <p>Players: {playerCount}</p>
        </div>
    </div>
  )
}

export default MetaInfo