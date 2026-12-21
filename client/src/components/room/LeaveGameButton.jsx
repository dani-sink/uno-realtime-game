import React from "react";

const LeaveGameButton = ({
  isInRoom,
  canLeaveRoom,
  isLeavingRoom,
  onLeaveGame,
}) => {
  if (!isInRoom) return null;

  return (
    <div className="reset-section">
      <button onClick={onLeaveGame} disabled={!canLeaveRoom}>
        {isLeavingRoom ? "Leaving..." : "Leave Game"}
      </button>
    </div>
  );
};

export default LeaveGameButton;
