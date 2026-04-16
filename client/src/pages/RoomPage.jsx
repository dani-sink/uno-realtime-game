// import React, { useEffect, useState } from 'react'
// import { socket } from '../socket/socket.js'

// const RoomPage = () => {
//     const [connected, setConnected] = useState(false);
//     const [roomId, setRoomId] = useState("room-1");
//     const [playerName, setPlayerName] = useState("");
//     const [roomData, setRoomData] = useState(null);
//     const [hand, setHand] = useState(null);
//     const [winner, setWinner] = useState(null);
//     const [turn, setTurn] = useState(false);
//     const [status, setStatus] = useState("");
//     const [errorMessage, setErrorMessage] = useState("");
//     const [isWild, setIsWild] = useState(false);

//     useEffect(() => {
//         const onConnect = () => {
//             setConnected(true);
//             console.log("Connected:", socket.id);
//         };

//         const onDisconnect = () => {
//             setConnected(false);
//             console.log("Disconnected:", socket.id);
//         };

//         const onRoomUpdate = (roomData) => {
//             console.log("Received room data:", roomData);
//             setRoomData(roomData);
//             setTurn(roomData.currentTurn === socket.id);
//             setStatus(roomData.gameStatus);
//         };

//         const onHandUpdate = (handData) => {
//             console.log("Received hand data:", handData);
//             setHand(handData.playerHand);
//         };

//         const onGameEnd = (winnerData) => {
//             console.log("Received winner data", winnerData);
//             setWinner(winnerData.winner);
//         }

//         const onActionError = ({ message }) => {
//             setErrorMessage(message)
//         }

//         socket.on("connect", onConnect);
//         socket.on("disconnect", onDisconnect);
//         socket.on("room_update", onRoomUpdate);
//         socket.on("hand_update", onHandUpdate);
//         socket.on("game_end", onGameEnd);
//         socket.on("action_error", onActionError)
        
//         return () => {
//             socket.off("connect", onConnect);
//             socket.off("disconnect", onDisconnect);
//             socket.off("room_update", onRoomUpdate);
//             socket.off("hand_update", onHandUpdate);
//             socket.off("game_end", onGameEnd);
//             socket.off("action_error", onActionError)
//         }
//     }, []);

//     const handleJoinRoom = () => {
//         if (!playerName.trim() || !roomId.trim()) return;

//         socket.emit("join_room", { 
//             roomId,
//             playerName,
//         });
//     };

//     const playCard = (card) => {
//         socket.emit("play_card", {
//             roomId,
//             cardPlayed: card,
//         });
//         setIsWild(false);
//     }

//     const playWildCard = (chosenColor) => {
//         let cardPlayed = {
//             color: "wild",
//             value: "wild",
//         };
//         socket.emit("play_card", {
//             roomId,
//             cardPlayed,
//             chosenColor,
//         });
//         setIsWild(false);
//     }

//     const drawCard = () => {
//         socket.emit("draw_card", {
//             roomId,
//         });
//     }

//     return (
//         <div>
//             <h1>Uno Game</h1>
//             <h2>{connected ? "Connected" : "Disconnected"}</h2>
//             <div>
//                 <input 
//                     type="text"
//                     placeholder='Player Name'
//                     value={playerName}
//                     onChange={(e) => setPlayerName(e.target.value)}
//                     />
//                 <input
//                     type="text"
//                     placeholder="Room ID"
//                     value={roomId}
//                     onChange={(e) => setRoomId(e.target.value)}
//                 />
//                 <button onClick={handleJoinRoom}>Join Room</button>
//             </div>

//             <h2>Room Info</h2>
//             <div>
//                 <p>{`Room ID: ${roomData?.roomId}`}</p>
//                 <p>{`Game Status: ${roomData?.gameStatus}`}</p>
//                 <p>{`Number of Players: ${roomData?.playerList.length}`}</p>
//             </div>
//             <h2>Turn Info</h2>
//             <div>
//                 {
//                     roomData &&
//                     roomData.currentTurn !== undefined ? 
//                     <>
//                         <p>{`Current Turn: ${roomData.currentTurn}`}</p>
//                         <p>{`${playerName} Turn?: ${turn ? "Yes" : "No"}`}</p>
//                     </> 
//                     : <p>Create a room first!</p>
//                 }
//             </div>
//             <h2>Top Discard Card</h2>
//             <div>
//                 {
//                     roomData &&
//                     roomData.topDiscardCard !== undefined ? 
//                     (<>
//                         <p>{`Card Color: ${roomData.topDiscardCard.color}`}</p>
//                         <p>{`Card Value: ${roomData.topDiscardCard.value}`}</p>
//                     </>)
//                     : <p>No discard card yet</p>
//                 }
//             </div>
//             <h2>My Hand</h2>
//             <div>
//                 {
//                     hand ? 
//                     (
//                         <ul>
//                         {
//                             hand.map((card, index) => {
//                                 if (card.value === "wild"){
//                                     return <li key={index} onClick={() => setIsWild(true)}>wild</li>
//                                 }
//                                 return (
//                                     <li 
//                                         key={index} 
//                                         onClick={() => playCard(card)}
//                                     >
//                                         {`${card.color} ${card.value}`}
//                                     </li>
//                                 )
//                             })
//                         }
//                         </ul>
//                     )
//                     : <p>Game has not been initialized yet</p>
//                 }
//             </div>
//             {
//                 isWild &&
//                 <div>
//                     <h2>Choose a new color</h2>
//                     <ul>
//                         <li>
//                             <button onClick={() => playWildCard("red")}>Red</button>
//                         </li>
//                         <li>
//                             <button onClick={() => playWildCard("blue")}>Blue</button>
//                         </li>
//                         <li>
//                             <button onClick={() => playWildCard("green")}>Green</button>
//                         </li>
//                         <li>
//                             <button onClick={() => playWildCard("yellow")}>Yellow</button>
//                         </li>
                        
//                     </ul>
//                 </div>
//             }
//             {
//                turn && 
//                status === "in_progress" &&
//                 <div>
//                     <h2>Draw Card</h2>
//                     <button onClick={drawCard}>Draw</button>
//                 </div>
//             }
//             {
//                 winner &&
//                 <div>
//                     <h2>Winner</h2>
//                     <p>{`Room winner: ${winner}`}</p>
//                     <p>{`Did ${playerName} win?: 
//                         ${
//                             winner === socket.id 
//                             ? "Yes" : "No"
//                         }`
//                         }
//                     </p>
//                 </div>
//             }
//             <h2>{errorMessage}</h2>
//         </div>
//     )
// }

// export default RoomPage

import React, { useEffect, useMemo, useState } from 'react';
import { socket } from '../socket/socket.js';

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
  const [roomData, setRoomData] = useState(null); // shared game state
  const [hand, setHand] = useState([]);           // your cards only
  const [winner, setWinner] = useState(null);     // winner socket id

  // =========================
  // UI STATE (frontend only)
  // =========================
  const [errorMessage, setErrorMessage] = useState('');
  const [selectedWildCard, setSelectedWildCard] = useState(null); // controls wild picker

  // =========================
  // SOCKET EVENT HANDLING
  // =========================
  useEffect(() => {
    const onConnect = () => {
      setConnected(true);
      console.log('Connected:', socket.id);
    };

    const onDisconnect = () => {
      setConnected(false);
      console.log('Disconnected');
    };

    // Shared game state update
    const onRoomUpdate = (nextRoomData) => {
      console.log('Received room data:', nextRoomData);
      setRoomData(nextRoomData);
      setErrorMessage('');

      // If game is no longer active, close wild picker
      if (nextRoomData?.gameStatus !== 'in_progress') {
        setSelectedWildCard(null);
      }
    };

    // Your private hand update
    const onHandUpdate = (handData) => {
      console.log('Received hand data:', handData);
      setHand(handData?.playerHand ?? []);
      setErrorMessage('');
    };

    // Game finished
    const onGameEnd = (winnerData) => {
      console.log('Received winner data:', winnerData);
      setWinner(winnerData.winner);

      // Close any open wild picker
      setSelectedWildCard(null);
    };

    // Backend validation errors
    const onActionError = ({ message }) => {
      setErrorMessage(message);
    };

    // Register listeners
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('room_update', onRoomUpdate);
    socket.on('hand_update', onHandUpdate);
    socket.on('game_end', onGameEnd);
    socket.on('action_error', onActionError);

    // Cleanup listeners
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
  // DERIVED STATE (computed)
  // =========================
  const gameStatus = roomData?.gameStatus ?? '';
  const currentTurn = roomData?.currentTurn ?? null;
  const topDiscardCard = roomData?.topDiscardCard ?? null;
  const playerList = roomData?.playerList ?? [];

  const isMyTurn = currentTurn === socket.id;
  const isGameInProgress = gameStatus === 'in_progress';
  const isGameFinished = gameStatus === 'finished' || !!winner;

  // Only allow actions when everything is valid
  const canAct = connected && isGameInProgress && isMyTurn && !isGameFinished;

  const didIWin = winner === socket.id;

  // =========================
  // JOIN BUTTON ENABLE CHECK
  // =========================
  const canJoinRoom = useMemo(() => {
    return connected && roomId.trim() && playerName.trim();
  }, [connected, roomId, playerName]);

  // =========================
  // ACTION HANDLERS
  // =========================

  // Join room
  const handleJoinRoom = () => {
    if (!canJoinRoom) return;

    // Reset UI state before joining
    setErrorMessage('');
    setWinner(null);
    setSelectedWildCard(null);
    setHand([]);

    socket.emit('join_room', {
      roomId,
      playerName,
    });
  };

  // Clicking a card
  const handleCardClick = (card) => {
    if (!canAct) return;

    setErrorMessage('');

    // If wild → open picker instead of playing immediately
    if (card.value === 'wild') {
      setSelectedWildCard(card);
      return;
    }

    // Normal card play
    socket.emit('play_card', {
      roomId,
      cardPlayed: card,
    });
  };

  // Choosing color for wild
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

  // Draw card
  const handleDrawCard = () => {
    if (!canAct) return;

    setErrorMessage('');
    setSelectedWildCard(null);

    socket.emit('draw_card', { roomId });
  };

  // =========================
  // RENDER
  // =========================
  return (
    <div>
      <h1>Uno Game</h1>
      <h2>{connected ? 'Connected' : 'Disconnected'}</h2>

      {/* ================= JOIN SECTION ================= */}
      <div>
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

      {/* ================= ROOM INFO ================= */}
      <h2>Room Info</h2>
      <div>
        <p>Room ID: {roomData?.roomId ?? 'N/A'}</p>
        <p>Game Status: {gameStatus || 'Not started'}</p>
        <p>Players: {playerList.length}</p>
      </div>

      {/* ================= TURN INFO ================= */}
      <h2>Turn Info</h2>
      <div>
        {currentTurn ? (
          <>
            <p>Current Turn: {currentTurn}</p>
            <p>{playerName || 'Player'} Turn?: {isMyTurn ? 'Yes' : 'No'}</p>
          </>
        ) : (
          <p>Create or join a room first.</p>
        )}
      </div>

      {/* ================= DISCARD ================= */}
      <h2>Top Discard Card</h2>
      <div>
        {topDiscardCard ? (
          <>
            <p>Color: {topDiscardCard.color}</p>
            <p>Value: {topDiscardCard.value}</p>
          </>
        ) : (
          <p>No discard card yet</p>
        )}
      </div>

      {/* ================= HAND ================= */}
      <h2>My Hand</h2>
      <div>
        {hand.length > 0 ? (
          <ul>
            {hand.map((card, index) => {
              const label =
                card.value === 'wild'
                  ? 'wild'
                  : `${card.color} ${card.value}`;

              return (
                <li
                  key={`${card.color}-${card.value}-${index}`}
                  onClick={() => handleCardClick(card)}
                  style={{
                    cursor: canAct ? 'pointer' : 'not-allowed',
                    opacity: canAct ? 1 : 0.6,
                  }}
                >
                  {label}
                </li>
              );
            })}
          </ul>
        ) : (
          <p>Game has not started yet</p>
        )}
      </div>

      {/* ================= WILD PICKER ================= */}
      {selectedWildCard && canAct && (
        <div>
          <h2>Choose a color</h2>
          <button onClick={() => handleWildColorChoice('red')}>Red</button>
          <button onClick={() => handleWildColorChoice('blue')}>Blue</button>
          <button onClick={() => handleWildColorChoice('green')}>Green</button>
          <button onClick={() => handleWildColorChoice('yellow')}>Yellow</button>
        </div>
      )}

      {/* ================= DRAW ================= */}
      {canAct && (
        <div>
          <h2>Draw Card</h2>
          <button onClick={handleDrawCard}>Draw</button>
        </div>
      )}

      {/* ================= WINNER ================= */}
      {winner && (
        <div>
          <h2>{didIWin ? 'You Win!' : 'You Lose!'}</h2>
          <p>Winner: {winner}</p>
        </div>
      )}

      {/* ================= ERROR ================= */}
      {errorMessage && <h2>{errorMessage}</h2>}
    </div>
  );
};

export default RoomPage;