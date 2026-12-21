import React from "react";

const OpponentPanel = ({
  opponentId,
  opponentCardCount,
  isInRoom,
  isGameFinished,
}) => {
  const getOpponentStatus = () => {
    if (!isInRoom) {
      return "Join a room to find an opponent.";
    }

    if (isGameFinished) {
      return "Opponent has left.";
    }

    return "Waiting for opponent...";
  };

  return (
    <div className="opponent">
      <h2>Opponent</h2>

      {opponentId ? (
        <div>
          <h3>Connected</h3>
          <h3>{`Cards: ${opponentCardCount}`}</h3>
        </div>
      ) : (
        <h3>{getOpponentStatus()}</h3>
      )}
    </div>
  );
};

export default OpponentPanel;
