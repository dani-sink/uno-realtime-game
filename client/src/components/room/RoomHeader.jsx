import React from 'react'

const RoomHeader = ({
    connected,
    playerName,
    setPlayerName,
    roomId,
    setRoomId,
    handleJoinRoom,
    canJoinRoom,
}) => {
  return (
    <div className="header">
        <h1>Uno Game</h1>
        <h2>{connected ? 'Connected' : 'Disconnected'}</h2>

        <div className="header-join">
            <input
            type="text"
            placeholder="Player Name"
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            />

            <input
            type="text"
            placeholder="Room ID"
            value={roomId}
            onChange={(e) => setRoomId(e.target.value)}
            />

            <button onClick={handleJoinRoom} disabled={!canJoinRoom}>
                Join Room
            </button>
        </div>
    </div>
  )
}

export default RoomHeader