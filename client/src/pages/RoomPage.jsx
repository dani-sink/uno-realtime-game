import React, { useEffect, useState } from "react";
import { socket } from "../socket/socket.js";
import "./RoomPage.css";
import RoomHeader from "../components/room/RoomHeader.jsx";
import MetaInfo from "../components/room/MetaInfo.jsx";
import OpponentPanel from "../components/room/OpponentPanel.jsx";
import DiscardPile from "../components/room/DiscardPile.jsx";
import TurnInfo from "../components/room/TurnInfo.jsx";
import DrawSection from "../components/room/DrawSection.jsx";
import WinnerBanner from "../components/room/WinnerBanner.jsx";
import ErrorBanner from "../components/room/ErrorBanner.jsx";
import WildColorPicker from "../components/room/WildColorPicker.jsx";
import PlayerHand from "../components/room/PlayerHand.jsx";
import LeaveGameButton from "../components/room/LeaveGameButton.jsx";

const RoomPage = () => {
  // =========================
  // CONNECTION / INPUT STATE
  // =========================
  const [connected, setConnected] = useState(socket.connected);
  const [roomIdInput, setRoomIdInput] = useState("room-1");
  const [playerName, setPlayerName] = useState("");

  // =========================
  // GAME STATE (from backend)
  // =========================
  const [roomData, setRoomData] = useState(null);
  const [hand, setHand] = useState([]);
  const [winner, setWinner] = useState(null);

  // =========================
  // UI STATE (frontend only)
  // =========================
  const [errorMessage, setErrorMessage] = useState("");
  const [selectedWildCard, setSelectedWildCard] = useState(null);

  const [pendingRoomAction, setPendingRoomAction] = useState(null);

  useEffect(() => {
    const resetGameState = () => {
      setRoomData(null);
      setHand([]);
      setWinner(null);
      setSelectedWildCard(null);
      setErrorMessage("");
    };

    const onConnect = () => {
      setConnected(true);
      console.log("Connected:", socket.id);
    };

    const onDisconnect = () => {
      setConnected(false);
      resetGameState();
      setPendingRoomAction(null);

      console.log("Disconnected");
    };

    const onRoomUpdate = (nextRoomData) => {
      console.log("Received room data:", nextRoomData);

      setRoomData(nextRoomData);
      setErrorMessage("");

      setPendingRoomAction((pendingAction) =>
        pendingAction === "join_room" ? null : pendingAction,
      );

      if (nextRoomData?.gameStatus !== "in_progress") {
        setSelectedWildCard(null);
      }
    };

    const onHandUpdate = (handData) => {
      console.log("Received hand data:", handData);
      setHand(handData?.playerHand ?? []);
      setErrorMessage("");
    };

    const onGameEnd = (winnerData) => {
      console.log("Received winner data:", winnerData);
      setWinner(winnerData.winner);
      setSelectedWildCard(null);
    };

    const onRoomLeft = (roomLeftData) => {
      console.log("Left room:", roomLeftData.roomId);

      resetGameState();
      setPendingRoomAction(null);
    };

    const onActionError = ({ action, message }) => {
      setErrorMessage(message);

      setPendingRoomAction((pendingAction) =>
        pendingAction === action ? null : pendingAction,
      );
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("room_update", onRoomUpdate);
    socket.on("hand_update", onHandUpdate);
    socket.on("game_end", onGameEnd);
    socket.on("action_error", onActionError);
    socket.on("room_left", onRoomLeft);

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("room_update", onRoomUpdate);
      socket.off("hand_update", onHandUpdate);
      socket.off("game_end", onGameEnd);
      socket.off("action_error", onActionError);
      socket.off("room_left", onRoomLeft);
    };
  }, []);

  // =========================
  // DERIVED STATE
  // =========================
  const activeRoomId = roomData?.roomId ?? null;
  const isInRoom = activeRoomId !== null;
  const gameStatus = roomData?.gameStatus ?? "";
  const currentTurn = roomData?.currentTurn ?? null;
  const topDiscardCard = roomData?.topDiscardCard ?? null;
  const playerList = roomData?.playerList ?? [];
  const playerCardCounts = roomData?.playerCardCounts ?? {};

  const isMyTurn = currentTurn === socket.id;
  const isGameInProgress = gameStatus === "in_progress";
  const isGameFinished = gameStatus === "finished" || !!winner;
  const opponentId = playerList.find((pid) => pid !== socket.id) ?? null;
  const isRoomActionPending = pendingRoomAction !== null;
  const isJoiningRoom = pendingRoomAction === "join_room";
  const isLeavingRoom = pendingRoomAction === "leave_room";

  const canAct =
    connected &&
    isInRoom &&
    !isRoomActionPending &&
    isGameInProgress &&
    isMyTurn &&
    !isGameFinished;
  const didIWin = winner === socket.id;
  const canJoinRoom =
    connected &&
    !isInRoom &&
    !isRoomActionPending &&
    Boolean(roomIdInput.trim()) &&
    Boolean(playerName.trim());
  const canLeaveRoom = connected && isInRoom && !isRoomActionPending;

  const roomIdDisplay = activeRoomId ?? "N/A";
  const gameStatusDisplay = gameStatus || "Not started";
  const playerCount = playerList.length;
  const opponentCardCount = playerCardCounts[opponentId] ?? 0;

  // =========================
  // HELPERS
  // =========================
  const isPlayable = (card) => {
    if (!topDiscardCard) return false;

    const isWild = card.value === "wild";
    const hasSameColor = card.color === topDiscardCard.color;
    const hasSameValue = card.value === topDiscardCard.value;

    return isWild || hasSameColor || hasSameValue;
  };

  const getCardState = (card) => {
    if (!canAct) return "inactive";
    if (isPlayable(card)) return "playable";
    return "unplayable";
  };

  const formatCardValue = (card) => {
    if (card.value === "skip") return "Skip";
    if (card.value === "draw2") return "+2";
    if (card.value === "wild") return "Wild";
    if (card.value === "wild4") return "+4";
    return card.value;
  };

  // =========================
  // ACTION HANDLERS
  // =========================
  const handleJoinRoom = () => {
    if (!canJoinRoom || !socket.connected) return;

    setErrorMessage("");
    setPendingRoomAction("join_room");

    socket.emit("join_room", {
      roomId: roomIdInput,
      playerName,
    });
  };

  const handleCardClick = (card) => {
    if (!canAct) return;
    if (!isPlayable(card)) return;

    setErrorMessage("");

    if (card.value === "wild") {
      setSelectedWildCard(card);
      return;
    }

    socket.emit("play_card", {
      roomId: activeRoomId,
      cardPlayed: card,
    });
  };

  const handleWildColorChoice = (chosenColor) => {
    if (!canAct || !selectedWildCard) return;

    setErrorMessage("");

    socket.emit("play_card", {
      roomId: activeRoomId,
      cardPlayed: selectedWildCard,
      chosenColor,
    });

    setSelectedWildCard(null);
  };

  const handleDrawCard = () => {
    if (!canAct) return;

    setErrorMessage("");
    setSelectedWildCard(null);

    socket.emit("draw_card", {
      roomId: activeRoomId,
    });
  };

  const handleLeaveGame = () => {
    if (!canLeaveRoom || !socket.connected) return;

    setErrorMessage("");
    setPendingRoomAction("leave_room");

    socket.emit("leave_room", {
      roomId: activeRoomId,
    });
  };

  return (
    <div className="room-page">
      {/* Top section */}
      <div className="top-panel">
        <RoomHeader
          connected={connected}
          playerName={playerName}
          setPlayerName={setPlayerName}
          roomId={roomIdInput}
          setRoomId={setRoomIdInput}
          handleJoinRoom={handleJoinRoom}
          canJoinRoom={canJoinRoom}
          isJoiningRoom={isJoiningRoom}
        />
        <MetaInfo
          roomIdDisplay={roomIdDisplay}
          gameStatusDisplay={gameStatusDisplay}
          playerCount={playerCount}
        />
      </div>

      {/* Main game layout */}
      <div className="game-layout">
        {/* Opponent area */}
        <div className="opponent-area">
          <OpponentPanel
            opponentId={opponentId}
            opponentCardCount={opponentCardCount}
            isInRoom={isInRoom}
            isGameFinished={isGameFinished}
          />
        </div>

        {/* Center table */}
        <div className="table-area">
          <div className="center-table">
            <DiscardPile
              topDiscardCard={topDiscardCard}
              displayValue={
                topDiscardCard ? formatCardValue(topDiscardCard) : ""
              }
            />
            <TurnInfo
              isInRoom={isInRoom}
              isGameInProgress={isGameInProgress}
              isMyTurn={isMyTurn}
              isGameFinished={isGameFinished}
            />
            <DrawSection canAct={canAct} onDrawCard={handleDrawCard} />
            <WinnerBanner winner={winner} didIWin={didIWin} />
            <ErrorBanner errorMessage={errorMessage} />
          </div>
        </div>
        <div className="player-area">
          <WildColorPicker
            selectedWildCard={selectedWildCard}
            canAct={canAct}
            onChooseColor={handleWildColorChoice}
          />
          <PlayerHand
            hand={hand}
            isGameFinished={isGameFinished}
            onCardClick={handleCardClick}
            getCardState={getCardState}
            formatCardValue={formatCardValue}
          />
        </div>
      </div>

      <div className="bottom-panel">
        <LeaveGameButton
          isInRoom={isInRoom}
          canLeaveRoom={canLeaveRoom}
          isLeavingRoom={isLeavingRoom}
          onLeaveGame={handleLeaveGame}
        />
      </div>
    </div>
  );
};

export default RoomPage;
