import AsyncStorage from "@react-native-async-storage/async-storage";

const BASE_URL_KEY = "chain_base_url";
const UID_KEY = "chain_uid";

function generateUid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

export async function getBaseUrl() {
  return (await AsyncStorage.getItem(BASE_URL_KEY)) || "";
}

export async function setBaseUrl(url) {
  await AsyncStorage.setItem(BASE_URL_KEY, url.trim());
}

// Persists a per-install id on first launch - matches server.js's
// `uidOf(req)` header convention so history/preferences scope per device.
export async function getUid() {
  let uid = await AsyncStorage.getItem(UID_KEY);
  if (!uid) {
    uid = generateUid();
    await AsyncStorage.setItem(UID_KEY, uid);
  }
  return uid;
}
