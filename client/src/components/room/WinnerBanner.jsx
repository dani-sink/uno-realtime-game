import React from 'react'

const WinnerBanner = ({
    winner,
    didIWin,
}) => {
    if (!winner) return null;

    return (
        <div className="winner-section">
            <h2>{didIWin ? 'You Win!' : 'You Lose!'}</h2>
        </div>
    )
}

export default WinnerBanner