// Sends outbound WhatsApp messages via Meta's Graph API. Receiving is
// handled separately in server.js's webhook routes, since WhatsApp pushes
// incoming messages to a registered URL rather than being polled.
const GRAPH_VERSION = "v20.0";

function graphUrl() {
  return `https://graph.facebook.com/${GRAPH_VERSION}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
}

function mediaUrl() {
  return `https://graph.facebook.com/${GRAPH_VERSION}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/media`;
}

async function sendWhatsAppMessage(toNumber, text) {
  // WhatsApp caps text messages around 4096 chars - split long answers,
  // same approach as the Telegram bot.
  const chunks = text.match(/[\s\S]{1,3900}/g) || [text];
  for (const chunk of chunks) {
    const res = await fetch(graphUrl(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: toNumber,
        type: "text",
        text: { body: chunk },
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`WhatsApp send failed (${res.status}): ${body}`);
    }
  }
}

// Sends a document (e.g. a generated PDF) as a WhatsApp message. The Graph
// API requires the bytes to be uploaded first to get a media id, then a
// separate call sends the actual message referencing that id.
async function sendWhatsAppDocument(toNumber, buffer, filename) {
  const form = new FormData();
  form.append("messaging_product", "whatsapp");
  form.append("file", new Blob([buffer], { type: "application/pdf" }), filename);

  const uploadRes = await fetch(mediaUrl(), {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}` },
    body: form,
  });
  if (!uploadRes.ok) {
    throw new Error(`WhatsApp media upload failed (${uploadRes.status}): ${await uploadRes.text().catch(() => "")}`);
  }
  const { id: mediaId } = await uploadRes.json();

  const sendRes = await fetch(graphUrl(), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: toNumber,
      type: "document",
      document: { id: mediaId, filename },
    }),
  });
  if (!sendRes.ok) {
    throw new Error(`WhatsApp document send failed (${sendRes.status}): ${await sendRes.text().catch(() => "")}`);
  }
}

module.exports = { sendWhatsAppMessage, sendWhatsAppDocument };
