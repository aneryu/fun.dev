import tidehouseDrift from "./tidehouse-drift.js";

export const VIDEOS = [tidehouseDrift];

export function getVideoById(id) {
  return VIDEOS.find((v) => v.id === id) || VIDEOS[0];
}
