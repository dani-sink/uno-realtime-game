import React from 'react'

const WildColorPicker = ({
    selectedWildCard,
    canAct,
    onChooseColor,
}) => {
    if (!selectedWildCard || !canAct) return null;

    return (
        <div className="wild-picker">
            <h2>Choose a color</h2>
            <div className="wild-buttons">
                <button onClick={() => onChooseColor('red')}>Red</button>
                <button onClick={() => onChooseColor('blue')}>Blue</button>
                <button onClick={() => onChooseColor('green')}>Green</button>
                <button onClick={() => onChooseColor('yellow')}>Yellow</button>
            </div>
        </div>
    )
}

export default WildColorPicker