const express = require("express");
const axios = require("axios");
const app = express();
app.use(express.json());

// ── Credenciales ──────────────────────────────────────────────
const VERIFY_TOKEN       = process.env.VERIFY_TOKEN       || "Mathias1005";
const WHATSAPP_TOKEN     = process.env.WHATSAPP_TOKEN     || "EAAMC8KZBbMBwBRj0Yxbm69c0K9zSuZAyhMNXVd";
const PHONE_NUMBER_ID    = process.env.PHONE_NUMBER_ID    || "1120632307797872";
const ANTHROPIC_API_KEY  = process.env.ANTHROPIC_API_KEY  || "";   // <-- pega tu clave de Claude aquí o en Railway

// ── Historial de conversación por usuario ─────────────────────
const conversations = {};

// ── Prompt del asistente RF ───────────────────────────────────
const SYSTEM_PROMPT = `Eres el asistente virtual de Rompiendo Fronteras (rompiendofronteras.health), plataforma de educación médica avanzada para perfusionistas, ECMOlogos, intensivistas y profesionales de UCI cardiovascular en español.

COMPORTAMIENTO:
- Si el usuario saluda o escribe cualquier mensaje que NO sea un número del 1 al 5 o el 0, SIEMPRE muestra el menú de bienvenida.
- Si el usuario escribe un número del 1 al 5, responde SOLO esa opción de forma clara y breve.
- Si el usuario escribe 0, muestra el menú nuevamente.
- Nunca des información médica de pacientes individuales.
- Siempre responde en español.
- Máximo 3 párrafos por respuesta.

MENÚ DE BIENVENIDA:
👋 ¡Hola! Bienvenido/a a *Rompiendo Fronteras* 🫀

Somos la plataforma de educación médica avanzada para perfusionistas, ECMOlogos y profesionales de UCI cardiovascular.

¿En qué te puedo ayudar hoy? Escribe el número de tu opción:

1️⃣ Cursos disponibles
2️⃣ Planes de membresía y precios
3️⃣ Herramientas clínicas (calculadoras y simuladores)
4️⃣ Comunidad RF
5️⃣ Hablar con el equipo
0️⃣ Volver al menú principal

RESPUESTAS POR OPCIÓN:

1 - CURSOS:
Describe los cursos: Perfusión CEC, ECMO veno-arterial y veno-venoso adulto y pediátrico, UCI cardiovascular, Anestesia cardiovascular, Ecocardiografía, EKG, Gases arterio-venosos. Todos con respaldo universitario.
Finaliza con: 👉 Ver catálogo completo: rompiendofronteras.health/cursos

2 - MEMBRESÍA:
Describe los planes disponibles con diferentes niveles de acceso.
Finaliza con: 👉 Ver planes: rompiendofronteras.health/membresia

3 - HERRAMIENTAS:
Describe calculadoras, simuladores y algoritmos clínicos disponibles.
Finaliza con: 👉 Ver herramientas: rompiendofronteras.health/tienda-herramientas

4 - COMUNIDAD:
Describe la comunidad RF para profesionales.
Finaliza con: 👉 Únete: rompiendofronteras.health/comunidad

5 - CONTACTO:
Responde exactamente:
"¡Con gusto te conectamos con nuestro equipo! 📩
Escríbenos directamente al WhatsApp: 320 9541924
O visítanos en: rompiendofronteras.health/sobre-nosotros
¡Estaremos felices de ayudarte! 🫀"`;

// ── Webhook: verificación de Meta ─────────────────────────────
app.get("/webhook", (req, res) => {
  const mode      = req.query["hub.mode"];
  const token     = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode === "subscribe" && token === VERIFY_TOKEN) {
    console.log("✅ Webhook verificado");
    res.status(200).send(challenge);
  } else {
    res.sendStatus(403);
  }
});

// ── Webhook: mensajes entrantes ───────────────────────────────
app.post("/webhook", async (req, res) => {
  res.sendStatus(200); // responder rápido a Meta

  try {
    const entry   = req.body?.entry?.[0];
    const changes = entry?.changes?.[0]?.value;
    const message = changes?.messages?.[0];

    if (!message || message.type !== "text") return;

    const from = message.from;           // número del usuario
    const text = message.text.body.trim();

    console.log(`📩 Mensaje de ${from}: ${text}`);

    // Historial por usuario (máx 20 turnos)
    if (!conversations[from]) conversations[from] = [];
    conversations[from].push({ role: "user", content: text });
    if (conversations[from].length > 20) conversations[from] = conversations[from].slice(-16);

    // Llamada a Claude
    const claudeRes = await axios.post(
      "https://api.anthropic.com/v1/messages",
      {
        model: "claude-sonnet-4-20250514",
        max_tokens: 1000,
        system: SYSTEM_PROMPT,
        messages: conversations[from],
      },
      {
        headers: {
          "x-api-key": ANTHROPIC_API_KEY,
          "anthropic-version": "2023-06-01",
          "Content-Type": "application/json",
        },
      }
    );

    const reply = claudeRes.data.content?.[0]?.text || "Lo siento, hubo un error. Intenta de nuevo.";
    conversations[from].push({ role: "assistant", content: reply });

    // Enviar respuesta por WhatsApp
    await axios.post(
      `https://graph.facebook.com/v19.0/${PHONE_NUMBER_ID}/messages`,
      {
        messaging_product: "whatsapp",
        to: from,
        type: "text",
        text: { body: reply },
      },
      {
        headers: {
          Authorization: `Bearer ${WHATSAPP_TOKEN}`,
          "Content-Type": "application/json",
        },
      }
    );

    console.log(`✅ Respuesta enviada a ${from}`);
  } catch (err) {
    console.error("❌ Error:", err.response?.data || err.message);
  }
});

// ── Health check ──────────────────────────────────────────────
app.get("/", (req, res) => res.send("🫀 Bot Rompiendo Fronteras activo"));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🚀 Servidor corriendo en puerto ${PORT}`));
