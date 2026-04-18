import React, { useEffect, useState } from 'react';
import { socket } from '../socket/socket.js';
import './RoomPage.css';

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

      <div className="meta">
        <div className="meta-content">
          <p>Room ID: {roomData?.roomId ?? 'N/A'}</p>
          <p>Game Status: {gameStatus || 'Not started'}</p>
          <p>Players: {playerList.length}</p>
        </div>
      </div>

      <div className="opponent">
        <h2>Opponent</h2>
        {opponentId ? (
          <div>
            <h3>Connected</h3>
            <h3>{`Cards: ${playerCardCounts[opponentId] ?? 0}`}</h3>
          </div>
        ) : (
          <h3>Waiting for opponent...</h3>
        )}
      </div>

      <div className="center-table">
        <div className="discard-section">
          <h2>Top Discard Card</h2>
          {topDiscardCard ? (
            <div className={`discard-card ${topDiscardCard.color}`}>
              {formatCardValue(topDiscardCard)}
            </div>
          ) : (
            <p>No discard card yet</p>
          )}
        </div>

        <div className="turn-section">
          <h2>Turn Info</h2>
          <div>
            {isGameInProgress ? (
              currentTurn === socket.id ? (
                <p className="your-turn">Your Turn!</p>
              ) : (
                <p className="opponent-turn">Opponent&apos;s Turn</p>
              )
            ) : (
              <p className="game-over-turn">
                {isGameFinished ? 'Game Over' : 'Create or join a room first.'}
              </p>
            )}
          </div>
        </div>

        {canAct && (
          <div className="draw-section">
            <h2>Draw Card</h2>
            <button onClick={handleDrawCard}>Draw</button>
          </div>
        )}

        {winner && (
          <div className="winner-section">
            <h2>{didIWin ? 'You Win!' : 'You Lose!'}</h2>
          </div>
        )}

        {errorMessage && (
          <div className="error-section">
            <h2>{errorMessage}</h2>
          </div>
        )}
      </div>

      <div className="player-area">
        {selectedWildCard && canAct && (
          <div className="wild-picker">
            <h2>Choose a color</h2>
            <div className="wild-buttons">
              <button onClick={() => handleWildColorChoice('red')}>Red</button>
              <button onClick={() => handleWildColorChoice('blue')}>Blue</button>
              <button onClick={() => handleWildColorChoice('green')}>Green</button>
              <button onClick={() => handleWildColorChoice('yellow')}>Yellow</button>
            </div>
          </div>
        )}

        <div className="hand-section">
          <h2>My Hand</h2>
          <div className="hand">
            {hand.length > 0 ? (
              <ul className="card-list">
                {hand.map((card, index) => (
                  <li
                    key={`${card.color}-${card.value}-${index}`}
                    onClick={() => handleCardClick(card)}
                    className={`card ${card.color} ${getCardState(card)}`}
                  >
                    {formatCardValue(card)}
                  </li>
                ))}
              </ul>
            ) : (
              !isGameFinished && <p>Game has not started yet</p>
            )}
          </div>
        </div>
      </div>

      {winner && (
        <div className="reset-section">
          <button onClick={handleLeaveGame}>Leave Game</button>
        </div>
      )}
    </div>
  );
};

export default RoomPage;