import { moduleApi } from "../scripts/api.js";
import { registerModuleSocket } from "../scripts/module-registry.js";
import API from "./API.js";
import { CONSTANTS } from "./constants/constants.js";

export let betterRolltablesSocket;

/** Register the two gameplay actions once socketlib becomes available. */
export function registerSocket() {
  if (betterRolltablesSocket) return betterRolltablesSocket;
  const socket = socketlib.registerModule(CONSTANTS.MODULE_ID);
  socket.register("invokeGenericChatCardCreateArr", (...args) => API.invokeGenericChatCardCreateArr(...args));
  socket.register("invokeBetterTableRollArr", (...args) => API.invokeBetterTableRollArr(...args));
  registerModuleSocket(socket);
  moduleApi._useSocketlib(socket);
  betterRolltablesSocket = socket;
  return socket;
}
