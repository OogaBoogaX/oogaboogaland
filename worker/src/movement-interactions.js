// Combined staging entrypoint only. #1485 supplies the directory and owner classes.
import { MovementDirectory as Directory } from "./movement-directory.js";
import { withInteractions } from "./interaction-service.js";
export { default, MovementOwner, MovementControl } from "./movement-directory.js";
export const MovementDirectory = withInteractions(Directory);
