
import { Redis } from "@upstash/redis";

const BOT_TOKEN = process.env.BOT_TOKEN;
const ADMIN_CHAT_ID = process.env.ADMIN_CHAT_ID;
const WEBHOOK_SECRET = process.env.TELEGRAM_WEBHOOK_SECRET;

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.UPSTASH_REDIS_REST_TOKEN,
});

async function telegram(method, payload) {
  const response = await fetch(
    `https://api.telegram.org/bot${BOT_TOKEN}/${method}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );

  const data = await response.json();

  if (!data.ok) {
    throw new Error(data.description || "Telegram API request failed");
  }

  return data.result;
}

async function sendText(chatId, text) {
  return telegram("sendMessage", {
    chat_id: chatId,
    text,
  });
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).send("Method not allowed");
  }

  if (!BOT_TOKEN || !ADMIN_CHAT_ID || !WEBHOOK_SECRET) {
    return res.status(500).send("Bot configuration is incomplete");
  }

  const suppliedSecret =
    req.headers["x-telegram-bot-api-secret-token"];

  if (suppliedSecret !== WEBHOOK_SECRET) {
    return res.status(401).send("Unauthorized");
  }

  try {
    const message = req.body?.message;

    if (!message || !message.chat) {
      return res.status(200).send("OK");
    }

    const chatId = String(message.chat.id);
    const isAdmin = chatId === String(ADMIN_CHAT_ID);

    // Only handle private chats.
    if (message.chat.type !== "private") {
      return res.status(200).send("OK");
    }

    // ADMIN: route a reply to the original sender.
    if (isAdmin) {
      const repliedMessageId =
        message.reply_to_message?.message_id;

      if (!repliedMessageId) {
        return res.status(200).send("OK");
      }

      const senderId = await redis.get(
        `reply:${ADMIN_CHAT_ID}:${repliedMessageId}`
      );

      if (!senderId) {
        await sendText(
          ADMIN_CHAT_ID,
          "This reply link has expired or is invalid. Reply directly to a recent message received through this bot."
        );
        return res.status(200).send("OK");
      }

      await telegram("copyMessage", {
        chat_id: String(senderId),
        from_chat_id: ADMIN_CHAT_ID,
        message_id: message.message_id,
      });

      await sendText(ADMIN_CHAT_ID, "Reply delivered.");

      return res.status(200).send("OK");
    }

    // USER COMMANDS.
    const text = message.text || "";

    if (text.startsWith("/start")) {
      await sendText(
        chatId,
        "Welcome! You can send me a message or photo, and it will be delivered privately to the admin. The admin can reply to you through this bot."
      );
      return res.status(200).send("OK");
    }

    if (text.startsWith("/help")) {
      await sendText(
        chatId,
        "Send a text message, photo, or supported Telegram media. Your message will be delivered to the admin. Please do not send spam or illegal content."
      );
      return res.status(200).send("OK");
    }

    if (text.startsWith("/id")) {
      await sendText(chatId, `Your Telegram ID: ${chatId}`);
      return res.status(200).send("OK");
    }

    // Basic rate limit: 15 messages per user per minute.
    const rateKey = `rate:${chatId}`;
    const count = await redis.incr(rateKey);

    if (count === 1) {
      await redis.expire(rateKey, 60);
    }

    if (count > 15) {
      await sendText(
        chatId,
        "You are sending messages too quickly. Please wait a minute and try again."
      );
      return res.status(200).send("OK");
    }

    // Notify admin, then copy the user's message without forward attribution.
    await sendText(
      ADMIN_CHAT_ID,
      `📩 New inbox message\nSender Telegram ID: ${chatId}\nReply directly to the message below to respond.`
    );

    const copied = await telegram("copyMessage", {
      chat_id: ADMIN_CHAT_ID,
      from_chat_id: chatId,
      message_id: message.message_id,
    });

    // Link the admin's copied message to the original sender.
    await redis.set(
      `reply:${ADMIN_CHAT_ID}:${copied.message_id}`,
      chatId,
      { ex: 60 * 60 * 24 * 30 }
    );

    await sendText(chatId, "Your message has been delivered.");

    return res.status(200).send("OK");
  } catch (error) {
    // Avoid logging credentials or message contents.
    console.error("Webhook processing error:", error.message);
    return res.status(200).send("OK");
  }
}
