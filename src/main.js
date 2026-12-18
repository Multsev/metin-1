import { Game } from "./game.js";
import { createAudio } from "./audio.js";

const game = new Game(document.getElementById("game-canvas"));
game.audio = createAudio();

if (["127.0.0.1", "localhost"].includes(location.hostname)) {
  window.metinDemo = game;
}
