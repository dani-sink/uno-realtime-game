import { useState, useEffect } from "react";
import { socket } from "./socket/socket.js";
import RoomPage from "./pages/RoomPage.jsx";

function App() {
  // const [roomId, setRoomId] = useState("");
  // const [message, setMessage] = useState("");
  // const [messageUI, setMessageUI] = useState("");
  // const [players, setPlayers] = useState([]);
  // const [isRoomFull, setIsRoomFull] = useState(false);
  // const [errorMessage, setErrorMessage] = useState("")

  // const joinRoom = () => {
  //   if (!roomId.trim()) return;

  //   setIsRoomFull(false); // reset state
  //   socket.emit("join_room", { roomId });
  // };

  // const sendMessage = () => {
  //   if (!roomId.trim() || !message.trim()) return;

  //   socket.emit("send_message", { roomId, message });
  // };

  // useEffect(() => {
  //   const handleConnect = () => {
  //     console.log("Connected:", socket.id);
  //   };

  //   const handleReceiveMessage = (data) => {
  //     setMessageUI(data.message);
  //   };

  //   const handleRoomUpdate = (data) => {
  //     setPlayers(data.playerList);
  //     setIsRoomFull(false); // successful join clears full state
  //   };

  //   const handleRoomFull = () => {
  //     setIsRoomFull(true);
  //   };

  //   const onActionError = ({ message }) => {
  //     setErrorMessage(message)
  //   }

  //   socket.on("connect", handleConnect);
  //   socket.on("receive_message", handleReceiveMessage);
  //   socket.on("room_update", handleRoomUpdate);
  //   socket.on("room_full", handleRoomFull);
  //   socket.on("action_error", handleActionError);
    
  //   return () => {
  //     socket.off("connect", handleConnect);
  //     socket.off("receive_message", handleReceiveMessage);
  //     socket.off("room_update", handleRoomUpdate);
  //     socket.off("room_full", handleRoomFull);
  //     socket.off("action_error", handleActionError);
  //   };
  // }, []);

  // return (
  //   <div>
  //     <input
  //       type="text"
  //       placeholder="Room ID"
  //       value={roomId}
  //       onChange={(e) => setRoomId(e.target.value)}
  //     />
  //     <button onClick={joinRoom}>Join Room</button>

  //     <input
  //       type="text"
  //       placeholder="Message"
  //       value={message}
  //       onChange={(e) => setMessage(e.target.value)}
  //     />
  //     <button onClick={sendMessage}>Send Message</button>

  //     <h2>{messageUI}</h2>

  //     {isRoomFull && <h2>Room is Full!</h2>}

  //     <ul>
  //       {players.map((id, index) => (
  //         <li key={id}>
  //           User {index + 1}: {id}
  //         </li>
  //       ))}
  //     </ul>
  //     <h2>{errorMessage}</h2>
  //   </div>
    
  // );
  return <RoomPage />;
}

export default App;