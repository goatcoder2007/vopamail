import { useEffect, useRef, useState } from "react";
import type { AppApi } from "../../app-api";
import type { ComposeState } from "../app/useVopaApp";
import type { Member } from "../../types";
import { displayEmail, formatFileSize, normalizeName, scanModeration } from "../../utils";
import { Avatar, FileTile, Icon } from "../shared/ui";

type RecipientField = "to" | "cc" | "bcc";
type RecipientTone = "student" | "teacher" | "all";
type RecipientSuggestion = { label: string; value: string; title: string; tone: RecipientTone; url?: string | null };

export function ComposePanel({ api }: { api: AppApi }) {
  const { compose, state } = api;
  const fileInput = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [dragging, setDragging] = useState(false);
  if (!state.profile) return null;
  const moderation = scanModeration([compose.subject, compose.body].join(" "));
  const isTeacher = state.profile.role === "teacher";

  const hasFiles = (event: React.DragEvent) => Array.from(event.dataTransfer.types).includes("Files");
  const dragHandlers = {
    onDragEnter: (event: React.DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepth.current += 1;
      setDragging(true);
    },
    onDragOver: (event: React.DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
    },
    onDragLeave: (event: React.DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (!dragDepth.current) setDragging(false);
    },
    onDrop: (event: React.DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepth.current = 0;
      setDragging(false);
      if (event.dataTransfer.files.length) void api.actions.addAttachments(event.dataTransfer.files);
    }
  };

  return (
    <section id="composePanel" className={`compose-panel${compose.minimized ? " minimized" : ""}${dragging ? " is-dropping" : ""}`} hidden={!compose.open} aria-label="Compose message" {...dragHandlers}>
      <header className="compose-head">
        <h2 id="composeTitle">{compose.title}</h2>
        <div className="compose-head-actions">
          <button id="minimizeCompose" className="icon-btn" type="button" aria-label="Minimize compose" onClick={() => api.actions.updateCompose({ minimized: !compose.minimized })}><Icon name="minus" /></button>
          <button id="closeCompose" className="icon-btn" type="button" aria-label="Close compose" onClick={api.actions.closeComposePanel}><Icon name="close" /></button>
        </div>
      </header>
      {dragging ? (
        <div className="drop-overlay" aria-hidden="true">
          <Icon name="file" className="drop-icon" />
          <strong>Drop files to attach</strong>
          <span>Up to 10 MB per file</span>
        </div>
      ) : null}
      <form id="composeForm" className="compose-form" onSubmit={(event) => {
        event.preventDefault();
        void api.actions.sendMessage();
      }}>
        <RecipientRow api={api} id="composeTo" suggestionsId="recipientSuggestions" label="To" field="to" value={compose.to} placeholder={isTeacher ? "Name, or /all to email all students" : "Classmate name"} />
        <RecipientRow api={api} id="composeCc" suggestionsId="ccSuggestions" label="Cc" field="cc" value={compose.cc} placeholder="Classmate name" />
        <RecipientRow api={api} id="composeBcc" suggestionsId="bccSuggestions" label="Bcc" field="bcc" value={compose.bcc} placeholder="Classmate name" />
        {isTeacher ? (
          <label className="convo-toggle" htmlFor="composeGroupToggle">
            <input
              id="composeGroupToggle"
              type="checkbox"
              className="convo-toggle-input"
              checked={compose.group}
              onChange={(event) => api.actions.updateCompose({ group: event.target.checked })}
            />
            <span className="convo-toggle-switch" aria-hidden="true" />
            <span className="convo-toggle-copy">
              <strong>Group conversation</strong>
              <small>Everyone can reply and see all replies, like a forum.</small>
            </span>
          </label>
        ) : null}
        <div className="compose-field">
          <label htmlFor="composeSubject">Subject</label>
          <input id="composeSubject" type="text" placeholder="What is this about?" value={compose.subject} onChange={(event) => api.actions.updateCompose({ subject: event.target.value })} />
        </div>
        <label className="sr-only" htmlFor="composeBody">Message</label>
        <textarea id="composeBody" placeholder="Write your message… or drop files anywhere in this window" value={compose.body} onChange={(event) => api.actions.updateCompose({ body: event.target.value })} />
        <div id="composeModeration" className="compose-moderation" role="status" aria-live="polite" hidden={!moderation.flagged}>
          Flagged words: {moderation.terms.slice(0, 4).join(", ")}
        </div>
        <div id="attachmentChips" className="attachment-chips">
          {compose.attachments.map((file, index) => (
            <div className="attachment-card" key={`${file.path}-${index}`}>
              <FileTile file={file} imageSrc={file.thumb} />
              <span className="attachment-info"><strong className="attachment-name">{file.name}</strong><span className="attachment-meta">{formatFileSize(file.size)}</span></span>
              <button type="button" className="attachment-remove" aria-label={`Remove ${file.name}`} onClick={() => api.actions.removeAttachment(index)}><Icon name="close" className="icon icon-sm" /></button>
            </div>
          ))}
        </div>
        <p id="composeError" className="form-error" role="alert" hidden={!compose.error}>{compose.error}</p>
        <footer className="compose-actions">
          <input id="fileInput" ref={fileInput} type="file" multiple hidden onChange={(event) => {
            if (event.target.files) void api.actions.addAttachments(event.target.files);
            event.target.value = "";
          }} />
          <button id="attachBtn" className="btn ghost" type="button" onClick={() => fileInput.current?.click()}>Attach files</button>
          <button id="sendBtn" className="btn primary" type="submit" disabled={compose.saving}>
            <span>{compose.saving ? "Sending…" : "Send"}</span>
            <Icon name="send" />
          </button>
          <button id="saveDraftBtn" className="btn ghost" type="button" onClick={() => void api.actions.saveDraft(true)} disabled={compose.saving}>Save draft</button>
          <button id="discardBtn" className="icon-btn danger" type="button" title="Discard" aria-label="Discard message" onClick={() => void api.actions.discardCompose()}><Icon name="trash" /></button>
        </footer>
      </form>
    </section>
  );
}

function RecipientRow({ api, id, suggestionsId, label, field, value, placeholder }: {
  api: AppApi;
  id: string;
  suggestionsId: string;
  label: string;
  field: RecipientField;
  value: string;
  placeholder: string;
}) {
  const { state } = api;
  const [pending, setPending] = useState("");
  const [focused, setFocused] = useState(false);
  const valueRef = useRef(value);
  const selected = value.split(",").map((part) => part.trim()).filter(Boolean);
  const query = normalizeName(pending);
  const isTeacher = state.profile?.role === "teacher";

  useEffect(() => {
    if (value !== valueRef.current) {
      valueRef.current = value;
      setPending("");
    }
  }, [value]);

  const writeValue = (next: string) => {
    valueRef.current = next;
    api.actions.updateCompose({ [field]: next } as Partial<ComposeState>);
  };
  const appendTokens = (tokens: string[]) => {
    const next = valueRef.current.split(",").map((part) => part.trim()).filter(Boolean);
    tokens.forEach((token) => {
      const clean = token.trim();
      if (clean && !next.some((existing) => normalizeName(existing) === normalizeName(clean))) next.push(clean);
    });
    writeValue(next.join(", "));
  };
  const commitPending = () => {
    if (!pending.trim()) return;
    appendTokens([pending]);
    setPending("");
  };
  const removeToken = (index: number) => {
    const next = valueRef.current.split(",").map((part) => part.trim()).filter(Boolean);
    next.splice(index, 1);
    writeValue(next.join(", "));
  };

  const suggestions: RecipientSuggestion[] = [];
  const showSuggestions = focused && query.length >= 2;
  if (showSuggestions && isTeacher && "email all students".startsWith(query)) {
    suggestions.push({
      label: "Email all students (" + state.members.filter((member) => member.role === "student").length + ")",
      value: "All students",
      title: "Send one message to every student in this section",
      tone: "all"
    });
  }
  if (showSuggestions && isTeacher && ("/all".startsWith(query) || query === "all")) {
    suggestions.push({ label: "/all", value: "All students", title: "Send one message to every student in this section", tone: "all" });
  }
  const candidates = state.members
    .filter((member) => member.uid !== state.profile?.uid)
    .filter((member) => isTeacher || member.role !== "student" || state.settings.studentMessaging !== false)
    .map((member) => ({ member, rank: recipientRank(member, query) }))
    .filter((item) => item.rank >= 0)
    .sort((a, b) => {
      if (!isTeacher) {
        const teacherDelta = Number(b.member.role === "teacher") - Number(a.member.role === "teacher");
        if (teacherDelta !== 0) return teacherDelta;
      }
      return a.rank - b.rank || a.member.nameLower.localeCompare(b.member.nameLower);
    });
  const contacts = candidates.slice(0, 6);
  if (!isTeacher) {
    candidates
      .filter((item) => item.member.role === "teacher" && !contacts.includes(item))
      .forEach((item) => contacts.push(item));
  }
  contacts.forEach((item) => suggestions.push({
    label: item.member.name,
    value: item.member.name,
    title: `${displayEmail(item.member.name)} · ${item.member.role}`,
    tone: recipientTone(item.member.name, state.members),
    url: item.member.avatarUrl
  }));

  return (
    <div className="compose-field compose-field-recipient">
      <label htmlFor={id}>{label}</label>
      <div className="recipient-chips">
        {selected.map((name, index) => {
          const tone = recipientTone(name, state.members);
          return (
            <span className="recipient-chip" key={`${name}-${index}`}>
              <Avatar name={name} url={recipientMember(name, state.members)?.avatarUrl} className={`recipient-chip-avatar${tone === "teacher" ? " teacher" : ""}${tone === "all" ? " all" : ""}`} label={tone === "all" ? "ALL" : undefined} />
              <span className="recipient-chip-name">{name}</span>
              <button type="button" className="recipient-chip-remove" aria-label={`Remove ${name}`} onMouseDown={(event) => event.preventDefault()} onClick={() => removeToken(index)}><Icon name="close" className="icon icon-sm" /></button>
            </span>
          );
        })}
        <input
          id={id}
          className="recipient-input"
          type="text"
          placeholder={selected.length ? "Add another" : placeholder}
          autoComplete="off"
          aria-autocomplete="list"
          aria-controls={suggestionsId}
          value={pending}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            commitPending();
            setFocused(false);
          }}
          onChange={(event) => {
            const raw = event.target.value;
            if (!raw.includes(",")) {
              setPending(raw);
              return;
            }
            const pieces = raw.split(",");
            const complete = pieces.slice(0, -1).map((part) => part.trim()).filter(Boolean);
            if (complete.length) appendTokens(complete);
            setPending(pieces[pieces.length - 1].replace(/^\s+/, ""));
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === ",") {
              event.preventDefault();
              commitPending();
            } else if (event.key === "Backspace" && !pending && selected.length) {
              event.preventDefault();
              removeToken(selected.length - 1);
            }
          }}
        />
      </div>
      <div id={suggestionsId} className="recipient-suggestions">
        {showSuggestions && (suggestions.length ? suggestions.map((suggestion, index) => (
          <button
            type="button"
            className={`suggestion${suggestion.tone === "all" ? " suggestion-all" : ""}`}
            key={`${suggestion.label}-${index}`}
            data-suggest={suggestion.label}
            title={suggestion.title}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              appendTokens([suggestion.value]);
              setPending("");
            }}
          >
            <Avatar name={suggestion.value} url={suggestion.url} className={`suggestion-avatar${suggestion.tone === "teacher" ? " teacher" : ""}${suggestion.tone === "all" ? " all" : ""}`} label={suggestion.tone === "all" ? "ALL" : undefined} />
            <span>{suggestion.label}</span>
          </button>
        )) : <span className="suggestion suggestion-empty">No matching person</span>)}
      </div>
    </div>
  );
}

function recipientTone(name: string, members: Member[]): RecipientTone {
  if (normalizeName(name) === "all students" || name === "/all") return "all";
  if (normalizeName(name) === "teacher") return "teacher";
  return recipientMember(name, members)?.role === "teacher" ? "teacher" : "student";
}

function recipientMember(name: string, members: Member[]) {
  return members.find((member) => normalizeName(member.name) === normalizeName(name));
}

function recipientRank(member: Member, query: string) {
  const name = normalizeName(member.name);
  const email = normalizeName(displayEmail(member.name));
  const local = email.split("@")[0];
  if (name.startsWith(query)) return 0;
  if (name.split(" ").some((part) => part.startsWith(query))) return 1;
  if (local.startsWith(query)) return 2;
  if (email.startsWith(query)) return 3;
  return -1;
}
