import React from "react";

const TurnInfo = ({ isInRoom, isGameInProgress, isMyTurn, isGameFinished }) => {
  const getInactiveTurnMessage = () => {
    if (isGameFinished) {
      return "Game Over";
    }

    if (isInRoom) {
      return "Waiting for the game to start.";
    }

    return "Create or join a room first.";
  };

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
          <p className="game-over-turn">{getInactiveTurnMessage()}</p>
        )}
      </div>
    </div>
  );
};

export default TurnInfo;
