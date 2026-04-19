import React from 'react'

const DrawSection = ({
    canAct,
    onDrawCard
}) => {
    if (!canAct) return null;

    return (
        <div className="draw-section">
            <h2>Draw Card</h2>
            <button onClick={onDrawCard}>Draw</button>
        </div>
    );
}

export default DrawSection