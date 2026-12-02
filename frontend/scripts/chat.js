const chatInput = document.querySelector(".main-input");
const chatOutput = document.querySelector(".main-output");
const historyList = document.getElementById("conversationHistory");
const sendButton = document.querySelector(".send-button");
const newConversationButton = document.getElementById("newConversation");
const promptButtons = Array.from(document.querySelectorAll("[data-prompt]"));
const storage = window.TeacherAI.localStore;
let conversations = [];
let activeConversationId = null;
let requestInProgress = false;

function renderConversation(conversation, pendingMessage = null) {
  chatOutput.replaceChildren();
  const messages = pendingMessage
    ? [...conversation.messages, pendingMessage]
    : conversation.messages;
  messages.forEach(({ user, assistant, pending, error }) => {
    const turn = document.createElement("article");
    turn.className = "conversation-turn";

    const turnMessages = [];
    if (user) {
      turnMessages.push({ role: "user", label: "You", content: user });
    }
    if (assistant) {
      turnMessages.push({
        role: "assistant",
        label: "TeacherAI",
        content: assistant,
        pending,
        error,
      });
    }
    turnMessages.forEach(({ role, label, content, pending: isPending, error: isError }) => {
      const message = document.createElement("section");
      message.className = `chat-message chat-${role}${isPending ? " chat-pending" : ""}${isError ? " chat-error" : ""}`;

      const heading = document.createElement("strong");
      heading.className = "message-label";
      heading.textContent = label;

      const body = document.createElement("p");
      body.className = "message-content";
      body.textContent = content;

      message.append(heading, body);
      turn.append(message);
    });

    chatOutput.append(turn);
  });
  chatOutput.scrollIntoView({ block: "end", behavior: "smooth" });
}

function renderHistory() {
  historyList.replaceChildren();
  conversations
    .slice()
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .forEach((conversation) => {
      const card = document.createElement("div");
      card.className = "history-card";

      const openButton = document.createElement("button");
      openButton.type = "button";
      openButton.className = "history-item";
      openButton.textContent = conversation.title;
      openButton.setAttribute("aria-current", String(conversation.id === activeConversationId));
      openButton.addEventListener("click", () => {
        if (requestInProgress) {
          return;
        }
        activeConversationId = conversation.id;
        renderConversation(conversation);
        renderHistory();
      });

      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.className = "history-delete";
      deleteButton.setAttribute("aria-label", `Delete conversation: ${conversation.title}`);
      deleteButton.title = "Delete conversation";
      const deleteIcon = document.createElement("i");
      deleteIcon.className = "bi bi-trash";
      deleteIcon.setAttribute("aria-hidden", "true");
      deleteButton.append(deleteIcon);
      deleteButton.addEventListener("click", () => deleteConversation(conversation));

      card.append(openButton, deleteButton);
      historyList.append(card);
    });
}

async function deleteConversation(conversation) {
  if (requestInProgress) {
    return;
  }
  if (!window.confirm(`Delete "${conversation.title}" from conversation history?`)) {
    return;
  }

  const updatedConversations = conversations.filter((item) => item.id !== conversation.id);
  try {
    await storage.set("chatHistory", updatedConversations);
    conversations = updatedConversations;
    if (activeConversationId === conversation.id) {
      const latestConversation = updatedConversations
        .slice()
        .sort((a, b) => b.updatedAt - a.updatedAt)[0];
      activeConversationId = latestConversation?.id || null;
      if (latestConversation) {
        renderConversation(latestConversation);
      } else {
        chatOutput.replaceChildren();
      }
    }
    renderHistory();
  } catch (error) {
    console.error("Could not delete conversation:", error);
    chatOutput.innerText = `Could not delete this conversation locally: ${error.message}`;
  }
}

async function loadHistory() {
  try {
    conversations = (await storage.get("chatHistory")) || [];
    const latestConversation = conversations
      .slice()
      .sort((a, b) => b.updatedAt - a.updatedAt)[0];
    if (latestConversation) {
      activeConversationId = latestConversation.id;
      renderConversation(latestConversation);
    }
    renderHistory();
  } catch (error) {
    console.error("Could not load conversation history:", error);
    chatOutput.innerText = `Could not load local conversation history: ${error.message}`;
  }
}

async function sendRequest(prompt = null) {
  if (requestInProgress) {
    return;
  }
  const content = prompt || chatInput?.value.trim();
  if (!content) {
    return;
  }

  const conversation = conversations.find((item) => item.id === activeConversationId) || {
    id: crypto.randomUUID(),
    title: content.slice(0, 80),
    createdAt: Date.now(),
    updatedAt: Date.now(),
    messages: [],
  };
  const priorMessages = conversation?.messages || [];
  const context = priorMessages
    .map(({ user, assistant }) => `User: ${user}\nTeacherAI: ${assistant}`)
    .join("\n\n");
  const requestContent = context
    ? `Continue this conversation and respond to the latest user message.\n\n${context}\n\nUser: ${content}`
    : content;
  if (requestContent.length > 60000) {
    renderConversation(conversation, {
      user: content,
      assistant: "This conversation is too long to continue. Start a new conversation to keep chatting.",
      error: true,
    });
    return;
  }

  activeConversationId = conversation.id;
  requestInProgress = true;
  sendButton.disabled = true;
  newConversationButton.disabled = true;
  chatInput.disabled = true;
  promptButtons.forEach((button) => {
    button.disabled = true;
  });
  historyList.querySelectorAll("button").forEach((button) => {
    button.disabled = true;
  });
  renderConversation(conversation, { user: content, assistant: "Thinking...", pending: true });

  try {
    const result = await window.TeacherAI.api.request("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: requestContent }),
    });

    const savedConversation = {
      ...conversation,
      messages: [...conversation.messages, {
        user: content,
        assistant: result.output || "The AI returned an empty response.",
      }],
      updatedAt: Date.now(),
    };
    const index = conversations.findIndex((item) => item.id === savedConversation.id);
    const updatedConversations = index === -1
      ? [...conversations, savedConversation]
      : conversations.map((item) => item.id === savedConversation.id ? savedConversation : item);
    try {
      await storage.set("chatHistory", updatedConversations);
    } catch (error) {
      console.error("Could not save conversation history:", error);
      renderConversation(savedConversation, {
        assistant: `Response received, but local history could not be saved: ${error.message}`,
        error: true,
      });
      return;
    }
    conversations = updatedConversations;
    activeConversationId = savedConversation.id;
    renderConversation(savedConversation);
    renderHistory();
    historyList.scrollLeft = 0;
    if (chatInput) {
      chatInput.value = "";
    }
  } catch (error) {
    console.error("TeacherAI request failed:", error);
    const message = error instanceof TypeError
      ? "Could not reach the TeacherAI server. Make sure the backend is running at http://localhost:3000."
      : error.message;
    renderConversation(conversation, { user: content, assistant: message, error: true });
  } finally {
    requestInProgress = false;
    sendButton.disabled = false;
    newConversationButton.disabled = false;
    chatInput.disabled = false;
    promptButtons.forEach((button) => {
      button.disabled = false;
    });
    historyList.querySelectorAll("button").forEach((button) => {
      button.disabled = false;
    });
    chatInput?.focus();
  }
}

promptButtons.forEach((button) => {
  button.addEventListener("click", () => sendRequest(button.dataset.prompt));
});

sendButton?.addEventListener("click", () => sendRequest());
chatInput?.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    sendRequest();
  }
});

newConversationButton?.addEventListener("click", () => {
  if (requestInProgress) {
    return;
  }
  activeConversationId = null;
  chatOutput.innerText = "";
  renderHistory();
  chatInput?.focus();
});

loadHistory();
