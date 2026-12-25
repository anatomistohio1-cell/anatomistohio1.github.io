import { serveMedia } from "../_shared/media.js";

export async function onRequestGet(context) {
  return serveMedia(context, "originals");
}
