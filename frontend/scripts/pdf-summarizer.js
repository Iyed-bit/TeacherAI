const fileInput = document.getElementById("inpFile");
const uploadButton = document.getElementById("btnUpload");
const lessonInput = document.getElementById("resultText");
const summarizeButton = document.getElementById("summarizeButton");
const summaryOutput = document.getElementById("summaryOutput");
const historyList = document.getElementById("summaryHistory");
const storage = window.TeacherAI.localStore;
let selectedFile = null;
let summaryHistory = [];
let activeSummaryId = null;
let summarizationInProgress = false;

function getFileRecord(file) {
  return file ? {
    name: file.name,
    type: file.type,
    lastModified: file.lastModified,
    blob: file,
  } : null;
}

function setSelectedFile(fileRecord) {
  selectedFile = fileRecord
    ? new File([fileRecord.blob], fileRecord.name, {
      type: fileRecord.type,
      lastModified: fileRecord.lastModified,
    })
    : null;

  if (selectedFile) {
    const transfer = new DataTransfer();
    transfer.items.add(selectedFile);
    fileInput.files = transfer.files;
  } else {
    fileInput.value = "";
  }
}

async function saveDraft() {
  await storage.set("summaryDraft", {
    file: getFileRecord(selectedFile),
    text: lessonInput.value,
    summary: summaryOutput.textContent,
    selectedSummaryId: activeSummaryId,
    updatedAt: Date.now(),
  });
}

function displaySummary(item) {
  activeSummaryId = item.id;
  lessonInput.value = item.text;
  summaryOutput.textContent = item.summary;
  setSelectedFile(item.file);
}

function renderHistory() {
  historyList.replaceChildren();
  summaryHistory
    .slice()
    .sort((a, b) => b.createdAt - a.createdAt)
    .forEach((item) => {
      const card = document.createElement("div");
      card.className = "summary-history-card";

      const openButton = document.createElement("button");
      openButton.type = "button";
      openButton.className = "summary-history-item";
      openButton.textContent = item.title;
      openButton.setAttribute("aria-current", String(item.id === activeSummaryId));
      openButton.addEventListener("click", async () => {
        if (summarizationInProgress) {
          return;
        }
        displaySummary(item);
        try {
          await saveDraft();
        } catch (error) {
          console.error("Could not restore the selected summary:", error);
          summaryOutput.textContent += `\n\nCould not save this as the current draft: ${error.message}`;
        }
        renderHistory();
      });

      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.className = "summary-history-delete";
      deleteButton.setAttribute("aria-label", `Delete summary: ${item.title}`);
      deleteButton.title = "Delete summary";
      const deleteIcon = document.createElement("i");
      deleteIcon.className = "bi bi-trash";
      deleteIcon.setAttribute("aria-hidden", "true");
      deleteButton.append(deleteIcon);
      deleteButton.addEventListener("click", () => deleteSummary(item));

      card.append(openButton, deleteButton);
      historyList.append(card);
    });
}

async function deleteSummary(item) {
  if (summarizationInProgress) {
    return;
  }
  if (!window.confirm(`Delete "${item.title}" from summary history?`)) {
    return;
  }

  const updatedHistory = summaryHistory.filter((summary) => summary.id !== item.id);
  try {
    await storage.set("summaryHistory", updatedHistory);
    summaryHistory = updatedHistory;
    if (activeSummaryId === item.id) {
      const latestSummary = updatedHistory
        .slice()
        .sort((a, b) => b.createdAt - a.createdAt)[0];
      if (latestSummary) {
        displaySummary(latestSummary);
      } else {
        activeSummaryId = null;
        selectedFile = null;
        fileInput.value = "";
        lessonInput.value = "";
        summaryOutput.textContent = "";
      }
      await saveDraft();
    }
    renderHistory();
  } catch (error) {
    console.error("Could not delete summary:", error);
    summaryOutput.textContent = `Could not update local summary history: ${error.message}`;
    renderHistory();
  }
}

function restoreDraft(draft) {
  lessonInput.value = draft.text || "";
  summaryOutput.textContent = draft.summary || "";
  setSelectedFile(draft.file);
  activeSummaryId = draft.selectedSummaryId || null;
}

async function loadPageData() {
  try {
    summaryHistory = (await storage.get("summaryHistory")) || [];
    const draft = await storage.get("summaryDraft");
    const latestSummary = summaryHistory
      .slice()
      .sort((a, b) => b.createdAt - a.createdAt)[0];
    if (draft) {
      restoreDraft(draft);
      const draftMatchesSavedSummary = summaryHistory.some((item) => (
        item.text === draft.text
        && item.summary === draft.summary
        && (item.file?.name || null) === (draft.file?.name || null)
      ));
      if (latestSummary && (draft.selectedSummaryId || draftMatchesSavedSummary)) {
        displaySummary(latestSummary);
      }
    } else if (latestSummary) {
      displaySummary(latestSummary);
    }
    renderHistory();
  } catch (error) {
    console.error("Could not load local lesson data:", error);
    summaryOutput.textContent = `Could not load local lesson data: ${error.message}`;
  }
}

async function extractPdf(file) {
  const formData = new FormData();
  formData.append("pdfFile", file);
  const result = await window.TeacherAI.api.request("/api/pdf/extract", {
    method: "POST",
    body: formData,
  });
  if (typeof result.text !== "string" || !result.text.trim()) {
    throw new Error("No readable text was found in the PDF.");
  }
  return result.text.trim();
}

uploadButton.addEventListener("click", async () => {
  const file = fileInput.files?.[0] || selectedFile;
  if (!file) {
    summaryOutput.textContent = "Choose a PDF file first.";
    return;
  }

  uploadButton.disabled = true;
  activeSummaryId = null;
  renderHistory();
  summaryOutput.textContent = "Extracting text...";
  try {
    selectedFile = file;
    lessonInput.value = await extractPdf(file);
    await saveDraft();
    summaryOutput.textContent = "Text extracted. Click Summarize Lesson to create a summary.";
    await saveDraft();
  } catch (error) {
    console.error("PDF extraction failed:", error);
    summaryOutput.textContent = error.message;
  } finally {
    uploadButton.disabled = false;
  }
});

summarizeButton.addEventListener("click", async () => {
  if (summarizationInProgress) {
    return;
  }
  summarizeButton.disabled = true;
  summarizationInProgress = true;
  activeSummaryId = null;
  renderHistory();
  summaryOutput.textContent = "Preparing lesson...";
  try {
    const file = fileInput.files?.[0] || selectedFile;
    const lesson = file ? await extractPdf(file) : lessonInput.value.trim();
    if (!lesson) {
      summaryOutput.textContent = "Choose a PDF or paste lesson text before summarizing.";
      return;
    }

    if (file) {
      lessonInput.value = lesson;
    }

    summaryOutput.textContent = "Summarizing lesson...";
    const result = await window.TeacherAI.api.request("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content: `Summarize this lesson for a student. Start with a short main idea, then give the key concepts as clear numbered points. Keep the summary accurate, concise, and based only on the lesson text.\n\nLesson:\n${lesson}`,
      }),
    });
    summaryOutput.textContent = result.output || "The AI returned an empty summary.";
    const item = {
      id: crypto.randomUUID(),
      title: (file?.name || lesson.slice(0, 80) || "Lesson summary"),
      createdAt: Date.now(),
      file: getFileRecord(file),
      text: lesson,
      summary: summaryOutput.textContent,
    };
    const updatedHistory = [...summaryHistory, item];
    await storage.set("summaryHistory", updatedHistory);
    summaryHistory = updatedHistory;
    activeSummaryId = item.id;
    selectedFile = file || null;
    await saveDraft();
    renderHistory();
    historyList.scrollLeft = 0;
  } catch (error) {
    console.error("Lesson summarization failed:", error);
    summaryOutput.textContent = error instanceof TypeError
      ? "Could not reach the TeacherAI server. Make sure the backend is running at http://localhost:3000."
      : error.message;
  } finally {
    summarizeButton.disabled = false;
    summarizationInProgress = false;
  }
});

fileInput.addEventListener("change", async () => {
  selectedFile = fileInput.files?.[0] || null;
  activeSummaryId = null;
  renderHistory();
  try {
    await saveDraft();
  } catch (error) {
    console.error("Could not save the selected lesson file:", error);
    summaryOutput.textContent = `Could not save the selected file locally: ${error.message}`;
  }
});

lessonInput.addEventListener("input", () => {
  if (activeSummaryId) {
    activeSummaryId = null;
    renderHistory();
  }
  saveDraft().catch((error) => {
    console.error("Could not save the lesson text:", error);
    summaryOutput.textContent = `Could not save the lesson text locally: ${error.message}`;
  });
});

document.getElementById("newSummary")?.addEventListener("click", async () => {
  if (summarizationInProgress) {
    return;
  }
  activeSummaryId = null;
  selectedFile = null;
  fileInput.value = "";
  lessonInput.value = "";
  summaryOutput.textContent = "";
  renderHistory();
  try {
    await saveDraft();
    lessonInput.focus();
  } catch (error) {
    console.error("Could not start a new summary:", error);
    summaryOutput.textContent = `Could not save the new draft locally: ${error.message}`;
  }
});

loadPageData();
