// Combined private staging entrypoint only. The ordinary island directory
// ignores the fixture layout even if a deployment carries the same variable.
import { MovementDirectory as Directory } from "../src/movement-interactions.js";
export { default, MovementControl, MovementOwner } from "../src/movement-interactions.js";

export class MovementDirectory extends Directory {
  static privateCrowd = true;
}
