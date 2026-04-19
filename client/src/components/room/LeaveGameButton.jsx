import React from 'react'

const LeaveGameButton = ({
    winner,
    onLeaveGame,
}) => {
    if (!winner) return null;

    return (
        <div className="reset-section">
            <button onClick={onLeaveGame}>Leave Game</button>
        </div>
    )
}

export default LeaveGameButton