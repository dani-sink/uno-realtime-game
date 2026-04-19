import React, { useEffect, useState } from 'react';
import { socket } from '../socket/socket.js';
import './RoomPage.css';
import RoomHeader from '../components/room/RoomHeader.jsx';
import MetaInfo from '../components/room/MetaInfo.jsx';
import OpponentPanel from '../components/room/OpponentPanel.jsx';
import DiscardPile from '../components/room/DiscardPile.jsx';
import TurnInfo from '../components/room/TurnInfo.jsx';
import DrawSection from '../components/room/DrawSection.jsx';
import WinnerBanner from '../components/room/WinnerBanner.jsx';
import ErrorBanner from '../components/room/ErrorBanner.jsx';
import WildColorPicker from '../components/room/WildColorPicker.jsx';
import PlayerHand from '../components/room/PlayerHand.jsx';
import LeaveGameButton from '../components/room/LeaveGameButton.jsx';

const RoomPage = () => {
  // =========================
  // CONNECTION / INPUT STATE
  // =========================
  const [connected, setConnected] = useState(false);
  const [roomId, setRoomId] = useState('room-1');
  const [playerName, setPlayerName] = useState('');

  // =========================
  // GAME STATE (from backend)
  // =========================
  const [roomData, setRoomData] = useState(null);
  const [hand, setHand] = useState([]);
  const [winner, setWinner] = useState(null);

  // =========================
  // UI STATE (frontend only)
  // =========================
  const [errorMessage, setErrorMessage] = useState('');
  const [selectedWildCard, setSelectedWildCard] = useState(null);

  useEffect(() => {
    const onConnect = () => {
      setConnected(true);
      console.log('Connected:', socket.id);
    };

    const onDisconnect = () => {
      setConnected(false);
      console.log('Disconnected');
    };

    const onRoomUpdate = (nextRoomData) => {
      console.log('Received room data:', nextRoomData);
      setRoomData(nextRoomData);
      setErrorMessage('');

      if (nextRoomData?.gameStatus !== 'in_progress') {
        setSelectedWildCard(null);
      }
    };

    const onHandUpdate = (handData) => {
      console.log('Received hand data:', handData);
      setHand(handData?.playerHand ?? []);
      setErrorMessage('');
    };

    const onGameEnd = (winnerData) => {
      console.log('Received winner data:', winnerData);
      setWinner(winnerData.winner);
      setSelectedWildCard(null);
    };

    const onActionError = ({ message }) => {
      setErrorMessage(message);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('room_update', onRoomUpdate);
    socket.on('hand_update', onHandUpdate);
    socket.on('game_end', onGameEnd);
    socket.on('action_error', onActionError);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('room_update', onRoomUpdate);
      socket.off('hand_update', onHandUpdate);
      socket.off('game_end', onGameEnd);
      socket.off('action_error', onActionError);
    };
  }, []);

  // =========================
  // DERIVED STATE
  // =========================
  const gameStatus = roomData?.gameStatus ?? '';
  const currentTurn = roomData?.currentTurn ?? null;
  const topDiscardCard = roomData?.topDiscardCard ?? null;
  const playerList = roomData?.playerList ?? [];
  const playerCardCounts = roomData?.playerCardCounts ?? {};
  
  const isMyTurn = currentTurn === socket.id;
  const isGameInProgress = gameStatus === 'in_progress';
  const isGameFinished = gameStatus === 'finished' || !!winner;
  const opponentId = playerList.find((pid) => pid !== socket.id) ?? null;
  
  const canAct = connected && isGameInProgress && isMyTurn && !isGameFinished;
  const didIWin = winner === socket.id;
  const canJoinRoom = connected && roomId.trim() && playerName.trim();
  
  const roomIdDisplay = roomData?.roomId ?? 'N/A';
  const gameStatusDisplay = gameStatus || 'Not started';
  const playerCount = playerList.length;
  const opponentCardCount = playerCardCounts[opponentId] ?? 0

  // =========================
  // HELPERS
  // =========================
  const isPlayable = (card) => {
    if (!topDiscardCard) return false;

    const isWild = card.value === 'wild';
    const hasSameColor = card.color === topDiscardCard.color;
    const hasSameValue = card.value === topDiscardCard.value;

    return isWild || hasSameColor || hasSameValue;
  };

  const getCardState = (card) => {
    if (!canAct) return 'inactive';
    if (isPlayable(card)) return 'playable';
    return 'unplayable';
  };

  const formatCardValue = (card) => {
    if (card.value === 'skip') return 'Skip';
    if (card.value === 'draw2') return '+2';
    if (card.value === 'wild') return 'Wild';
    if (card.value === 'wild4') return '+4';
    return card.value;
  };

  // =========================
  // ACTION HANDLERS
  // =========================
  const handleJoinRoom = () => {
    if (!canJoinRoom) return;

    setErrorMessage('');
    setWinner(null);
    setSelectedWildCard(null);
    setHand([]);

    socket.emit('join_room', {
      roomId,
      playerName,
    });
  };

  const handleCardClick = (card) => {
    if (!canAct) return;
    if (!isPlayable(card)) return;

    setErrorMessage('');

    if (card.value === 'wild') {
      setSelectedWildCard(card);
      return;
    }

    socket.emit('play_card', {
      roomId,
      cardPlayed: card,
    });
  };

  const handleWildColorChoice = (chosenColor) => {
    if (!canAct || !selectedWildCard) return;

    setErrorMessage('');

    socket.emit('play_card', {
      roomId,
      cardPlayed: selectedWildCard,
      chosenColor,
    });

    setSelectedWildCard(null);
  };

  const handleDrawCard = () => {
    if (!canAct) return;

    setErrorMessage('');
    setSelectedWildCard(null);

    socket.emit('draw_card', { roomId });
  };

  const handleLeaveGame = () => {
    setRoomData(null);
    setHand([]);
    setWinner(null);
    setSelectedWildCard(null);
    setErrorMessage('');
  };


  return (
    <div className="room-page">
      
      {/* Top section */}
      <div className="top-panel">
        <RoomHeader 
          connected={connected}
          playerName={playerName}
          setPlayerName={setPlayerName}
          roomId={roomId}
          setRoomId={setRoomId}
          handleJoinRoom={handleJoinRoom}
          canJoinRoom={canJoinRoom}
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
          />
        </div>

        {/* Center table */}
        <div className="table-area">
          <div className="center-table">
            <DiscardPile
              topDiscardCard={topDiscardCard}
              displayValue={topDiscardCard ? formatCardValue(topDiscardCard) : ''}
            />
            <TurnInfo
              isGameInProgress={isGameInProgress}
              isMyTurn={isMyTurn}
              isGameFinished={isGameFinished}
            />
            <DrawSection
              canAct={canAct}
              onDrawCard={handleDrawCard}
            />
            <WinnerBanner
              winner={winner}
              didIWin={didIWin}
            />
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
          winner={winner}
          onLeaveGame={handleLeaveGame}
        />
      </div>
    </div>
  );
};

export default RoomPage;